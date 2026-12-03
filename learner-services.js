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
  button.className = "button";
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
    if (id==="assistance-history" && item.status==="Documents Requested") {
      const file = makeInput("file","");
      file.accept = "image/jpeg,image/png,application/pdf";
      addControl(card,"Supporting document",file);
      action(card,"Submit document",button=>run(button,learnerMessage,async()=>{
        const receipt = await readReceipt(file.files[0]);
        await service("portalAttachAssistanceDocument",{token:learnerToken,id:item.id,receipt});
        await loadLearner();
        learnerMessage.textContent = "Document submitted for review.";
      }));
    }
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

function renderDonationBalance(contributionBalance,donations) {
  const sumCents = status=>donations.filter(row=>row.status===status)
    .reduce((sum,row)=>sum+Math.round(Number(row.amount)*100),0);
  const confirmed = Math.round((contributionBalance ?? 0)*100)+sumCents("Accepted");
  const pending = sumCents("Pending Review");
  const total = money((confirmed+pending)/100);
  const breakdown = money(confirmed/100)+" confirmed · "+money(pending/100)+" pending review";
  get("contribution-balance").textContent = total;
  get("donation-total").textContent = total;
  get("dashboard-donation-breakdown").textContent = breakdown;
  get("donation-breakdown").textContent = breakdown;
}

function renderLearnerHeader(profile) {
  const name = profile.name.trim() || "Learner";
  const parts = name.split(/\s+/);
  const initials = (parts[0][0]+(parts.length>1 ? parts[parts.length-1][0] : "")).toUpperCase();
  get("portal-initials").textContent = initials;
  get("portal-account-name").textContent = name;
  get("portal-account-status").textContent = profile.status || "Verified learner";
  get("portal-learner-id").textContent = profile.id;
  const greeting = node("span",name);
  get("portal-title").replaceChildren(document.createTextNode("Hello, "),greeting,document.createTextNode("."));
  get("portal-intro").textContent = "View your training progress, donations, and benefits.";
  get("portal-account").hidden = false;
  get("portal-learner-card").hidden = false;
  document.body.classList.add("portal-signed-in");
}

async function loadLearner() {
  const {profile,progress,catalog,eligibility,donations,assistance,emailChanges,balance,contributions=[],fund,news=[],interests=[]} =
    await service("learnerPortal",{token:learnerToken});

  const finished = progress.filter(item=>!item.paid && item.status==="Completed").length;
  const started = progress.filter(item=>!item.paid && item.status==="On Going").length;
  const percentage = finished*50+started*25;
  get("training-progress").value = percentage;
  get("progress-label").textContent = percentage+"% · "+finished+" of 2 trainings completed";
  get("dashboard-progress").value = percentage;
  get("dashboard-progress-label").textContent = get("progress-label").textContent;

  renderDonationBalance(balance,donations);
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
  renderTrainingCards(catalog,progress,interests,finished);
  const countdowns = get("benefit-countdowns");
  countdowns.replaceChildren();
  for (const benefit of eligibility) tile(countdowns,benefit.type,benefit.date===null ? "Starts after two completed trainings" :
    benefit.eligible ? "Eligible since "+day.format(benefit.date) : benefit.daysLeft+" day(s) left · "+day.format(benefit.date));
  const request = get("assistance-request");
  const available = eligibility.filter(item=>item.eligible);
  request.hidden = !available.length;
  get("assistance-unavailable").hidden = available.length > 0;
  get("assistance-open").disabled = !available.length;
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
  for (const person of profile.coLearners) renderCoLearner(coLearners,person);
  if (!profile.coLearners.length) coLearners.append(node("p","No Co-Learners on record."));
  showHistory("assistance-history",assistance,item=>item.type+" · "+item.subject.name+" · "+item.id);
  showHistory("donation-history",donations,item=>money(item.amount)+" · "+item.method+" · "+item.reference);
  showHistory("email-history",emailChanges,item=>item.email);
  renderLearnerHeader(profile);
  get("portal-login").hidden = true;
  get("learner-dashboard").hidden = false;
}

function setupLearner() {
  setupPortalDialogs();
  get("forgot-form").onsubmit = event=>{
    event.preventDefault();
    const status = event.target.querySelector(".dialog-status");
    run(event.submitter,status,async()=>{
      await service("portalForgotPassword",Object.fromEntries(new FormData(event.target)));
      status.textContent = "If your eligible account matches, an admin will review your reset request.";
      event.target.reset();
    });
  };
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
  get("request-growth").onclick = event=>run(event.currentTarget,learnerMessage,async()=>{
    await contact({kind:"growth"});
    get("growth-request-confirmation").showModal();
  });
  get("request-password").onclick = event=>run(event.currentTarget,learnerMessage,()=>contact({kind:"password"}));
  get("contact-admin").onsubmit = event=>{
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.target));
    run(event.submitter,event.target.querySelector(".dialog-status"),async()=>{
      values.receipt = values.receipt.size ? await readReceipt(values.receipt) : null;
      await contact(values);
      event.target.reset();
      event.target.closest("dialog").close();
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
  for (const [id,type] of [["donation-request","portalSubmitDonation"],["assistance-request","portalSubmitAssistance"],
    ["email-request","portalSubmitEmailChange"]]) {
    let requestId = crypto.randomUUID();
    get(id).onsubmit = event=>{
      event.preventDefault();
      const values = Object.fromEntries(new FormData(event.target));
      const status = event.target.querySelector(".dialog-status");
      run(event.submitter,status,async()=>{
        if (values.receipt) values.receipt = values.receipt.size ? await readReceipt(values.receipt) : null;
        const result = await service(type,{...values,token:learnerToken,requestId});
        requestId = crypto.randomUUID();
        event.target.reset();
        event.target.closest("dialog").close();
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
    if (item.status!=="Pending Review" && !(kind==="assistance" && item.status==="Documents Requested")) continue;
    const label = node("label","Review note (required for rejection or document requests)");
    const input = document.createElement("textarea");
    input.maxLength = 1000;
    label.append(input); card.append(label);
    const decisions = [[kind==="assistance" ? "Approve" : "Accept","Accepted"],["Reject","Rejected"]];
    if (kind==="assistance" && item.status!=="Documents Requested") decisions.push(["Request supporting documents","Documents Requested"]);
    const message = kind==="assistance" ? get("assistance-admin-status") : reportMessage;
    for (const [caption,decision] of decisions) {
      action(card,caption,button=>run(button,message,async()=>{
        const result = await adminService("adminPortalDecision",{kind,id:item.id,decision,note:input.value.trim()});
        await loadAdmin();
        message.textContent = result.emailSent===false ? "Decision saved. The email could not be sent." : "Decision saved.";
      }));
    }
  }
}

let donationRows = [];

async function loadAdmin() {
  const {catalog,profiles,progress,donations,assistance,emailChanges,interests=[]} = await adminService("adminLearnerServices");
  donationRows = donations;
  const schedules = get("schedule-list"), trainingList = get("training-admin-list");
  schedules.replaceChildren(); trainingList.replaceChildren();
  for (const course of catalog) {
    const card = tile(schedules,course.title,scheduleText(course));
    const label = node("label","Schedule (Philippine time, leave blank to clear)");
    const input = document.createElement("input");
    input.type = "datetime-local"; input.value = course.schedule;
    label.append(input); card.append(label);
    const description = document.createElement("textarea");
    description.value = course.description;
    description.maxLength = 1500;
    addControl(card,"Description",description);
    const price = makeInput("number",course.price ?? "");
    price.min = "0.01"; price.step = "0.01";
    addControl(card,"Additional enrollment price (₱)",price);
    const availability = makeInput("checkbox","");
    availability.checked = course.available;
    addControl(card,"Registration open",availability);
    action(card,"Save training",button=>run(button,reportMessage,async()=>{
      await adminService("adminPortalSchedule",{trainingId:course.id,schedule:input.value,
        description:description.value,price:price.value,available:availability.checked});
      await loadAdmin();
      reportMessage.textContent = "Training updated.";
    }));
    if (course.available) action(card,"Notify waiting learners",button=>run(button,reportMessage,async()=>{
      const result = await adminService("portalNotifyTraining",{trainingId:course.id});
      reportMessage.textContent = result.count+" learner(s) notified.";
    }));
  }
  const requests = get("training-interest-list");
  requests.replaceChildren();
  if (!interests.length) requests.append(node("p","No training requests."));
  for (const item of interests) {
    const course = catalog.find(entry=>entry.id===item.id);
    const person = profiles.find(entry=>entry.id===item.learnerId);
    const card = tile(requests,(person?.name || item.learnerId)+" · "+(course?.title || item.id),item.status);
    if (item.status==="Payment pending") action(card,"Confirm verified payment and enroll",button=>run(button,reportMessage,async()=>{
      if (!confirm("Confirm that you verified payment for this enrollment.")) { reportMessage.textContent = ""; return; }
      await adminService("adminPortalTrainingAction",{mode:"confirm",learnerId:item.learnerId,trainingId:item.id});
      await loadAdmin();
      reportMessage.textContent = "Enrollment confirmed.";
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
  const refreshAssistance = button=>run(button,get("assistance-admin-status"),async()=>{
    await loadAdmin();
    get("assistance-admin-status").textContent = "";
  });
  get("refresh-assistance").onclick = event=>refreshAssistance(event.currentTarget);
  document.querySelector('[data-view="assistance"]').addEventListener("click",()=>refreshAssistance(null));
  for (const [id,operation] of [
    ["news-form",values=>adminService("portalPublishNews",values)],
    ["fund-form",values=>adminService("portalRecordFundDeduction",values)]
  ]) {
    get(id).onsubmit = event=>{
      event.preventDefault();
      if (id==="fund-form" && !confirm("Record this fund deduction?")) return;
      run(event.submitter,reportMessage,async()=>{
        await operation(Object.fromEntries(new FormData(event.target)));
        event.target.reset();
        reportMessage.textContent = id==="fund-form" ? "Fund deduction recorded." : "Update published.";
      });
    };
  }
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

const trainingMedia = {
  preparedness:["preparedness.jpg","Build a household emergency plan and prepare for typhoons, floods, earthquakes and fires."],
  finance:["finance.webp","Build a practical budget, set savings goals and manage debt."],
  gardening:["gardening.webp","Learn to grow food and make the most of small spaces."],
  hydroponics:["hydroponics.jpg","Explore soilless growing and the basics of biofloc aquaculture."],
  "virtual-assistant":["virtual-assistant.webp","Practice the tools and skills used in remote administrative support."]
};

function renderTrainingCards(catalog,progress,interests,finished) {
  const target = get("training-options");
  target.replaceChildren();
  const freeSlots = progress.filter(item=>!item.paid).length;
  for (const course of catalog) {
    const media = trainingMedia[course.id];
    const row = document.createElement("article");
    row.className = "portal-course";
    if (media) {
      const img = document.createElement("img");
      img.src = "assets/"+media[0];
      img.alt = "";
      img.loading = "lazy";
      row.append(img);
    }
    const body = document.createElement("div");
    body.append(node("h3",course.title),node("p",course.description || media?.[1] || ""),node("p",scheduleText(course)));
    const enrollment = progress.find(item=>item.id===course.id);
    const interest = interests.find(item=>item.id===course.id);
    const act = (label,mode)=>action(body,label,button=>run(button,learnerMessage,async()=>{
      await service("portalTrainingAction",{token:learnerToken,trainingId:course.id,mode});
      await loadLearner();
      learnerMessage.textContent = mode==="register" ? "Training registered." : mode==="reserve" ? "Reservation recorded. Contact Admin to arrange payment." : "Notification request saved.";
    }));
    if (enrollment) {
      body.append(node("p",enrollment.status));
      if (enrollment.status==="Not Started") action(body,"Start training",button=>run(button,learnerMessage,async()=>{
        await service("portalStartTraining",{token:learnerToken,trainingId:course.id});
        await loadLearner();
        learnerMessage.textContent = "Training started.";
      }));
    } else if (interest?.status==="Payment pending") body.append(node("p","Reserved · Payment verification pending"));
    else if (!course.available) {
      body.append(node("p",interest?.status==="Notify when open" ? "You’re on the notification list." : "Registration closed"));
      if (interest?.status!=="Notify when open") act("Notify me when available","notify");
    } else if (freeSlots<2) act("Register · Included","register");
    else if (finished<2) body.append(node("p","Additional registration opens after two completed trainings."));
    else if (course.price) {
      body.append(node("p",money(course.price)));
      act("Reserve my slot","reserve");
    } else body.append(node("p","Price to be announced"));
    row.append(body);
    target.append(row);
  }
}

function makeInput(type,value) {
  const input = document.createElement("input");
  input.type = type; input.value = value;
  return input;
}
function addControl(target,text,control) {
  const label = node("label",text);
  label.append(control); target.append(label);
}
function renderCoLearner(target,person) {
  const card = tile(target,person.name,person.id);
  if (person.age!==undefined) {
    card.append(node("p","Age when provided: "+person.age+" · "+person.gender),node("p",person.contact));
    return;
  }
  const form = document.createElement("form");
  form.method = "post";
  const age = makeInput("number",""), contact = makeInput("tel","");
  age.name = "age"; age.min = "0"; age.max = "125"; age.required = true;
  contact.name = "contact"; contact.maxLength = 24; contact.required = true;
  const gender = document.createElement("select");
  gender.name = "gender"; gender.required = true;
  gender.append(new Option("Select gender",""),...["Female","Male","Other","Prefer not to say"].map(value=>new Option(value,value)));
  addControl(form,"Age",age); addControl(form,"Gender",gender); addControl(form,"Contact number",contact);
  const button = node("button","Save Co-Learner details");
  button.className = "button";
  form.append(button);
  form.onsubmit = event=>{
    event.preventDefault();
    run(button,learnerMessage,async()=>{
      await service("portalSaveCoLearner",{...Object.fromEntries(new FormData(form)),id:person.id,token:learnerToken});
      await loadLearner();
      learnerMessage.textContent = "Co-Learner details saved.";
    });
  };
  card.append(form);
}

function setupPortalDialogs() {
  for (const button of document.querySelectorAll("[data-dialog]")) button.onclick = ()=>{
    const dialog = get(button.dataset.dialog);
    const status = dialog.querySelector(".dialog-status");
    if (status) status.textContent = "";
    dialog.showModal();
  };
  for (const button of document.querySelectorAll("[data-close]")) button.onclick = ()=>button.closest("dialog").close();
  const tabs = [...document.querySelectorAll(".profile-nav [role=tab]")];
  for (const tab of tabs) {
    const activate = active=>{
      for (const item of tabs) {
        item.setAttribute("aria-selected",String(item===active));
        item.tabIndex = item===active ? 0 : -1;
        get(item.getAttribute("aria-controls")).hidden = item!==active;
      }
    };
    tab.onclick = ()=>activate(tab);
    tab.onkeydown = event=>{
      if (!["ArrowLeft","ArrowRight","Home","End"].includes(event.key)) return;
      event.preventDefault();
      const next = event.key==="Home" ? tabs[0] : event.key==="End" ? tabs[1] : tabs.find(item=>item!==tab);
      activate(next); next.focus();
    };
  }
}

if (get("portal-login")) setupLearner();
if (get("view-services")) setupAdmin();
})();
