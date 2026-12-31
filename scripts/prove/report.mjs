// The words and names the browser check writes. Pure, so they can be tested.

export const slugFor = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Pages to picture, from text a pull request supplies: plain site paths only, three at most. */
export function showPaths(text) {
  return [...new Set((text ?? '').split(/[\s,]+/))]
    .filter((p) => /^\/(?:[a-z0-9-]+\/)*$/.test(p))
    .slice(0, 3)
    .map((p) => p.slice(1));
}

/** The result as text: one line a journey, and every failed check under it. */
export function summary(results) {
  const checks = results.flatMap((r) => r.checks);
  const failed = checks.filter((c) => !c.pass).length;
  const lines = results.map((r) => {
    const retried = r.pass && r.tries > 1 ? ' (second try)' : '';
    const bad = r.checks.filter((c) => !c.pass).map((c) => `    - ${c.check}${c.detail ? `: ${c.detail}` : ''}`);
    return [`${r.pass ? 'PASS' : 'FAIL'} ${r.size}: ${r.journey}${retried}`, ...bad].join('\n');
  });
  const head = failed ? `Not proven: ${failed} of ${checks.length} checks failed.` : `Proven: ${checks.length} of ${checks.length} checks passed.`;
  return [head, '', ...lines].join('\n');
}

const PICTURES_A_SIZE = 8;

/** Which picture gets which number: a stuck journey first, then the order they were taken. */
export function numberPictures(results) {
  const ordered = [...results.filter((r) => !r.pass), ...results.filter((r) => r.pass)].flatMap((r) => r.pictures);
  const seen = {};
  return ordered.flatMap((p) => {
    seen[p.size] = (seen[p.size] ?? 0) + 1;
    return seen[p.size] > PICTURES_A_SIZE ? [] : [{ ...p, as: `${p.size}-${seen[p.size]}.jpg` }];
  });
}
