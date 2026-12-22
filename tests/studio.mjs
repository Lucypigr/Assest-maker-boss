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
import { zipSync, strToU8 } from "fflate";
import { createHash } from "node:crypto";
const wk = !process.env.CHROME;
const browser = wk
  ? await webkit.launch()
  : await chromium.launch({
      executablePath: "/usr/bin/chromium",
      args: ["--enable-unsafe-swiftshader", "--enable-precise-memory-info"],
    });
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  hasTouch: true,
});
let page = await context.newPage();
const folder = process.env.RESULT_DIR || "m01/" + (wk ? "workflows" : "chromium");
fs.mkdirSync(folder, { recursive: true });
fs.mkdirSync(".work/imports", { recursive: true });
const checks = [],
  errors = [];
page.on("pageerror", (e) => {
  console.log("ERROR", e);
  errors.push(e.message);
});
page.setDefaultTimeout(30000);
const log = (name, values = {}) => {
  checks.push({ name, ...values });
  console.log("PASS", name, values);
};
const $ = (s) => page.locator(s),
  txt = (t) => page.getByText(t, { exact: true }).first(),
  tap = async (t) => txt(t).tap();
const shot = (n) => page.screenshot({ path: folder + "/" + n + ".png" });
const url = "http://127.0.0.1:" + server.address().port;
const menu = async (i) => {
  await $("#menu button").nth(i).tap();
  if (i) await $("#panel:not([hidden])").waitFor();
  else await $("#panel[hidden]").waitFor({ state: "attached" });
};
const db = async (table) =>
  page.evaluate(
    async (name) =>
      new Promise((yes, no) => {
        const q = indexedDB.open("assetforge.studio");
        q.onsuccess = () => {
          const r = q.result.transaction(name).objectStore(name).getAll();
          r.onsuccess = () => {
            q.result.close();
            yes(r.result);
          };
          r.onerror = () => no(r.error);
        };
      }),
    table,
  );
const wait = async (pattern = "已生成|已開啟") => {
  await page.waitForFunction(
    (pattern) =>
      document.querySelector("#busy").hidden &&
      new RegExp(pattern).test(document.querySelector("#status").textContent),
    pattern,
    { timeout: 90000 },
  );
  return $("#status").textContent();
};
const download = async (locator, file) => {
  const req = page.waitForEvent("download", { timeout: 60000 });
  await locator.tap({ timeout: 60000 });
  const d = await req;
  const dest = ".work/imports/" + file;
  await d.saveAs(dest);
  assert(fs.statSync(dest).size);
  return dest;
};
const back = async (name) => {
  await menu(4);
  await tap("匯出完整備份");
  const file = await download($("#editor a").first(), name + ".zip");
  await tap("關閉");
  return file;
};
const upload = async (files, expected = true) => {
  await menu(4);
  await $("input[type=file]").setInputFiles(files);
  await tap("匯入／還原");
  if (expected) await $("#content input[type=search]").waitFor();
  else {
    await $("#note:not([hidden])").waitFor();
    assert.match(
      await $("#note").textContent(),
      expected === false ? /./ : expected,
    );
    assert(await $("input[type=file]").isVisible());
  }
};
const choose = async (k) => {
  await menu(0);
  if (!(await $("nav").isVisible())) await $("#choose").tap();
  await $("nav button")
    .nth(k - 1)
    .tap();
};
const raw = (name, buffer) => ({
  name,
  mimeType: "application/octet-stream",
  buffer: Buffer.from(buffer),
});
const filesOf = (path) => unzipSync(fs.readFileSync(path));
const digest = (buf) => createHash("sha256").update(buf).digest("hex");
function compare(a, b) {
  const hashes = (archive) =>
    Object.entries(filesOf(archive))
      .filter(([k]) => !k.endsWith("asset.json") && k !== "manifest.json")
      .map(([k, v]) => k.split("/").at(-1) + " " + digest(v))
      .sort();
  const before = hashes(a),
    after = hashes(b);
  assert.deepEqual(after, before);
  return before.length;
}
try {
  await page.addInitScript(() => {
    if (location.protocol === "http:" && !localStorage.getItem("last")) {
      localStorage.setItem("last", "8");
      localStorage.setItem(
        "forge8",
        JSON.stringify({ kind: 8, seed: 260, tone: 39, variant: 0, value: 93 }),
      );
    }
  });
  await page.goto(url);
  await wait();
  assert.equal(await $("#seed").inputValue(), "260");
  assert.equal((await db("items"))[0].meta.params.value, 93);
  log("M00 preference migration");
  await shot("initial");
  if (process.env.SECURITY) {
    const bad = async (file, msg) => {
      const count = (await db("items")).length;
      await page.evaluate(
        () => (document.querySelector("#note").hidden = true),
      );
      await upload(file, false);
      assert.equal((await db("items")).length, count);
      const actual = await $("#note").textContent();
      log(msg, { actual });
    };
    const zip = (o) => raw("case.zip", zipSync(o));
    const png = filesOf("evidence/R08.zip")["potion128.png"];
    const bytes = Uint8Array.from([1, 2, 3]);
    await bad(raw("bad.zip", bytes), "truncated archive");
    await bad(zip({ "../file.png": png }), "traversal");
    await bad(zip({ "test.png": png, "TEST.png": png }), "duplicate paths");
    await bad(zip({ "a.js": bytes }), "executable");
    await bad(
      zip({ "big.png": new Uint8Array(33 * 1024 * 1024) }),
      "expanded size",
    );
    const corrupt = zipSync({ "x.png": png }, { level: 0 });
    corrupt[150] ^= 1;
    await bad(raw("broken.zip", corrupt), "bad CRC");
    await bad(raw("wrong.png", bytes), "wrong magic");
    await bad(raw("x.json", strToU8("{}")), "unknown json");
    await bad(
      raw(
        "x.gltf",
        strToU8(
          JSON.stringify({
            asset: { version: "2.0" },
            nodes: [],
            meshes: [{}],
            buffers: [{ uri: "missing.bin", byteLength: 9 }],
          }),
        ),
      ),
      "missing external files",
    );
    await bad(
      raw(
        "remote.gltf",
        strToU8(
          JSON.stringify({
            asset: { version: "2.0" },
            nodes: [],
            meshes: [{}],
            buffers: [{ uri: "https://example.org/x.bin", byteLength: 9 }],
          }),
        ),
      ),
      "remote URI denied",
    );
    const glb = fs.readFileSync("public/vow.glb"),
      n = glb.readUInt32LE(12),
      g = JSON.parse(glb.subarray(20, 20 + n));
    g.buffers[0].uri = "vow.bin";
    await upload([
      raw("vow.gltf", strToU8(JSON.stringify(g))),
      raw("vow.bin", glb.subarray(n + 28, n + 28 + g.buffers[0].byteLength)),
    ]);
    await $(".preview").first().tap();
    await wait("已開啟");
    assert.match(await $("#stats").textContent(), /7,272/);
    log("complete local glTF");
    await upload("public/vow.blend");
    await upload("public/chapel.glb");
    for (const format of ["jpeg", "webp"]) {
      const data = await page.evaluate((type) => {
        const c = document.createElement("canvas");
        return c.toDataURL("image/" + type).split(",")[1];
      }, format);
      await upload(raw("image." + format, Buffer.from(data, "base64")));
    }
    await upload([
      raw("sheet.png", png),
      raw(
        "sheet.json",
        strToU8(
          JSON.stringify({
            format: "assetforge-sprite-1",
            columns: 4,
            rows: 2,
            frameMs: 100,
          }),
        ),
      ),
    ]);
    await $(".preview").first().tap();
    await wait("已開啟");
    await tap("逐格");
    assert.equal(await $("#flat").evaluate((c) => c.width), 32);
    log("blend, GLB, JPEG, WebP, sprite");
    await menu(4);
    await $("input[type=file]").setInputFiles(
      raw(
        "spec.json",
        strToU8(
          JSON.stringify({
            format: "assetforge-spec-1",
            params: { kind: 7, seed: 332, value: 32, variant: 1, tone: 30 },
          }),
        ),
      ),
    );
    await tap("匯入／還原");
    await $("#panel[hidden]").waitFor({ state: "attached" });
    assert.equal(await $("#seed").inputValue(), "332");
    log("spec import");
    await choose(4);
    await $("#busy:not([hidden])").waitFor();
    await $("#generate").tap();
    await $("#generate").tap();
    await menu(2);
    await txt("取消任務").waitFor();
    await $("#content .box").first().getByText("取消任務").tap();
    await page.waitForFunction(() =>
      document.querySelector("#content").textContent.includes("CANCELLED"),
    );
    await page.reload();
    await wait();
    const jobs = await db("jobs");
    assert(jobs.some((j) => j.state === "CANCELLED"));
    assert(jobs.filter((j) => j.state === "INTERRUPTED").length >= 2);
    log("queued cancellation and reload interruption");
    await menu(2);
    await shot("interrupted");
    // Simulate the visibility events independently of OS-level suspension.
    await page.evaluate(() => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        value: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    });
    const interrupted = jobs.filter((j) => j.state === "INTERRUPTED");
    const prior = jobs.map((j) => j.id);
    await $("#content .box")
      .filter({ hasText: "INTERRUPTED" })
      .first()
      .getByText("重新執行")
      .tap();
    await page.waitForFunction(() =>
      document.querySelector("#content").textContent.includes("QUEUED"),
    );
    const queued = (await db("jobs")).find((j) => !prior.includes(j.id));
    assert.equal(queued.state, "QUEUED");
    assert(
      interrupted.some((j) => JSON.stringify(j.p) === JSON.stringify(queued.p)),
    );
    await page.evaluate(() => {
      delete document.hidden;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await wait("已生成");
    assert(
      (await db("jobs")).some(
        (j) => j.id === queued.id && j.state === "COMPLETED" && j.result,
      ),
    );
    log("interrupted retry and simulated visibility resume");
    await menu(0);
    await choose(8);
    await wait();
    const count = (await db("items")).length;
    const client = await context.newCDPSession(page);
    await client.send("Storage.overrideQuotaForOrigin", {
      origin: url,
      quotaSize: 1,
    });
    const quota = await page.evaluate(() => navigator.storage.estimate());
    console.log("quota seen in Chromium", quota);
    if (quota.quota > quota.usage)
      await page.evaluate(() => {
        // Some incognito Chromium builds ignore CDP overrides. Exercise the IDB abort path.
        const original = IDBObjectStore.prototype.add;
        IDBObjectStore.prototype.add = function (...args) {
          if (this.name === "files") {
            IDBObjectStore.prototype.add = original;
            throw new DOMException("simulated quota", "QuotaExceededError");
          }
          return original.apply(this, args);
        };
      });
    await $("#generate").tap();
    await wait("空間不足");
    assert.equal((await db("items")).length, count);
    await client.send("Storage.overrideQuotaForOrigin", {
      origin: url,
      quotaSize: 256 * 1024 * 1024,
    });
    await $("#generate").tap();
    await wait();
    log("quota error and retry", {
      quota,
      mode:
        quota.quota > quota.usage
          ? "injected QuotaExceededError"
          : "CDP quota override",
    });
  } else {
    for (const title of ["池畔手記", "星痕祕境"]) {
      await menu(3);
      await tap("＋ 新增專案");
      await $("#editor input").first().fill(title);
      await $("#editor input").nth(3).fill("Godot 4.7");
      await tap("保存專案");
      await $("#edit").waitFor({ state: "hidden" });
      await txt(title).waitFor();
    }
    await menu(0);
    await $("#seed").fill("187");
    await $("#generate").tap();
    await wait();
    const a = (await db("items")).find((a) => a.meta.seed === 187);
    assert(a);
    assert.equal(a.projects.length, 1);
    const orig = await download($("#downloads a").first(), "first.zip");
    await page.reload();
    await wait("已開啟");
    assert.equal(await $("#seed").inputValue(), "187");
    const reloaded = await download($("#downloads a").first(), "after.zip");
    assert.equal(
      digest(filesOf(orig)["icons256.png"]),
      digest(filesOf(reloaded)["icons256.png"]),
    );
    log("save, reload and original download");
    await menu(1);
    await $(".card").first().getByText("管理").tap();
    await $("#editor input").first().fill("燼火徽記");
    await $("#editor input").nth(1).fill("焰,圖示");
    await $("#editor input").nth(2).fill("已檢查透明通道");
    for (const c of await $("#editor input[type=checkbox]").all())
      await c.check();
    await tap("保存變更");
    await txt("燼火徽記").waitFor();
    await $(".card").first().getByLabel("收藏").tap();
    await tap("只看收藏");
    assert.equal(await $(".card").count(), 1);
    await tap("只看收藏");
    await $(".card").first().getByText("管理").tap();
    await tap("複製素材");
    await $("#edit").waitFor({ state: "hidden" });
    await txt("燼火徽記 副本").waitFor();
    const copies = (await db("items")).filter((x) => x.spec === a.spec);
    assert.equal(copies.length, 2);
    assert.equal(copies[0].projects.length, 2);
    assert.notEqual(copies[0].id, copies[1].id);
    await $(".card").first().getByText("管理").tap();
    page.once("dialog", (d) => d.accept());
    await tap("刪除素材");
    await $("#edit").waitFor({ state: "hidden" });
    await $(".card").first().getByText("管理").tap();
    await tap("依原參數生成");
    await wait();
    assert.equal(
      (await db("items")).filter((i) => i.spec === a.spec).length,
      2,
    );
    log("rename, tag, share, favorite, copy, delete and regenerate");
    await menu(1);
    await $(".card input").first().check();
    await $(".card input").nth(1).check();
    await tap("版本對照");
    await shot("compare");
    await tap("關閉");
    await menu(3);
    await $(".card").first().getByText("專案 ZIP").tap();
    const project = await download($("#editor a").first(), "project.zip");
    await tap("關閉");
    const manifest = JSON.parse(Buffer.from(filesOf(project)["manifest.json"]));
    assert.equal(manifest.projects.length, 1);
    assert(manifest.items.length);
    page.once("dialog", (d) => d.accept());
    await $(".card").first().getByText("移除專案").tap();
    await page.waitForFunction(
      () => document.querySelectorAll("#content .card").length === 1,
    );
    assert.equal(
      (await db("items")).find((i) => i.id === a.id).projects.length,
      1,
    );
    await upload(project);
    log("project export, remove reference, re-import");
    for (const k of [1, 2, 3, 4, 5, 6, 7, 8])
      await upload("evidence/R0" + k + ".zip");
    log("M00 eight legacy ZIPs");
    await menu(1);
    await shot("library");
    const full = await back("full"),
      count = (await db("items")).length;
    await upload(full);
    assert.equal((await db("items")).length, count * 2);
    await upload(full);
    const total = (await db("items")).length;
    assert(total >= 30);
    const begin = Date.now();
    await $("#content input[type=search]").fill("燼火");
    assert((await $(".card").count()) >= 3);
    await $("#content input[type=search]").fill("");
    await tap("下一頁");
    await tap("上一頁");
    await tap("選取全部結果");
    await tap("批次匯出");
    const batch = await download($("#editor a").first(), "batch.zip");
    assert.equal(
      JSON.parse(Buffer.from(filesOf(batch)["manifest.json"])).items.length,
      total,
    );
    await tap("關閉");
    log("mixed library paging, search and batch", {
      total,
      ms: Date.now() - begin,
      zip: fs.statSync(batch).size,
    });
    const timings = {};
    for (const type of [
      "長劍",
      "角色",
      "像素動畫",
      "材質",
      "技能特效",
      "地牢",
    ]) {
      await menu(1);
      await $("#content select").first().selectOption(type);
      const now = Date.now();
      await $(".preview").first().tap();
      await wait("已開啟");
      timings[type] = Date.now() - now;
      if (type === "角色") {
        await tap("骨架");
        await tap("線框");
        await tap("頂視");
        await tap("正交");
        await tap("網格");
        await shot("rig");
      }
      if (type === "像素動畫") {
        await tap("攻擊");
        await tap("方向 1");
        await tap("等距");
        await shot("bake");
      }
      if (type === "材質") {
        await tap("Normal");
        await tap("光源 B");
      }
      if (type === "技能特效") {
        await tap("逐格");
        await tap("背景");
        await tap("重播");
      }
    }
    log("on-demand previews", timings);
    await menu(5);
    await shot("storage");
    // Restore into an independent browser context with a clean origin.
    await context.close();
    const restored = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
    });
    page = await restored.newPage();
    page.on("pageerror", (e) => {
      console.log("ERROR", e);
      errors.push(e.message);
    });
    await page.goto(url);
    await $("#busy").waitFor({ state: "attached" });
    await wait();
    await upload(full);
    // The initial default sample is independent of the restored snapshot.
    const check = await back("roundtrip");
    const expected = filesOf(full),
      actual = filesOf(check);
    const hashes = (o) =>
      Object.entries(o)
        .filter(([n]) => !n.endsWith("asset.json") && n !== "manifest.json")
        .map(([n, v]) => n.split("/")[1] + digest(v));
    const out = hashes(actual);
    for (const hash of hashes(expected)) {
      const i = out.indexOf(hash);
      assert(i >= 0);
      out.splice(i, 1);
    }
    assert.equal((await db("items")).length, count + 1);
    log("restored bytes match", {
      files: hashes(expected).length,
      records: count,
    });
  }
  assert.deepEqual(errors, []);
  fs.writeFileSync(folder + "/results.json", JSON.stringify(checks, null, 2));
} catch (e) {
  console.log(
    "UI",
    await page
      .locator("body")
      .innerText()
      .then((t) => t.slice(-580)),
  );
  await shot("failure");
  throw e;
} finally {
  await browser.close();
  server.close();
}
