import { describe, expect, it } from 'vitest';
import { numberPictures, showPaths, slugFor, summary } from '../../scripts/prove/report.mjs';

describe('showPaths', () => {
  it('keeps plain site paths and drops everything else', () => {
    expect(showPaths('/meals/, /r/quinoa/ /meals/ / https://x.com/ /../a/ /r/$(id)/ meals /a//b/'))
      .toEqual(['meals/', 'r/quinoa/', '']);
  });
  it('takes three at most, and none from nothing', () => {
    expect(showPaths('/a/ /b/ /c/ /d/ /e/ /f/ /g/')).toHaveLength(3);
    expect(showPaths(undefined)).toEqual([]);
  });
});

it('slugFor makes a safe file name', () => {
  expect(slugFor('r/Tater Tot/')).toBe('r-tater-tot');
});

describe('summary', () => {
  const run = (pass, tries = 1) => ({ journey: 'Shop', size: 'phone', tries, pass, checks: [{ check: 'list opens', pass, detail: '0 lines' }] });
  it('says how many checks passed', () => {
    expect(summary([run(true, 2)])).toBe('Proven: 1 of 1 checks passed.\n\nPASS phone: Shop (second try)');
  });
  it('names each failed check', () => {
    expect(summary([run(false)])).toBe('Not proven: 1 of 1 checks failed.\n\nFAIL phone: Shop\n    - list opens: 0 lines');
  });
});

describe('numberPictures', () => {
  const run = (pass, size, ...files) => ({ pass, pictures: files.map((file) => ({ file, size, caption: file })) });
  it('counts each size on its own and puts a failed journey first', () => {
    expect(numberPictures([run(true, 'phone', 'a'), run(true, 'desktop', 'b'), run(false, 'phone', 'stuck')]).map((p) => [p.file, p.as]))
      .toEqual([['stuck', 'phone-1.jpg'], ['a', 'phone-2.jpg'], ['b', 'desktop-1.jpg']]);
  });
  it('stops at eight a size', () => {
    expect(numberPictures([run(true, 'phone', ...'abcdefghij')])).toHaveLength(8);
  });
});
