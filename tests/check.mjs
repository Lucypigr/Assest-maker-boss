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
const wk = !!process.env.WK,
  folder = process.env.RESULT_DIR || (wk ? "m01/mobile" : "m01/generated");
fs.mkdirSync(folder, { recursive: true });
const b =
  wk || process.env.WDESK
    ? await webkit.launch()
    : await chromium.launch({
        executablePath: "/usr/bin/chromium",
        args: ["--enable-unsafe-swiftshader", "--enable-precise-memory-info"],
      });
try {
  const page = await b.newPage({
    viewport: wk ? { width: 390, height: 844 } : { width: 1024, height: 760 },
    hasTouch: true,
  });
  page.setDefaultTimeout(180000);
  page.on("pageerror", console.error);
  page.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 400));
  });
  await page.goto(
    process.env.URL || "http://127.0.0.1:" + server.address().port,
  );
  async function wait() {
    await page.waitForFunction(
      () =>
        document.querySelector("#busy").hidden &&
        document.querySelector("#status").textContent.length > 0,
    );
    assert.match(await page.locator("#status").textContent(), /已生成|已開啟/);
    return JSON.parse(await page.locator("pre").textContent());
  }
  async function capture(name) {
    await page.waitForTimeout(130);
    await page.screenshot({
      path: folder + "/" + name + ".png",
      fullPage: wk && !process.env.VIEWPORT_ONLY,
    });
  }
  async function save(k, name) {
    const j = await wait();
    assert.equal(j.params.kind, k);
    const heap = await page.evaluate(() => performance.memory?.usedJSHeapSize);
    console.log(name, j.ms, heap, j.triangles, j.bones, j.bytes);
    await capture(name);
    if (!wk) {
      const d = page.waitForEvent("download");
      await page.locator("#downloads a").first().click();
      const file = folder + "/" + name + ".zip";
      await (await d).saveAs(file);
      const files = unzipSync(fs.readFileSync(file));
      for (let [f, v] of Object.entries(j.bytes))
        assert.equal(files[f].length, v);
      fs.writeFileSync(
        folder + "/" + name + ".json",
        JSON.stringify({ ...j, heap }, null, 2),
      );
    }
  }
  if (process.env.PATHS) {
    const click = (k) =>
      page
        .locator("nav button")
        .nth(k - 1)
        .click();
    const logs = [];
    function pass(title) {
      console.log("PASS", title);
      logs.push(title);
    }
    const read = async () =>
      await page.evaluate(async () => {
        const a = document.querySelectorAll("#downloads a")[1];
        const bytes = await (await fetch(a.href)).arrayBuffer();
        return {
          digest: Array.from(
            new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
          ).join("-"),
          size: bytes.byteLength,
          heap: performance.memory?.usedJSHeapSize,
        };
      });
    const writeVideo = async (name) => {
      const media = await page.evaluate(async () => {
        const stream = document.querySelector("#flat").captureStream(24);
        const rec = new MediaRecorder(stream, { mimeType: "video/webm" }),
          parts = [];
        rec.ondataavailable = (e) => parts.push(e.data);
        const result = new Promise(
          (ok) =>
            (rec.onstop = async () => {
              let data = new FileReader();
              data.onload = () => ok(data.result.split(",")[1]);
              data.readAsDataURL(new Blob(parts));
            }),
        );
        rec.start();
        await new Promise((r) => setTimeout(r, 2100));
        rec.stop();
        return result;
      });
      fs.writeFileSync(
        folder + "/" + name + ".webm",
        Buffer.from(media, "base64"),
      );
    };
    await wait();
    for (let k of process.env.RIG ? [3] : [1, 2, 3, 5, 6, 7, 8]) {
      if (k !== 1) await click(k);
      let original = await wait(),
        before = await read();
      await page.click("#generate");
      await wait();
      assert.equal((await read()).digest, before.digest);
      pass("seed R0" + k);
      await page.locator("#value").press("ArrowRight");
      await page.click("#generate");
      let after = await wait(),
        changed = await read();
      assert.notEqual(original.params.value, after.params.value);
      // Compare geometry or textures affected by the actual control, not ZIP timestamps.
      if (k === 6) {
        const normal = async () =>
          await page.evaluate(async () => {
            const a = document.querySelector("#downloads a");
            return (await (await fetch(a.href)).blob()).size;
          });
        const size = await normal();
        await page.click("#reset");
        await wait();
        assert.notEqual(await normal(), size);
      } else if (k === 5) {
        assert.notDeepEqual(original.grid, after.grid);
      } else assert.notEqual(changed.digest, before.digest);
      pass("parameter R0" + k);
      console.log("MEMORY", k, changed.heap);
      if (k === 5) {
        const start = after.start,
          end = after.exit,
          grid = after.grid,
          steps = [
            [-1, 0],
            [0, -1],
            [0, 1],
            [1, 0],
          ],
          todo = [[...start, []]],
          seen = new Set();
        let goal,
          wall = false;
        for (const [x, y, path] of todo) {
          if (seen.has(x + "," + y)) continue;
          seen.add(x + "," + y);
          if (x === end[0] && y === end[1]) goal = path;
          for (let [i, [dx, dy]] of steps.entries())
            if ([1, 2].includes(grid[y + dy]?.[x + dx]))
              todo.push([x + dx, y + dy, [...path, i]]);
        }
        assert.equal(
          seen.size,
          grid.flat().filter((n) => n === 1 || n === 2).length,
        );
        assert(goal);
        for (const step of goal) {
          const cell = await page.locator("#flat").getAttribute("data-cell"),
            [x, y] = cell.split(",").map(Number);
          let bad = steps.findIndex(([dx, dy]) =>
            [0, 3].includes(grid[y + dy][x + dx]),
          );
          if (!wall && bad >= 0) {
            await page.locator("#controls button").nth(bad).tap();
            assert.equal(
              await page.locator("#flat").getAttribute("data-cell"),
              cell,
            );
            wall = true;
          }
          await page.locator("#controls button").nth(step).tap();
        }
        assert(wall);
        assert.equal(
          await page.locator("#flat").getAttribute("data-cell"),
          end.join(","),
        );
        pass("map collision and route " + goal.length);
      }
      if (k === 7) {
        await page.click("#reset");
        await wait();
        for (let i = 0; i < 3; i++) {
          if (i) {
            await page.selectOption("#variant", { index: i });
            await page.click("#generate");
            await wait();
          }
          await writeVideo(["fire", "ice", "bolt"][i]);
        }
        await page.getByText("同時", { exact: true }).click();
        await writeVideo("stack");
        pass("VFX capture");
      }
    }
    if (process.env.RIG) {
      fs.writeFileSync(folder + "/rig-paths.json", JSON.stringify(logs));
      process.exitCode = 0;
    } else {
      await page.fill("#seed", "573");
      await page.click("#generate");
      await wait();
      await page.reload();
      assert.equal((await wait()).seed, 573);
      pass("reload");
      await page.fill("#seed", "-1");
      await page.click("#generate");
      assert.equal(
        await page.locator("#seed").evaluate((e) => e.validity.rangeUnderflow),
        true,
      );
      pass("range");
      await click(4);
      await page.click("#cancel");
      await page.waitForFunction(() =>
        document.querySelector("#status").textContent.includes("已取消"),
      );
      assert.equal(await page.locator("#downloads a").count(), 0);
      pass("cancel");
      await page.route("**/chapel.glb", (r) => r.fulfill({ status: 503 }));
      await click(2);
      await page.waitForFunction(() =>
        document.querySelector("#status").textContent.includes("失敗"),
      );
      pass("503");
      await page.unroute("**/chapel.glb");
      await page.click("#generate");
      await wait();
      pass("retry");
      fs.writeFileSync(folder + "/paths.json", JSON.stringify(logs, null, 2));
    }
  } else {
    await wait();
    for (let k of (process.env.CASES || "12345678").split("").map(Number)) {
      if (
        k !== 1 ||
        !(await page
          .locator("nav button")
          .first()
          .evaluate((b) => b.classList.contains("on")))
      ) {
        if (wk && !(await page.locator("nav").isVisible()))
          await page.locator("#choose").tap();
        await page
          .locator("nav button")
          .nth(k - 1)
          .tap();
      }
      await save(k, "R0" + k);
      if (k === 4 && process.env.WDESK) {
        const bytes = async () => {
          const d = page.waitForEvent("download");
          await page.locator("#downloads a").first().click();
          return unzipSync(fs.readFileSync(await (await d).path()));
        };
        const prior = unzipSync(fs.readFileSync(folder + "/R04.zip"));
        await page.click("#generate");
        await wait();
        const next = await bytes();
        for (const n of [64, 128, 192])
          assert.deepEqual(
            next["sprite" + n + ".png"],
            prior["sprite" + n + ".png"],
          );
        console.log("PASS R04 repeated PNG");
        await page.locator("#value").press("ArrowRight");
        await page.click("#generate");
        const timed = await wait();
        assert(timed.frameMs[0] < 250);
        console.log("PASS R04 duration", timed.frameMs);
      }
      if (process.env.QUICK) continue;
      if (wk) {
        await page.setViewportSize({ width: 844, height: 390 });
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        if (k === 3 || k === 4) {
          await page.getByText("攻擊", { exact: true }).tap();
          await page.getByText("暫停", { exact: true }).tap();
          await page.getByText("播放", { exact: true }).tap();
        }
        if (k === 4) {
          await page.getByText("等距", { exact: true }).tap();
          await page.getByText("方向 1", { exact: true }).tap();
        }
        if (k === 7) await page.getByText("同時", { exact: true }).tap();
        await capture("land" + k);
        await page.setViewportSize({ width: 390, height: 844 });
        continue;
      }
      if (k <= 3) {
        for (let [i, t] of ["正面", "側面", "背面"].entries()) {
          await page.getByText(t, { exact: true }).click();
          await capture("view" + k + i);
        }
      }
      if (k === 3) await page.getByText("側面", { exact: true }).click();
      if (k === 3 || k === 4 || k === 7) {
        for (let action of k === 7
          ? ["單次", "循環", "同時"]
          : ["待機", "行走", "攻擊"]) {
          await page.getByText(action, { exact: true }).click();
          for (let i = 0; i < 6; i++)
            await capture("sequence" + k + action + i);
        }
      }
      if (k === 6) {
        await page.getByText("光源 B").click();
        await capture("lightB");
      }
      if (k === 8) {
        await page.getByText("128 px").click();
        await capture("small");
      }
      for (let i of k === 6 || k === 7
        ? [1, 2]
        : [k === 2 || k === 3 || k === 4 ? 0 : 1]) {
        await page.selectOption("#variant", { index: i });
        await page.click("#generate");
        await save(k, "R0" + k + "v" + i);
        if (k === 6) {
          await page.getByText("光源 B").click();
          await capture("lightB" + i);
        }
      }
    }
  }
} finally {
  await b.close();
  server.close();
}
