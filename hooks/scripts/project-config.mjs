// Load the project's additive guard patterns from .agents/like-senior/guard.json.
// The file can only add patterns; nothing in it removes or weakens the core list.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { makeForcePushTest, normPath } from './patterns.mjs';

export const CONFIG_FILE = '.agents/like-senior/guard.json';
const KEYS = ['protectedBranches', 'productionCommands', 'extraSecretPaths'];

const fail = (msg) => {
  throw new Error(`${CONFIG_FILE}: ${msg}`);
};

// Glob with `*` (one path segment) and `**` (any depth). Matches at a path-segment boundary.
export function globToRegExp(glob) {
  let re = '';
  const g = normPath(glob).replace(/^\.\//, '');
  for (let i = 0; i < g.length; i++) {
    if (g.startsWith('**/', i)) { re += '(?:.*/)?'; i += 2; }
    else if (g.startsWith('**', i)) { re += '.*'; i += 1; }
    else if (g[i] === '*') re += '[^/]*';
    else re += g[i].replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(`(^|/)${re}$`);
}

const squash = (s) => ` ${String(s).trim().split(/\s+/).join(' ')} `;

// The agent may have cd'd into a subdirectory: look upward, stopping at the git root.
function findConfig(cwd) {
  for (let dir = resolve(cwd); ; dir = dirname(dir)) {
    const file = join(dir, CONFIG_FILE);
    if (existsSync(file)) return file;
    if (existsSync(join(dir, '.git')) || dirname(dir) === dir) return null;
  }
}

export function loadProjectPatterns(cwd) {
  const file = findConfig(cwd);
  if (!file) return [];

  let cfg;
  try {
    cfg = JSON.parse(readFileSync(file, 'utf8').replace(/^﻿/, '')); // PowerShell 5.1 writes a BOM
  } catch (e) {
    fail(`invalid JSON (${e.message})`);
  }
  if (cfg === null || typeof cfg !== 'object' || Array.isArray(cfg)) fail('root must be a JSON object');

  for (const key of Object.keys(cfg)) {
    if (!KEYS.includes(key)) fail(`unknown key "${key}"; allowed: ${KEYS.join(', ')}. Core patterns cannot be disabled.`);
    const v = cfg[key];
    if (!Array.isArray(v) || !v.every((s) => typeof s === 'string' && s.trim() !== ''))
      fail(`"${key}" must be an array of non-empty strings`);
  }

  const patterns = [];
  if (cfg.protectedBranches?.length) {
    patterns.push({
      id: 'project-force-push',
      kind: 'command',
      test: makeForcePushTest(cfg.protectedBranches),
      reason: `force push vào nhánh được bảo vệ (${cfg.protectedBranches.join(', ')})`,
    });
  }
  if (cfg.productionCommands?.length) {
    const needles = cfg.productionCommands.map(squash);
    patterns.push({
      id: 'project-prod-command',
      kind: 'command',
      test: (v) => needles.some((n) => squash(v).includes(n)),
      reason: 'lệnh tác động lên production của dự án',
    });
  }
  if (cfg.extraSecretPaths?.length) {
    const res = cfg.extraSecretPaths.map(globToRegExp);
    patterns.push({
      id: 'project-secret-path',
      kind: 'path',
      test: (v) => res.some((r) => r.test(normPath(v))),
      reason: 'đường dẫn bí mật do dự án khai báo',
    });
  }
  return patterns;
}
