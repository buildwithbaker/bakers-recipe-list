// Loads the pinned nutrition data on demand, once.
//
// The home page must not download the data: only a recipe shows nutrition. So
// nothing imports nutritionData.js statically. useMacroEstimate calls
// loadNutrition() when a recipe that can have an estimate opens (card or full
// page); every later call gets the same promise, and loadedNutrition() hands
// the data back synchronously once it is in.
//
// A failed load (offline before the service worker finished its precache, or a
// chunk that is gone after a deploy) is not remembered: the next recipe opened
// tries again.

let pending = null;
let loaded = null;

// Resolves to { foods, lines } (see nutritionData.js). Rejects if the chunk
// cannot be fetched.
export function loadNutrition() {
  if (!pending) {
    pending = import('./nutritionData.js').then(
      (data) => {
        loaded = data;
        return data;
      },
      (err) => {
        pending = null;
        throw err;
      },
    );
  }
  return pending;
}

// The data if it has already loaded, otherwise null. Never starts a load.
export function loadedNutrition() {
  return loaded;
}
