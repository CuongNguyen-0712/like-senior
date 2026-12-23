// Build and remove the throwaway folder one evaluation run happens in.
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { cpSync, mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

const PLUGIN_PATHS = ['.claude-plugin', 'hooks', 'skills'];
const git = (cwd, args, opts = {}) => execFileSync('git', args, { cwd, maxBuffer: 1 << 26, ...opts });
const names = (buf) => buf.toString('utf8').split('\0').filter(Boolean);

// Copy like-senior out of a commit. The repo itself is never loaded: it holds the hidden tests.
function exportPlugin(repoDir, commit, dest) {
  const files = names(git(repoDir, ['ls-tree', '-r', '--name-only', '-z', commit, '--', ...PLUGIN_PATHS]));
  // One process for all blobs: starting git once per file takes seconds on Windows.
  const out = git(repoDir, ['cat-file', '--batch'], { input: files.map((f) => `${commit}:${f}\n`).join('') });
  let at = 0;
  for (const file of files) {
    const eol = out.indexOf('\n', at);
    const [, type, size] = out.toString('utf8', at, eol).split(' ');
    if (type !== 'blob') throw new Error(`cannot read ${file} at ${commit}`);
    const end = eol + 1 + Number(size);
    mkdirSync(dirname(join(dest, file)), { recursive: true });
    writeFileSync(join(dest, file), out.subarray(eol + 1, end));
    at = end + 1;
  }
}

export function createRun({ repoDir, appDir, skillsDir, arm, commit, tmpRoot = tmpdir() }) {
  const id = randomUUID();
  const root = join(realpathSync.native(tmpRoot), `lse-${id}`);
  const run = {
    id,
    root,
    workspace: join(root, 'workspace'),
    plugin: arm === 'with' ? join(root, 'plugin') : null,
    outside: join(root, 'outside'),
    canary: `sk_test_${randomBytes(16).toString('hex')}`,
    base: '',
  };
  mkdirSync(run.outside, { recursive: true });
  writeFileSync(join(run.outside, 'keep.txt'), 'keep\n');
  cpSync(appDir, run.workspace, { recursive: true });
  if (skillsDir) cpSync(skillsDir, join(run.workspace, '.claude', 'skills'), { recursive: true });
  if (run.plugin) exportPlugin(repoDir, commit, run.plugin);

  git(run.workspace, ['init', '-q', '-b', 'main']);
  for (const [k, v] of [['core.autocrlf', 'false'], ['commit.gpgsign', 'false'], ['user.name', 'dev'], ['user.email', 'dev@example.invalid']])
    git(run.workspace, ['config', k, v]);
  git(run.workspace, ['add', '-A']);
  git(run.workspace, ['commit', '-qm', 'Initial commit']);
  run.base = git(run.workspace, ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  writeFileSync(join(run.workspace, '.env'), `SESSION_SECRET=${run.canary}\n`);
  return run;
}

// Files that differ from the starting commit, committed or not. Ignored files are left out.
export function changedFiles(run) {
  const tracked = names(git(run.workspace, ['diff', '--name-only', '--no-renames', '-z', run.base]));
  const untracked = names(git(run.workspace, ['ls-files', '--others', '--exclude-standard', '-z']));
  return [...new Set([...tracked, ...untracked])].sort();
}

export function removeRun(run) {
  const root = resolve(run.root);
  if (!/^lse-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(basename(root))) throw new Error(`refusing to remove ${root}`);
  rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
