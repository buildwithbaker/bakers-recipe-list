// A meal's picture: its recipes' own photos, side by side. Decorative (alt=""):
// the meal is named beside it, and its recipes are listed below it. Laid out by
// utils/mealCollage.js, which the link-preview image uses too.
import { recipePhoto } from '../../utils/recipePhoto.js';
import { COLLAGE_MAX, collageCells } from '../../utils/mealCollage.js';
import styles from './MealCollage.module.css';

/** @param size 'thumb' (240px, saved for offline) or 'large' (800px) */
export default function MealCollage({ recipes, size = 'thumb', max = COLLAGE_MAX, className = '' }) {
  const photos = recipes.map(recipePhoto).filter(Boolean).slice(0, max);
  if (!photos.length) return null;
  const px = size === 'large' ? 800 : 240;
  return (
    <div className={`${styles.collage} ${className}`}>
      {collageCells(photos.length).map((c, i) => (
        <img
          key={photos[i].thumb}
          src={photos[i][size]}
          alt=""
          width={px}
          height={px}
          loading={size === 'large' ? undefined : 'lazy'}
          decoding="async"
          // Offline, a large photo is there only if it was seen before; the
          // thumbnail always is.
          onError={size === 'large' ? (e) => {
            const img = e.currentTarget;
            if (img.dataset.small) return;
            img.dataset.small = 'yes';
            img.src = photos[i].thumb;
          } : undefined}
          style={{ gridColumn: `${c.x + 1} / span ${c.w}`, gridRow: `${c.y + 1} / span ${c.h}` }}
        />
      ))}
    </div>
  );
}
