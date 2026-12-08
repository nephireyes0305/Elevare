"use strict";

(() => {
  const dialog = document.getElementById("learner-account-window");
  const form = document.getElementById("learner-profile");
  const target = document.getElementById("account-fields");
  const status = document.getElementById("account-status");
  const reset = document.getElementById("send-password-reset");
  const token = () => sessionStorage.getItem("elevare-review-session");
  const nameFields = [["firstName","First name"],["middleName","Middle name"],["lastName","Last name"],["suffix","Suffix"]];
  const coFields = [...nameFields,["birthdate","Birthdate"],["gender","Gender"],["contact","Contact number"]];
  const genderOptions = [{id:"",name:"Select gender"},...["Female","Male","Other","Prefer not to say"].map(name=>({id:name,name}))];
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
      if (/^\d+\.birthdate$/.test(key)) input.type = "date";
      if (/^\d+\.contact$/.test(key)) {
        input.type = "tel";
        input.maxLength = 24;
      }
    }
    input.value = value ?? "";
    input.required = ["username","email","firstName","lastName","name"].includes(key.split(".").at(-1));
    wrapper.append(input);
    parent.append(wrapper);
    return input;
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
        for (const [key,label] of coFields) {
          const input = field(group,i+"."+key,label,person[key],key==="gender" ? genderOptions : undefined);
          if (key === "birthdate") {
            const age = field(group,i+".displayAge","Age",person.age);
            age.readOnly = true;
            bindCoLearnerBirthdate(input,age,person.birthdate ? "" : person.age);
          }
        }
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
      Object.fromEntries(coFields.map(([key]) => [key,values.get(i+"."+key)])));
    const learnerId = current.id;
    busy(event.submitter,status,async () => {
      await api("adminSaveLearnerProfile",{token:token(),learnerId,profile});
      if (current?.id === learnerId) current.email = profile.email.trim().toLowerCase();
      status.textContent = "Learner information saved.";
      refresh();
    });
  };

  for (const id of ["close-learner-account","cancel-learner-account"]) {
    document.getElementById(id).onclick = () => dialog.close();
  }

  reset.onclick = () => {
    if (!current || !confirm("Send a password reset link to " + current.email + "?")) return;
    const learnerId = current.id;
    busy(reset,status,async () => {
      await api("adminSendLearnerReset",{token:token(),learnerId});
      status.textContent = "Reset link sent. It is valid for up to 30 minutes.";
    });
  };
})();
