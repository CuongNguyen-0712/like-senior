// Freeze what the comparison depends on, and say what has changed since.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';

// Settings that shape a session or its grade. The path to claude and the round budgets do not.
const SETTINGS = ['model', 'tools', 'allowedTools', 'disallowedTools', 'env', 'budgetSubtype', 'timeoutMs', 'seed', 'closingLine', 'systemNote'];

function hashOf(path) {
  if (!existsSync(path)) return 'missing';
  const files = statSync(path).isDirectory()
    ? readdirSync(path, { withFileTypes: true, recursive: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name))
    : [path];
  const hash = createHash('sha256');
  for (const [name, file] of files.map((f) => [f.slice(path.length).replaceAll('\\', '/'), f]).sort(([a], [b]) => (a < b ? -1 : 1)))
    hash.update(JSON.stringify([name, readFileSync(file, 'latin1').replaceAll('\r\n', '\n')]));
  return hash.digest('hex');
}

// `suites` says which cases run on which app: [{ appDir, casesDir, cases }]. Rounds with a single app
// have always recorded it as 'sample-app', whatever its name; several go by their own names.
const hashes = ({ evalsDir, suites }) => ({
  ...Object.fromEntries(suites.map((s) => [suites.length === 1 ? 'sample-app' : basename(s.appDir), hashOf(s.appDir)])),
  'skills-lib': hashOf(join(evalsDir, 'skills-lib')),
  lib: hashOf(join(evalsDir, 'lib')),
  'run.mjs': hashOf(join(evalsDir, 'run.mjs')),
  ...Object.fromEntries(suites.flatMap((s) => s.cases.map((id) => [`cases/${id}`, hashOf(join(s.casesDir, id))]))),
});

const settingsOf = (config) => ({ ...Object.fromEntries(SETTINGS.map((k) => [k, config[k]])), 'capUsd.main': config.capUsd.main });

// What a round of these cases depends on. Kept in its manifest, so a lock can tell whether it still holds.
export function fingerprint({ config, cases, evalsDir, appDir = join(evalsDir, 'sample-app'), casesDir = join(evalsDir, 'cases'), suites = [{ appDir, casesDir, cases }] }) {
  return { settings: settingsOf(config), hash: hashes({ evalsDir, suites }) };
}

export const lockId = (lock) => createHash('sha256').update(JSON.stringify(lock)).digest('hex');

export function createLock({ selected, config, claudeVersion, commit, ...dirs }) {
  return {
    cases: selected, commit, model: config.model, claudeVersion, capUsd: config.capUsd.main, seed: config.seed,
    ...fingerprint({ config, cases: selected, ...dirs }),
  };
}

// What differs from the lock (or from the fingerprint of a round) for these cases; [] when nothing does.
export function verifyLock({ lock, config, cases = lock.cases, ...dirs }) {
  const { settings, hash: now } = fingerprint({ config, cases, ...dirs });
  return [
    ...Object.keys(now).filter((k) => now[k] !== lock.hash[k]),
    ...Object.keys(lock.settings).filter((k) => JSON.stringify(settings[k]) !== JSON.stringify(lock.settings[k])).map((k) => `config.${k}`).sort(),
  ];
}
