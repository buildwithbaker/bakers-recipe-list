// Toast: one short line at the bottom of the screen, read out by a screen
// reader (role="status"), gone after a few seconds. Returns [node, show]:
// render the node once, call show(text) to say something, show('') to clear it.
//
// show(text, { label, onAction }) adds one button, "Undo" say, and stays longer
// so there is time to reach it. Pressing it clears the toast.
import { useCallback, useEffect, useRef, useState } from 'react';
import styles from '../styles/toast.module.css';

const STAY = 2600;
const STAY_WITH_ACTION = 8000;

export function useToast() {
  const [toast, setToast] = useState(null);
  const timer = useRef(null);
  const show = useCallback((text, action = null) => {
    clearTimeout(timer.current);
    setToast(text ? { text, action } : null);
    if (text) timer.current = setTimeout(() => setToast(null), action ? STAY_WITH_ACTION : STAY);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  const node = (
    <div className={`${styles.toastSlot} ${toast?.action ? styles.oneLine : ''}`} role="status" aria-live="polite">
      {toast && (
        <div className={styles.toast}>
          {toast.text}
          {toast.action && (
            <button type="button" className={styles.action} onClick={() => { show(''); toast.action.onAction(); }}>
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
  return [node, show];
}
