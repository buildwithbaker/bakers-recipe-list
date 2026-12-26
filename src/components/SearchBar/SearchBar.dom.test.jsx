// @vitest-environment jsdom
// The Name / Ingredient / All switch under the search box is there only while
// the box has text. With an empty box it is not rendered, so it takes no space.
import { useState } from 'react';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { SEARCH_MODES } from '../../utils/search.js';
import SearchBar from './SearchBar.jsx';

afterEach(cleanup);

// The box with its value and mode held the way App holds them.
function Box({ initial = '', onModeChange }) {
  const [value, setValue] = useState(initial);
  const [mode, setMode] = useState(SEARCH_MODES.ALL);
  return <SearchBar value={value} onChange={setValue} mode={mode} onModeChange={onModeChange ?? setMode} />;
}

const group = () => screen.queryByRole('group', { name: 'Search in' });
const type = (value) => fireEvent.change(screen.getByRole('searchbox'), { target: { value } });

describe('search mode switch', () => {
  it('is not rendered while the box is empty: nothing follows the search box', () => {
    render(<Box />);
    expect(group()).toBeNull();
    expect(screen.getByRole('search').nextElementSibling).toBeNull();
  });

  it('appears on the first character, with All pressed', () => {
    render(<Box />);
    type('o');
    const buttons = within(group()).getAllByRole('button');
    expect(buttons.map((b) => b.textContent)).toEqual(['Name', 'Ingredient', 'All']);
    expect(buttons.map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'false', 'true']);
    expect(screen.getByRole('search').nextElementSibling).toBe(group());
  });

  it('is there from the start when the box opens with text (a shared ?q= link)', () => {
    render(<Box initial="onion" />);
    expect(group()).not.toBeNull();
  });

  it('goes again when the text is deleted or the clear button is used', () => {
    render(<Box />);
    type('onion');
    expect(group()).not.toBeNull();
    type('');
    expect(group()).toBeNull();
    type('onion');
    fireEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByRole('searchbox').value).toBe('');
    expect(group()).toBeNull();
  });

  // Spaces alone are not a search: the list does not search them either.
  it('stays away for spaces alone', () => {
    render(<Box />);
    type('   ');
    expect(group()).toBeNull();
  });

  it('keeps the chosen mode across an empty box', () => {
    render(<Box />);
    type('onion');
    fireEvent.click(within(group()).getByRole('button', { name: 'Ingredient' }));
    type('');
    type('garlic');
    expect(within(group()).getByRole('button', { name: 'Ingredient' }).getAttribute('aria-pressed')).toBe('true');
  });

  it('tells its owner which mode was picked', () => {
    const onModeChange = vi.fn();
    render(<Box initial="onion" onModeChange={onModeChange} />);
    fireEvent.click(within(group()).getByRole('button', { name: 'Name' }));
    expect(onModeChange).toHaveBeenCalledWith(SEARCH_MODES.NAME);
  });

  it('is never rendered without a mode handler, text or not', () => {
    render(<SearchBar value="onion" onChange={() => {}} />);
    expect(group()).toBeNull();
  });
});
