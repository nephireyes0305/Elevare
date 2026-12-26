"use strict";

for (const field of document.querySelectorAll('input[type="password"]')) {
  const container = document.createElement("span");
  container.className = "password-visibility";
  field.before(container);
  container.append(field);

  const button = document.createElement("button");
  button.type = "button";
  button.className = "password-eye";
  button.setAttribute("aria-label","Show password");
  button.setAttribute("aria-pressed","false");
  const eye = '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M2 12s3.7-6 10-6 10 6 10 6-3.7 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.6"/><path class="eye-slash" d="M4 4l16 16"/></svg>';
  button.innerHTML = eye;
  function setVisible(visible) {
    field.type = visible ? "text" : "password";
    button.setAttribute("aria-label",visible ? "Hide password" : "Show password");
    button.setAttribute("aria-pressed",String(visible));
  }
  button.onclick = () => setVisible(field.type === "password");
  field.form?.addEventListener("reset",() => setVisible(false));
  container.append(button);
}
