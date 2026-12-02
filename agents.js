
(function(){
const KEY="cleartrace_runs";

function saved(){
 try{return JSON.parse(localStorage.getItem(KEY)||"[]")}
 catch(e){return []}
}
function store(rows){
 localStorage.setItem(KEY,JSON.stringify(rows));
}
function all(){
 return [...saved(),...(window.CLEARTRACE_TRACES||[])];
}
function finish(t){
 if(t.dti>50){
  t.status="DECLINED";
  t.reason="DTI exceeds the configured demo maximum.";
 }else if(t.dti>43||t.score<650){
  t.status="CONDITIONAL";
  t.reason="Additional evidence and human review required.";
 }else{
  t.status="APPROVED";
  t.reason="Synthetic inputs meet demo thresholds.";
 }
 t.humanReview=true;
 t.paused=false;
 t.conversation.push("Demo outcome: "+t.status);
}
function run(data){
 const t={
  id:"LN-DEMO-"+Date.now(),
  applicant:data.applicant,
  amount:+data.amount,
  score:+data.score,
  dti:+data.dti,
  status:"RUNNING",
  paused:!!data.failure,
  checkpoint:"cp_"+Date.now(),
  reason:"Workflow started",
  humanReview:true,
  agents:[
   {name:"Intake Agent",tokens:420,latency:120},
   {name:"Credit & Risk Agent",tokens:610,latency:160},
   {name:"Policy Agent",tokens:510,latency:140},
   {name:"Final Underwriter",tokens:350,latency:95}
  ],
  memory:["memory_recall","knowledge_search","memory_write"],
  conversation:["Synthetic application received"]
 };
 if(data.failure){
  t.status="PAUSED";
  t.reason="Simulated service failure. Checkpoint saved.";
 }else finish(t);
 const rows=saved();
 rows.unshift(t);
 store(rows);
 return t;
}
function resume(id){
 const rows=saved();
 const t=rows.find(x=>x.id===id);
 if(!t||!t.paused)return null;
 finish(t);
 t.conversation.push("Resumed from checkpoint "+t.checkpoint);
 store(rows);
 return t;
}
function replay(id,amount){
 const t=all().find(x=>x.id===id);
 if(!t)return null;
 const copy=JSON.parse(JSON.stringify(t));
 copy.id="RP-"+Date.now();
 copy.amount=+amount;
 copy.dti=+(t.dti*copy.amount/t.amount).toFixed(1);
 copy.status="RUNNING";
 copy.paused=false;
 copy.reason="Counterfactual replay";
 finish(copy);
 const rows=saved();
 rows.unshift(copy);
 store(rows);
 return copy;
}
window.ClearTrace={all,run,resume,replay};
})();
