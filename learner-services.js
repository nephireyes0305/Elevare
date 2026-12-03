"use strict";
(() => {
const ENDPOINT = "https://script.google.com/macros/s/AKfycbztrKqI5Xme2iRUF5L5Hfno3jHEWQvqFRlC3_WF7YgEL_7ieZyTmAWR5s0aTWw5cavs/exec";
const get = id=>document.getElementById(id);
const money = value=>new Intl.NumberFormat("en-PH",{style:"currency",currency:"PHP"}).format(value);
const date = new Intl.DateTimeFormat("en-PH",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Manila"});
const day = new Intl.DateTimeFormat("en-PH",{dateStyle:"long",timeZone:"Asia/Manila"});
let learnerToken = sessionStorage.getItem("elevare-learner-session");
const reportMessage = get("services-status");
const learnerMessage = get("learner-status");

async function service(action, values = {}) {
  const response = await fetch(ENDPOINT,{method:"POST",headers:{"Content-Type":"text/plain;charset=UTF-8"},
    body:JSON.stringify({action,...values}),signal:AbortSignal.timeout(60000)});
  if (!response.ok) throw new Error("Unable to reach Elevare.");
  const result = await response.json();
  if (!result.ok) throw new Error(result.error || "Unable to complete the request.");
  return result;
}

async function run(button,message,operation) {
  if (button) button.disabled = true;
  message.textContent = "Please wait…";
  try { await operation(); }
  catch (error) { message.textContent = error.message; }
  finally { if (button) button.disabled = false; }
}

function node(tag,text) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

function tile(target,title,description) {
  const item = document.createElement("article");
  item.className = "portal-tile";
  item.append(node("strong",title),node("p",description));
  target.append(item);
  return item;
}

function action(target,label,handler) {
  const button = node("button",label);
  button.type = "button";
  button.onclick = ()=>handler(button);
  target.append(button);
}

function showHistory(id,items,description) {
  const target = get(id);
  target.replaceChildren();
  if (!items.length) target.append(node("p","No submissions yet."));
  for (const item of items) {
    const card = tile(target,item.status+" · "+date.format(item.date),description(item));
    if (item.note) card.append(node("p",item.note));
  }
}

function readReceipt(file) {
  if (!file?.size || file.size>2097152) throw new Error("Attach a file up to 2 MB.");
  return new Promise((resolve,reject)=>{
    const reader = new FileReader();
    reader.onload = ()=>resolve({type:file.type,data:reader.result.split(",")[1]});
    reader.onerror = ()=>reject(new Error("Could not read the selected file."));
    reader.readAsDataURL(file);
  });
}

function scheduleText(training) {
  return training.schedule ? date.format(Date.parse(training.schedule+"+08:00"))+" (Philippine time)" :
    "No upcoming training schedule";
}

let ledger = [];

async function loadLearner() {
  const {profile,progress,catalog,eligibility,donations,assistance,emailChanges,balance,contributions=[],fund,news=[]} =
    await service("learnerPortal",{token:learnerToken});

  const finished = progress.filter(item=>item.status==="Completed").length;
  const started = progress.filter(item=>item.status==="On Going").length;
  const percentage = finished*50+started*25;
  get("training-progress").value = percentage;
  get("progress-label").textContent = percentage+"% · "+finished+" of 2 trainings completed";
  get("dashboard-progress").value = percentage;
  get("dashboard-progress-label").textContent = get("progress-label").textContent;
  get("welcome-learner").textContent = "Welcome, "+profile.name;
  get("contribution-balance").textContent = balance == null ? "No recorded balance" : money(balance);
  const transparency = get("fund-overview");
  transparency.replaceChildren();
  if (fund) {
    tile(transparency,"Recorded funds in",money(fund.in));
    tile(transparency,"Recorded funds out",money(fund.out));
  } else transparency.append(node("p","No posted fund transactions."));
  const updates = get("carelink-news");
  updates.replaceChildren();
  for (const update of news) tile(updates,update.title,update.summary);
  if (!news.length) updates.append(node("p","No published updates."));
  const history = get("contribution-history");
  history.replaceChildren();
  for (const row of contributions) tile(history,row.type+" · "+money(row.net),[row.date,row.reference,row.status].filter(Boolean).join(" · "));
  if (!contributions.length) history.append(node("p","No contributions recorded."));
  ledger = [...contributions,...donations.map(row=>({date:new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Manila"}).format(row.date),
    type:"Donation",reference:row.reference,amount:row.amount,deduction:0,net:row.status==="Accepted" ? row.amount : "",
    status:row.status}))];
  const selection = get("training-selection"), options = get("training-options"), current = get("training-current");
  selection.hidden = progress.length>0;
  options.replaceChildren();
  current.replaceChildren();
  if (!progress.length) for (const course of catalog) {
    const item = tile(options,course.title,scheduleText(course));
    if (!course.available) { item.append(node("p","Registration not open")); continue; }
    const label = node("label","Select "+course.title);
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox"; checkbox.name = "trainingIds"; checkbox.value = course.id;
    label.prepend(checkbox);
    item.append(label);
  }
  for (const entry of progress) {
    const course = catalog.find(item=>item.id===entry.id);
    if (!course) continue;
    const item = tile(current,course.title,entry.status+" · "+scheduleText(course));
    if (entry.status==="Not Started") action(item,"Start training",button=>run(button,learnerMessage,async()=>{
      await service("portalStartTraining",{token:learnerToken,trainingId:entry.id});
      await loadLearner(); learnerMessage.textContent = "Training marked On Going.";
    }));
  }
  const countdowns = get("benefit-countdowns");
  countdowns.replaceChildren();
  for (const benefit of eligibility) tile(countdowns,benefit.type,benefit.date===null ? "Starts after two completed trainings" :
    benefit.eligible ? "Eligible since "+day.format(benefit.date) : benefit.daysLeft+" day(s) left · "+day.format(benefit.date));
  const request = get("assistance-request");
  const available = eligibility.filter(item=>item.eligible);
  request.hidden = !available.length;
  get("assistance-unavailable").hidden = available.length > 0;
  request.elements.type.replaceChildren(...available.map(item=>new Option(item.type,item.type)));
  request.elements.subjectId.replaceChildren(...[{id:profile.id,name:profile.name},...profile.coLearners]
    .map(person=>new Option(person.name,person.id)));
  const fields = get("profile-fields");
  fields.replaceChildren();
  for (const [label,value] of [["Learner ID",profile.id],["Name",profile.name],["Username",profile.username],
    ["Email",profile.email],["Phone",profile.phone],["Additional phone",profile.additionalPhone],
    ["Birthdate",profile.birthdate],["Gender",profile.gender],["Marital status",profile.maritalStatus],
    ["Address",profile.address],["Account status",profile.status]]) {
    fields.append(node("dt",label),node("dd",value || "—"));
  }
  const coLearners = get("co-learner-list");
  coLearners.replaceChildren();
  for (const person of profile.coLearners) tile(coLearners,person.name,person.id);
  if (!profile.coLearners.length) coLearners.append(node("p","No Co-Learners on record."));
  showHistory("assistance-history",assistance,item=>item.type+" · "+item.subject.name+" · "+item.id);
  showHistory("donation-history",donations,item=>money(item.amount)+" · "+item.method+" · "+item.reference);
  showHistory("email-history",emailChanges,item=>item.email);
  get("portal-login").hidden = true;
  get("learner-dashboard").hidden = false;
}

function setupLearner() {
  const retry = get("retry-dashboard");
  async function openDashboard() {
    retry.hidden = true;
    learnerMessage.textContent = "Loading your dashboard…";
    try {
      await loadLearner();
      learnerMessage.textContent = "";
    } catch (error) {
      learnerMessage.textContent = "Dashboard could not load. "+error.message;
      retry.hidden = false;
    }
  }
  retry.onclick = ()=>run(retry,learnerMessage,openDashboard);
  get("statement-form").onsubmit = event=>{
    event.preventDefault();
    const {from,through} = Object.fromEntries(new FormData(event.target));
    if (through<from) { learnerMessage.textContent = "The through date must be on or after the from date."; return; }
    const rows = ledger.filter(row=>row.date && row.date>=from && row.date<=through)
      .sort((a,b)=>b.date.localeCompare(a.date));
    if (!rows.length) { learnerMessage.textContent = "No transactions in this date range."; return; }
    const fields = [["Date","Type","Reference","Gross (PHP)","Deduction (PHP)","Net (PHP)","Status"],
      ...rows.map(row=>[row.date,row.type,row.reference,row.amount,row.deduction,row.net,row.status])];
    download(new Blob(["\uFEFF"+fields.map(row=>row.map(csvField).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}),
      "elevare-statement-"+from+"-to-"+through+".csv");
    learnerMessage.textContent = "Statement downloaded.";
  };
  async function contact(values) {
    await service("portalContactAdmin",{...values,token:learnerToken});
    learnerMessage.textContent = "Your request was sent to the admin.";
  }
  for (const [id,kind] of [["request-growth","growth"],["request-password","password"]]) {
    get(id).onclick = event=>run(event.currentTarget,learnerMessage,()=>contact({kind}));
  }
  get("contact-admin").onsubmit = event=>{
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.target));
    run(event.submitter,learnerMessage,async()=>{
      values.receipt = values.receipt.size ? await readReceipt(values.receipt) : null;
      await contact(values);
      event.target.reset();
    });
  };
  get("portal-login").onsubmit = event=>{
    event.preventDefault();
    run(event.submitter,learnerMessage,async()=>{
      const result = await service("loginElevareMember",Object.fromEntries(new FormData(event.target)));
      learnerToken = result.token;
      sessionStorage.setItem("elevare-learner-session",learnerToken);
      event.target.reset();
      await openDashboard();
    });
  };
  if (learnerToken) run(null,learnerMessage,async()=>{
    await openDashboard();
  });
  get("portal-sign-out").onclick = async()=>{
    try { await service("logoutElevareMember",{token:learnerToken}); }
    finally { sessionStorage.removeItem("elevare-learner-session"); location.reload(); }
  };
  const qr = get("donation-qr");
  const hideMissing = ()=>{qr.hidden = true;};
  qr.addEventListener("error",hideMissing);
  if (qr.complete && !qr.naturalWidth) hideMissing();
  get("training-selection").onsubmit = event=>{
    event.preventDefault();
    const trainingIds = new FormData(event.target).getAll("trainingIds");
    if (trainingIds.length!==2) { learnerMessage.textContent = "Select exactly two trainings."; return; }
    run(event.submitter,learnerMessage,async()=>{
      await service("portalChooseTrainings",{token:learnerToken,trainingIds});
      await loadLearner(); learnerMessage.textContent = "Registration saved.";
    });
  };
  for (const [id,type] of [["donation-request","portalSubmitDonation"],["assistance-request","portalSubmitAssistance"],
    ["email-request","portalSubmitEmailChange"]]) {
    let requestId = crypto.randomUUID();
    get(id).onsubmit = event=>{
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.target));
      run(event.submitter,learnerMessage,async()=>{
        if (values.receipt) values.receipt = await readReceipt(values.receipt);
        const result = await service(type,{...values,token:learnerToken,requestId});
        requestId = crypto.randomUUID();
        event.target.reset();
        await loadLearner();
        learnerMessage.textContent = "Submitted for review. Reference "+result.id+
          (result.emailSent===false ? " · The confirmation email could not be sent." : "");
        learnerMessage.scrollIntoView({block:"nearest"});
      });
    };
  }
}

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function adminService(type, values) {
  return service(type,{...values,token:sessionStorage.getItem("elevare-review-session")});
}

function renderRequests(targetId, records, kind, describe) {
  const target = get(targetId);
  target.replaceChildren();
  if (!records.length) target.append(node("p","No submissions yet."));
  for (const item of records) {
    const card = tile(target,item.name+" · "+item.status,describe(item));
    card.append(node("p",item.learnerId+" · "+date.format(item.date)));
    if (item.note) card.append(node("p",item.note));
    if (item.hasDocument) action(card,"Download supporting file",button=>run(button,reportMessage,async()=>{
      const {document:file} = await adminService("adminPortalDocument",{kind,id:item.id});
      const bytes = Uint8Array.from(atob(file.data),character=>character.charCodeAt(0));
      const extension = {"image/jpeg":"jpg","image/png":"png","application/pdf":"pdf","image/webp":"webp"}[file.type] || "bin";
      download(new Blob([bytes],{type:file.type}),item.id+"."+extension);
      reportMessage.textContent = "Supporting file downloaded.";
    }));
    if (item.status!=="Pending Review") continue;
    const label = node("label","Review note (required for rejection)");
    const input = document.createElement("textarea");
    input.maxLength = 1000;
    label.append(input); card.append(label);
    for (const [caption,decision] of [["Accept","Accepted"],["Reject","Rejected"]]) {
      action(card,caption,button=>run(button,reportMessage,async()=>{
        const result = await adminService("adminPortalDecision",{kind,id:item.id,decision,note:input.value.trim()});
        await loadAdmin();
        reportMessage.textContent = result.emailSent===false ? "Decision saved. The email could not be sent." : "Decision saved.";
      }));
    }
  }
}

let donationRows = [];

async function loadAdmin() {
  const {catalog,profiles,progress,donations,assistance,emailChanges} = await adminService("adminLearnerServices");
  donationRows = donations;
  const schedules = get("schedule-list"), trainingList = get("training-admin-list");
  schedules.replaceChildren(); trainingList.replaceChildren();
  for (const course of catalog) {
    const card = tile(schedules,course.title,scheduleText(course));
    const label = node("label","Schedule (Philippine time, leave blank to clear)");
    const input = document.createElement("input");
    input.type = "datetime-local"; input.value = course.schedule;
    label.append(input); card.append(label);
    action(card,"Save schedule",button=>run(button,reportMessage,async()=>{
      await adminService("adminPortalSchedule",{trainingId:course.id,schedule:input.value});
      await loadAdmin();
      reportMessage.textContent = "Schedule saved.";
    }));
  }
  if (!progress.length) trainingList.append(node("p","No training registrations yet."));
  const names = new Map(profiles.map(person=>[person.id,person.name]));
  for (const learner of progress) {
    const card = tile(trainingList,names.get(learner.id) || learner.id,learner.id);
    for (const item of learner.items) {
      const course = catalog.find(entry=>entry.id===item.id);
      const row = node("p",(course?.title || item.id)+" · "+item.status);
      card.append(row);
      if (item.status==="On Going") action(row,"Confirm completion",button=>run(button,reportMessage,async()=>{
        await adminService("adminPortalComplete",{learnerId:learner.id,trainingId:item.id});
        await loadAdmin();
        reportMessage.textContent = "Completion recorded.";
      }));
    }
  }
  renderRequests("donation-admin-list",donations,"donation",item=>money(item.amount)+" · "+item.method+" · "+item.reference);
  renderRequests("assistance-admin-list",assistance,"assistance",item=>item.type+" · "+item.subject.name+" · "+item.details);
  renderRequests("email-admin-list",emailChanges,"email",item=>item.currentEmail+" → "+item.email);
}

function csvField(value) {
  let text = String(value ?? "");
  if (/^\s*[=+@-]|^[\t\r\n]/.test(text)) text = "'"+text;
  return '"'+text.replace(/"/g,'""')+'"';
}

function setupAdmin() {
  const refresh = button=>run(button,reportMessage,async()=>{
    await loadAdmin();
    reportMessage.textContent = "";
  });
  get("refresh-services").onclick = event=>refresh(event.currentTarget);
  document.querySelector('[data-view="services"]').addEventListener("click",()=>refresh(null));
  get("donation-report").onsubmit = event=>{
    event.preventDefault();
    run(event.submitter,reportMessage,async()=>{
      await loadAdmin();
      const start = Date.parse(event.target.elements.start.value+"+08:00");
      const end = Date.parse(event.target.elements.end.value+"+08:00")+59999;
      if (!Number.isFinite(start) || !Number.isFinite(end) || end<start) throw new Error("Enter a valid date range.");
      const matching = donationRows.filter(item=>item.date>=start && item.date<=end);
      const rows = [["Donation ID","Learner ID","Learner name","Submitted (Philippine time)","Amount (PHP)","Payment method","Reference","Status"],
        ...matching.map(item=>[item.id,item.learnerId,item.name,date.format(item.date),item.amount,item.method,item.reference,item.status])];
      download(new Blob(["\uFEFF"+rows.map(row=>row.map(csvField).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}),
        "elevare-donation-report.csv");
      const verified = matching.filter(item=>item.status==="Accepted").reduce((sum,item)=>sum+Math.round(item.amount*100),0)/100;
      reportMessage.textContent = matching.length+" submission(s) exported. Accepted total "+money(verified)+".";
    });
  };
}

if (get("portal-login")) setupLearner();
if (get("view-services")) setupAdmin();
})();
