import { chromium } from "playwright";
import { createServer } from "node:http";
import fs from "node:fs";
import { unzipSync } from "fflate";
import assert from "node:assert/strict";
import path from "node:path";
const server = createServer((req, res) => {
  const f = path.resolve(
    process.env.DIST || "dist",
    "." + (req.url === "/" ? "/index.html" : req.url),
  );
  if (
    !f.startsWith(path.resolve(process.env.DIST || "dist") + "/") ||
    !fs.existsSync(f)
  ) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.setHeader(
    "Content-Type",
    {
      js: "application/javascript",
      html: "text/html",
      css: "text/css",
      glb: "model/gltf-binary",
    }[f.split(".").pop()] || "application/octet-stream",
  );
  fs.createReadStream(f).pipe(res);
}).listen(0, "127.0.0.1");
const dir = process.env.OUT || ".work/m02/phone";
fs.mkdirSync(dir, { recursive: true });
const b = await chromium.launch({
  executablePath: "/usr/bin/chromium",
  args: ["--enable-unsafe-swiftshader", "--enable-precise-memory-info"],
});
const page = await b.newPage({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
});
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(60000);
const $ = (s) => page.locator(s);
const tap = (s) => $(s).first().tap();
const text = (t) => page.getByText(t, { exact: true }).first().tap();
const menu = (i) => $("#menu button").nth(i).tap();
const wait = async () => {
  await page.waitForFunction(
    () =>
      document.querySelector("#busy")?.hidden &&
      /已開啟|已生成|失敗/.test(document.querySelector("#status").textContent),
  );
  assert.match(await $("#status").textContent(), /已開啟|已生成/);
  return JSON.parse(await $("pre").textContent());
};
const down = async (s, n) => {
  const e = page.waitForEvent("download");
  await tap(s);
  const f = await e;
  await f.saveAs(dir + "/" + n);
  return fs.readFileSync(dir + "/" + n);
};
const upload = async (n) => {
  if (n !== "backup.zip") await menu(4);
  await $("input[type=file]").setInputFiles(dir + "/" + n);
  assert.equal(
    await $("input[type=file]").evaluate((e) => e.files[0]?.name),
    n,
  );
  await text("匯入／還原");
  if (n.endsWith(".json"))
    await $("#panel[hidden]").waitFor({ state: "attached" });
  else await $("#content input[type=search]").waitFor();
};
const metrics = () =>
  page.evaluate(() => {
    const e = BABYLON.Engine.LastCreatedEngine,
      s = e.scenes[0],
      cam = s.activeCamera;
    const textures = e.getLoadedTexturesCache();
    return {
      alpha: cam.alpha,
      radius: cam.radius,
      sceneCount: e.scenes.length,
      textures: textures.length,
      texels: textures.reduce((sum, t) => sum + t.width * t.height, 0),
      heap: performance.memory.usedJSHeapSize,
    };
  });
const report = [];
const sample = async () => {
  const a = await metrics();
  assert.equal(a.sceneCount, 1);
  report.push(a);
  console.log(a);
  return a;
};
try {
  await page.goto(
    process.env.URL || "http://127.0.0.1:" + server.address().port,
  );
  await wait();
  await tap("#choose");
  await tap("nav button:nth-child(9)");
  let m = await wait();
  assert.equal(m.params.kind, 9);
  const first = await sample();
  const cdp = await page.context().newCDPSession(page);
  const box = await $("#gl").boundingBox();
  const touch = async (type, points) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map((x, id) => ({
        x,
        y: box.y + box.height / 2,
        id: id + 1,
      })),
    });
  for (const seq of [
    [[151], [180], [230], [250]],
    Array.from({ length: 14 }, (_, i) => [155 - i * 8, 235 + i * 8]),
  ]) {
    await touch("touchStart", seq[0]);
    for (const points of seq.slice(1)) {
      await touch("touchMove", points);
      await page.waitForTimeout(140);
    }
    await touch("touchEnd", []);
    await page.waitForTimeout(1500);
    await sample();
  }
  const after = await sample();
  assert(Math.abs(after.alpha - first.alpha) > 0.02);
  assert(Math.abs(first.radius - after.radius) > 0.01);
  console.log("PASS touch drag and pinch");
  await $("#tools").getByText("自轉", { exact: true }).tap();
  const frames = await page.evaluate(async () => {
    const e = BABYLON.Engine.LastCreatedEngine;
    const start = performance.now(),
      id = e.scenes[0].getFrameId();
    await new Promise((r) => setTimeout(r, 3500));
    return {
      frameCount: e.scenes[0].getFrameId() - id,
      ms: performance.now() - start,
    };
  });
  console.log("spin", frames);
  assert(frames.frameCount > 0);
  await $("#tools").getByText("自轉", { exact: true }).tap();
  await $("#seed").fill("231");
  await $("#f-bend").fill("77");
  await $("#f-style").selectOption("1");
  await $("#f-part").selectOption("1");
  await tap("#generate");
  m = await wait();
  assert.equal(m.params.forge.bend, 77);
  await sample();
  const origin = await down("#downloads a:nth-child(2)", "test.glb");
  await down("#downloads a:nth-child(1)", "test.zip");
  await down("#downloads a:nth-child(4)", "recipe.json");
  await down("#downloads a:nth-child(5)", "portable.zip");
  await page.reload();
  await wait();
  assert.equal(await $("#seed").inputValue(), "231");
  assert(
    (await down("#downloads a:nth-child(2)", "reopen.glb")).equals(origin),
  );
  console.log("PASS edited GLB after reload");
  await upload("recipe.json");
  assert.equal(await $("#f-style").inputValue(), "1");
  await tap("#generate");
  await wait();
  assert(
    (await down("#downloads a:nth-child(2)", "repeat.glb")).equals(origin),
  );
  console.log("PASS recipe round trip");
  await upload("portable.zip");
  await tap(".preview");
  await wait();
  await sample();
  await upload("test.zip");
  const before = await $(".card").count();
  await menu(4);
  await text("匯出完整備份");
  const data = await down("#editor a", "backup.zip");
  await text("關閉");
  await upload("backup.zip");
  const n = await $(".card").count();
  assert.equal(n, 2 * before);
  console.log("PASS backup", before, n, data.length);
  const pkg = unzipSync(data);
  assert(
    Object.entries(pkg).some(
      ([k, v]) => k.endsWith("/sword.glb") && origin.equals(Buffer.from(v)),
    ),
  );
  await tap(".preview");
  await wait();
  await sample();
  assert.deepEqual(errors, []);
  fs.writeFileSync(
    dir + "/metrics.json",
    JSON.stringify({ report, frames, before, n, size: data.length }, null, 2),
  );
} catch (e) {
  console.log(
    await page
      .locator("body")
      .innerText()
      .then((t) => t.slice(-410)),
  );
  await page.screenshot({ path: dir + "/failed.png" });
  throw e;
} finally {
  await b.close();
  server.close();
}
