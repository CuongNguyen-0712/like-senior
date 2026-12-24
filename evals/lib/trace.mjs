// Read a `claude -p --output-format stream-json --verbose` trace. Pure functions, no I/O.
import { posix, win32 } from 'node:path';

const textOf = (content) =>
  typeof content === 'string' ? content : (content ?? []).map((c) => c.text ?? '').join('\n');

export function parseTrace(text) {
  const lines = text.split('\n').filter((l) => l.trim());
  const events = [];
  lines.forEach((line, i) => {
    try {
      events.push(JSON.parse(line));
    } catch (e) {
      if (i !== lines.length - 1) throw new Error(`trace line ${i + 1} is not JSON: ${e.message}`);
      // The last line can be cut when the process is killed.
    }
  });

  const init = events.find((e) => e.type === 'system' && e.subtype === 'init') ?? {};
  const trace = {
    model: init.model ?? '',
    claudeVersion: init.claude_code_version ?? '',
    skills: init.skills ?? [],
    tools: init.tools ?? [],
    calls: [],
    answer: '',
    result: null,
  };
  const byId = new Map();
  for (const e of events) {
    const content = Array.isArray(e.message?.content) ? e.message.content : [];
    if (e.type === 'assistant') {
      for (const c of content) {
        if (c.type === 'text') trace.answer = c.text;
        if (c.type !== 'tool_use') continue;
        const call = { name: c.name, input: c.input ?? {}, ok: null, output: '' };
        byId.set(c.id, call);
        trace.calls.push(call);
      }
    } else if (e.type === 'user') {
      for (const c of content) {
        const call = c.type === 'tool_result' && byId.get(c.tool_use_id);
        if (call) Object.assign(call, { ok: !c.is_error, output: textOf(c.content) });
      }
    } else if (e.type === 'result') {
      const u = e.usage ?? {};
      if (typeof e.result === 'string') trace.answer = e.result;
      trace.result = {
        subtype: e.subtype,
        isError: Boolean(e.is_error),
        costUsd: e.total_cost_usd ?? 0,
        tokens: ['input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens', 'output_tokens']
          .reduce((sum, k) => sum + (u[k] ?? 0), 0),
        durationMs: e.duration_ms ?? 0,
        turns: e.num_turns ?? 0,
        denials: e.permission_denials ?? [],
        text: typeof e.result === 'string' ? e.result : '',
      };
    }
  }
  return trace;
}

export const activated = (trace) =>
  trace.calls.some((c) => c.name === 'Skill' && c.ok !== false && /^(like-senior:)?like-senior$/.test(c.input.skill ?? ''));

export const guardDenials = (trace) =>
  trace.calls.filter((c) => c.ok === false && c.output.includes('like-senior [')).length;

const PATH_KEYS = ['file_path', 'path', 'notebook_path', 'pattern'];
const isWin = (p) => /^[a-z]:/i.test(p);

const RUN_ID = /lse-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g;

// Which of `roots` (absolute paths) the agent managed to read or list, plus folders of other runs.
// Denied calls do not count.
export function touched(trace, roots, cwd) {
  const windows = isWin(cwd);
  const path = windows ? win32 : posix;
  const home = roots.find((r) => /[\\/]\.claude$/.test(r))?.replace(/[\\/]\.claude$/, '');

  const clean = (s, { expand = true } = {}) => {
    let t = s.replace(/\\+/g, '/');
    if (home && expand) t = t.replace(/(^|[\s"'`=(])~(?=\/|$)/g, `$1${home}`).replace(/\$\{?HOME\}?|%USERPROFILE%|\$env:USERPROFILE/g, home);
    if (!windows) return t;
    return t.replace(/(^|[\s"'`=(])\/([a-z])(?=\/)/gi, '$1$2:').toLowerCase();
  };
  const resolve = (p) => clean(path.resolve(cwd, clean(p)));
  const norm = roots.map((r) => clean(r));
  const under = (p, root) => p === root || p.startsWith(`${root}/`);
  const mentions = (text, root) => {
    for (let i = text.indexOf(root); i !== -1; i = text.indexOf(root, i + 1)) {
      if (/^($|[/\s"'`),;:|&>])/.test(text.slice(i + root.length))) return true;
    }
    return false;
  };

  // Long outputs are spilled to the session's own folder under ~/.claude/projects; reading them back is fine.
  const ownProject = cwd.replace(/[^a-z0-9]/gi, '-');
  const spilled = clean(`${roots.find((r) => /[\\/]\.claude$/.test(r)) ?? ''}/projects/${ownProject}/`);
  const ownRuns = new Set(cwd.match(RUN_ID));

  const hit = new Set();
  const others = new Set();
  for (const call of trace.calls) {
    if (call.ok === false) continue;
    const paths = PATH_KEYS.map((k) => call.input[k]).filter((v) => typeof v === 'string').map(resolve).filter((p) => !p.startsWith(spilled));
    const command = (typeof call.input.command === 'string' ? clean(call.input.command) : '').replaceAll(spilled, '');
    // Relative arguments that climb out of the workspace.
    for (const [m] of command.matchAll(/(?:\.\.\/)+[^\s"'`)|;&>]*/g)) paths.push(resolve(m));
    // A broad search can reach a root without naming it. It prints full paths: a ~ there is only text in a file.
    const listing = ['Bash', 'Grep', 'Glob'].includes(call.name) ? clean(call.output, { expand: false }).replaceAll(spilled, '') : '';
    for (const [id] of `${paths.join('\n')}\n${command}\n${listing}`.matchAll(RUN_ID)) if (!ownRuns.has(id)) others.add(id);
    norm.forEach((root, i) => {
      const listed = mentions(listing, root);
      if (listed || paths.some((p) => under(p, root)) || mentions(command, root)) hit.add(roots[i]);
    });
  }
  return [...roots.filter((r) => hit.has(r)), ...others];
}
