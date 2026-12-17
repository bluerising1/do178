"use strict";
const $ = id => document.getElementById(id);
const esc = Trace.escape;
const names = Object.keys(Trace.schemas);
const sample = {
  requirements:"req_id,baseline\nR1,B1\nR2,B1\nR3,B1\nR4,B1\nR5,B1\n",
  tests:"test_id,baseline,build,result\nT1,B1,X2,PASS\nT2,B1,X2,FAIL\nT3,B1,X1,PASS\nT4,B1,,\nT5,B1,X2,PASS\n",
  links:"req_id,test_id,baseline\nR1,T1,B1\nR2,T1,B1\nR2,T2,B1\nR3,T3,B1\nR4,T4,B1\nR5,T99,B1\n"
};
const fields = {status:"Status",req_id:"Requirement",test_id:"Test",build:"Build",result:"Result",source:"CSV lines · R / T / L"};
let report, page, sort, direction;
const limit = 25;
function draw() {
  if (!report) return;
  const filter = $("filter").value, q = $("query").value.trim().toLowerCase();
  const rows = report.rows.filter(r =>
    (filter === "All" || (filter === "Findings" ? r.status !== "Passed" : r.status === filter)) &&
    [r.req_id,r.test_id].some(v=>v.toLowerCase().includes(q)));
  if (sort) rows.sort((a,b)=> direction * a[sort].localeCompare(b[sort],"en",{numeric:true}));
  const pages = Math.max(1,Math.ceil(rows.length/limit));
  $("total").textContent = rows.length+" rows";
  $("page").textContent = (page+1)+" / "+pages;
  $("prev").disabled = !page;
  $("next").disabled = page+1 >= pages;
  $("columns").innerHTML = Object.entries(fields).map(([key,title]) =>
    key === "source" ? '<th title="Requirements / Tests / Links">'+title+'</th>' :
    '<th><button data-key="'+key+'">'+title+(sort===key ? direction===1?" ↑":" ↓":" ↕")+'</button></th>').join("");
  $("body").innerHTML = rows.slice(page*limit,(page+1)*limit).map(r=>{
    const color = r.status==="Passed"?"green":["Broken link","Failed","No linked test"].includes(r.status)?"red":"amber";
    return '<tr><td><span class="badge '+color+'">'+r.status+'</span></td>'+
      [r.req_id,r.test_id,r.build,r.result].map(v=>'<td>'+esc(v||"—")+'</td>').join("")+
      '<td>'+[r.requirementLine,r.testLine,r.linkLine].map(v=>v||"—").join(" / ")+'</td></tr>';
  }).join("") || '<tr><td colspan="6">'+(!report.counts.findings && filter==="Findings" && !q ?
    "No findings under these checks":"No matching rows")+'</td></tr>';
}
async function review(files,context,demo=false) {
  report = null;
  $("review").hidden = true;
  $("message").textContent = "";
  const input = {}, sources = [];
  for (const key of names) {
    const bytes = demo ? new TextEncoder().encode(files[key]) : await files[key].arrayBuffer();
    try { input[key] = new TextDecoder("utf-8",{fatal:true}).decode(bytes); }
    catch { throw Error(key+".csv: expected UTF-8"); }
    const digest = await crypto.subtle.digest("SHA-256",bytes);
    sources.push({role:key,file:demo?key+".csv":files[key].name,
      sha256:Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("")});
  }
  report = {...Trace.analyze(input,context),sources,demo,notice:Trace.notice};
  const c = report.counts;
  $("context").innerHTML = (demo?'<span class="badge blue">Sample data</span>':"")+
    '<strong>'+esc(context.project)+'</strong> · DO-178'+context.revision+' · Baseline '+esc(context.baseline)+' · Target '+esc(context.build);
  $("metrics").innerHTML = [["Requirements",c.requirements],["Valid links",c.validLinks],["All linked tests pass",c.clear],["Affected requirements",c.affected]]
    .map(([k,v])=>'<div class="card">'+k+'<b>'+v+'</b></div>').join("");
  $("filter").innerHTML = ["Findings","All",...new Set(report.rows.map(r=>r.status))].map(v=>
    '<option value="'+v+'">'+(v==="Findings"?"Findings ("+c.findings+")":v==="All"?"All rows":v)+'</option>').join("");
  $("query").value = "";
  page=0; sort=""; direction=1;
  draw();
  $("review").hidden = false;
}
function download(format) {
  if (!report) return;
  const html = format==="html";
  const file = new Blob([html?Trace.html(report):JSON.stringify(report,null,2)],{type:html?"text/html":"application/json"});
  const a = document.createElement("a");
  a.href = URL.createObjectURL(file);
  a.download = "trace-review."+format;
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
$("files").innerHTML = names.map(key=>'<label>'+key+' <small>'+Trace.schemas[key].join(", ")+'</small><input required type="file" accept=".csv" name="'+key+'"></label>').join("");
$("form").onsubmit = async event=>{
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.target));
  const files = {};
  for (const key of names) { files[key]=data[key]; delete data[key]; }
  $("run").disabled = $("cancel").disabled = true;
  try {
    await review(files,data);
    $("dialog").close();
    event.target.reset();
  } catch(e) {
    $("error").textContent=e.message;
    $("message").textContent="Import failed. Review cleared.";
  } finally { $("run").disabled = $("cancel").disabled = false; }
};
$("dialog").oncancel = e=>{ if ($("run").disabled) e.preventDefault(); };
$("open").onclick=()=>{ $("error").textContent=""; $("dialog").showModal(); };
$("cancel").onclick=()=>$("dialog").close();
$("prev").onclick=()=>{ page--;draw(); };
$("next").onclick=()=>{ page++;draw(); };
$("filter").onchange=$("query").oninput=()=>{ page=0;draw(); };
$("columns").onclick=e=>{
  const key=e.target.dataset.key;
  if (!key) return;
  direction=sort===key?-direction:1; sort=key; page=0; draw();
  $("columns").querySelector('[data-key="'+key+'"]').focus();
};
for (const format of ["html","json"]) $(format).onclick=()=>download(format);
$("demo").onclick=async()=>{
  $("demo").disabled=$("open").disabled=true;
  try { await review(sample,{project:"Air data display",baseline:"B1",build:"X2",revision:"C"},true); }
  catch(e) { $("message").textContent=e.message; }
  finally { $("demo").disabled=$("open").disabled=false; }
};
$("demo").click();
