const $=id=>document.getElementById(id);
const money=n=>"$"+Number(n||0).toLocaleString("en-US");
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function rows(){return ClearTrace.all()}
function current(id){return rows().find(t=>t.id===id)||rows()[0]}
function showView(id){
 document.querySelectorAll(".view").forEach(v=>v.classList.add("hidden"));
 $(id).classList.remove("hidden");
 document.querySelectorAll("nav button[data-view]").forEach(b=>b.classList.toggle("active",b.dataset.view===id));
 $("heading").textContent={explain:"Explain This Decision",traces:"Meko Portal Trace View",lab:"Trace & Resume Lab",audit:"Audit Report"}[id];
 if(id==="audit")renderAudit();
 window.scrollTo({top:0,behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});
}
function fillSelects(){
 ["decisionSelect","traceSelect","replaySelect"].forEach(id=>{
  const el=$(id),previous=el.value;
  el.innerHTML=rows().map(t=>'<option value="'+esc(t.id)+'">'+esc(t.id)+' · '+esc(t.applicant)+'</option>').join("");
  if(rows().some(t=>t.id===previous))el.value=previous;
 });
}
function renderDecision(){
 const t=current($("decisionSelect").value);if(!t)return;
 $("decisionContent").innerHTML='<div class="decision"><small>DECISION TRACE · '+esc(t.id)+'</small><h2>'+esc(t.applicant)+'</h2><span class="status '+esc(t.status)+'">'+esc(t.status)+'</span><h2>'+money(t.amount)+'</h2><p>'+esc(t.reason)+'</p><div class="metric-grid"><div class="metric">Credit score<strong>'+esc(t.score)+'</strong></div><div class="metric">Debt-to-income<strong>'+esc(t.dti)+'%</strong></div><div class="metric">Human oversight<strong>'+(t.humanReview?"Required":"Not specified")+'</strong></div></div></div>';
}
function renderTrace(){
 const t=current($("traceSelect").value);if(!t)return;
 const agents=(t.agents||[]).length?t.agents.map(a=>'<div class="agent"><b>'+esc(a.name)+'</b><p>'+esc(a.latency)+' ms · '+esc(a.tokens)+' tokens</p></div>').join(""):'<p style="color:#8c7b68;font-size:12px">No agent-level execution records are included in this synthetic trace.</p>';
 const memory=(t.memory||[]).length?t.memory.map(m=>'<div class="agent">'+esc(m)+'</div>').join(""):'<p style="color:#8c7b68;font-size:12px">No memory operations recorded.</p>';
 const conversation=(t.conversation||[]).length?t.conversation.map(m=>'<div class="agent">'+esc(m)+'</div>').join(""):'<p style="color:#8c7b68;font-size:12px">No conversation events recorded.</p>';
 $("traceContent").innerHTML='<div class="panel"><small>TRACE ID · '+esc(t.id)+'</small><h3>'+esc(t.applicant)+' <span class="status '+esc(t.status)+'">'+esc(t.status)+'</span></h3><h3>Agent execution</h3>'+agents+'<h3>Memory & knowledge operations</h3>'+memory+'<h3>Conversation history</h3>'+conversation+'</div>';
}
function renderAudit(){
 const data=rows(),approved=data.filter(t=>t.status==="APPROVED").length,declined=data.filter(t=>t.status==="DECLINED").length;
 $("auditContent").innerHTML='<div class="metric-grid"><div class="metric">Total traces<strong>'+data.length+'</strong></div><div class="metric">Approved demos<strong>'+approved+'</strong></div><div class="metric">Declined demos<strong>'+declined+'</strong></div></div><div class="panel"><table><thead><tr><th>Trace</th><th>Applicant</th><th>Amount</th><th>Status</th></tr></thead><tbody>'+data.map(t=>'<tr><td>'+esc(t.id)+'</td><td>'+esc(t.applicant)+'</td><td>'+money(t.amount)+'</td><td><span class="status '+esc(t.status)+'">'+esc(t.status)+'</span></td></tr>').join("")+'</tbody></table></div>';
}
$("runForm").addEventListener("submit",e=>{
 e.preventDefault();const f=new FormData(e.target);
 const t=ClearTrace.run({applicant:f.get("applicant"),amount:f.get("amount"),score:f.get("score"),dti:f.get("dti"),failure:f.get("failure")});
 $("labResult").innerHTML='<div class="agent"><b>'+esc(t.id)+' · '+esc(t.status)+'</b><p>'+esc(t.reason)+'</p>'+(t.paused?'<button class="primary" onclick="resumeRun(\''+esc(t.id)+'\')">Resume from checkpoint</button>':"")+'</div>';
 fillSelects();renderAudit();
});
function resumeRun(id){
 const t=ClearTrace.resume(id);
 if(t)$("labResult").innerHTML='<div class="agent"><b>'+esc(t.status)+'</b><p>'+esc(t.reason)+'</p></div>';
 fillSelects();renderAudit();
}
function replayDecision(){
 const t=ClearTrace.replay($("replaySelect").value,$("replayAmount").value);
 $("replayResult").innerHTML=t?'<div class="agent"><b>'+esc(t.id)+' · '+esc(t.status)+'</b><p>New DTI: '+esc(t.dti)+'%</p><p>'+esc(t.reason)+'</p></div>':"Trace not found";
 fillSelects();renderAudit();
}
function exportJSON(){const blob=new Blob([JSON.stringify(rows(),null,2)],{type:"application/json"});download(blob,"cleartrace-audit.json")}
function exportReport(){const report="# ClearTrace Demo Audit\n\n"+rows().map(t=>'## '+t.id+'\nApplicant: '+t.applicant+'\nOutcome: '+t.status+'\nReason: '+t.reason+'\n').join("\n");download(new Blob([report],{type:"text/markdown"}),"cleartrace-audit.md")}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();URL.revokeObjectURL(url)}
fillSelects();renderDecision();renderTrace();showView("explain");
