"use strict";
const Trace = (() => {
  const schemas = {
    requirements: ["req_id","baseline"],
    tests: ["test_id","baseline","build","result"],
    links: ["req_id","test_id","baseline"]
  };
  function parse(text, file, baseline) {
    const columns = schemas[file];
    let header, row = [], value = "", quoted = false, closed = false, line = 1, start = 1;
    const records = [];
    const error = msg => { throw Error(file + ".csv line " + start + ": " + msg); };
    function endRow() {
      row.push(value);
      if (!header) {
        if (row.length !== columns.length || !columns.every(c => row.includes(c)))
          error("expected columns " + columns.join(", "));
        header = row;
      } else {
        if (row.length !== header.length) error("expected " + header.length + " fields");
        const item = {line:start};
        header.forEach((key,i) => {
          const v = row[i];
          if ((!v && !["build","result"].includes(key)) || v !== v.trim() || /[\x00-\x1f\x7f]/.test(v))
            error("invalid " + key);
          item[key] = v;
        });
        if (item.baseline !== baseline) error("baseline must match " + baseline);
        if (file === "tests" && (item.build ? !["PASS","FAIL","BLOCKED"].includes(item.result) : item.result))
          error("provide both build and result (PASS, FAIL, BLOCKED), or leave both empty");
        records.push(item);
      }
      row = []; value = ""; closed = false;
    }
    text = text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n");
    for (let i=0; i<text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"') {
          if (text[i+1] === '"') { value += '"'; i++; }
          else { quoted = false; closed = true; }
        } else value += c;
      } else if (c === "\n") {
        endRow(); start = ++line;
      } else if (c === ",") {
        row.push(value); value = ""; closed = false;
      } else if (closed) error("unexpected character after closing quote");
      else if (c === '"') {
        if (value) error("unexpected quote");
        quoted = true;
      } else value += c;
    }
    if (quoted) error("unterminated quote");
    if (value || row.length || closed) endRow();
    if (!header) error("missing header");
    return records;
  }

  function analyze(input, context) {
    for (const key of ["project","baseline","build","revision"])
      if (!context[key]?.trim()) throw Error("Missing " + key);
    if (!["B","C"].includes(context.revision)) throw Error("Choose revision B or C");
    const read = name => parse(input[name], name, context.baseline);
    function index(name,key) {
      const map = new Map();
      for (const item of read(name)) {
        if (map.has(item[key])) throw Error(name+".csv line "+item.line+": duplicate "+key);
        map.set(item[key],item);
      }
      return map;
    }
    const reqs = index("requirements","req_id"), tests = index("tests","test_id");
    if (!reqs.size) throw Error("requirements.csv: include at least one requirement");
    const seen = new Set(), linked = new Set(), used = new Set(), affected = new Set();
    const rows = [];
    let valid = 0;
    function add(status,req_id,test_id,link) {
      const test = tests.get(test_id);
      rows.push({status,req_id,test_id,build:test?.build || "",result:test?.result || "",
        requirementLine:reqs.get(req_id)?.line, testLine:test?.line, linkLine:link?.line});
      if (reqs.has(req_id) && !["Passed","Duplicate link","Broken link"].includes(status))
        affected.add(req_id);
    }
    for (const link of read("links")) {
      const {req_id:r,test_id:t} = link, pair = JSON.stringify([r,t]);
      if (seen.has(pair)) { add("Duplicate link",r,t,link); continue; }
      seen.add(pair);
      const test = tests.get(t);
      if (!reqs.has(r) || !test) { add("Broken link",r,t,link); continue; }
      linked.add(r); used.add(t); valid++;
      add(!test.build ? "Not run" : test.build !== context.build ? "Wrong build" :
        {PASS:"Passed",FAIL:"Failed",BLOCKED:"Blocked"}[test.result],r,t,link);
    }
    for (const r of reqs.keys()) if (!linked.has(r)) add("No linked test",r,"");
    for (const t of tests.keys()) if (!used.has(t)) add("Orphan test","",t);
    return {version:"0.1.0",rules:"1",context,counts:{requirements:reqs.size,tests:tests.size,
      validLinks:valid,affected:affected.size,clear:reqs.size-affected.size,
      findings:rows.filter(r=>r.status!=="Passed").length},rows};
  }
  const escape = s => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const notice = "Advisory review only. Check source completeness and test adequacy independently. No compliance determination.";
  function html(report) {
    const {rows,...meta} = report;
    const keys = ["status","req_id","test_id","build","result","requirementLine","testLine","linkLine"];
    return '<!doctype html><meta charset="utf-8"><title>Trace review</title><style>body{font:16px system-ui;margin:4%}td,th{padding:8px;border:1px solid #bbb}table{border-collapse:collapse}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style><h1>Trace review</h1><p>'+notice+'</p><pre>'+
      escape(JSON.stringify(meta,null,2))+'</pre><table><tr>'+keys.map(k=>'<th>'+k+'</th>').join("")+'</tr>'+
      rows.map(r=>'<tr>'+keys.map(k=>'<td>'+escape(r[k])+'</td>').join("")+'</tr>').join("")+'</table>';
  }
  return {analyze,html,escape,notice,schemas};
})();
if (typeof module !== "undefined") module.exports = Trace;
