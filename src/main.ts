import { canvas, png, dungeon, effect, pbr, icons } from "./art";
import { model, type Params } from "./glb";
import * as S from "./stage";
import { zipSync, strToU8 } from "fflate";
const $ = <T extends HTMLElement = HTMLElement>(q: string) =>
  document.querySelector<T>(q)!;
const flat = $<HTMLCanvasElement>("#flat"),
  ctx = flat.getContext("2d")!,
  status = $("#status"),
  controls = $("#controls"),
  busy = $("#busy");
const seed = $<HTMLInputElement>("#seed"),
  value = $<HTMLInputElement>("#value"),
  tone = $<HTMLInputElement>("#tone"),
  variant = $<HTMLSelectElement>("#variant");
const specs: [string, string, string[], string, number, number, number][] = [
  ["長劍", "誓約之刃", ["誓約 · 直刃", "荊棘 · 闊刃"], "刃長 %", 75, 145, 100],
  ["建築", "暮誓禮拜堂", ["無燈庭院", "雙燈庭院"], "開間寬度 %", 75, 135, 100],
  ["角色", "守誓者", ["輕裝劍士", "重盾守衛"], "動作速度 %", 60, 160, 100],
  [
    "像素動畫",
    "守誓者 · 烘焙",
    ["輕裝劍士", "重盾守衛"],
    "播放速度 %",
    60,
    160,
    100,
  ],
  ["地牢", "沉眠地窟", ["幽夜", "餘燼"], "房間放置次數", 3, 16, 8],
  ["材質", "聖堂表面", ["鍛造鋼", "碎石", "橡木"], "法線強度", 10, 95, 48],
  [
    "技能特效",
    "元素裂隙",
    ["火焰爆發", "冰霜碎裂", "雷電衝擊"],
    "發射密度",
    16,
    60,
    36,
  ],
  ["圖示", "誓約徽記", ["冷光", "鎏金"], "圖案比例 %", 75, 100, 96],
];
let kind = 1,
  job: AbortController | null = null,
  live = false,
  tick: (ms: number) => void = () => {},
  last = 0,
  elapsed = 0,
  webgl = false;
const urls: string[] = [];
function download(title: string, name: string, file: Blob) {
  const a = document.createElement("a");
  a.textContent = title;
  a.href = URL.createObjectURL(file);
  a.download = name;
  urls.push(a.href);
  $("#downloads").append(a);
}
function button(
  title: string,
  f: (b: HTMLButtonElement) => void,
  parent = controls,
) {
  const b = document.createElement("button");
  b.textContent = title;
  b.onclick = () => f(b);
  parent.append(b);
  return b;
}
function choices(items: string[], f: (i: number) => void) {
  const group = items.map((t, i) =>
    button(t, () => {
      group.forEach((b, j) => b.classList.toggle("active", i === j));
      f(i);
    }),
  );
  group[0].className = "active";
}
function playback(onChange = () => {}) {
  live = true;
  button("暫停", (b) => {
    live = !live;
    b.textContent = live ? "暫停" : "播放";
    onChange();
  });
}
function flatView(w: number, h = w) {
  flat.hidden = false;
  S.stage.hidden = true;
  webgl = false;
  flat.width = w;
  flat.height = h;
  ctx.imageSmoothingEnabled = false;
}
function paint(c: HTMLCanvasElement) {
  flatView(c.width, c.height);
  ctx.drawImage(c, 0, 0);
}
let until = 0;
for (const e of ["pointerdown", "pointermove", "wheel", "pointerup", "resize"])
  window.addEventListener(e, () => (until = performance.now() + 950), {
    passive: true,
  });
function animate(now: number) {
  requestAnimationFrame(animate);
  if (document.hidden || job || now - last < 30) return;
  if (live) elapsed += Math.min(now - last, 120);
  last = now;
  if (webgl && (live || now < until)) S.render();
  if (live) tick(elapsed);
}
requestAnimationFrame(animate);
window.addEventListener("resize", () => {
  if (webgl && !job) S.resize();
});
function tint(c: HTMLCanvasElement) {
  const t = c.getContext("2d")!,
    im = t.getImageData(0, 0, c.width, c.height),
    a = im.data;
  for (let i = 0; i < a.length; i += 4) {
    a[i] *= 1.26;
    a[i + 2] *= 0.73;
  }
  t.putImageData(im, 0, 0);
}
const names = ["sword", "armor", "potion", "flame", "frost", "storm"];
type Files = Record<string, Blob>;
type AssetProvider = {
  generate: (
    p: Params,
    signal: AbortSignal,
    files: Files,
  ) => Promise<Record<string, unknown>>;
};
const progress = (s: string) => ($("#progress").textContent = s);
const provider: AssetProvider = {
  async generate(p, signal, files) {
    const { kind: k, variant: v, seed: s, value: a } = p;
    const meta: Record<string, unknown> = {};
    const add = async (name: string, c: HTMLCanvasElement) => {
      signal.throwIfAborted();
      files[name + ".png"] = await png(c);
    };
    if (k <= 4) {
      const m = await model(p, signal);
      signal.throwIfAborted();
      Object.assign(meta, { template: m.name, bones: m.bones, clips: m.clips });
      S.stage.hidden = false;
      flat.hidden = true;
      webgl = true;
      Object.assign(meta, await S.open(m.file, undefined, k));
      if (k === 4) {
        let sheet = canvas(1),
          d = 0,
          action = 0,
          frame = -1;
        for (let n of [64, 128, 192]) {
          progress("正交烘焙 " + n);
          sheet = await S.bake(n, signal, progress);
          await add("sprite" + n, sheet);
        }
        S.dispose();
        const durations = [250, 125, 125].map((x) => (x * 100) / a);
        const sheets = await Promise.all(
          [64, 128, 192].map(async (n) => {
            const img = new Image(),
              url = URL.createObjectURL(files["sprite" + n + ".png"]);
            try {
              img.src = url;
              await img.decode();
              return img;
            } finally {
              URL.revokeObjectURL(url);
            }
          }),
        );
        let size = 0;
        flatView(64);
        flat.style.imageRendering = "pixelated";
        tick = (ms) => {
          const i = frame < 0 ? Math.floor(ms / durations[action]) % 8 : frame,
            n = flat.width;
          ctx.clearRect(0, 0, n, n);
          ctx.drawImage(
            sheets[size],
            i * n,
            (action * 4 + d) * n,
            n,
            n,
            0,
            0,
            n,
            n,
          );
        };
        playback();
        choices(["待機", "行走", "攻擊"], (i) => {
          action = i;
          tick(elapsed);
        });
        button("方向 1", (b) => {
          d = (d + 1) % 4;
          b.textContent = "方向 " + (d + 1);
          tick(elapsed);
        });
        choices(["64", "128", "等距"], (i) => {
          size = i;
          flatView([64, 128, 192][i]);
          tick(elapsed);
        });
        button("逐格", (b) => {
          live = false;
          controls.querySelector("button")!.textContent = "播放";
          frame = (Math.floor(elapsed / durations[action]) + 1) % 8;
          elapsed = frame * durations[action];
          tick(elapsed);
          frame = -1;
        });
        tick(0);
        Object.assign(meta, {
          frameSizes: [64, 128, 192],
          columns: 8,
          row: "action * 4 + direction",
          directions: ["front", "left", "back", "right"],
          isoOffsetDegrees: 45,
          actions: S.actions,
          frameMs: durations,
          pivot: [0.5, 0.817],
          isoPivot: [0.5, 0.759],
        });
      } else {
        files[m.name + ".glb"] = m.file;
        let action = "Idle";
        if (k === 3) {
          S.play(action, true);
          playback(() => S.play(action, live));
          choices(["待機", "行走", "攻擊"], (i) => {
            action = S.actions[i];
            S.play(action, true);
            if (!live) S.play(action, false);
          });
        }
        for (let i = 0; i < 3; i++) {
          S.angle((i * Math.PI) / 2);
          await add(["front", "side", "back"][i], S.stage);
        }
        S.angle(k === 2 ? 0.55 : k === 1 ? 0.32 : 0);
        choices(["正面", "側面", "背面"], (i) => S.angle((i * Math.PI) / 2));
        if (k !== 3) button("斜視", () => S.angle(0.68));
      }
    } else if (k === 5) {
      const { atlas, ...map } = dungeon(s, a);
      if (v) tint(atlas);
      await add("tiles", atlas);
      Object.assign(meta, map);
      flatView(map.w * 32, map.h * 32);
      let [x, y] = map.start;
      function draw() {
        map.tiles.forEach((row, j) =>
          row.forEach((id, i) =>
            ctx.drawImage(
              atlas,
              (id % 16) * 32,
              Math.floor(id / 16) * 32,
              32,
              32,
              i * 32,
              j * 32,
              32,
              32,
            ),
          ),
        );
        ctx.fillStyle = "#4dffe2";
        ctx.beginPath();
        ctx.arc(x * 32 + 16, y * 32 + 16, 11, 0, 7);
        ctx.fill();
        ctx.strokeStyle = "#102125";
        ctx.lineWidth = 4;
        ctx.stroke();
        flat.dataset.cell = [x, y].join(",");
      }
      function move(dx: number, dy: number) {
        if ([1, 2].includes(map.grid[y + dy]?.[x + dx])) {
          x += dx;
          y += dy;
          draw();
          if (map.grid[y][x] === 2) status.textContent = "已抵達出口";
        }
      }
      draw();
      ["←", "↑", "↓", "→"].forEach((t, i) =>
        button(t, () => move([-1, 0, 0, 1][i], [0, -1, 1, 0][i])),
      );
      button("回起點", () => {
        [x, y] = map.start;
        draw();
      });
    } else if (k === 6) {
      let maps = pbr(v, s, a);
      const titles = ["BaseColor", "Normal", "Roughness", "Metallic"];
      for (let i = 0; i < 4; i++) await add(titles[i], maps[i]);
      meta.maps = titles;
      meta.colorSpace = "BaseColor sRGB, others linear / OpenGL +Y";
      S.stage.hidden = false;
      webgl = true;
      Object.assign(meta, await S.open(undefined, maps, k));
      choices(["光源 A", "光源 B", ...titles], (i) => {
        if (i < 2) {
          flat.hidden = true;
          S.stage.hidden = false;
          webgl = true;
          S.resize();
          S.light(i ? 1 : -1);
          S.angle(i ? 0.9 : 0);
        } else paint(maps[i - 2]);
      });
    } else if (k === 7) {
      let sheets = [0, 1, 2].map((i) => effect(i, s, a)),
        ms = [58, 76, 39];
      for (let i = 0; i < 3; i++) await add(names[i + 3], sheets[i]);
      let mode = 0;
      flatView(512);
      playback();
      tick = (time) => {
        ctx.clearRect(0, 0, 512, 512);
        ctx.globalCompositeOperation = "lighter";
        for (let i of mode === 2 ? [0, 1, 2] : [v]) {
          let f = Math.floor(time / ms[i]) % 21;
          if (f < 16)
            ctx.drawImage(
              sheets[i],
              (f % 4) * 256,
              Math.floor(f / 4) * 256,
              256,
              256,
              mode === 2 ? i * 93 - 17 : 0,
              mode === 2 ? 68 : 0,
              mode === 2 ? 360 : 512,
              mode === 2 ? 360 : 512,
            );
        }
        if (mode === 1 && time >= ms[v] * 16) {
          live = false;
          controls.querySelector("button")!.textContent = "播放";
          elapsed = 0;
        }
      };
      choices(["循環", "單次", "同時"], (i) => {
        mode = i;
        elapsed = 0;
        live = true;
        controls.querySelector("button")!.textContent = "暫停";
      });
      tick(ms[v] * 5);
      Object.assign(meta, {
        order: names.slice(3),
        selected: names[v + 3],
        frameMs: ms,
        columns: 4,
        frames: 16,
        cell: 256,
        pivot: [0.5, 142 / 256],
        blend: "straight alpha, additive, row-major",
        loopGapFrames: 5,
      });
    } else {
      let atlases = [];
      for (let n of [128, 256]) {
        let { atlas, list } = icons(s, a, n);
        if (v) [atlas, ...list].forEach(tint);
        await add("icons" + n, atlas);
        atlases.push(atlas);
        for (let i = 0; i < 6; i++) await add(names[i] + n, list[i]);
      }
      paint(atlases[1]);
      choices(["256 px", "128 px"], (i) => paint(atlases[1 - i]));
      Object.assign(meta, { columns: 3, order: names, cell: [128, 256] });
    }
    return meta;
  },
};
async function generate() {
  if (job) return;
  const spec = specs[kind - 1],
    p = {
      kind,
      seed: Number(seed.value),
      variant: variant.selectedIndex,
      value: +value.value,
      tone: +tone.value,
    };
  if (
    !Number.isInteger(p.seed) ||
    p.seed < 0 ||
    p.seed > 999999 ||
    !seed.value ||
    p.value < spec[4] ||
    p.value > spec[5]
  ) {
    status.textContent = "參數超出範圍";
    return;
  }
  job = new AbortController();
  let signal = job.signal;
  live = false;
  tick = () => {};
  elapsed = 0;
  webgl = false;
  flat.hidden = true;
  flat.style.imageRendering = "auto";
  S.stage.hidden = true;
  S.dispose();
  urls.splice(0).forEach((u) => URL.revokeObjectURL(u));
  controls.replaceChildren();
  $("#downloads").replaceChildren();
  $("pre").textContent = "";
  status.textContent = "";
  busy.hidden = false;
  progress(kind === 4 ? "準備烘焙 288 格，可隨時取消" : "正在生成…");
  document
    .querySelectorAll<HTMLInputElement>("form *,nav button,#reset")
    .forEach((b) => (b.disabled = true));
  const start = performance.now();
  try {
    await new Promise((ok) => setTimeout(ok, 55));
    signal.throwIfAborted();
    const files: Files = {},
      meta = await provider.generate(p, signal, files);
    signal.throwIfAborted();
    const ms = Math.round(performance.now() - start),
      id =
        "R0" +
        kind +
        "-" +
        p.seed +
        "-" +
        p.variant +
        "-" +
        p.value +
        "-" +
        p.tone;
    const main =
      Object.keys(files).find((n) => n.endsWith(".glb")) ||
      Object.keys(files)[kind === 7 ? p.variant : 0];
    if (webgl) S.render();
    files["preview.png"] = await png(webgl ? S.stage : flat);
    const resolutions: Record<string, number[]> = {};
    for (const [name, file] of Object.entries(files)) {
      if (!name.endsWith(".png")) continue;
      const hdr = new DataView(await file.slice(16, 24).arrayBuffer());
      resolutions[name] = [hdr.getUint32(0), hdr.getUint32(4)];
    }
    const record = {
      asset_id: id,
      resolutions,
      type: spec[0],
      source:
        kind <= 4 ? "C+A · 原創 Blender 母版及瀏覽器衍生" : "A · 本機程序生成",
      license: "原創素材，詳見 credits.txt",
      tools:
        "AssetForge 0.0.1 / Babylon.js " +
        BABYLON.Engine.Version +
        (kind <= 4 ? " / Blender 4.3.2" : ""),
      params: p,
      seed: p.seed,
      ms,
      preview: "preview.png",
      status: "待逐件驗收",
      pending: ["目標遊戲匯入", "iPhone 實機"],
      ...meta,
      bytes: Object.fromEntries(
        Object.entries(files).map(([k, v]) => [k, v.size]),
      ),
    };
    const json = JSON.stringify(record, null, 2);
    $("pre").textContent = json;
    const pack: Record<string, Uint8Array> = { "asset.json": strToU8(json) };
    for (let [k, v] of Object.entries(files))
      pack[k] = new Uint8Array(await v.arrayBuffer());
    const zip = zipSync(pack, { level: 0 });
    signal.throwIfAborted();
    download("素材包 ZIP", id + ".zip", new Blob([zip.slice().buffer]));
    download(main.split(".").pop()!.toUpperCase(), main, files[main]);
    download(
      "JSON",
      id + ".json",
      new Blob([json], { type: "application/json" }),
    );
    status.textContent =
      "✓ 已生成　" +
      ms +
      " ms　·　" +
      (zip.length / 1024).toFixed(0) +
      " KB" +
      (webgl ? "　拖曳旋轉，雙指縮放" : "");
    try {
      localStorage.setItem("forge" + kind, JSON.stringify(p));
      localStorage.setItem("last", String(kind));
    } catch {
      status.textContent += "　無法保存偏好";
    }
  } catch (e) {
    S.dispose();
    webgl = false;
    live = false;
    controls.replaceChildren();
    status.textContent = signal.aborted
      ? "已取消，可重新生成"
      : "生成失敗，請檢查 WebGL、記憶體與連線。" + String(e);
    if (!signal.aborted) console.error(e);
  } finally {
    busy.hidden = true;
    job = null;
    document
      .querySelectorAll<HTMLInputElement>("form *,nav button,#reset")
      .forEach((b) => (b.disabled = false));
  }
}
function labels() {
  document
    .querySelectorAll("output")
    .forEach((o, i) => (o.value = (i ? tone : value).value));
}
function select(k: number, reset = false) {
  if (job) return;
  kind = k;
  const [name, title, options, param, min, max, def] = specs[k - 1];
  let p: Partial<Params> = {};
  try {
    if (!reset) p = JSON.parse(localStorage.getItem("forge" + k) || "{}") || {};
  } catch {}
  $("#name").textContent = title;
  $("#tag").textContent =
    "R0" + k + " / " + (k < 4 ? "GLB" : k === 6 ? "PBR" : "PNG");
  variant.replaceChildren(...options.map((t) => new Option(t)));
  variant.selectedIndex =
    p.variant === undefined || !options[p.variant]
      ? Number(k === 2 || k === 3 || k === 4)
      : p.variant;
  seed.value = String(p.seed ?? 187);
  value.min = String(min);
  value.max = String(max);
  value.value = String(p.value ?? def);
  tone.value = String(p.tone ?? 39);
  $("#finish").hidden = k > 4;
  $("#param").textContent = param;
  labels();
  [...$("nav").children].forEach((b, i) =>
    b.classList.toggle("on", i === k - 1),
  );
  generate();
}
specs.forEach((s, i) => button(s[0], () => select(i + 1), $("nav")));
$("#reset").onclick = () => select(kind, true);
$("#roll").onclick = () => {
  seed.value = String(Math.floor(Math.random() * 1000000));
  status.textContent = "參數已變更，請重新生成";
};
$("#cancel").onclick = () => job?.abort();
$("form").oninput = () => {
  labels();
  status.textContent = "參數已變更，下載仍為上次結果";
};
$("form").onsubmit = (e) => {
  e.preventDefault();
  generate();
};
let first = 1;
try {
  first = Number(localStorage.getItem("last")) || 1;
} catch {}
select(specs[first - 1] ? first : 1);
