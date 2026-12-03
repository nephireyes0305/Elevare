"use strict";

(() => {
  const get = id => document.getElementById(id);
  const dialog = get("ambassador-dialog"), chooser = get("growth-learner"), status = get("growth-status");
  const invite = get("growth-invite");
  const actions = [...dialog.querySelectorAll("[data-growth-decision]")];
  const token = () => sessionStorage.getItem("elevare-review-session");
  let learners = [];

  function render() {
    const entry = learners.find(item=>item.id===chooser.value);
    const pending = entry?.status === "Pending Review";
    const retry = entry?.status === "Approved" && !entry.emailSent;
    invite.hidden = !entry || !["","Invited"].includes(entry.status);
    invite.textContent = entry?.status === "Invited" ? "Resend Registration Invitation" : "Send Registration Invitation";
    get("growth-details").hidden = !entry?.details;
    get("growth-summary").textContent = entry?.details ?
      entry.status+" · "+entry.details.mode+" payment · Reference "+entry.details.reference+
      " · BPI "+entry.details.bank+" · Training certificates: "+entry.details.courses.join(", ") :
      entry?.status || "Select a verified learner.";
    get("growth-amount").value = entry?.details?.amount ?? "";
    get("growth-certs-checked").checked = false;
    get("growth-comment").value = entry?.comment || "";
    for (const button of actions) {
      button.hidden = !pending && !(retry && button.dataset.growthDecision === "Approved");
      if (button.dataset.growthDecision === "Approved") button.textContent = retry ? "Retry Approval Email" : "Register";
    }
    const documents = get("growth-documents");
    documents.replaceChildren();
    if (entry?.details) ["Payment receipt","Certificate 1","Certificate 2"].forEach((label,documentIndex)=>{
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Download "+label;
      button.onclick = ()=>busy(button,status,async()=>{
        const result = await api("adminGrowthDocument",{token:token(),learnerId:entry.id,documentIndex});
        const doc = result.document;
        const url = URL.createObjectURL(new Blob([Uint8Array.from(atob(doc.data),char=>char.charCodeAt(0))],{type:doc.type}));
        const link = document.createElement("a");
        link.href = url;
        link.download = label+"."+({"image/png":"png","image/jpeg":"jpg","application/pdf":"pdf"}[doc.type] || "bin");
        link.click();
        setTimeout(()=>URL.revokeObjectURL(url),1000);
        status.textContent = label+" downloaded.";
      });
      documents.append(button);
    });
    if (!entry?.details) status.textContent = entry?.status || "Select a verified learner.";
  }

  async function load() {
    const id = chooser.value;
    const {learners:items} = await api("adminGrowthList",{token:token()});
    learners = items.sort((a,b)=>a.name.localeCompare(b.name));
    chooser.replaceChildren(new Option("Choose a learner",""),...learners.map(item=>new Option(
      item.name+" — "+item.id+(item.status ? " ("+item.status+")" : ""),item.id)));
    chooser.value = learners.some(item=>item.id===id) ? id : "";
    render();
  }

  get("ambassador-placeholder").addEventListener("click",async()=>{
    status.textContent = "Loading learners…";
    try { await load(); } catch (error) { status.textContent = error.message; }
  });
  chooser.onchange = ()=>{status.textContent = ""; render();};
  invite.onclick = ()=>busy(invite,status,async()=>{
    await api("adminGrowthInvite",{token:token(),learnerId:chooser.value});
    await load(); status.textContent = "Registration invitation emailed.";
  });
  for (const button of actions) button.onclick = ()=>busy(button,status,async()=>{
    const result = await api("adminGrowthDecision",{
      token:token(),learnerId:chooser.value,decision:button.dataset.growthDecision,
      amount:get("growth-amount").value,certificatesChecked:get("growth-certs-checked").checked,
      comment:get("growth-comment").value
    });
    await load();
    get("reload-dashboard").click();
    status.textContent = result.emailSent ? "Decision saved and email sent." : "Decision saved. Email could not be sent.";
  });
})();
