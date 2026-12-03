"use strict";

const learnerTabs = [...document.querySelectorAll("#learner-dashboard [role=tab]")];

function activateLearnerTab(active) {
  for (const tab of learnerTabs) {
    const selected = tab === active;
    tab.setAttribute("aria-selected", String(selected));
    tab.tabIndex = selected ? 0 : -1;
    document.getElementById(tab.getAttribute("aria-controls")).hidden = !selected;
  }
}

for (const [index, tab] of learnerTabs.entries()) {
  tab.addEventListener("click", () => activateLearnerTab(tab));
  tab.addEventListener("keydown", event => {
    const vertical = matchMedia("(min-width: 761px)").matches;
    const last = learnerTabs.length - 1;
    let next;
    switch (event.key) {
      case "Home": next = 0; break;
      case "End": next = last; break;
      case "ArrowRight": if (!vertical) next = (index + 1) % learnerTabs.length; break;
      case "ArrowLeft": if (!vertical) next = (index + last) % learnerTabs.length; break;
      case "ArrowDown": if (vertical) next = (index + 1) % learnerTabs.length; break;
      case "ArrowUp": if (vertical) next = (index + last) % learnerTabs.length; break;
    }
    if (next === undefined) return;
    event.preventDefault();
    activateLearnerTab(learnerTabs[next]);
    learnerTabs[next].focus();
  });
}

const learnerTabLayout = matchMedia("(min-width: 761px)");
function setLearnerTabOrientation() {
  document.querySelector("#learner-dashboard [role=tablist]").setAttribute(
    "aria-orientation", learnerTabLayout.matches ? "vertical" : "horizontal"
  );
}
setLearnerTabOrientation();
learnerTabLayout.addEventListener("change", setLearnerTabOrientation);
