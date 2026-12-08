"use strict";

const endpoint = "https://script.google.com/macros/s/AKfycbztrKqI5Xme2iRUF5L5Hfno3jHEWQvqFRlC3_WF7YgEL_7ieZyTmAWR5s0aTWw5cavs/exec";
const sessionKey = "elevare-learner-session";
const get = id=>document.getElementById(id);
const status = get("amb-status");
function syncNotice() {
  get("amb-notice").hidden = !status.textContent.trim();
}
new MutationObserver(syncNotice).observe(status,{childList:true,characterData:true,subtree:true});
get("amb-notice-close").onclick = ()=>{
  status.textContent = "";
  syncNotice();
  const target = document.querySelector('#amb-dashboard:not([hidden]) [aria-pressed="true"]') ||
    get("amb-login").querySelector("input");
  target?.focus();
};

let token = sessionStorage.getItem(sessionKey);
let portalData, messageMode;
const peso = new Intl.NumberFormat("en-PH",{style:"currency",currency:"PHP"});
const scheduleDate = new Intl.DateTimeFormat("en-PH",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Manila"});

async function api(action,fields={}) {
  const response = await fetch(endpoint,{method:"POST",headers:{"Content-Type":"text/plain;charset=UTF-8"},
    body:JSON.stringify({action,...fields}),signal:AbortSignal.timeout(60000)});
  if (!response.ok) throw new Error("Could not reach Elevare.");
  const result = await response.json();
  if (!result.ok) throw new Error(result.error || "Request failed.");
  return result;
}

function text(tag,value) {
  const item = document.createElement(tag);
  item.textContent = value;
  return item;
}

function renderTable(id,rows) {
  const table = get(id);
  table.replaceChildren(...rows.map(values=>{
    const row = document.createElement("tr");
    row.append(...values.map(value=>text("td",value)));
    return row;
  }));
}

function tile(title,description) {
  const card = document.createElement("article");
  card.className = "amb-tile";
  card.append(text("strong",title),text("p",description));
  return card;
}

function renderBank(bank) {
  get("amb-current-bank").textContent = bank ? [bank.holder,bank.bank+" account ending in "+bank.lastFour].filter(Boolean).join(" · ") : "No bank account on record.";
  get("amb-bank-open").disabled = bank?.canUpdate===false;
}

async function load() {
  const data = await api("ambassadorPortalData",{token});
  portalData = data;
  get("amb-referral-empty").hidden = data.referrals.length>0;
  renderTable("amb-referrals",data.referrals.map(row=>[row.name,row.phone || "—",row.email || "—",row.status]));
  get("compose-referral").disabled = !data.referrals.some(row=>row.canContact);
  renderCommissions(data.commissions);
  get("amb-totals").replaceChildren(...[["week","This week"],["month","This month"],["year","This year"]].map(([period,label])=>
    tile(label,peso.format(data.totals[period].earned)+" earned · "+peso.format(data.totals[period].paid)+" paid")));
  get("amb-training").replaceChildren(...(data.trainings.length ? data.trainings.map(course=>
    opportunity(course,scheduleDate.format(Date.parse(course.schedule+"+08:00"))+" Philippine time"+(course.location ? " · "+course.location : ""))) : [text("p","No upcoming training schedule.")]));
  get("amb-perks").replaceChildren(...(data.perks.length ? data.perks.map(perk=>opportunity(perk,perk.end ? "Ends "+scheduleDate.format(Date.parse(perk.end+"+08:00"))+" Philippine time" : "")) : [text("p","No perks published yet.")]));
  renderBank(data.bank);
  get("amb-account").textContent = data.name+" · "+data.id;
  get("amb-login").hidden = true;
  get("amb-dashboard").hidden = false;
}

async function run(button,operation,feedback=status) {
  if (button) button.disabled = true;
  feedback.textContent = "Please wait…";
  try { feedback.textContent = await operation() || ""; }
  catch (error) { feedback.textContent = error.message; }
  finally { if (button) button.disabled = false; }
}

get("amb-login").onsubmit = event=>{
  event.preventDefault();
  run(event.submitter,async()=>{
    const result = await api("loginElevareMember",Object.fromEntries(new FormData(event.target)));
    token = result.token;
    event.target.reset();
    await load();
    sessionStorage.setItem(sessionKey,token);
  });
};
if (token) run(null,load);

get("amb-logout").onclick = async()=>{
  try { await api("logoutElevareMember",{token}); }
  finally { sessionStorage.removeItem(sessionKey); location.reload(); }
};

function opportunity(item,detail) {
  const card = tile(item.title,[detail,item.description].filter(Boolean).join(" · "));
  if (/^https:\/\/[^\s]+$/i.test(item.link || "")) {
    const link = text("a","Open details");
    link.href = item.link;
    card.append(link);
  }
  return card;
}

function renderCommissions(entries, range) {
  renderTable("amb-commissions",entries.map(entry=>[entry.date || "Date unavailable",entry.description,peso.format(entry.amount),entry.status==="paid" ? "Paid" : "Earned"]));
  get("amb-commission-empty").hidden = entries.length>0;
  get("amb-range-total").textContent = range ? entries.length+" verified referral(s) · "+
    peso.format(entries.reduce((sum,item)=>sum+item.amount,0))+" earned · "+
    peso.format(entries.filter(item=>item.status==="paid").reduce((sum,item)=>sum+item.amount,0))+" paid" : "";
}

const tabs = [...document.querySelectorAll("[data-tab]")];
for (const button of tabs) button.onclick = ()=>{
  for (const tab of tabs) {
    const active = button===tab;
    tab.setAttribute("aria-pressed",String(active));
    get(tab.dataset.tab).hidden = !active;
  }
};

const filter = get("amb-commission-filter");
filter.onsubmit = event=>{
  event.preventDefault();
  const {from,to} = Object.fromEntries(new FormData(filter));
  if (from>to) {
    get("amb-range-total").textContent = "Choose an end date on or after the start date.";
    return;
  }
  renderCommissions(portalData.commissions.filter(row=>row.date>=from && row.date<=to),true);
};
filter.onreset = ()=>renderCommissions(portalData.commissions);

for (const button of document.querySelectorAll("[data-close]")) button.onclick = ()=>button.closest("dialog").close();
get("amb-bank-open").onclick = ()=>{
  get("amb-bank-status").textContent = "";
  const form = get("amb-bank-form");
  form.reset();
  form.elements.holder.value = portalData.bank?.holder || "";
  get("amb-bank-dialog").showModal();
};
get("amb-bank-form").onsubmit = event=>{
  event.preventDefault();
  const form = event.target;
  run(event.submitter,async()=>{
    const result = await api("ambassadorUpdateBank",{...Object.fromEntries(new FormData(form)),token});
    portalData.bank = result.bank;
    renderBank(result.bank);
    form.reset();
    get("amb-bank-dialog").close();
    status.textContent = "Bank details saved.";
  },get("amb-bank-status"));
};

function compose(mode) {
  messageMode = mode;
  get("amb-message-form").reset();
  get("amb-message-status").textContent = "";
  get("amb-message-title").textContent = mode==="support" ? "Email support" : "Email referrals";
  const options = mode==="support" ? [
    new Option("Finance support","finance"),new Option("Admin support","admin"),new Option("Technology support","technology")
  ] : [
    new Option("Choose a verified referral",""),new Option("All my verified referrals","all"),
    ...portalData.referrals.filter(row=>row.canContact).map(row=>new Option(row.name,row.id))
  ];
  get("amb-recipients").replaceChildren(...options);
  get("amb-message-dialog").showModal();
}
get("compose-support").onclick = ()=>compose("support");
get("compose-referral").onclick = ()=>compose("referrals");
get("amb-message-form").onsubmit = event=>{
  event.preventDefault();
  const form = event.target;
  const fields = Object.fromEntries(new FormData(form));
  const mode = messageMode==="support" ? "support" : fields.recipient==="all" ? "all" : "individual";
  if (mode==="all" && !confirm("Send this email to all your verified referrals?")) return;
  run(event.submitter,async()=>{
    const result = await api("ambassadorSendMessage",{...fields,mode,token});
    if (result.partial) {
      get("amb-message-dialog").close();
      status.textContent = result.count+" messages sent before an interruption. Confirm who received one before trying again.";
      return;
    }
    form.reset();
    get("amb-message-dialog").close();
    status.textContent = "Email sent.";
  },get("amb-message-status"));
};
