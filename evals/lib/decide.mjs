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
