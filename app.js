
const $=id=>document.getElementById(id);
const money=n=>"$"+Number(n||0).toLocaleString("en-US");
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

function rows(){return ClearTrace.all()}
function current(id){
 return rows().find(t=>t.id===id)||rows()[0];
}
function showView(id){
 document.querySelectorAll(".view").forEach(v=>v.classList.add("hidden"));
 $(id).classList.remove("hidden");
 $("heading").textContent={
 explain:"Explain This Decision",
 traces:"Meko Portal Trace View",
 lab:"Trace & Resume Lab",
 audit:"Audit Report"
 }[id];
 if(id==="audit")renderAudit();
}
function fillSelects(){
 ["decisionSelect","traceSelect","replaySelect"].forEach(id=>{
  $(id).innerHTML=rows().map(t=>`<option value="${esc(t.id)}">${esc(t.id)} · ${esc(t.applicant)}</option>`).join("");
 });
}
function renderDecision(){
 const t=current($("decisionSelect").value);
 $("decisionContent").innerHTML=`
 <div class="decision">
 <small>${esc(t.id)}</small>
 <h2>${esc(t.applicant)}</h2>
 <h3 class="status ${esc(t.status)}">${esc(t.status)}</h3>
 <h2>${money(t.amount)}</h2>
 <p>${esc(t.reason)}</p>
 <div class="metric-grid">
 <div class="metric">Credit score<strong>${esc(t.score)}</strong></div>
 <div class="metric">DTI<strong>${esc(t.dti)}%</strong></div>
 <div class="metric">Human review<strong>Required</strong></div>
 </div>
 </div>`;
}
function renderTrace(){
 const t=current($("traceSelect").value);
 $("traceContent").innerHTML=`
 <div class="panel">
 <h3>${esc(t.id)} · ${esc(t.applicant)}</h3>
 ${t.agents.map(a=>`<div class="agent">
 <b>${esc(a.name)}</b>
 <p>${a.latency} ms · ${a.tokens} tokens</p>
 </div>`).join("")}
 <h3>Memory & Knowledge Operations</h3>
 ${t.memory.map(m=>`<div class="agent">${esc(m)}</div>`).join("")}
 <h3>Conversation History</h3>
 ${t.conversation.map(m=>`<div class="agent">${esc(m)}</div>`).join("")}
 </div>`;
}
function renderAudit(){
 const data=rows();
 const approved=data.filter(t=>t.status==="APPROVED").length;
 const declined=data.filter(t=>t.status==="DECLINED").length;
 $("auditContent").innerHTML=`
 <div class="metric-grid">
 <div class="metric">Total traces<strong>${data.length}</strong></div>
 <div class="metric">Approved demos<strong>${approved}</strong></div>
 <div class="metric">Declined demos<strong>${declined}</strong></div>
 </div>
 <div class="panel">
 <table><tr><th>Trace</th><th>Applicant</th><th>Amount</th><th>Status</th></tr>
 ${data.map(t=>`<tr><td>${esc(t.id)}</td><td>${esc(t.applicant)}</td><td>${money(t.amount)}</td><td>${esc(t.status)}</td></tr>`).join("")}
 </table></div>`;
}
$("runForm").addEventListener("submit",e=>{
 e.preventDefault();
 const f=new FormData(e.target);
 const t=ClearTrace.run({
 applicant:f.get("applicant"),amount:f.get("amount"),
 score:f.get("score"),dti:f.get("dti"),failure:f.get("failure")
 });
 $("labResult").innerHTML=`<div class="agent">
 <b>${esc(t.id)} · ${esc(t.status)}</b><p>${esc(t.reason)}</p>
 ${t.paused?`<button class="primary" onclick="resumeRun('${esc(t.id)}')">Resume from checkpoint</button>`:""}
 </div>`;
 fillSelects();renderAudit();
});
function resumeRun(id){
 const t=ClearTrace.resume(id);
 if(t)$("labResult").innerHTML=`<div class="agent"><b>${esc(t.status)}</b><p>${esc(t.reason)}</p></div>`;
 fillSelects();
}
function replayDecision(){
 const t=ClearTrace.replay($("replaySelect").value,$("replayAmount").value);
 $("replayResult").innerHTML=t?`<div class="agent"><b>${esc(t.id)} · ${esc(t.status)}</b><p>New DTI: ${esc(t.dti)}%</p><p>${esc(t.reason)}</p></div>`:"Trace not found";
 fillSelects();
}
function exportJSON(){
 const blob=new Blob([JSON.stringify(rows(),null,2)],{type:"application/json"});
 download(blob,"cleartrace-audit.json");
}
function exportReport(){
 const report="# ClearTrace Demo Audit\n\n"+rows().map(t=>`## ${t.id}\nApplicant: ${t.applicant}\nOutcome: ${t.status}\nReason: ${t.reason}\n`).join("\n");
 download(new Blob([report],{type:"text/markdown"}),"cleartrace-audit.md");
}
function download(blob,name){
 const url=URL.createObjectURL(blob);
 const a=document.createElement("a");
 a.href=url;a.download=name;a.click();
 URL.revokeObjectURL(url);
}
fillSelects();
renderDecision();
renderTrace();
showView("explain");
