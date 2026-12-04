"use strict";
const ENDPOINT = "https://script.google.com/macros/s/AKfycbztrKqI5Xme2iRUF5L5Hfno3jHEWQvqFRlC3_WF7YgEL_7ieZyTmAWR5s0aTWw5cavs/exec";
const login = document.getElementById("growth-login");
const form = document.getElementById("growth-application");
const status = document.getElementById("application-status");
const key = "elevare-learner-session";
let token = sessionStorage.getItem(key);

async function call(action, fields) {
  const response = await fetch(ENDPOINT,{
    method:"POST",headers:{"Content-Type":"text/plain;charset=UTF-8"},
    body:JSON.stringify({action,...fields}),signal:AbortSignal.timeout(60000)
  });
  if (!response.ok) throw new Error("Could not reach Elevare.");
  const result = await response.json();
  if (!result.ok) throw new Error(result.error || "Unable to complete the request.");
  return result;
}

async function load() {
  if (!token) {
    login.hidden = false;
    status.textContent = "";
    return;
  }
  const result = await call("growthApplication",{token});
  login.hidden = true;
  if (result.status === "Approved") {
    const link = document.createElement("a");
    link.href = "ambassador-portal.html";
    link.textContent = "Open Growth Ambassador Portal";
    status.replaceChildren(link);
    form.hidden = true;
    return;
  }
  form.hidden = !["Invited","Correction Requested"].includes(result.status);
  status.textContent = result.status === "Invited" ? "Your application is open." :
    result.status ? result.status+(result.comment ? " · "+result.comment : "") :
      "Ask an Elevare admin for a Growth Ambassador invitation.";
}

async function run(button, operation) {
  button.disabled = true;
  status.textContent = "Please wait…";
  try { await operation(); } catch (error) { status.textContent = error.message; }
  finally { button.disabled = false; }
}

function readFile(file) {
  if (!file || !file.size || file.size > 2097152) throw new Error("Each file must be a JPG, PNG, or PDF up to 2 MB.");
  return new Promise((resolve,reject)=>{
    const reader = new FileReader();
    reader.onload = ()=>resolve({type:file.type,data:reader.result.split(",")[1]});
    reader.onerror = ()=>reject(new Error("Could not read the selected file."));
    reader.readAsDataURL(file);
  });
}

login.onsubmit = event=>{
  event.preventDefault();
  run(event.submitter,async()=>{
    const result = await call("loginElevareMember",Object.fromEntries(new FormData(login)));
    token = result.token;
    sessionStorage.setItem(key,token);
    login.reset();
    await load();
  });
};

form.elements.mode.onchange = ()=>{
  const combined = form.elements.mode.value === "Combined";
  document.getElementById("combined-note").hidden = !combined;
  document.getElementById("growth-receipt-label").hidden = combined;
  form.elements.receipt.disabled = combined;
  form.elements.receipt.required = !combined;
};

form.onsubmit = event=>{
  event.preventDefault();
  run(event.submitter,async()=>{
    const fields = new FormData(form);
    const mode = fields.get("mode");
    await call("submitGrowthApplication",{
      token,mode,bank:fields.get("bank"),reference:fields.get("reference"),
      courses:[fields.get("course1"),fields.get("course2")],
      certificates:await Promise.all([readFile(fields.get("certificate1")),readFile(fields.get("certificate2"))]),
      receipt:mode === "Separate" ? await readFile(fields.get("receipt")) : null
    });
    form.reset();
    form.hidden = true;
    status.textContent = "Application submitted. Elevare will email you after review.";
  });
};

load().catch(error=>{
  token = "";
  sessionStorage.removeItem(key);
  login.hidden = false;
  status.textContent = error.message;
});
