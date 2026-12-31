// Whether the recipe header is stacked (photo on top), as on a phone. The width
// matches RecipeView.module.css: its container query stacks at 559px, which is
// a 577px window less the page's edges.
import { useSyncExternalStore } from 'react';

const QUERY = '(max-width: 577px)';
const list = () => window.matchMedia?.(QUERY);

function subscribe(onChange) {
  const mq = list();
  mq?.addEventListener?.('change', onChange);
  return () => mq?.removeEventListener?.('change', onChange);
}

export const useNarrow = () => useSyncExternalStore(subscribe, () => !!list()?.matches, () => false);
