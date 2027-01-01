// The site menu: every page the site has that is not a tab, in one place.
// Opened by the Menu button on the left of the masthead (phone and desktop).
//
// A modal dialog, built like the shopping list: focus moves in and is trapped,
// Escape, the scrim or Close shuts it, and focus returns to the Menu button.
// It is a history layer (utils/navHistory.js, MENU), so the browser's Back
// closes it without leaving the page. Choosing an item closes it and goes
// there; App carries each choice out.
//
// What is listed is fixed here, in this order. Only pages that exist. Not in
// it on purpose: Chef's Drafts, the shopping list (a tab), search and the
// categories. "Install the app" shows only while the browser is offering an
// install prompt (hooks/useInstallPrompt.js).
//
// The page items are real links, so a modified click opens a new tab; a plain
// click is an in-app navigation.
import { useEffect, useRef } from 'react';
import { TAB_PINNED, TAB_RECIPES, VIEW_ABOUT, VIEW_LEARN, VIEW_MADE, VIEW_MEALS } from '../../utils/navHistory.js';
import { BASE_PATH, aboutPath, learningPath, mealsPath } from '../../utils/recipeRoute.js';
import { isModifiedClick } from '../../utils/isModifiedClick.js';
import { useFocusTrap } from '../../hooks/useFocusTrap.js';
import { LEARNING_HEADING } from '../LearningPage/learningCopy.js';
import { MEALS_HEADING } from '../MealsPage/mealsCopy.js';
import Icon from '../Icon/Icon.jsx';
import styles from './SiteMenu.module.css';

export const MENU_TITLE = 'Menu';
export const SHARE_LABEL = 'Share this site';
export const INSTALL_LABEL = 'Install the app';

// `dest` is a navigation (a navHistory view); `action` is something the item
// does in place. `href` makes the item a real link.
export function menuGroups({ canInstall = false } = {}) {
  return [
    {
      id: 'browse',
      label: 'Browse',
      items: [
        { id: 'all', label: 'All recipes', icon: 'book', dest: TAB_RECIPES, href: BASE_PATH },
        { id: 'surprise', label: 'Surprise me', icon: 'shuffle', action: 'surprise' },
        { id: 'meals', label: MEALS_HEADING, icon: 'meal', dest: VIEW_MEALS, href: mealsPath() },
      ],
    },
    {
      id: 'learn',
      label: 'Learn',
      items: [
        { id: 'learn-to-cook', label: LEARNING_HEADING, icon: 'learn', dest: VIEW_LEARN, href: learningPath() },
      ],
    },
    {
      id: 'kitchen',
      label: 'My kitchen',
      items: [
        { id: 'pinned', label: 'Pinned', icon: 'star', dest: TAB_PINNED },
        { id: 'made', label: 'Made', icon: 'check', dest: VIEW_MADE },
      ],
    },
    {
      id: 'site',
      label: 'This site',
      items: [
        { id: 'about', label: 'About', icon: 'info', dest: VIEW_ABOUT, href: aboutPath() },
        { id: 'share', label: SHARE_LABEL, icon: 'share', action: 'share' },
        ...(canInstall ? [{ id: 'install', label: INSTALL_LABEL, icon: 'download', action: 'install' }] : []),
      ],
    },
  ];
}

/**
 * @param open            whether the menu is showing
 * @param onClose         Escape, the scrim, the Close button
 * @param returnFocusRef  the Menu button: focus goes back to it on close
 * @param current         the view on screen (a navHistory view), marked current
 * @param onGo            (dest) -> a page or tab item was chosen
 * @param onSurprise, onShare, onInstall   the three items that act in place
 * @param canInstall      the browser has offered an install prompt
 */
export default function SiteMenu({
  open, onClose, returnFocusRef, current = '', onGo, onSurprise, onShare, canInstall = false, onInstall,
}) {
  const panelRef = useRef(null);
  const closeRef = useRef(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => { onCloseRef.current = onClose; });
  useFocusTrap(panelRef, open);

  // Focus in on open, back to the Menu button on close; Escape closes; the
  // page behind does not scroll while the menu is up.
  useEffect(() => {
    if (!open) return undefined;
    const returnTo = returnFocusRef?.current;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e) => { if (e.key === 'Escape') onCloseRef.current(); };
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      if (returnTo?.isConnected) returnTo.focus({ preventScroll: true });
    };
  }, [open, returnFocusRef]);

  if (!open) return null;

  const actions = { surprise: onSurprise, share: onShare, install: onInstall };

  return (
    <>
      <div className={styles.scrim} onClick={onClose} aria-hidden="true" />
      <div
        ref={panelRef}
        id="site-menu"
        className={styles.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="site-menu-title"
        data-hides-tabbar
      >
        <div className={styles.header}>
          <h2 id="site-menu-title" className={styles.title}>{MENU_TITLE}</h2>
          <button ref={closeRef} type="button" className={styles.close} onClick={onClose} aria-label="Close menu">
            <Icon name="close" />
          </button>
        </div>
        <nav className={styles.body} aria-label="Site">
          {menuGroups({ canInstall }).map((group) => (
            <section key={group.id} className={styles.group}>
              <h3 id={`site-menu-${group.id}`} className={styles.groupLabel}>{group.label}</h3>
              <ul className={styles.items} aria-labelledby={`site-menu-${group.id}`}>
                {group.items.map((item) => {
                  const body = <><Icon name={item.icon} /><span>{item.label}</span></>;
                  const isCurrent = !!item.dest && item.dest === current;
                  return (
                    <li key={item.id}>
                      {item.href ? (
                        <a
                          className={styles.item}
                          href={item.href}
                          aria-current={isCurrent ? 'page' : undefined}
                          onClick={(e) => {
                            if (isModifiedClick(e) || !onGo) return;
                            e.preventDefault();
                            onGo(item.dest);
                          }}
                        >
                          {body}
                        </a>
                      ) : (
                        <button
                          type="button"
                          className={styles.item}
                          aria-current={isCurrent ? 'page' : undefined}
                          onClick={() => (item.dest ? onGo?.(item.dest) : actions[item.action]?.())}
                        >
                          {body}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </nav>
      </div>
    </>
  );
}
