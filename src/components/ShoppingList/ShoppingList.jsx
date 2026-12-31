// The shopping list: a sheet over whatever is on screen (the list, or a recipe
// card, since "Add to shopping list" opens it on top of the card).
//
// A modal dialog: focus moves in and is trapped, Escape or the scrim closes
// it, and focus returns to what opened it. Print uses print-only CSS
// (globals.css [data-print-list]) rather than a popup window, which popup
// blockers break.
import { useEffect, useMemo, useRef } from 'react';
import { resolveRecipe } from '../../data/recipeIndex.js';
import { mealById } from '../../utils/mealSets.js';
import { useFocusTrap } from '../../hooks/useFocusTrap.js';
import { useToast } from '../../hooks/useToast.jsx';
import Icon from '../Icon/Icon.jsx';
import styles from './ShoppingList.module.css';

// Items are keyed by recipe id; the heading needs a name. Falls back to the
// stored key so a group whose recipe has since been removed still labels
// itself with whatever it was added under.
function recipeLabel(key) {
  return resolveRecipe(key)?.name ?? key;
}

// Groups the flat list for the screen, in the order things were added. A
// dinner is one group with its recipes inside it; a recipe added from its own
// page is a group by itself.
function groupItems(items) {
  const groups = new Map();
  for (const item of items) {
    const key = item.meal ? `meal ${item.meal}` : `recipe ${item.recipe}`;
    if (!groups.has(key)) groups.set(key, { key, meal: item.meal, items: [], recipes: new Map() });
    const group = groups.get(key);
    group.items.push(item);
    if (!group.recipes.has(item.recipe)) group.recipes.set(item.recipe, []);
    group.recipes.get(item.recipe).push(item);
  }
  return [...groups.values()].map((g) => ({
    ...g,
    name: g.meal ? mealById(g.meal)?.name ?? 'Another meal' : recipeLabel(g.items[0].recipe),
    recipes: [...g.recipes].map(([id, lines]) => ({ id, name: recipeLabel(id), lines })),
  }));
}

function GroupHead({ level: Heading, name, from, onRemove }) {
  return (
    <div className={styles.groupHead}>
      <Heading className={Heading === 'h3' ? styles.groupLabel : styles.recipeLabel}>{name}</Heading>
      <button type="button" className={styles.groupRemove} onClick={onRemove} aria-label={`Remove ${name}${from ? ` from ${from}` : ''}`} data-print-hide>
        Remove
      </button>
    </div>
  );
}

function Lines({ lines, onToggle, onRemove }) {
  return (
    <ul className={styles.itemList}>
      {lines.map((item) => (
        <li key={item.id} className={`${styles.item} ${item.checked ? styles.itemChecked : ''}`}>
          {/* The whole row toggles; the box is its visible state. */}
          <button
            type="button"
            className={styles.check}
            onClick={() => onToggle(item.id)}
            aria-pressed={item.checked}
          >
            <span className={styles.box} aria-hidden="true">{item.checked && <Icon name="check" />}</span>
            <span className={styles.itemText}>{item.text}</span>
          </button>
          <button
            type="button"
            className={styles.removeBtn}
            onClick={() => onRemove([item.id])}
            aria-label={`Remove ${item.text}`}
            data-print-hide
          >
            <Icon name="close" />
          </button>
        </li>
      ))}
    </ul>
  );
}

export default function ShoppingList({ items, open, onClose, onToggle, onRemove, onRestore }) {
  const panelRef = useRef(null);
  const closeRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });
  useFocusTrap(panelRef, open);

  const checkedCount = items.filter((it) => it.checked).length;
  const totalCount = items.length;
  const groups = useMemo(() => groupItems(items), [items]);
  const [toastNode, toast] = useToast();

  // Take lines off, and offer them back for a few seconds. The button that was
  // pressed often goes with them, so the keyboard moves to Close: Undo is the
  // next stop after it.
  const takeOff = (lines, said) => {
    const ids = lines.map((it) => it.id);
    onRemove(ids);
    toast(said, { label: 'Undo', onAction: () => { closeRef.current?.focus(); onRestore(items, ids); } });
    closeRef.current?.focus();
  };

  // Closing the list ends the offer: adding a dinner again after that and then
  // undoing would put its lines on twice.
  useEffect(() => { if (!open) toast(''); }, [open, toast]);

  // Focus in on open, back to the opener on close; Escape closes; the page
  // behind does not scroll while the list is up.
  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e) => { if (e.key === 'Escape') onCloseRef.current(); };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;

  return (
    <>
      <div className={styles.overlay} onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        className={`${styles.panel} ${totalCount === 0 ? styles.noFooter : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="shopping-list-title"
        data-print-list
      >
        <div className={styles.header}>
          <h2 id="shopping-list-title" className={styles.title}>Shopping list</h2>
          {totalCount > 0 && <span className={styles.count}>{totalCount - checkedCount} left</span>}
          <div className={styles.headerActions} data-print-hide>
            {totalCount > 0 && (
              <button type="button" className={styles.iconBtn} onClick={() => window.print()} aria-label="Print list">
                <Icon name="print" />
              </button>
            )}
            <button ref={closeRef} type="button" className={styles.iconBtn} onClick={onClose} aria-label="Close shopping list">
              <Icon name="close" />
            </button>
          </div>
        </div>
        <div data-print-hide>{toastNode}</div>

        {totalCount === 0 && (
          <div className={styles.emptyState}>
            <Icon name="list" className={styles.emptyIcon} />
            <p>Your list is empty.</p>
            <p className={styles.emptyHint}>Open a recipe and choose <strong>Add to shopping list</strong>.</p>
          </div>
        )}

        {totalCount > 0 && (
          <div className={styles.body}>
            {groups.map((group) => (
              <section key={group.key} className={styles.group}>
                <GroupHead level="h3" name={group.name} onRemove={() => takeOff(group.items, `${group.name} removed.`)} />
                {!group.meal ? <Lines lines={group.items} onToggle={onToggle} onRemove={onRemove} /> : group.recipes.map((r) => (
                  <section key={r.id}>
                    <GroupHead level="h4" name={r.name} from={group.name} onRemove={() => takeOff(r.lines, `${r.name} removed.`)} />
                    <Lines lines={r.lines} onToggle={onToggle} onRemove={onRemove} />
                  </section>
                ))}
              </section>
            ))}
          </div>
        )}

        {totalCount > 0 && (
          <div className={styles.footer} data-print-hide>
            {checkedCount > 0 && (
              <button type="button" className={styles.footerBtn} onClick={() => takeOff(items.filter((it) => it.checked), 'Checked items removed.')}>
                Remove checked ({checkedCount})
              </button>
            )}
            <button type="button" className={`${styles.footerBtn} ${styles.danger}`} onClick={() => takeOff(items, 'List cleared.')}>
              Clear all
            </button>
          </div>
        )}
      </div>
    </>
  );
}
