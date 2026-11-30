"use strict";

(() => {
  const dialog = document.getElementById("learner-account-window");
  const form = document.getElementById("learner-profile");
  const target = document.getElementById("account-fields");
  const status = document.getElementById("account-status");
  const reset = document.getElementById("send-password-reset");
  const token = () => sessionStorage.getItem("elevare-review-session");
  const nameFields = [["firstName","First name"],["middleName","Middle name"],["lastName","Last name"],["suffix","Suffix"]];
  const personalFields = [["birthdate","Birthdate"],["gender","Gender"],["maritalStatus","Marital status"],
    ["phone","Mobile number"],["phone2","Additional number"],["address","Address"]];
  let current;
  let refresh;

  function field(parent,key,label,value,options) {
    const wrapper = document.createElement("label");
    wrapper.textContent = label;
    const input = document.createElement(options ? "select" : "input");
    input.name = key;
    if (options) for (const option of options) input.add(new Option(option.name,option.id));
    else {
      input.maxLength = 250;
      if (key === "email") input.type = "email";
    }
    input.value = value || "";
    input.required = ["username","email","firstName","lastName","name"].includes(key.split(".").at(-1));
    wrapper.append(input);
    parent.append(wrapper);
  }

  function show(profile,ambassadors) {
    target.replaceChildren();
    field(target,"username","Username",profile.username);
    field(target,"email","Email",profile.email);
    for (const [key,label] of [...(profile.application ? nameFields : [["name","Full name"]]),...personalFields]) {
      field(target,key,label,profile.personal[key]);
    }
    if (profile.application) {
      const options = [{id:"",name:"No ambassador"},...ambassadors];
      if (profile.ambassadorId && !options.some(item => item.id === profile.ambassadorId)) {
        options.push({id:profile.ambassadorId,name:profile.personal.ambassadorName || profile.ambassadorId});
      }
      field(target,"ambassadorId","Ambassador",profile.ambassadorId,options);
      profile.coLearners.forEach((person,i) => {
        const group = document.createElement("fieldset");
        const legend = document.createElement("legend");
        legend.textContent = "Co-Learner " + (i+1) + " · " + person.id;
        group.append(legend);
        for (const [key,label] of nameFields) field(group,i+"."+key,label,person[key]);
        target.append(group);
      });
    }
    form.hidden = false;
    reset.hidden = !profile.canReset;
  }

  window.openElevareLearnerAccount = async (id,ambassadors,onSaved) => {
    current = null;
    refresh = onSaved;
    form.hidden = true;
    status.textContent = "Loading learner…";
    dialog.showModal();
    try {
      const result = await api("adminGetLearnerProfile",{token:token(),learnerId:id});
      if (!dialog.open) return;
      current = result.profile;
      show(current,ambassadors);
      status.textContent = "";
    } catch (error) { status.textContent = error.message; }
  };

  form.onsubmit = event => {
    event.preventDefault();
    const values = new FormData(form);
    const profile = Object.fromEntries([...values].filter(([key]) => !/^\d+\./.test(key)));
    profile.coLearners = current.coLearners.map((_,i) =>
      Object.fromEntries(nameFields.map(([key]) => [key,values.get(i+"."+key)])));
    const learnerId = current.id;
    busy(event.submitter,status,async () => {
      await api("adminSaveLearnerProfile",{token:token(),learnerId,profile});
      if (current?.id === learnerId) current.email = profile.email.trim().toLowerCase();
      status.textContent = "Learner information saved.";
      refresh();
    });
  };

  reset.onclick = () => {
    if (!current || !confirm("Send a password reset link to " + current.email + "?")) return;
    const learnerId = current.id;
    busy(reset,status,async () => {
      await api("adminSendLearnerReset",{token:token(),learnerId});
      status.textContent = "Reset link sent. It is valid for up to 30 minutes.";
    });
  };
})();
