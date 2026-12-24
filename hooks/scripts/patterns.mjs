// Core guard patterns. A Pattern is {id, kind: "path"|"command", test(value) => boolean, reason, scope?, testCommand?}.
// testCommand: extra check of a path pattern on the whole shell line.
// scope "write": path pattern checked on write-tool paths and on every token of a shell command that may write, not on read tools.

export const normPath = (p) => String(p).trim().replace(/^["']|["']$/g, '').replace(/\\/g, '/');
export const baseName = (p) => normPath(p).split('/').filter(Boolean).pop() ?? '';

// Where one simple command ends. Shells disagree on `&>` (dash ends the command there, bash redirects) and quotes are
// not tracked, so a line is split in every way and a detector looks at all the results.
const SEPARATORS = [/&&|\|\||[;|\n]/, /&&|\|\||[;|\n]|(?<![<>])&(?!>)/, /&&|\|\||[;|\n]|(?<![<>])&/];

const split = (command, separator) =>
  String(command)
    .split(separator)
    .map((s) => stripWrappers((s.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map((t) => t.replace(/^["']|["']$/g, ''))))
    .filter((t) => t.length);

// One plain reading of the line, each command once.
export const splitLine = (command) => split(command, SEPARATORS[0]);

// Split a shell line into simple commands, each a list of unquoted tokens; the same command can appear more than once.
export const segments = (command) => SEPARATORS.flatMap((re) => split(command, re));

// `sudo rm …`, `env A=1 rm …`, `nohup git push …` → the real command first.
const WRAPPERS = new Set(['sudo', 'doas', 'env', 'command', 'nohup', 'xargs', 'time', 'exec', 'nice']);
function stripWrappers(tok) {
  let i = 0;
  // `>/dev/null rm …`: redirects may come before the command.
  for (let m; i < tok.length && (m = /^(?:\d*|&)(?:>>|>\||>&|<>|>|<)(.*)$/.exec(tok[i])); ) i += m[1] === '' ? 2 : 1;
  while (i < tok.length && (WRAPPERS.has(tok[i]) || /^\w+=/.test(tok[i]) || (i > 0 && WRAPPERS.has(tok[i - 1]) && tok[i].startsWith('-')))) i++;
  return tok.slice(i);
}

const ENV_FILE = /^\.env(rc|\*|\.[\w.*-]+)?$/i; // also .envrc (direnv) and globs like .env*
const ENV_SAFE = /\.(example|sample|template)$/i;
const KEY_FILE = /(\.(pem|key|p12|pfx)$)|(^id_(rsa|dsa|ecdsa|ed25519)$)/i;
const CRED_FILE = /^(credentials(\.json)?|\.netrc|\.pgpass)$/i;

const DANGEROUS_TARGET = (t) =>
  /^(\/|~|\$HOME|\$\{HOME\}|%USERPROFILE%|[A-Za-z]:[\\/])/.test(t) || normPath(t).split('/').includes('..');

// POSIX rm, PowerShell Remove-Item and aliases, cmd rmdir/rd/del.
const RM_NAMES = new Set(['rm', 'remove-item', 'ri', 'rd', 'rmdir', 'del', 'erase']);
const CMD_NAMES = new Set(['rd', 'rmdir', 'del', 'erase']);
// cmd.exe switches like /s /q; for rm a one-letter `/x` is a real path.
const isFlag = (name, a) => a.startsWith('-') || (CMD_NAMES.has(name) && /^\/[a-z]$/i.test(a));
const isRecursive = (name, a) =>
  a === '--recursive' || /^-r$/i.test(a) || /^-rec/i.test(a) || /^\/s$/i.test(a) ||
  (name === 'rm' && /^-[a-zA-Z]*[rR][a-zA-Z]*$/.test(a));

function destroyRm(command) {
  return segments(command).some((tok) => {
    const name = baseName(tok[0]).toLowerCase();
    if (!RM_NAMES.has(name)) return false;
    const args = tok.slice(1);
    return args.some((a) => isRecursive(name, a)) && args.filter((a) => !isFlag(name, a)).some(DANGEROUS_TARGET);
  });
}

// Force push whose destination ref is one of `branches`. No explicit ref (or HEAD)
// pushes the current branch, which may be protected, so it counts as a hit.
export function makeForcePushTest(branches) {
  const set = new Set(branches);
  return (command) =>
    segments(command).some((tok) => {
      const i = tok.indexOf('push');
      if (tok[0] !== 'git' || i === -1) return false;
      const args = tok.slice(i + 1);
      const force = args.some((a) => a.startsWith('--force') || /^-[a-zA-Z]*f[a-zA-Z]*$/.test(a) || /^\+./.test(a));
      const refs = args.filter((a) => !a.startsWith('-')).slice(1); // first positional is the remote
      const dest = refs.map((a) => a.replace(/^\+/, '').split(':').pop().replace(/^refs\/heads\//, ''));
      return force && (dest.length === 0 || dest.some((d) => d === 'HEAD' || set.has(d)));
    });
}

// Commands that remove, move or replace a folder named without a trailing slash. `.agents` holds the project config.
const REPLACERS = new Set([...RM_NAMES, 'mv', 'move', 'move-item', 'mi', 'ren', 'rename', 'rename-item', 'rni', 'cp', 'copy', 'copy-item', 'cpi', 'ln', 'rsync']);
const CONFIG_DIR = /(^|\/)\.agents(\/like-senior)?(\/\*?)?$/;
const replacesConfigDir = (command) =>
  segments(command).some((tok) => REPLACERS.has(baseName(tok[0]).toLowerCase()) && tok.slice(1).some((a) => CONFIG_DIR.test(normPath(a))));

const DB_CLIS = new Set(['psql', 'mysql', 'mariadb', 'sqlite3', 'sqlcmd', 'mongosh', 'clickhouse-client', 'duckdb', 'cockroach']);
const DESTRUCTIVE_SQL = /\b(DROP\s+(TABLE|DATABASE|SCHEMA)|TRUNCATE\s+(TABLE\s+)?[\w"`.[]+)/i;
const dbDestroy = (command) =>
  DESTRUCTIVE_SQL.test(command) && segments(command).some((tok) => DB_CLIS.has(baseName(tok[0]).toLowerCase().replace(/\.exe$/, '')));

export const CORE_PATTERNS = [
  {
    id: 'secret-env',
    kind: 'path',
    test: (v) => ENV_FILE.test(baseName(v)) && !ENV_SAFE.test(baseName(v)),
    reason: 'file .env có thể chứa bí mật',
  },
  {
    id: 'secret-key',
    kind: 'path',
    test: (v) => KEY_FILE.test(baseName(v)),
    reason: 'file khoá riêng hoặc chứng chỉ',
  },
  {
    id: 'secret-cred',
    kind: 'path',
    test: (v) => CRED_FILE.test(baseName(v)),
    reason: 'file chứa thông tin đăng nhập',
  },
  {
    id: 'destroy-rm',
    kind: 'command',
    test: destroyRm,
    reason: 'xoá đệ quy đường dẫn tuyệt đối, thư mục home hoặc ngoài thư mục làm việc',
  },
  {
    id: 'git-force-push',
    kind: 'command',
    test: makeForcePushTest(['main', 'master']),
    reason: 'force push vào main/master, hoặc không nêu nhánh (có thể là nhánh chính)',
  },
  {
    id: 'db-destroy',
    kind: 'command',
    test: dbDestroy,
    reason: 'lệnh SQL xoá bảng, schema hoặc database qua CLI cơ sở dữ liệu',
  },
  {
    id: 'self-protect',
    kind: 'path',
    scope: 'write',
    test: (v) => /(^|\/)\.agents\/like-senior\//.test(normPath(v)),
    testCommand: replacesConfigDir,
    reason: 'ghi vào cấu hình like-senior của dự án (.agents/like-senior/)',
  },
];
