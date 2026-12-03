// Lazy loading of the Firebase modules.
// The SDK comes from www.gstatic.com. If one of its files fails to download,
// a static import would stop the whole page script and leave it on
// "Loading..." until a manual reload. Loading it here lets the page recover
// by itself, or at least show an error.

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Call load() until it resolves, at most `attempts` times.
 * Waits delayMs, then 2 * delayMs, ... between tries. Rethrows the last error.
 */
export async function withRetry(load, { attempts = 2, delayMs = 500, wait = sleep } = {}) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await load();
    } catch (err) {
      if (attempt >= attempts) throw err;
      await wait(delayMs * attempt);
    }
  }
}

export const loadFirebase = () => withRetry(() => import("./firebase.js"));
export const loadAuth = () => withRetry(() => import("./auth.js"));

const RELOAD_KEY = "karing:reloaded-after-sdk-failure";

function storage() {
  try {
    return window.sessionStorage;
  } catch {
    return null; // blocked storage: no automatic reload, the error message still shows
  }
}

/**
 * For loads that a page needs to render. Many browsers remember a failed module
 * download for the rest of the page's life, so in-page retries cannot fix it
 * there; a reload downloads it again. Reload at most once, then let the caller
 * show an error. Not for form submits: a reload would lose what the user typed.
 */
export async function loadForPage(load, { store = storage(), reload = () => window.location.reload() } = {}) {
  try {
    const module = await load();
    store?.removeItem(RELOAD_KEY);
    return module;
  } catch (err) {
    if (store && !store.getItem(RELOAD_KEY)) {
      store.setItem(RELOAD_KEY, "1");
      reload();
      return new Promise(() => {}); // the page is going away
    }
    store?.removeItem(RELOAD_KEY); // a manual reload gets one automatic retry again
    throw err;
  }
}
