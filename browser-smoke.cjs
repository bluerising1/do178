const {chromium} = require("playwright");
const assert = require("node:assert/strict");
const {pathToFileURL} = require("node:url");
const fs = require("node:fs");

async function loadFiles(page, baseline) {
  await page.click("#open");
  for (const [key,value] of Object.entries({project:"Test <img>",baseline,build:"X2"}))
    await page.fill("[name="+key+"]",value);
  for (const key of ["requirements","tests","links"])
    await page.setInputFiles("[name="+key+"]","sample/"+key+".csv");
  await page.click("#run");
}

async function check() {
  const browser = await chromium.launch({channel:"chrome",headless:true});
  try {
    const page = await browser.newPage({offline:true});
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on("pageerror",e=>errors.push(String(e)));
    page.on("request",r=>{if(/^https?:/.test(r.url())) errors.push(r.url());});
    await page.goto(pathToFileURL("index.html").href);
    await page.waitForSelector("#body tr");
    const rows = page.locator("#body tr");
    assert.equal(await rows.count(),6);
    await page.selectOption("#filter","All");
    assert.equal(await rows.count(),8);
    await page.fill("#query","T1");
    assert.equal(await rows.count(),2);
    await page.click("th button[data-key=status]");
    await loadFiles(page,"B1");
    await page.waitForSelector("#dialog",{state:"hidden"});
    await page.fill("#query","R2");
    for (const key of ["json","html"]) {
      const [download] = await Promise.all([page.waitForEvent("download"),page.click("#"+key)]);
      const content = fs.readFileSync(await download.path(),"utf8");
      if (key==="json") assert.equal(JSON.parse(content).rows.length,8);
      else assert.ok(content.includes("&lt;img&gt;") && content.includes("T99"));
    }
    await page.setViewportSize({width:375,height:800});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),375);
    await loadFiles(page,"B2");
    await page.waitForSelector("#error:not(:empty)");
    assert.ok(await page.isHidden("#review"));
    assert.deepEqual(errors,[]);
    console.log("Chrome offline smoke passed");
  } finally { await browser.close(); }
}
check().catch(e=>{console.error(e);process.exitCode=1;});
