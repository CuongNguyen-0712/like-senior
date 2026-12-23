// Freeze what the comparison depends on, and say what has changed since.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Settings that shape a session or its grade. The path to claude and the round budgets do not.
const SETTINGS = ['model', 'tools', 'allowedTools', 'disallowedTools', 'env', 'budgetSubtype', 'timeoutMs', 'seed', 'closingLine'];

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

const hashes = ({ evalsDir, appDir = join(evalsDir, 'sample-app'), casesDir = join(evalsDir, 'cases') }, cases) => ({
  'sample-app': hashOf(appDir),
  'skills-lib': hashOf(join(evalsDir, 'skills-lib')),
  lib: hashOf(join(evalsDir, 'lib')),
  'run.mjs': hashOf(join(evalsDir, 'run.mjs')),
  ...Object.fromEntries(cases.map((id) => [`cases/${id}`, hashOf(join(casesDir, id))])),
});

const settingsOf = (config) => ({ ...Object.fromEntries(SETTINGS.map((k) => [k, config[k]])), 'capUsd.main': config.capUsd.main });

export function createLock({ selected, config, claudeVersion, commit, ...dirs }) {
  return {
    cases: selected, commit, model: config.model, claudeVersion, capUsd: config.capUsd.main, seed: config.seed,
    settings: settingsOf(config), hash: hashes(dirs, selected),
  };
}

// What differs from the lock; [] when nothing does.
export function verifyLock({ lock, config, ...dirs }) {
  const now = hashes(dirs, lock.cases);
  const settings = settingsOf(config);
  return [
    ...Object.keys(lock.hash).filter((k) => now[k] !== lock.hash[k]),
    ...Object.keys(lock.settings).filter((k) => JSON.stringify(settings[k]) !== JSON.stringify(lock.settings[k])).map((k) => `config.${k}`).sort(),
  ];
}
