// Run the production factory outside the viewer, validating every active primitive in tests/mesh.py.
import { build } from "esbuild";
import { chromium, webkit } from "playwright";
import { createServer } from "node:http";
import fs from "node:fs";
import assert from "node:assert/strict";
import { validateBytes } from "gltf-validator";
const output = process.env.OUT || ".work/m02/batch";
fs.mkdirSync(output, { recursive: true });
const result = await build({
  stdin: {
    contents: `
import {forge} from './src/forge'
import {defaults,ids} from './src/recipe'
window.run=async(i,change)=>{
 const p={kind:9,variant:i,seed:187,value:100,tone:39,...change,forge:{...defaults,...change.forge}}
 const files={}
 const model=await forge(p,new AbortController().signal,files,()=>{})
 const link=document.createElement("a")
 link.download=ids[i]+".glb"
 link.href=URL.createObjectURL(model.file)
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),1000)
 return model.name
}`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
});
const server = createServer((req, res) => {
  if (req.url === "/") {
    res.end("<body></body>");
    return;
  }
  if (!/^\/forge\/[a-z-]+\.(png|glb)$/.test(req.url)) {
    res.writeHead(404);
    res.end();
    return;
  }
  fs.createReadStream("public" + req.url).pipe(res);
}).listen(0, "127.0.0.1");
const browser = process.env.WK
  ? await webkit.launch()
  : await chromium.launch({ executablePath: "/usr/bin/chromium" });
try {
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:" + server.address().port);
  await page.addScriptTag({ content: result.outputFiles[0].text });
  const cases = process.env.HIGH
    ? { "-2048": { forge: { res: 2048, style: 1 } } }
    : {
        "": {},
        "-seed": { seed: 427 },
        "-edit": { value: 120, forge: { bend: 89, width: 108, depth: 90 } },
        "-standard": { forge: { fine: 0, part: 1, style: 2 } },
        "-repeat": {},
      };
  for (const i of (process.env.MODELS || "0,8,11,17").split(",").map(Number)) {
    let prev;
    for (const [k, v] of Object.entries(cases)) {
      const event = page.waitForEvent("download", { timeout: 80000 });
      const name = await page.evaluate(([i, v]) => window.run(i, v), [i, v]);
      const download = await event,
        path = output + "/" + name + k + ".glb";
      await download.saveAs(path);
      await download.delete();
      const bytes = fs.readFileSync(path);
      const { issues } = await validateBytes(new Uint8Array(bytes));
      if (issues.numErrors || issues.numWarnings)
        console.log(
          name,
          k,
          issues.messages.filter((m) => m.severity < 2).slice(0, 3),
        );
      assert.equal(issues.numErrors, 0);
      assert.equal(issues.numWarnings, 0);
      if (!k) prev = bytes;
      else if (k === "-repeat") assert.equal(bytes.equals(prev), true);
      else if (prev) assert.equal(bytes.equals(prev), false);
      console.log(name, k, bytes.length);
    }
  }
} finally {
  await browser.close();
  server.close();
}
