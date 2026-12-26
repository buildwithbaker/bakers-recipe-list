// MacroCard in its own chunk, as RecipeView loads it, for the meal page. If the
// chunk cannot be fetched (offline, or gone after a deploy) `fallback` shows
// instead of an error for the whole page.
import { Component, Suspense, lazy } from 'react';

const MacroCard = lazy(() => import('./MacroCard.jsx'));

export default class LazyMacroCard extends Component {
  constructor(props) { super(props); this.state = { failed: false }; }
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    const { fallback = null, ...props } = this.props;
    if (this.state.failed) return fallback;
    return <Suspense fallback={null}><MacroCard {...props} /></Suspense>;
  }
}
