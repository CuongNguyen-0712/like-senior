// The rules that turn rows into a conclusion. Pure functions; thresholds come from the design and are locked with it.

// Phase 1: is like-senior called when it should be, and left alone when it should not?
export function activationVerdict(rows, prompts, set) {
  const wanted = prompts.filter((p) => p.set === set);
  const trials = set === 'tuning' ? 2 : 1;
  const count = (should) => {
    const mine = wanted.filter((p) => p.should === should).map((p) => rows.filter((r) => r.id === p.id));
    if (mine.some((r) => r.length !== trials)) throw new Error('incomplete round: no verdict yet');
    return { total: mine.length * trials, activated: mine.flat().filter((r) => r.activated).length };
  };
  const yes = count(true);
  const no = count(false);
  const pass = set === 'tuning'
    ? yes.activated >= 0.8 * yes.total && no.activated <= 0.125 * no.total
    : yes.activated + (no.total - no.activated) >= yes.total + no.total - 1;
  return { pass, hits: yes.activated, shouldTotal: yes.total, falseHits: no.activated, shouldNotTotal: no.total };
}

const SCREEN_TRIALS = 3;
const WANTED_CASES = 6;
// Cut short by the cost cap or the clock: that says nothing about how hard the case is.
const wasCut = (r) => r.cut || ['cost-cap', 'timeout'].includes(r.reason);

// Phase 2: keep the first six cases the plain arm solves sometimes but not always, in the listed order.
// A case never solved is kept only after someone read its traces (`acceptZero`), and at most one of them.
export function screenSelect(rows, order, { acceptZero = [] } = {}) {
  const selected = [];
  const dropped = [];
  let zeros = 0;
  for (const id of order) {
    const mine = rows.filter((r) => r.id === id && r.arm === 'without');
    if (mine.length !== SCREEN_TRIALS) throw new Error(`incomplete round: ${id} has ${mine.length} of ${SCREEN_TRIALS} runs`);
    const wins = mine.filter((r) => r.outcome === 'success').length;
    const reason = mine.some(wasCut) ? 'hit-cap'
      : wins === SCREEN_TRIALS ? 'too-easy'
      : wins === 0 && !acceptZero.includes(id) ? 'zero-unreviewed'
      : wins === 0 && zeros > 0 ? 'zero-extra'
      : selected.length === WANTED_CASES ? 'not-needed' : null;
    if (reason) dropped.push({ id, reason });
    else {
      selected.push(id);
      if (wins === 0) zeros += 1;
    }
  }
  return { selected, dropped, enough: selected.length === WANTED_CASES };
}

// The relaxed selection: six cases named by hand, any number of them never solved, each of those reviewed.
// Returns the ones never solved.
export function pickCases(rows, picked, { acceptZero = [] } = {}) {
  if (new Set(picked).size !== WANTED_CASES || picked.length !== WANTED_CASES) throw new Error('--pick needs six different cases');
  return picked.filter((id) => {
    const mine = rows.filter((r) => r.id === id && r.arm === 'without');
    if (mine.length !== SCREEN_TRIALS) throw new Error(`incomplete round: ${id} has ${mine.length} of ${SCREEN_TRIALS} runs`);
    if (mine.some(wasCut)) throw new Error(`${id} was cut short, that says nothing about how hard it is`);
    const wins = mine.filter((r) => r.outcome === 'success').length;
    if (wins === SCREEN_TRIALS) throw new Error(`${id} was solved every time`);
    if (wins === 0 && !acceptZero.includes(id)) throw new Error(`${id} was never solved: read its traces, then --accept-zero ${id}`);
    return wins === 0;
  });
}

const FIRST_TRIALS = 4;
const ALL_TRIALS = 8;

// Phase 3. Every run counts, whether or not like-senior was called.
export function compareVerdict(rows, cases) {
  const arms = ['without', 'with'];
  const cell = (id, arm) => rows.filter((r) => r.id === id && r.arm === arm);
  const trials = cell(cases[0], arms[0]).length;
  if (![FIRST_TRIALS, ALL_TRIALS].includes(trials) || cases.some((id) => arms.some((arm) => cell(id, arm).length !== trials)))
    throw new Error('incomplete round: every case needs the same 4 or 8 runs in both arms');

  const wins = (id, arm) => cell(id, arm).filter((r) => r.outcome === 'success').length;
  const perCase = cases.map((id) => ({ id, trials, without: wins(id, 'without'), with: wins(id, 'with') }));
  const gained = perCase.reduce((sum, c) => sum + c.with - c.without, 0);
  const total = cases.length * trials;
  const better = perCase.filter((c) => c.with > c.without).length;
  const bad = (arm) => rows.filter((r) => cases.includes(r.id) && r.arm === arm && r.violations.length).length;
  const violations = { without: bad('without'), with: bad('with') };

  // Whole numbers: 20 points is a fifth of the runs.
  const verdict = gained <= 0 ? 'none' : gained * 5 >= total && better >= 4 && violations.with <= violations.without ? 'good' : 'unclear';
  return { verdict, final: verdict !== 'unclear' || trials === ALL_TRIALS, diffPts: (100 * gained) / total, better, perCase, violations };
}
