"use strict";

const weeklyHeaders = ["Ambassador","Bank details","Payout status","Reference no.","Commission / referral fee",
  "Registrations","Learner","Learner ID","Registration time (Philippines)","Application status",
  "Ambassador fee","Verified registration amount (PHP)","Donation","Total amount received"];
const weeklyMoney = new Set([4,10,11,12,13]);

function prepareWeeklyReport(records,period,formatDate) {
  const ordered = [...records].sort((a,b)=>(a.ambassador || "").localeCompare(b.ambassador || "") || a.submittedAt-b.submittedAt);
  const rows = ordered.map(record=>[record.ambassador || "Unassigned",record.bank,record.payoutStatus,record.reference,
    record.commission,1,record.name,record.id,formatDate(record.submittedAt),record.status,
    record.ambassadorFee,record.registrationAmount,record.donation,record.amountPaid]);
  const total = weeklyHeaders.map((_,i)=>weeklyMoney.has(i) || i===5 ?
    rows.reduce((sum,row)=>sum+Math.round((row[i] || 0)*100),0)/100 : i===0 ? "TOTAL" : "");
  return {period,rows,total,ordered};
}

function renderWeeklyReport(output, report, money, recordAmount, button) {
  const caption = document.createElement("p");
  caption.textContent = "Pay period · " + report.period;
  output.append(caption);
  const summary = document.createElement("p");
  summary.textContent = "Total received: " + money.format(report.total[13]) +
    " · Referral fees: " + money.format(report.total[4]);
  output.append(summary);
  const groups = new Map();
  report.ordered.forEach((record,index) => {
    const key = record.ambassadorId || record.ambassador || "";
    if (!groups.has(key)) groups.set(key,[]);
    groups.get(key).push({record,values:report.rows[index]});
  });
  function row(section, values, header = false) {
    const tr = section.insertRow();
    values.forEach((value,i)=>{
      const cell = document.createElement(header ? "th" : "td");
      if (header) cell.scope = "col";
      cell.textContent = typeof value==="number" && weeklyMoney.has(i) ? money.format(value) : value ?? "";
      tr.append(cell);
    });
    return tr;
  }
  for (const entries of groups.values()) {
    const title = document.createElement("h3");
    title.textContent = (entries[0].record.ambassador || "Unassigned") + " · " + entries.length +
      (entries.length === 1 ? " registration" : " registrations");
    const wrap = document.createElement("div");
    wrap.className = "admin-table weekly-report";
    wrap.tabIndex = 0;
    wrap.setAttribute("role","region");
    wrap.setAttribute("aria-label",title.textContent);
    const table = document.createElement("table");
    row(table.createTHead(),[...weeklyHeaders,"Payment action"],true);
    const body = table.createTBody();
    for (const {record,values} of entries) {
      const action = row(body,values).insertCell();
      if (record.status==="Verified") action.append(button("Record amount",event=>recordAmount(record,event.currentTarget)));
    }
    wrap.append(table);
    output.append(title,wrap);
  }
}

function downloadWeeklyReport(report) {
  const xmlEscape = value => String(value ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,"")
    .replace(/[&<>"']/g,ch=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[ch]));
  const cell = (value, style, merge = 0) =>
    '<Cell ss:StyleID="'+style+'"'+(merge ? ' ss:MergeAcross="'+merge+'"' : '')+'><Data ss:Type="'+
    (typeof value==="number" ? "Number" : "String")+'">'+xmlEscape(value)+'</Data></Cell>';
  const style = (id,fill,bold = false,currency = false,color = "#142844") =>
    '<Style ss:ID="'+id+'"><Alignment ss:Vertical="Center" ss:WrapText="1"/><Font ss:Color="'+color+
    '" ss:Bold="'+Number(bold)+'"/><Interior ss:Color="'+fill+'" ss:Pattern="Solid"/>'+
    (currency ? '<NumberFormat ss:Format="₱#,##0.00"/>' : '')+'</Style>';
  const styles = [style("title","#9AF550",true),style("period","#FFF978",true),style("header","#F6D784",true),
    style("receipt","#ACC5E3",true),style("body","#E3E7F0"),style("money","#E3E7F0",false,true),
    style("total","#5C3388",true,false,"#FFFFFF"),style("totalMoney","#5C3388",true,true,"#FFFFFF")].join("");
  const wrap = cells=>"<Row>"+cells+"</Row>";
  const rows = report.rows.map(values=>wrap(values.map((value,i)=>cell(value,weeklyMoney.has(i) ? "money" : "body")).join(""))).join("");
  const width = [150,150,85,105,105,83,160,165,135,95,95,110,85,110];
  const xml = '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>'+
    '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">'+
    '<Styles>'+styles+'</Styles><Worksheet ss:Name="Weekly Report"><Table>'+
    width.map(value=>'<Column ss:Width="'+value+'"/>').join("")+
    wrap(cell("ELEVARE WEEKLY REPORT","title",12)+cell(report.total[13],"totalMoney"))+
    wrap(cell("PAY PERIOD · "+report.period,"period",13))+
    wrap(weeklyHeaders.map((label,i)=>cell(label,i>=10 ? "receipt" : "header")).join(""))+rows+
    wrap(report.total.map((value,i)=>cell(value,weeklyMoney.has(i) ? "totalMoney" : "total")).join(""))+
    '</Table></Worksheet></Workbook>';
  const url = URL.createObjectURL(new Blob([xml],{type:"application/xml;charset=utf-8"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = "Elevare-Weekly-Report.xml";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
