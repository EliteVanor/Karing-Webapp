// Keep one container in sync with one database path.
// Pages only describe what to show (a render function); this module owns the
// loading indicator, error messages and, for personal data, waiting for sign-in.
import { loadFirebase, loadAuth, loadForPage } from "./load.js";
import { fill, hideLoading, showMessage, showReloadMessage } from "./dom.js";
import { loadErrorMessage, SIGN_IN_REQUIRED_MESSAGE, SLOW_CONNECTION_MESSAGE, OFFLINE_MESSAGE } from "./format.js";

/** How long to wait for the first answer from the database before saying so. */
export const SLOW_AFTER_MS = 15000;

/**
 * @param {Element} container  where the content goes
 * @param {object}  options
 * @param {string|null} options.path  database path; null means "nothing to load" (render gets null)
 * @param {(value: any) => Node[]|Node|string} options.render  nodes to show, or a string to show as a message
 * @param {boolean} [options.signInRequired]  only read while a user is signed in
 */
export async function bindView(container, { path, render, signInRequired = false }) {
  const show = (content) => {
    hideLoading();
    if (typeof content === "string") showMessage(container, content);
    else fill(container, content);
  };

  if (path == null) return show(render(null));

  let firebase, auth;
  try {
    firebase = await loadForPage(loadFirebase);
    // Only pages with personal data download the Auth SDK.
    if (signInRequired) auth = await loadForPage(loadAuth);
  } catch {
    hideLoading();
    return showReloadMessage(container, OFFLINE_MESSAGE);
  }

  // The database SDK reconnects by itself and keeps the listener alive, so a
  // slow first answer is reported but not treated as final: data that arrives
  // later still replaces the message.
  const subscribe = () => {
    const slow = setTimeout(() => {
      hideLoading();
      showReloadMessage(container, SLOW_CONNECTION_MESSAGE);
    }, SLOW_AFTER_MS);
    const settle = (content) => {
      clearTimeout(slow);
      show(content);
    };
    const stop = firebase.watch(
      path,
      (value) => settle(render(value)),
      (error) => settle(loadErrorMessage(error, { signInRequired })),
    );
    return () => {
      clearTimeout(slow);
      stop();
    };
  };

  if (!signInRequired) return subscribe();

  let unsubscribe = null;
  auth.onUserChange((user) => {
    unsubscribe?.();
    unsubscribe = user ? subscribe() : null;
    if (!user) show(SIGN_IN_REQUIRED_MESSAGE);
  });
}
