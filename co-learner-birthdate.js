"use strict";

function bindCoLearnerBirthdate(input, output, legacyAge) {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila", year: "numeric", month: "2-digit", day: "2-digit"
  });
  function update() {
    const parts = Object.fromEntries(formatter.formatToParts(new Date()).map(part => [part.type, part.value]));
    const today = parts.year + "-" + parts.month + "-" + parts.day;
    input.max = today;
    const birthday = input.value;
    let age = "";
    if (birthday && birthday <= today) {
      age = Number(today.slice(0, 4)) - Number(birthday.slice(0, 4)) -
        Number(today.slice(5) < birthday.slice(5));
    }
    input.setCustomValidity(birthday && (age === "" || age > 125) ?
      "Enter a birthdate that gives an age from 0 to 125." : "");
    output.value = birthday ? age : legacyAge ?? "";
  }
  input.addEventListener("input", update);
  update();
}
