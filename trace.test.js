"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Trace = require("./trace");
const data = Object.fromEntries(Object.keys(Trace.schemas).map(k=>[k,fs.readFileSync("sample/"+k+".csv","utf8").replaceAll("\r","")]));
const context = {project:"Demo",baseline:"B1",build:"X2",revision:"B"};
const run = changes=>Trace.analyze({...data,...changes},context);
test("sample counts, including a shared test and mixed results",()=>{
  const result = run();
  assert.deepEqual(result.counts,{requirements:5,tests:5,validLinks:5,clear:1,affected:4,findings:6});
  assert.deepEqual(result.rows.map(r=>r.status),["Passed","Passed","Failed","Wrong build","Not run","Broken link","No linked test","Orphan test"]);
  assert.equal(result.rows[2].testLine,3);
  assert.equal(result.rows[2].linkLine,4);
});
test("duplicate pairs warn once without adding coverage",()=>{
  const r=run({links:data.links+"R1,T1,B1\n"});
  assert.equal(r.counts.validLinks,5);
  assert.equal(r.counts.findings,7);
  assert.equal(r.counts.clear,1);
});
test("header-only links and tests",()=>{
  assert.equal(run({links:"req_id,test_id,baseline",tests:"test_id,baseline,build,result"}).counts.affected,5);
});
test("BOM, quotes, commas, CRLF, Unicode and leading zeros",()=>{
  const r=run({requirements:'\uFEFFbaseline,req_id\r\nB1,"雪,""a"""\r\nB1,001\r\nB1,1',links:"req_id,test_id,baseline\n001,T1,B1"});
  assert.equal(r.counts.clear,1);
  assert.equal(r.counts.affected,2);
  assert.equal(r.rows[1].req_id,'雪,"a"');
});
test("blocked and stale failures retain original results",()=>{
  const r=run({tests:data.tests.replace("X2,FAIL","X2,BLOCKED").replace("X1,PASS","X1,FAIL")});
  assert.equal(r.rows[2].status,"Blocked");
  assert.equal(r.rows[3].status,"Wrong build");
  assert.equal(r.rows[3].result,"FAIL");
});
test("broken link coexists with a passing result",()=>{
  const r=run({links:data.links+"R1,T99,B1\n"});
  assert.equal(r.counts.clear,1);
  assert.equal(r.counts.findings,7);
});
test("HTML export escapes input",()=>{
  const html=Trace.html(run({requirements:data.requirements+"<script>,B1"}));
  assert.ok(!html.includes("<script>") && html.includes("&lt;script&gt;"));
});
for (const [label,changes] of Object.entries({
  duplicate:{requirements:data.requirements+"R1,B1"},
  duplicateTest:{tests:data.tests+"T1,B1,,"},
  whitespace:{requirements:data.requirements+" R6,B1"},
  blank:{requirements:data.requirements+",B1"},
  baseline:{links:data.links+"R6,T1,B2"},
  invalid:{tests:data.tests+"T6,B1,X2,OK"},
  partial:{tests:data.tests+"T6,B1,,PASS"},
  missing:{tests:data.tests+"T6,B1,X2,"},
  columns:{links:"req_id,test_id"},
  width:{links:data.links+"R1,T1"},
  empty:{requirements:"req_id,baseline"},
  quote:{links:data.links+'R1,"T1,B1'}
})) test("reject "+label,()=>assert.throws(()=>run(changes),/csv/));
test("scale fixture",()=>{
  const n=10000;
  const lines=(size,fn)=>Array.from({length:size},(_,i)=>fn(i)).join("\n");
  const r=run({requirements:"req_id,baseline\n"+lines(n,i=>i+",B1"),
    tests:"test_id,baseline,build,result\n"+lines(n,i=>i+",B1,X2,PASS"),
    links:"req_id,test_id,baseline\n"+lines(5*n,i=>i%n+","+((i+Math.floor(i/n))%n)+",B1")});
  assert.equal(r.counts.validLinks,50000);
  assert.equal(r.counts.findings,0);
});
