import { chromium, webkit } from "playwright";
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
import { validateBytes } from "gltf-validator";
import { createHash } from "node:crypto";
const wk = !!process.env.WK,
  dir = process.env.OUT || "m02/show",
  raw = dir + "/raw";
fs.mkdirSync(raw, { recursive: true });
const b = wk
  ? await webkit.launch()
  : await chromium.launch({
      executablePath: "/usr/bin/chromium",
      args: ["--enable-unsafe-swiftshader", "--enable-precise-memory-info"],
    });
const page = await b.newPage({
  viewport: wk ? { width: 390, height: 844 } : { width: 1240, height: 860 },
  hasTouch: true,
});
page.setDefaultTimeout(90000);
const $ = (s) => page.locator(s),
  tap = async (s) => $(s).first().tap(),
  btn = (t) =>
    page
      .locator("#tools,#controls")
      .getByText(t, { exact: true })
      .first()
      .tap();
const errors = [];
page.on("pageerror", (e) => {
  console.log("ERROR", e.message);
  errors.push(e.message);
});
page.on("console", (m) => {
  if (m.type() === "error") console.log(m.text().slice(0, 220));
});
const wait = async () => {
  await page.waitForFunction(
    () =>
      document.querySelector("#busy")?.hidden &&
      /已生成|已開啟|失敗|未存入/.test(
        document.querySelector("#status").textContent,
      ),
    null,
    { timeout: 100000 },
  );
  assert.match(await $("#status").textContent(), /已生成|已開啟/);
  return JSON.parse(await $("pre").textContent());
};
const download = async (s, file) => {
  const event = page.waitForEvent("download");
  await tap(s);
  const d = await event;
  await d.saveAs(file);
  return new Uint8Array(fs.readFileSync(file));
};
const view = async (name) => {
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(230);
  const data = await $("#gl").evaluate((c) => c.toDataURL("image/png"));
  assert(data.length > 2600, name + " empty canvas");
  fs.writeFileSync(
    dir + "/" + name + ".png",
    Buffer.from(data.split(",")[1], "base64"),
  );
};
const shot = async (name) =>
  page.screenshot({ path: dir + "/" + name + ".png" });
const rows = [];
const select = async (i) => {
  await $("#family").selectOption({
    index: [4, 7, 11, 15, 17, 18].findIndex((n) => i < n),
  });
  await $("#variant").selectOption({ index: i });
};
const generate = async () => {
  await tap("#generate");
  return wait();
};
const hash = (a) => createHash("sha256").update(a).digest("hex");
const parse = (bytes) =>
  JSON.parse(
    Buffer.from(
      bytes.slice(20, 20 + new DataView(bytes.buffer).getUint32(12, true)),
    ),
  );
async function save(m, label, reference) {
  const name = m.template;
  const bytes = await download(
    "#downloads a:nth-child(2)",
    raw + "/" + label + ".glb",
  );
  const { issues, info } = await validateBytes(bytes);
  const g = parse(bytes);
  const report = {
    name,
    ms: m.ms,
    loadMs: m.loadMs,
    triangles: m.triangles,
    dimensions: m.dimensions,
    materials: g.materials.length,
    textures: g.images.length,
    size: bytes.length,
    errors: issues.numErrors,
    warnings: issues.numWarnings,
    bones: m.bones,
    clips: m.clips,
    heap: await page.evaluate(() => performance.memory?.usedJSHeapSize),
  };
  console.log(label, JSON.stringify(report));
  if (issues.numErrors || issues.numWarnings)
    console.log(issues.messages.filter((m) => m.severity < 2).slice(0, 3));
  assert.equal(issues.numErrors, 0);
  assert(
    g.meshes.every((m) =>
      m.primitives.every(
        (p) =>
          p.attributes.TEXCOORD_0 !== undefined &&
          p.attributes.NORMAL !== undefined,
      ),
    ),
  );
  assert(
    g.materials.every(
      (m) =>
        m.normalTexture &&
        m.occlusionTexture &&
        m.pbrMetallicRoughness.metallicRoughnessTexture,
    ),
  );
  if (name === "sentinel") {
    assert.equal(g.skins[0].joints.length, 17);
    assert.equal(g.animations.length, 3);
  }
  if (reference) assert.notEqual(hash(bytes), hash(reference));
  rows.push(report);
  return bytes;
}
try {
  await page.goto(
    process.env.URL || "http://127.0.0.1:" + server.address().port,
  );
  await wait();
  if (wk) await tap("#choose");
  await tap("nav button:nth-child(9)");
  let m = await wait();
  for (const i of (process.env.MODELS || "0,8,11,17").split(",").map(Number)) {
    if (i !== 0) {
      await select(i);
      m = await generate();
    }
    assert.equal(m.params.variant, i);
    const n = m.template;
    if (i === 17) await btn("暫停");
    await page.evaluate(() => scrollTo(0, 0));
    await view(n);
    await page.waitForTimeout(230);
    await shot(n + "-ui");
    const ref = await save(m, n);
    if ([0, 8, 11, 17].includes(i) && !process.env.FAST) {
      await download("#downloads a:nth-child(5)", raw + "/" + n + "-gltf.zip");
      await download("#downloads a:first-child", raw + "/" + n + ".zip");
      await btn("正面");
      await view(n + "-front");
      await btn("材質");
      await view(n + "-grey");
      await btn("材質");
      await btn("線框");
      await view(n + "-wire");
      await btn("線框");
      await btn("放大");
      await btn("放大");
      await btn("放大");
      await view(n + "-near");
      await btn("側面");
      await view(n + "-side");
      await btn("背面");
      await view(n + "-back");
      if (i === 17) {
        await btn("正面");
        for (let k = 0; k < 3; k++) await btn("縮小");
        await btn("攻擊");
        await btn("播放");
        for (let j = 0; j < 5; j++) await view(n + "-attack" + j);
      }
      if (wk) {
        await page.setViewportSize({ width: 844, height: 390 });
        await page.evaluate(() => scrollTo(0, 0));
        await shot(n + "-land");
        await page.setViewportSize({ width: 390, height: 844 });
      }
    }
    if (process.env.VARY) {
      await $("#seed").fill("427");
      const v = await save(await generate(), n + "-seed", ref);
      await $("#f-width").fill("123");
      await $("#f-part").selectOption("1");
      await $("#f-style").selectOption("2");
      await $("#f-fine").selectOption("0");
      await save(await generate(), n + "-standard", v);
      await $("#seed").fill("187");
      await $("#f-width").fill("100");
      await $("#f-fine").selectOption("1");
      await $("#f-style").selectOption("0");
    }
    fs.writeFileSync(dir + "/results.json", JSON.stringify(rows, null, 2));
  }
  assert.deepEqual(errors, []);
} catch (e) {
  await shot("failure");
  throw e;
} finally {
  await b.close();
  server.close();
}
