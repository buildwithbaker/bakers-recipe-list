// @vitest-environment jsdom
// "Also used in" is derived from the recipe steps, leaves out the practice
// recipe (its card is right above) and is left out when nothing else uses the
// lesson. No real lesson is used by a second recipe yet, so this runs the page
// over a fixture.
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import { CookHistoryProvider } from '../../context/CookHistoryContext.jsx';

vi.mock('../../data/techniqueIndex.js', () => {
  const t = (id) => ({
    id, title: `T ${id}`, kicker: 'K', level: 'Start here', minutes: 3, summary: 'S', needs: ['n'], intro: 'I',
    diagrams: [{ src: `diagrams/${id}.svg`, alt: `alt ${id}` }], how: ['one'], why: 'W',
    steps: [{ step: 'One', detail: 'Do it.' }], mistakes: [{ problem: 'P', cause: 'C', fix: 'F' }], safety: ['safe'],
    practice: { recipe: 'honey-carrots', why: 'Because.' }, sources: [{ name: 'A book' }],
  });
  const practice = { id: 'honey-carrots', name: 'Honey Carrots' };
  return {
    techniquesById: new Map([['shared', t('shared')], ['alone', t('alone')]]),
    lessonPlace: (id) => ({ number: 1, total: 2, prevId: '', nextId: id === 'shared' ? 'alone' : '' }),
    usedIn: (id) => (id === 'shared' ? [practice, { id: 'other-recipe', name: 'Other Recipe' }] : [practice]),
  };
});

const { default: LessonPage } = await import('./LessonPage.jsx');

afterEach(cleanup);

describe('LessonPage "Also used in"', () => {
  const mount = (id) => {
    window.scrollTo = vi.fn();
    render(<CookHistoryProvider><LessonPage lessonId={id} done={false} onToggleDone={() => {}} /></CookHistoryProvider>);
  };

  it('links the other recipes, without the practice recipe', () => {
    mount('shared');
    const list = screen.getByRole('heading', { name: 'Also used in' }).nextElementSibling;
    expect(within(list).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')]))
      .toEqual([['Other Recipe', '/r/other-recipe/']]);
  });

  it('is left out when only the practice recipe uses the lesson', () => {
    mount('alone');
    expect(screen.queryByRole('heading', { name: 'Also used in' })).toBeNull();
  });
});
