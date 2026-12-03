// signin.html: sign in, or show who is signed in with a sign-out button.
import { loadAuth, loadForPage } from "../load.js";
import { authErrorMessage, OFFLINE_MESSAGE } from "../format.js";

const form = document.getElementById("signin-form");
const message = document.getElementById("form-message");
const signedIn = document.getElementById("signed-in");
const greeting = document.getElementById("greeting");

loadForPage(loadAuth).then(
  ({ onUserChange }) =>
    onUserChange((user) => {
      form.hidden = Boolean(user);
      signedIn.hidden = !user;
      greeting.textContent = user ? `Xin chào, ${user.email}` : "";
    }),
  () => { message.textContent = OFFLINE_MESSAGE; },
);

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const { email, password } = Object.fromEntries(new FormData(form));
  message.textContent = "Đang đăng nhập...";
  try {
    const { signIn } = await loadAuth();
    await signIn(email, password);
    message.textContent = "";
    form.reset();
  } catch (err) {
    message.textContent = err?.code ? authErrorMessage(err) : OFFLINE_MESSAGE;
  }
});

document.getElementById("sign-out").addEventListener("click", async () => {
  const { signOut } = await loadAuth();
  await signOut();
});
