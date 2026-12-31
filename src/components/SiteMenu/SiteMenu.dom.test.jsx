// @vitest-environment jsdom
// The site menu on its own: what it lists and in what order, how it closes,
// and where focus goes. The history side (Back closes it, an item replaces its
// entry) is in App.menu.dom.test.jsx and utils/navHistory.test.js.
import { useRef, useState } from 'react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { TAB_PINNED, TAB_RECIPES, VIEW_ABOUT, VIEW_LEARN, VIEW_MADE, VIEW_MEALS } from '../../utils/navHistory.js';
import SiteMenu, { menuGroups } from './SiteMenu.jsx';

afterEach(cleanup);

const APPROVED = [
  ['Browse', ['All recipes', 'Surprise me', 'Meals']],
  ['Learn', ['Learn to Cook']],
  ['My kitchen', ['Pinned', 'Made']],
  ['This site', ['About', 'Share this site']],
];
const NOT_IN_MENU = [
  "Chef's Drafts", 'Coming soon', 'Shopping', 'Shopping list', 'Recently viewed', 'Cook history',
  'Techniques A-Z', 'Kitchen reference',
];

// The Menu button and the menu, as App wires them.
function Harness({ startOpen = false, ...props }) {
  const [open, setOpen] = useState(startOpen);
  const buttonRef = useRef(null);
  return (
    <>
      <button ref={buttonRef} type="button" onClick={() => setOpen(true)}>Menu</button>
      <SiteMenu open={open} onClose={() => setOpen(false)} returnFocusRef={buttonRef} {...props} />
    </>
  );
}

const dialog = () => screen.queryByRole('dialog', { name: 'Menu' });
// [group heading, [item labels]] as rendered, in document order.
function rendered() {
  return within(dialog()).getAllByRole('list').map((list) => [
    document.getElementById(list.getAttribute('aria-labelledby')).textContent,
    within(list).getAllByRole('listitem').map((li) => li.textContent),
  ]);
}

describe('SiteMenu', () => {
  it('renders nothing while closed', () => {
    render(<Harness />);
    expect(dialog()).toBeNull();
  });

  it('opens as a modal dialog that hides the phone tab bar', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    expect(dialog().getAttribute('aria-modal')).toBe('true');
    expect(dialog().hasAttribute('data-hides-tabbar')).toBe(true);
    expect(within(dialog()).getByRole('navigation', { name: 'Site' })).toBeTruthy();
  });

  it('lists exactly the approved groups and items, in order', () => {
    render(<Harness startOpen />);
    expect(rendered()).toEqual(APPROVED);
    expect(within(dialog()).getAllByRole('heading', { level: 3 }).map((h) => h.textContent))
      .toEqual(APPROVED.map(([group]) => group));
  });

  it('has no search box, no categories and none of the pages left out on purpose', () => {
    render(<Harness startOpen canInstall />);
    expect(within(dialog()).queryByRole('searchbox')).toBeNull();
    expect(within(dialog()).queryByRole('textbox')).toBeNull();
    for (const label of NOT_IN_MENU) expect(within(dialog()).queryByText(label)).toBeNull();
    expect(within(dialog()).getAllByRole('listitem')).toHaveLength(9);
  });

  it('hides "Install the app" until the browser offers an install prompt, then lists it last', () => {
    const { rerender } = render(<Harness startOpen />);
    expect(within(dialog()).queryByText('Install the app')).toBeNull();
    rerender(<Harness startOpen canInstall />);
    expect(rendered()).toEqual([
      ...APPROVED.slice(0, 3),
      ['This site', ['About', 'Share this site', 'Install the app']],
    ]);
    expect(menuGroups().flatMap((g) => g.items).some((i) => i.id === 'install')).toBe(false);
  });

  it('Escape closes it', () => {
    render(<Harness startOpen />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(dialog()).toBeNull();
  });

  it('the scrim and the Close button close it', () => {
    const { container } = render(<Harness startOpen />);
    fireEvent.click(container.querySelector('[aria-hidden="true"]:not(svg)'));
    expect(dialog()).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Close menu' }));
    expect(dialog()).toBeNull();
  });

  it('moves focus into the menu on open and back to the Menu button on close', () => {
    render(<Harness />);
    const button = screen.getByRole('button', { name: 'Menu' });
    fireEvent.click(button);
    expect(dialog().contains(document.activeElement)).toBe(true);
    expect(document.activeElement).toBe(within(dialog()).getByRole('button', { name: 'Close menu' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.activeElement).toBe(button);
  });

  it('stops the page behind from scrolling while open, and lets it go after', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Menu' }));
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(document.body.style.overflow).toBe('');
  });

  it('sends each page item to onGo with its destination', () => {
    const onGo = vi.fn();
    render(<Harness startOpen onGo={onGo} />);
    for (const name of ['All recipes', 'Meals', 'Learn to Cook', 'About']) {
      fireEvent.click(within(dialog()).getByRole('link', { name }));
    }
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Pinned' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Made' }));
    expect(onGo.mock.calls.map(([dest]) => dest)).toEqual([TAB_RECIPES, VIEW_MEALS, VIEW_LEARN, VIEW_ABOUT, TAB_PINNED, VIEW_MADE]);
  });

  it('makes the page items real links, and leaves a modified click to the browser', () => {
    const onGo = vi.fn();
    render(<Harness startOpen onGo={onGo} />);
    const hrefs = Object.fromEntries(
      within(dialog()).getAllByRole('link').map((a) => [a.textContent, a.getAttribute('href')]),
    );
    expect(hrefs).toEqual({ 'All recipes': '/', Meals: '/meals/', 'Learn to Cook': '/learning-to-cook/', About: '/about/' });
    const click = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ctrlKey: true });
    within(dialog()).getByRole('link', { name: 'About' }).dispatchEvent(click);
    expect(click.defaultPrevented).toBe(false);
    expect(onGo).not.toHaveBeenCalled();
  });

  it('runs Surprise me, Share this site and Install the app through their own handlers', () => {
    const onSurprise = vi.fn();
    const onShare = vi.fn();
    const onInstall = vi.fn();
    const onGo = vi.fn();
    render(<Harness startOpen canInstall onGo={onGo} onSurprise={onSurprise} onShare={onShare} onInstall={onInstall} />);
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Surprise me' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Share this site' }));
    fireEvent.click(within(dialog()).getByRole('button', { name: 'Install the app' }));
    expect([onSurprise, onShare, onInstall].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
    expect(onGo).not.toHaveBeenCalled();
  });

  it('marks the page already on screen as current, and only that one', () => {
    render(<Harness startOpen current={VIEW_LEARN} />);
    const current = [...dialog().querySelectorAll('[aria-current="page"]')].map((el) => el.textContent);
    expect(current).toEqual(['Learn to Cook']);
  });
});
