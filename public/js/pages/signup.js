// signup.html: create an account with email and password.
import { loadAuth } from "../load.js";
import { authErrorMessage, OFFLINE_MESSAGE } from "../format.js";

const form = document.getElementById("signup-form");
const message = document.getElementById("form-message");
const done = document.getElementById("signup-done");

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const { email, password } = Object.fromEntries(new FormData(form));
  message.textContent = "Đang tạo tài khoản...";
  try {
    const { signUp } = await loadAuth();
    await signUp(email, password);
    form.hidden = true;
    done.hidden = false;
  } catch (err) {
    message.textContent = err?.code ? authErrorMessage(err) : OFFLINE_MESSAGE;
  }
});
