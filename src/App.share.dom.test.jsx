// @vitest-environment jsdom
// "Share this site". It left the masthead for the site menu, and behaves as
// the masthead button did: it always shares the site home, never the page it
// was opened on, and never fails silently. A full recipe page keeps the
// recipe's own Share, which shares the recipe. vitest's BASE_URL is '/'.
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import App from './App.jsx';

const HOME = `${window.location.origin}/`;
const menuDialog = () => screen.queryByRole('dialog', { name: 'Menu' });
// The masthead: the <header> the Menu button sits in. (A recipe page has a
// second banner of its own, so the role alone is not enough.)
const masthead = () => screen.getByRole('button', { name: 'Menu' }).closest('header');
// Opens the menu and taps "Share this site". The menu closes behind it.
const siteShare = async () => {
  await waitFor(() => expect(menuDialog()).toBeNull());
  fireEvent.click(within(masthead()).getByRole('button', { name: 'Menu' }));
  fireEvent.click(within(menuDialog()).getByRole('button', { name: 'Share this site' }));
};
const state = { overlays: [], page: false, tab: 'recipes' };
const abort = () => Object.assign(new Error('cancelled'), { name: 'AbortError' });

beforeEach(() => {
  localStorage.clear();
  window.scrollTo = vi.fn();
  Element.prototype.scrollIntoView = vi.fn();
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('site menu share', () => {
  it('on the list: shares the HOME url with a title and no text', async () => {
    const share = vi.fn().mockResolvedValue();
    vi.stubGlobal('navigator', { ...navigator, share });
    window.history.replaceState(state, '', '/');
    render(<App />);
    await siteShare();
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(share).toHaveBeenCalledWith({ title: "Baker's Recipe List", url: HOME });
  });

  it('on About: still shares the HOME url, not /about/', async () => {
    const share = vi.fn().mockResolvedValue();
    vi.stubGlobal('navigator', { ...navigator, share });
    window.history.replaceState(state, '', '/about/');
    render(<App />);
    await siteShare();
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(share.mock.calls[0][0].url).toBe(HOME);
  });

  it('on a full recipe page: no share button in the masthead; the recipe Share shares the recipe, the menu shares HOME', async () => {
    const share = vi.fn().mockResolvedValue();
    vi.stubGlobal('navigator', { ...navigator, share });
    window.history.replaceState(null, '', '/r/lasagna/'); // a direct load: the path makes it a full page
    render(<App />);
    expect(within(masthead()).queryByRole('button', { name: /share/i })).toBeNull();
    fireEvent.click(await screen.findByRole('button', { name: /^share$/i }));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(share.mock.calls[0][0].url).toBe(`${window.location.origin}/r/lasagna/`);
    await siteShare();
    await waitFor(() => expect(share).toHaveBeenCalledTimes(2));
    expect(share.mock.calls[1][0]).toEqual({ title: "Baker's Recipe List", url: HOME });
  });

  it('with no share sheet: copies the home url and announces "Link copied"', async () => {
    const writeText = vi.fn().mockResolvedValue();
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    window.history.replaceState(state, '', '/');
    render(<App />);
    await siteShare();
    expect(await screen.findByText('Link copied')).toBeTruthy();
    expect(writeText).toHaveBeenCalledWith(HOME);
  });

  it('a cancelled share shows nothing; any other failure falls back to copy', async () => {
    const writeText = vi.fn().mockResolvedValue();
    const share = vi.fn().mockRejectedValueOnce(abort()).mockRejectedValueOnce(new Error('boom'));
    vi.stubGlobal('navigator', { share, clipboard: { writeText } });
    window.history.replaceState(state, '', '/');
    render(<App />);
    await siteShare();
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('Link copied')).toBeNull();
    expect(writeText).not.toHaveBeenCalled();
    await siteShare();
    expect(await screen.findByText('Link copied')).toBeTruthy();
    expect(writeText).toHaveBeenCalledWith(HOME);
  });
});
