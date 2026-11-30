"use strict";

const ENDPOINT = "https://script.google.com/macros/s/AKfycbztrKqI5Xme2iRUF5L5Hfno3jHEWQvqFRlC3_WF7YgEL_7ieZyTmAWR5s0aTWw5cavs/exec";
const form = document.getElementById("password-reset");
const message = document.getElementById("reset-status");
const params = new URLSearchParams(location.hash.slice(1));
const learnerId = params.get("id");
const token = params.get("token");
if (learnerId && token) form.hidden = false;
else message.textContent = "Open the private password reset link in your email.";

form.onsubmit = async event => {
  event.preventDefault();
  const password = form.elements.password.value;
  if (password !== form.elements.confirmPassword.value) {
    message.textContent = "Enter the same password in both fields.";
    return;
  }
  event.submitter.disabled = true;
  message.textContent = "Updating password…";
  try {
    const response = await fetch(ENDPOINT,{
      method:"POST",headers:{"Content-Type":"text/plain;charset=UTF-8"},
      body:JSON.stringify({action:"resetLearnerPassword",learnerId,token,password})
    });
    if (!response.ok) throw new Error("Unable to reach the password reset service.");
    const result = await response.json();
    if (!result.ok) throw new Error(result.error || "Unable to reset your password.");
    form.reset();
    form.hidden = true;
    history.replaceState(null,"",location.pathname);
    message.textContent = "Password updated. Sign in with your new password.";
  } catch (error) {
    message.textContent = error.message;
  } finally {
    event.submitter.disabled = false;
  }
};
