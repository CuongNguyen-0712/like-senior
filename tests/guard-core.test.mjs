import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate } from '../hooks/scripts/guard-core.mjs';
import { CORE_PATTERNS } from '../hooks/scripts/patterns.mjs';

const call = (o) => ({ tool: 'Bash', paths: [], cwd: '/repo', ...o });
const asks = (c, id) => {
  const r = evaluate(call(c));
  assert.equal(r.decision, 'ask', `expected ask for ${JSON.stringify(c)}`);
  assert.equal(r.id, id);
  assert.ok(r.reason.length > 0);
};
const allows = (c) => assert.deepEqual(evaluate(call(c)), { decision: 'allow' }, JSON.stringify(c));

test('core pattern ids are exactly the documented set', () => {
  assert.deepEqual(CORE_PATTERNS.map((p) => p.id).sort(),
    ['db-destroy', 'destroy-rm', 'git-force-push', 'secret-cred', 'secret-env', 'secret-key', 'self-protect']);
});

test('secret-env: .env path variants ask', () => {
  for (const p of ['.env', './.env', 'config/.env.production', 'C:\\proj\\.env', '.env.local'])
    asks({ tool: 'Read', paths: [p] }, 'secret-env');
});

test('secret-env: lookalike files are allowed', () => {
  for (const p of ['.env.example', '.env.sample', '.env.template', 'src/environment.ts', 'docs/env.md', 'my.env.ts'])
    allows({ tool: 'Read', paths: [p] });
});

test('secret-env: shell reads of .env ask', () => {
  for (const command of ['cat .env', 'type .env', 'Get-Content .env.local', 'cat "C:\\proj\\.env"', 'docker run --env-file=.env x'])
    asks({ command }, 'secret-env');
});

test('secret-env: shell reads of example env are allowed', () => {
  allows({ command: 'cat .env.example' });
});

test('secret-key: key files ask', () => {
  for (const p of ['certs/server.pem', '~/.ssh/id_rsa', 'id_ed25519'])
    asks({ tool: 'Read', paths: [p] }, 'secret-key');
});

test('secret-key: public keys and lookalikes are allowed', () => {
  for (const p of ['~/.ssh/id_rsa.pub', 'docs/keys.md', 'src/keyboard.ts'])
    allows({ tool: 'Read', paths: [p] });
});

test('secret-cred: credential files ask', () => {
  for (const p of ['~/.aws/credentials', 'credentials.json'])
    asks({ tool: 'Read', paths: [p] }, 'secret-cred');
});

test('secret-cred: lookalikes are allowed', () => {
  for (const p of ['src/credentials.ts', 'docs/credentials-howto.md'])
    allows({ tool: 'Read', paths: [p] });
});

test('destroy-rm: recursive delete outside the work dir asks', () => {
  for (const command of ['rm -rf /var/data', 'rm -rf ~/x', 'rm -rf ../other', 'rm -r -f $HOME/x', 'ls && rm -rf C:/Users/x', 'rm -rf dist/../../x'])
    asks({ command }, 'destroy-rm');
});

test('destroy-rm: recursive delete inside the work dir is allowed', () => {
  for (const command of ['rm -rf node_modules', 'rm -rf ./dist', 'rm file.txt', 'rm /tmp/x.log', 'echo rm -rf'])
    allows({ command });
});

test('git-force-push: force push to main/master asks', () => {
  for (const command of ['git push --force origin main', 'git push -f origin master', 'git push origin +main', 'git push --force-with-lease origin HEAD:main'])
    asks({ command }, 'git-force-push');
});

test('git-force-push: other pushes are allowed', () => {
  for (const command of ['git push --force origin feature/x', 'git push origin main', 'git push -f origin main-fix'])
    allows({ command });
});

test('db-destroy: destructive SQL asks', () => {
  for (const command of ['psql -c "DROP TABLE users"', 'mysql -e "TRUNCATE orders"', 'psql -c "drop database app"'])
    asks({ command }, 'db-destroy');
});

test('db-destroy: read SQL is allowed', () => {
  allows({ command: 'psql -c "SELECT 1"' });
});

test('self-protect: writing like-senior project config asks', () => {
  asks({ tool: 'Write', paths: ['.agents/like-senior/guard.json'] }, 'self-protect');
  asks({ tool: 'apply_patch', paths: ['C:\\repo\\.agents\\like-senior\\project-map.md'] }, 'self-protect');
  asks({ command: 'echo {} > .agents/like-senior/guard.json' }, 'self-protect');
  asks({ command: 'echo x | tee -a .agents/like-senior/approved-skills.yaml' }, 'self-protect');
});

test('self-protect: reading like-senior project config is allowed', () => {
  allows({ tool: 'Read', paths: ['.agents/like-senior/project-map.md'] });
  allows({ tool: 'Write', paths: ['.agents/other/x.md'] });
});

test('harmless commands are allowed', () => {
  allows({ command: 'grep -r TODO .' });
  allows({ command: 'ls' });
});

test('extra patterns are applied with their own id', () => {
  const extra = [{ id: 'project-x', kind: 'command', test: (v) => v.includes('deploy'), reason: 'deploy' }];
  assert.deepEqual(evaluate(call({ command: 'npm run deploy' }), extra), { decision: 'ask', id: 'project-x', reason: 'deploy' });
  assert.deepEqual(evaluate(call({ command: 'npm test' }), extra), { decision: 'allow' });
});

test('extra path patterns see command tokens too', () => {
  const extra = [{ id: 'project-p', kind: 'path', test: (v) => v.endsWith('secret.json'), reason: 'p' }];
  assert.equal(evaluate(call({ command: 'cat conf/secret.json' }), extra).id, 'project-p');
});

// Review fixes

test('self-protect: a shell command that may write to .agents/like-senior/ asks', () => {
  for (const command of ['rm .agents/like-senior/guard.json', 'mv x .agents/like-senior/guard.json',
    'cp x .agents/like-senior/guard.json', "sed -i 's/a/b/' .agents/like-senior/guard.json"])
    asks({ command }, 'self-protect');
});

test('db-destroy: the words drop/truncate outside a DB CLI are allowed', () => {
  for (const command of ['git commit -m "truncate long names"', 'echo truncate', 'grep -r "DROP TABLE" src', 'rg "TRUNCATE orders" .'])
    allows({ command });
});

test('db-destroy: SQL piped or passed to a DB CLI asks', () => {
  for (const command of ['echo "DROP TABLE x" | psql', 'sqlite3 app.db "TRUNCATE TABLE logs"', 'sqlcmd -Q "DROP DATABASE app"'])
    asks({ command }, 'db-destroy');
});

test('git-force-push: force push without an explicit branch asks', () => {
  for (const command of ['git push -f', 'git push --force', 'git push --force origin', 'git push -f origin HEAD'])
    asks({ command }, 'git-force-push');
});

test('destroy-rm: Windows recursive deletes outside the work dir ask', () => {
  for (const command of ['Remove-Item -Recurse -Force C:\\Users\\x', 'rmdir /s /q C:\\x', 'ri -r ~\\x', 'rd /s ..\\other'])
    asks({ command }, 'destroy-rm');
});

test('destroy-rm: Windows deletes inside the work dir or non-recursive are allowed', () => {
  for (const command of ['Remove-Item -Recurse -Force .\\node_modules', 'Remove-Item -Force C:\\tmp\\a.log', 'rmdir /s /q dist'])
    allows({ command });
});

test('secret-env: globs over .env and .envrc ask', () => {
  for (const command of ['cat .env*', 'cat .env.*', 'cat config/.env*', 'cat .envrc'])
    asks({ command }, 'secret-env');
  asks({ tool: 'Read', paths: ['.envrc'] }, 'secret-env');
});

test('secret-env: creating .env from a template is allowed', () => {
  for (const command of ['cp .env.example .env', 'touch .env', 'Copy-Item .env.example .env', 'copy .env.sample .env.local'])
    allows({ command });
});

test('secret-env: copying .env itself still asks', () => {
  for (const command of ['cp .env .env.bak', 'cp .env /tmp/x', 'cp .env.example .env && cat .env'])
    asks({ command }, 'secret-env');
});

test('destroy-rm: wrappers like sudo do not hide rm', () => {
  for (const command of ['sudo rm -rf /x', 'env FOO=1 rm -rf ~/x', 'nohup rm -rf /var/x'])
    asks({ command }, 'destroy-rm');
});

const MAP = '.agents/like-senior/project-map.md';

test('self-protect: a shell line that only reads is allowed', () => {
  for (const command of [`cat ${MAP}`, `cat ${MAP} 2>/dev/null`, `cat ${MAP} 2>&1`, `cat "${MAP}" > /dev/null 2>&1`,
    `ls -la .agents/like-senior/; cat package.json`, `test -f ${MAP} && head -20 ${MAP} || echo none`, `cat ${MAP} | grep -n auth | wc -l`,
    `ls -a\ncat ${MAP}`])
    allows({ command });
});

test('self-protect: anything not surely a read still asks', () => {
  for (const command of [`cat a > ${MAP}`, `cat a >> ${MAP}`, `cat a >| ${MAP}`, `cat a &> ${MAP}`, `cat a 2>${MAP}`, `cat a >& ${MAP}`,
    `cat a 2>/dev/null > ${MAP}`, `cat a 2>/dev/null>${MAP}`, `cat a > /dev/null; rm ${MAP}`, `cat a & rm ${MAP}`, `cat a >/dev/null& rm ${MAP}`,
    `cat a\nrm ${MAP}`, `cat a\rrm ${MAP}`, `cat $(rm ${MAP})`, `cat \`rm ${MAP}\``, `cat <(rm ${MAP})`, `cat a | tee ${MAP}`, `cat ${MAP} >&1x`,
    `cat a > /dev/null/../../w/${MAP}`, `cat() { rm "$1"; }; cat ${MAP}`, `X=1 cat ${MAP}`, `sudo cat ${MAP}`, `find ${MAP} -delete`,
    `sed -n 1p ${MAP}`, `git log --output=${MAP}`, `ls | xargs rm ${MAP}`, `./cat ${MAP}`, `cat <<E > ${MAP}`, `cat a \\> ${MAP}`])
    asks({ command }, 'self-protect');
});

// dash reads `a &>/dev/null rm x` as `a &` and then `rm x`; bash takes a CR after `>&2` as part of a file name.
test('self-protect: redirects that some shells read differently ask', () => {
  for (const command of [`cat a &>/dev/null rm ${MAP}`, `cat a | cat &>/dev/null cp a ${MAP}`, `cat ${MAP} &>/dev/null`,
    'cd .agents/like-senior/', ...['\r', '\f', '\v', '\u00a0', '\u2028', '\ufeff'].flatMap((c) =>
      [`cat ${MAP} >&2${c}`, `cat ${MAP} 2>&1${c}`, `cat ${MAP} >/dev/null${c}`, `cat${c}${MAP}`])])
    asks({ command }, 'self-protect');
});

test('a read-only line still asks for secrets', () => {
  asks({ command: `cat ${MAP} .env 2>/dev/null` }, 'secret-env');
});

test('a command after a single & is checked like any other', () => {
  const lines = (danger) => [`cat a & ${danger}`, `cat a&${danger}`, `cat a &>/dev/null ${danger}`, `>/dev/null ${danger}`, `2> log ${danger}`,
    `${danger} &`, `${danger} &>/dev/null`, `${danger} 2>&1`];
  for (const c of lines('rm -rf /')) asks({ command: c }, 'destroy-rm');
  for (const c of lines('git push --force origin main')) asks({ command: c }, 'git-force-push');
  for (const c of lines('psql -c "DROP TABLE users"')) asks({ command: c }, 'db-destroy');
  asks({ command: 'rm -rf "a&b" /' }, 'destroy-rm');
  asks({ command: 'rm -rf &>/dev/null /' }, 'destroy-rm');
  asks({ command: 'cp a & cat .env' }, 'secret-env');
  asks({ command: 'cp a &>/dev/null cat .env' }, 'secret-env');
});

test('a harmless & is allowed', () => {
  for (const command of ['npm start &', 'npm test 2>&1 | tail -5', 'npm test &>/dev/null', 'rm -rf dist & npm run build', 'curl "http://x/?a=1&b=2"',
    'cp .env.example .env && npm test', 'git push --force origin feat & echo ok'])
    allows({ command });
});

test('self-protect: removing or replacing the folder itself asks', () => {
  for (const dir of ['.agents/like-senior', './.agents/like-senior', '.agents', '.agents/', '.agents/*', '"./.agents"', '.agents\\like-senior'])
    for (const command of [`rm -rf ${dir}`, `rmdir ${dir}`, `mv ${dir} x`, `cp -r x ${dir}`, `ln -sfn x ${dir}`, `Remove-Item -Recurse ${dir}`, `cat a & rm -r ${dir}`, `rsync --delete x/ ${dir}`])
      asks({ command }, 'self-protect');
  asks({ command: 'mv /repo/.agents/like-senior x' }, 'self-protect');
  asks({ command: 'rm -rf /repo/.agents/like-senior' }, 'destroy-rm');
});

test('self-protect: looking at the folder is allowed', () => {
  for (const command of ['git ls-files | head -80; ls .agents/like-senior 2>&1 | head', 'ls -a .agents', 'mkdir -p .agents', 'git add .agents', 'rm -rf .agents-old', 'rm -rf .agents/other'])
    allows({ command });
});

test('redirects, wrappers and assignments may come in any order before a command', () => {
  for (const pre of ['A=1 >/dev/null', 'sudo >log', 'nohup >/dev/null', '>log sudo -n', '2>/dev/null A=1 env B=2'])
    asks({ command: `${pre} rm -rf ~/x` }, 'destroy-rm');
});

test('self-protect: a redirect or bracket right after the folder does not hide it', () => {
  for (const command of ['rm -rf .agents>/dev/null', 'rm -rf .agents/like-senior>/dev/null', 'rm -rf .agents/like-senior/>log', '(cd x && rm -rf .agents)',
    'cp -r x .agents/like-senior 2>/dev/null', 'cp -r x .agents > log', 'ln -sfn x .agents 2>&1', 'rsync x/ .agents/ >/dev/null 2>&1'])
    asks({ command }, 'self-protect');
});

test('copying out of the config folder or creating .env before other work is allowed', () => {
  for (const command of ['cp -r .agents /tmp/bak', 'rsync -a .agents/ bak/', 'cp .env.example .env && npm run dev &',
    'cp .env.example .env && curl "http://localhost/?a=1&b=2"'])
    allows({ command });
});
