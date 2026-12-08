"use strict";
(() => {
const ENDPOINT = "https://script.google.com/macros/s/AKfycbztrKqI5Xme2iRUF5L5Hfno3jHEWQvqFRlC3_WF7YgEL_7ieZyTmAWR5s0aTWw5cavs/exec";
const get = id=>document.getElementById(id);
const money = value=>new Intl.NumberFormat("en-PH",{style:"currency",currency:"PHP"}).format(value);
const date = new Intl.DateTimeFormat("en-PH",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Manila"});
const reportMessage = get("services-status");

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

function scheduleText(training) {
  return training.schedule ? date.format(Date.parse(training.schedule+"+08:00"))+" (Philippine time)" :
    "No upcoming training schedule";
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
  renderPendingQueue({donations,assistance,emailChanges,interests});
  if (!get("view-pending").hidden) {
    try {
      const [growth,dashboard] = await Promise.allSettled([adminService("adminGrowthList"),adminService("adminElevareDashboard")]);
      const registrations = dashboard.value?.applications?.filter(item=>["Pending Verification","Correction Requested"].includes(item.status));
      const applications = growth.value?.learners?.filter(item=>item.status==="Pending Review");
      renderPendingQueue({donations,assistance,emailChanges,interests,growth:applications,registrations});
    } catch {
      reportMessage.textContent = "Ambassador applications are available from the Ambassadors tab.";
    }
  }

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
  get("news-form").onsubmit = event=>{
    event.preventDefault();
    run(event.submitter,reportMessage,async()=>{
      await adminService("portalPublishNews",Object.fromEntries(new FormData(event.target)));
      event.target.reset();
      reportMessage.textContent = "Update published.";
    });
  };
  for (const view of ["training","donations","email","pending"]) {
    document.querySelector('[data-view="'+view+'"]').addEventListener("click",()=>refresh(null));
  }
  setupAmbassadorProgram();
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


function renderPendingQueue({donations,assistance,emailChanges,interests,growth,registrations}) {
  const list = get("pending-service-list");
  list.replaceChildren();
  const sections = [
    ["Verification",registrations || "Open pending learner applications","verification"],
    ["Assistance",assistance.filter(row=>["Pending Review","Documents Requested"].includes(row.status)),"assistance"],
    ["Donations",donations.filter(row=>row.status==="Pending Review"),"donations"],
    ["Email changes",emailChanges.filter(row=>row.status==="Pending Review"),"email"],
    ["Paid training reservations",interests.filter(row=>row.status==="Payment pending"),"training"],
    ["Ambassador applications",growth || "Open the ambassador review dialog","ambassadors"]
  ];
  for (const [title,items,view] of sections) {
    const card = tile(list,title,Array.isArray(items) ? items.length+" awaiting action" : items);
    if (Array.isArray(items) && items.length) {
      const records = document.createElement("ul");
      for (const item of items) records.append(node("li",(item.name || item.learnerId || item.id)+" · "+item.status));
      card.append(records);
    }
    action(card,"Open "+title.toLowerCase(),()=>{
      document.querySelector('[data-view="'+view+'"]').click();
      if (view==="ambassadors") get("ambassador-placeholder").click();
    });
  }
}

function setupAmbassadorProgram() {
  const dialog = get("amb-program-dialog"), form = get("amb-program-form"), message = get("amb-program-status");
  function edit(kind,record={}) {
    form.reset();
    message.textContent = "";
    get("amb-program-title").textContent = kind==="training" ? "Ambassador training" : "Exclusive offer";
    get("amb-program-end").hidden = kind!=="offer";
    get("amb-program-location").hidden = kind!=="training";
    form.elements.end.required = kind==="offer";
    form.elements.description.required = kind==="offer";
    form.elements.kind.value = kind;
    for (const key of ["id","title","description","start","end","location","link"]) form.elements[key].value = record[key] || "";
    dialog.showModal();
  }
  async function refreshProgram() {
    const {entries} = await adminService("adminAmbassadorAnnouncements");
    const list = get("amb-program-list");
    list.replaceChildren();
    if (!entries.length) list.append(node("p","No ambassador training or offers scheduled."));
    for (const record of entries.sort((a,b)=>b.start.localeCompare(a.start))) {
      const card = tile(list,record.title,(record.kind==="offer" ? "Offer" : "Training")+" · "+record.start.replace("T"," ")+
        (record.end ? " through "+record.end.replace("T"," ") : ""));
      action(card,"Edit",()=>edit(record.kind,record));
      if (record.kind==="offer" && Date.parse(record.start+"+08:00")<=Date.now() &&
          Date.now()<Date.parse(record.end+"+08:00")) {
        action(card,"Email active offer",button=>run(button,reportMessage,async()=>{
          if (!confirm("Send this offer to approved, active Growth Ambassadors who have not received it?")) {
            reportMessage.textContent = "";
            return;
          }
          const result = await adminService("adminEmailAmbassadorOffer",{id:record.id});
          reportMessage.textContent = result.sent+" sent · "+result.remaining+" remaining"+
            (result.interrupted ? " · Delivery interrupted." : "");
        }));
      }
    }
  }
  get("amb-new-training").onclick = ()=>edit("training");
  get("amb-new-offer").onclick = ()=>edit("offer");
  get("amb-program-cancel").onclick = ()=>dialog.close();
  document.querySelector('[data-view="ambassador-program"]').addEventListener("click",()=>run(null,reportMessage,async()=>{
    await refreshProgram();
    reportMessage.textContent = "";
  }));
  form.onsubmit = event=>{
    event.preventDefault();
    run(event.submitter,message,async()=>{
      await adminService("adminSaveAmbassadorAnnouncement",Object.fromEntries(new FormData(form)));
      dialog.close();
      reportMessage.textContent = "Ambassador announcement saved.";
      await refreshProgram();
    });
  };
}
setupAdmin();
})();
