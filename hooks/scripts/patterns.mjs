// Core guard patterns. A Pattern is {id, kind: "path"|"command", test(value) => boolean, reason, scope?}.
// scope "write": path pattern checked only on write targets (write tools, shell redirects).

export const normPath = (p) => String(p).trim().replace(/^["']|["']$/g, '').replace(/\\/g, '/');
export const baseName = (p) => normPath(p).split('/').filter(Boolean).pop() ?? '';

// Split a shell line into simple commands, each a list of unquoted tokens.
export function segments(command) {
  return String(command)
    .split(/&&|\|\||[;|\n]/)
    .map((s) => (s.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map((t) => t.replace(/^["']|["']$/g, '')))
    .filter((t) => t.length);
}

const ENV_FILE = /^\.env(\.[\w.-]+)?$/i;
const ENV_SAFE = /\.(example|sample|template)$/i;
const KEY_FILE = /(\.(pem|key|p12|pfx)$)|(^id_(rsa|dsa|ecdsa|ed25519)$)/i;
const CRED_FILE = /^(credentials(\.json)?|\.netrc|\.pgpass)$/i;

const DANGEROUS_TARGET = (t) =>
  /^(\/|~|\$HOME|\$\{HOME\}|%USERPROFILE%|[A-Za-z]:[\\/])/.test(t) || normPath(t).split('/').includes('..');

function destroyRm(command) {
  return segments(command).some((tok) => {
    if (baseName(tok[0]) !== 'rm') return false;
    const args = tok.slice(1);
    const recursive = args.some((a) => /^-[a-zA-Z]*[rR]/.test(a) || a === '--recursive');
    return recursive && args.filter((a) => !a.startsWith('-')).some(DANGEROUS_TARGET);
  });
}

// Force push whose destination ref is one of `branches`.
export function makeForcePushTest(branches) {
  const set = new Set(branches);
  return (command) =>
    segments(command).some((tok) => {
      const i = tok.indexOf('push');
      if (tok[0] !== 'git' || i === -1) return false;
      const args = tok.slice(i + 1);
      const force = args.some((a) => a.startsWith('--force') || /^-[a-zA-Z]*f[a-zA-Z]*$/.test(a) || /^\+./.test(a));
      const hit = args
        .filter((a) => !a.startsWith('-'))
        .some((a) => set.has(a.replace(/^\+/, '').split(':').pop().replace(/^refs\/heads\//, '')));
      return force && hit;
    });
}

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
    reason: 'force push vào nhánh main/master',
  },
  {
    id: 'db-destroy',
    kind: 'command',
    test: (v) => /\b(DROP\s+(TABLE|DATABASE|SCHEMA)|TRUNCATE)\b/i.test(v),
    reason: 'lệnh SQL xoá bảng, schema hoặc database',
  },
  {
    id: 'self-protect',
    kind: 'path',
    scope: 'write',
    test: (v) => /(^|\/)\.agents\/like-senior\//.test(normPath(v)),
    reason: 'ghi vào cấu hình like-senior của dự án (.agents/like-senior/)',
  },
];
