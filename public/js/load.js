// Lazy loading of the Firebase modules.
// The SDK comes from www.gstatic.com. If one of its files fails to download,
// a static import would stop the whole page script and leave it on
// "Loading..." until a manual reload. Loading it here, with retries, lets the
// page recover by itself or at least show an error.

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Call load() until it resolves, at most `attempts` times.
 * Waits delayMs, then 2 * delayMs, ... between tries. Rethrows the last error.
 */
export async function withRetry(load, { attempts = 3, delayMs = 800, wait = sleep } = {}) {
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
