"use strict";

const endpoint = "https://script.google.com/macros/s/AKfycbztrKqI5Xme2iRUF5L5Hfno3jHEWQvqFRlC3_WF7YgEL_7ieZyTmAWR5s0aTWw5cavs/exec";
const sessionKey = "elevare-learner-session";
const get = id=>document.getElementById(id);
const status = get("amb-status");
let token = sessionStorage.getItem(sessionKey);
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
  get("amb-current-bank").textContent = bank ? bank.bank+" account ending in "+bank.lastFour : "No bank account on record.";
}

async function load() {
  const data = await api("ambassadorPortalData",{token});
  get("amb-referral-empty").hidden = data.referrals.length>0;
  renderTable("amb-referrals",data.referrals.map(row=>[row.name,row.submittedAt || "—",row.status]));
  get("amb-recipients").replaceChildren(new Option("Elevare admin","admin"),
    ...data.referrals.filter(row=>row.canContact).map(row=>new Option(row.name,row.id)));
  get("amb-commission-empty").hidden = data.commissions.length>0;
  renderTable("amb-commissions",data.commissions.map(entry=>[entry.date || "Verification date unavailable",entry.description || "Commission",peso.format(entry.amount),entry.status]));
  get("amb-totals").replaceChildren(...[["week","This week"],["month","This month"],["year","This year"]].map(([period,label])=>
    tile(label,peso.format(data.totals[period].earned)+" earned · "+peso.format(data.totals[period].paid)+" paid")));
  get("amb-training").replaceChildren(...(data.trainings.length ? data.trainings.map(course=>
    tile(course.title,scheduleDate.format(Date.parse(course.schedule+"+08:00"))+" Philippine time")) : [text("p","No upcoming training schedule.")]));
  get("amb-perks").replaceChildren(...(data.perks.length ? data.perks.map(perk=>{
    const card = tile(perk.title,perk.description);
    if (/^https:\/\/[^\s]+$/i.test(perk.link)) {
      const link = text("a","View perk details");
      link.href = perk.link;
      card.append(link);
    }
    return card;
  }) : [text("p","No perks published yet.")]));
  renderBank(data.bank);
  get("amb-account").textContent = data.name+" · "+data.id;
  get("amb-login").hidden = true;
  get("amb-dashboard").hidden = false;
}

async function run(button,operation) {
  if (button) button.disabled = true;
  status.textContent = "Please wait…";
  try { status.textContent = await operation() || ""; }
  catch (error) { status.textContent = error.message; }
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

for (const [id,action,message] of [
  ["amb-bank-form","ambassadorUpdateBank","Bank details updated."],
  ["amb-message-form","ambassadorSendMessage","Email sent."]
]) {
  get(id).onsubmit = event=>{
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.target));
    run(event.submitter,async()=>{
      const result = await api(action,{...fields,token});
      if (result.bank) renderBank(result.bank);
      event.target.reset();
      return message;
    });
  };
}
