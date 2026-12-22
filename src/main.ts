import { forge, external } from "./forge";
import { titles, specId } from "./recipe";
import { setupRecipe, readRecipe } from "./inspector";
import { specFile } from "./exchange";
import { canvas, png, dungeon, effect, pbr, icons } from "./art";
import { model, type Params } from "./glb";
import * as S from "./stage";
import { pack } from "./archive";
import { bundle, ext, imageFile } from "./exchange";
import { icon } from "./icons";
import { setup, destination, refresh, notify, report } from "./library";
import {
  encodeFiles,
  get,
  all,
  put,
  write,
  init,
  valid,
  save,
  item,
  uuid,
  json,
  errorText,
  decode,
  type Files,
  type Job,
  type Item,
  type Meta,
} from "./store";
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
  ["模型", "暮誓工坊", titles, "長度／高度 %", 75, 135, 100],
];
let spinning = false,
  draftTimer = 0;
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
  if (document.hidden || job || !$("#panel").hidden || now - last < 30) return;
  if (live) elapsed += rate * Math.min(now - last, 120);
  last = now;
  if (webgl && spinning) S.orbit();
  if (webgl && (spinning || live || now < until)) S.render();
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

type AssetProvider = {
  generate: (
    p: Params,
    signal: AbortSignal,
    files: Files,
    restore?: Item,
  ) => Promise<Record<string, unknown>>;
};
const progress = (s: string, n?: number) => {
  $("#progress").textContent = s;
  const msg = document.getElementById("taskProgress");
  if (msg) msg.textContent = s;
  if (n !== undefined) $<HTMLProgressElement>("progress").value = n;
};
async function loadImage(b: Blob) {
  const image = await decode(b),
    c = canvas(image.width, image.height);
  c.getContext("2d")!.drawImage(image, 0, 0);
  return c;
}
let rate = 1,
  zoom = 1,
  atlasImage: HTMLCanvasElement | HTMLImageElement | undefined;
const tools = $("#tools");
function tool(title: string, f: (b: HTMLButtonElement) => void) {
  return button(title, f, tools);
}
function views() {
  tool("自轉", (b) => {
    spinning = !spinning;
    b.classList.toggle("active", spinning);
  });
  const names = [
    "頂視",
    "正交",
    "網格",
    "平移",
    "線框",
    "材質",
    "補光",
    "放大",
    "縮小",
  ];
  if (S.info().skeleton) names.push("骨架");
  for (const n of names)
    tool(n, (b) => {
      S.view(n);
      if (!["放大", "縮小", "頂視"].includes(n)) b.classList.toggle("active");
    });
}
function background() {
  let index = 0;
  tool("背景", (b) => {
    index = (index + 1) % 4;
    $("#view").className = ["", "checker", "black", "light"][index];
    b.textContent = ["背景", "棋盤格", "深色", "淺色"][index];
  });
}
function zoomFlat(n: number) {
  zoom = Math.min(12, Math.max(0.15, n));
  flat.style.transform = "scale(" + zoom + ")";
}
function showFlat() {
  background();
  tool("原始像素", () =>
    zoomFlat(
      Math.max(flat.width / flat.clientWidth, flat.height / flat.clientHeight),
    ),
  );
  tool("放大", () => zoomFlat(zoom * 1.4));
  tool("縮小", () => zoomFlat(zoom / 1.4));
  tool("最近鄰", (b) => {
    flat.style.imageRendering =
      flat.style.imageRendering === "pixelated" ? "auto" : "pixelated";
    b.classList.toggle("active", flat.style.imageRendering === "pixelated");
  });
  if (atlasImage)
    tool("圖集", async () => {
      const c = canvas(atlasImage!.width, atlasImage!.height);
      c.getContext("2d")!.drawImage(atlasImage!, 0, 0);
      const d = document.createElement("dialog"),
        img = new Image(),
        url = URL.createObjectURL(await png(c));
      img.src = url;
      img.style.width = "100%";
      d.append(img);
      button("關閉", () => d.close(), d);
      d.onclose = () => {
        URL.revokeObjectURL(url);
        d.remove();
      };
      document.body.append(d);
      d.showModal();
    });
}
function timeline(step?: () => number) {
  const options = [1, 0.5, 0.25, 1.5, 2];
  let pos = 0;
  tool("1×", (b) => {
    rate = options[++pos % options.length];
    b.textContent = rate + "×";
  });
  tool("重播", () => {
    elapsed = 0;
    live = true;
    controls.querySelector("button")!.textContent = "暫停";
    tick(0);
  });
  if (step)
    tool("逐格", () => {
      live = false;
      controls.querySelector("button")!.textContent = "播放";
      elapsed = step();
      tick(elapsed);
    });
}

const provider: AssetProvider = {
  async generate(p, signal, files, restore) {
    const { kind: k, variant: v, seed: s, value: a } = p;
    const meta: Record<string, unknown> = {};
    const add = async (name: string, c: HTMLCanvasElement) => {
      signal.throwIfAborted();
      if (!restore) files[name + ".png"] = await png(c);
      await new Promise((ok) => setTimeout(ok, 0));
      signal.throwIfAborted();
    };
    if (k <= 4 || k === 9) {
      const made =
        !restore && k === 9
          ? await forge(p, signal, files, progress)
          : undefined;
      const m = restore
        ? {
            name: String(restore.meta.template || "model"),
            file: files[restore.main],
            bones: restore.meta.bones,
            clips: restore.meta.clips,
          }
        : (made ?? (await model(p, signal)));
      if (made)
        Object.assign(meta, {
          dimensions: made.dimensions,
          components: made.components,
          textures: made.textures,
          recipe: 2,
        });
      signal.throwIfAborted();
      Object.assign(meta, { template: m.name, bones: m.bones, clips: m.clips });
      if (!restore || k !== 4) {
        S.stage.hidden = false;
        flat.hidden = true;
        webgl = true;
        Object.assign(meta, await S.open(m.file, undefined, k), S.info());
        if (made) meta.loadMs = Math.round(performance.now() - made.loadStart);
      }
      if (k === 4) {
        let sheet = canvas(1),
          d = 0,
          action = 0,
          frame = -1;
        if (!restore)
          for (let n of [64, 128, 192]) {
            progress("正交烘焙 " + n);
            let pass = 0;
            sheet = await S.bake(n, signal, (text) => {
              const frames = (n / 64 - 1) * 96 + pass++ * 8;
              progress(
                n + " px · " + text + " · " + frames + "/288",
                5 + (frames / 288) * 78,
              );
            });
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
        atlasImage = sheets[0];
        timeline();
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
          atlasImage = sheets[i];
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
        if (!restore) files[m.name + ".glb"] = m.file;
        let action = "Idle";
        if (k === 3 || (k === 9 && v === 17)) {
          S.play(action, true);
          playback(() => S.play(action, live));
          choices(["待機", "行走", "攻擊"], (i) => {
            action = S.actions[i];
            S.play(action, true);
            if (!live) S.play(action, false);
          });
        }
        if (!restore) S.captureSize();
        if (!restore)
          for (let i = 0; i < 3; i++) {
            S.angle((i * Math.PI) / 2);
            await add(["front", "side", "back"][i], S.stage);
          }
        S.angle(k === 2 ? 0.55 : k === 1 ? 0.32 : k === 9 ? 0.41 : 0);
        choices(["正面", "側面", "背面"], (i) => S.angle((i * Math.PI) / 2));
        if (k !== 3) button("斜視", () => S.angle(0.68));
      }
    } else if (k === 5) {
      const { atlas, ...map } = restore
        ? {
            ...(restore.meta as unknown as ReturnType<typeof dungeon>),
            atlas: await loadImage(files["tiles.png"]),
          }
        : dungeon(s, a);
      atlasImage = atlas;
      if (!restore && v) tint(atlas);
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
      const titles = ["BaseColor", "Normal", "Roughness", "Metallic"];
      let maps = restore
        ? await Promise.all(titles.map((t) => loadImage(files[t + ".png"])))
        : await pbr(v, s, a, 512, signal);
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
      let sheets = restore
          ? await Promise.all(
              names.slice(3).map((n) => loadImage(files[n + ".png"])),
            )
          : [0, 1, 2].map((i) => effect(i, s, a)),
        ms = [58, 76, 39];
      for (let i = 0; i < 3; i++) {
        progress("繪製技能 " + (i + 1) + "/3", 10 + i * 23);
        const title = names[i + 3];
        await add(title, sheets[i]);
      }
      atlasImage = sheets[v];
      timeline(() => ((Math.floor(elapsed / ms[v]) + 1) % 16) * ms[v]);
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
        if (restore) {
          atlases.push(await loadImage(files["icons" + n + ".png"]));
          continue;
        }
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
const queue: Job[] = [];
const owner = uuid();
let active: Job | undefined,
  ready = false,
  current = "",
  pumping = false,
  committing = false;
function resetView() {
  spinning = false;
  live = false;
  tick = () => {};
  elapsed = 0;
  webgl = false;
  rate = 1;
  zoom = 1;
  current = "";
  flat.hidden = true;
  flat.style.transform = "";
  flat.style.imageRendering = "auto";
  flat.width = 1;
  flat.height = 1;
  atlasImage = undefined;
  $("#view").className = "";
  S.stage.hidden = true;
  S.dispose();
  urls.splice(0).forEach((url) => URL.revokeObjectURL(url));
  controls.replaceChildren();
  tools.replaceChildren();
  $("#downloads").replaceChildren();
  $("pre").textContent = "";
  $("#stats").textContent = "";
  status.textContent = "";
}
function currentParams(): Params {
  return {
    kind,
    ...(kind === 9 ? { forge: readRecipe() } : {}),
    seed: seed.value === "" ? -1 : Number(seed.value),
    value: +value.value,
    variant: variant.selectedIndex,
    tone: +tone.value,
  };
}
function labels() {
  document
    .querySelectorAll<HTMLOutputElement>("form > label output")
    .forEach((o, i) => (o.value = (i ? tone : value).value));
}
function configure(k: number, p?: Params) {
  clearTimeout(draftTimer);
  kind = k;
  const [name, , options, param, min, max, def] = specs[k - 1];
  variant.replaceChildren(...options.map((t) => new Option(t)));
  variant.selectedIndex = p?.variant ?? Number(k === 2 || k === 3 || k === 4);
  seed.value = String(p?.seed ?? 187);
  value.min = String(min);
  value.max = String(max);
  value.value = String(p?.value ?? def);
  tone.value = String(p?.tone ?? 39);
  $("#finish").hidden = k > 4 && k !== 9;
  setupRecipe(k, p);
  $("#param").textContent = param;
  labels();
  $("#choose").textContent = name + "　⌄";
  [...$("nav").children].forEach((b, i) =>
    b.classList.toggle("on", i === k - 1),
  );
}
function title(k: number, name: string) {
  $("#name").textContent = name;
  $("#tag").textContent = k
    ? k === 9
      ? "M02 / GLB"
      : "R0" + k + " / " + (k < 4 ? "GLB" : k === 6 ? "PBR" : "PNG")
    : "LOCAL";
}
function start(msg: string) {
  resetView();
  job = new AbortController();
  busy.hidden = false;
  progress(msg, 2);
  $("#cancel").hidden = false;
  return job.signal;
}
function finish() {
  busy.hidden = true;
  job = null;
  committing = false;
  if (webgl) {
    S.resize();
    S.render();
  }
}
async function display(
  a: Item,
  files: Files,
  restored = false,
  extra: Record<string, unknown> = {},
) {
  const m = a.meta,
    k = m.params?.kind || 0,
    now = { ...m, ...extra };
  current = a.id;
  title(k, a.name);
  const raw = bundle(a, files),
    zip = await pack(raw);
  if (job?.signal.aborted) throw new DOMException("取消", "AbortError");
  $("pre").textContent = JSON.stringify(
    { ...m, record: a.id, version: a.version },
    null,
    2,
  );
  const filename = a.spec.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 100);
  download("素材包 ZIP", filename + ".zip", zip);
  download(ext(a.main).toUpperCase(), a.main, files[a.main]);
  download("JSON", filename + ".json", raw["asset.json"]);
  if (k === 9 && m.params && ext(a.main) === "glb") {
    download("配方", filename + "-recipe.json", specFile(m.params));
    download("glTF ZIP", filename + "-gltf.zip", await external(files[a.main]));
  }
  if (webgl) views();
  if (!webgl || k === 6) showFlat();
  const stats = [];
  if (now.triangles)
    stats.push(
      Number(now.triangles).toLocaleString() + " 三角面",
      now.materials + " 材質",
    );
  if (k === 9 && Array.isArray(now.dimensions))
    stats.push(
      now.dimensions.join(" × ") + " m",
      now.textures + " 張 " + m.params?.forge?.res + "px",
    );
  if (now.bones) stats.push(now.bones + " 骨骼");
  if (k === 7) stats.push("Alpha · 加法混合 · 16 格");
  if (k === 4) stats.push("64 / 128 / 192 px");
  if (!stats.length && flat.width > 1)
    stats.push(flat.width + " × " + flat.height + " px");
  $("#stats").textContent = stats.join("　") || "原始檔 · 僅供保存";
  status.textContent =
    (restored ? "✓ 已開啟" : "✓ 已生成") +
    " · v" +
    a.version +
    " · " +
    (m.ms ? m.ms + " ms · " : "") +
    Math.ceil(zip.size / 1024) +
    " KiB";
}
async function openItem(a: Item) {
  if (job || pumping) throw Error("請等待目前工作完成或先取消");
  const t = performance.now();
  const signal = start("讀取本機檔案");
  try {
    const files = await get("files", a.id);
    if (!files) throw Error("找不到本機原始檔");
    const p = a.meta.params;
    let extra: Record<string, unknown> = {};
    if (p && a.meta.type !== "JSON") {
      configure(p.kind, p);
      await provider.generate(p, signal, files, a);
    } else if (ext(a.main) === "glb") {
      S.stage.hidden = false;
      webgl = true;
      extra = { ...(await S.open(files[a.main])), ...S.info() };
      if (!a.thumb && !files["preview.png"]) {
        const preview = await png(S.stage);
        files["preview.png"] = preview;
        const meta = {
          ...a.meta,
          ...extra,
          preview: "preview.png",
          bytes: { ...a.meta.bytes, "preview.png": preview.size },
        };
        const changed = await item(a.name, meta, files, a.main, a.projects);
        const updated = {
          ...a,
          meta,
          thumb: changed.thumb,
          size: changed.size,
        };
        const encoded = await encodeFiles(files);
        await write(["items", "files"], (t) => {
          t.objectStore("items").put(updated, a.id);
          t.objectStore("files").put(encoded, a.id);
        });
        a = updated;
        await refresh();
      }
      const clips = S.info().clips;
      if (clips.length) {
        let clip = clips[0];
        S.play(clip, true);
        playback(() => S.play(clip, live));
        choices(clips, (i) => {
          clip = clips[i];
          live = true;
          S.play(clip, true);
          controls.querySelector("button")!.textContent = "暫停";
        });
      }
      choices(["正面", "側面", "背面"], (i) => S.angle((i * Math.PI) / 2));
    } else if (imageFile(a.main)) {
      const c = await loadImage(files[a.main]);
      const sheet = a.meta.sheet as
        { columns: number; rows: number; frameMs: number } | undefined;
      if (sheet) {
        const { columns, rows, frameMs } = sheet,
          w = c.width / columns,
          h = c.height / rows;
        flatView(w, h);
        atlasImage = c;
        playback();
        tick = (ms) => {
          const i = Math.floor(ms / frameMs) % (columns * rows);
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(
            c,
            (i % columns) * w,
            Math.floor(i / columns) * h,
            w,
            h,
            0,
            0,
            w,
            h,
          );
        };
        timeline(() => elapsed + frameMs);
        tick(0);
      } else paint(c);
    } else {
      flatView(480, 240);
      ctx.fillStyle = "#c5cbd4";
      ctx.font = "20px system-ui";
      ctx.textAlign = "center";
      ctx.fillText(a.meta.type + " · 僅保存與下載", 240, 120);
    }
    signal.throwIfAborted();
    await display(a, files, true, extra);
    status.textContent +=
      " · 開啟 " + Math.round(performance.now() - t) + " ms";
    remember(a);
  } catch (e) {
    resetView();
    status.textContent = "無法預覽 · " + errorText(e);
    throw e;
  } finally {
    finish();
    void run();
  }
}
function remember(a: Item) {
  try {
    localStorage.setItem("af-open", a.id);
    if (a.meta.params) {
      localStorage.setItem("last", String(a.meta.params.kind));
      localStorage.setItem(
        "forge" + a.meta.params.kind,
        JSON.stringify(a.meta.params),
      );
    }
  } catch {}
}
async function execute(j: Job) {
  const p = j.p,
    k = p.kind,
    spec = specs[k - 1],
    files: Files = {};
  const signal = start(k === 4 ? "準備烘焙 288 格" : "生成 " + spec[0]);
  title(k, spec[1]);
  const begin = performance.now();
  try {
    j.state = "RUNNING";
    await put("jobs", j.id, j);
    await refresh();
    await new Promise((ok) => setTimeout(ok, 60));
    signal.throwIfAborted();
    progress("建立 " + spec[0], 8);
    const meta = await provider.generate(p, signal, files);
    signal.throwIfAborted();
    progress("建立預覽", 86);
    const main =
      Object.keys(files).find((n) => n.endsWith(".glb")) ||
      Object.keys(files)[k === 7 ? p.variant : 0];
    if (webgl) {
      if (k === 6) S.captureSize();
      S.render();
    }
    files["preview.png"] = await png(webgl ? S.stage : flat);
    const resolutions: Record<string, number[]> = {};
    for (const [name, b] of Object.entries(files))
      if (name.endsWith(".png")) {
        const hdr = new DataView(await b.slice(16, 24).arrayBuffer());
        resolutions[name] = [hdr.getUint32(0), hdr.getUint32(4)];
      }
    const m: Meta = {
      asset_id:
        k === 9
          ? specId(p)
          : ["R0" + k, p.seed, p.variant, p.value, p.tone].join("-"),
      resolutions,
      type: spec[0],
      source:
        k === 9
          ? "A Blender 原型 · B 零件 · C 本機頂點 · D 程序材質"
          : k <= 4
            ? "C+A · 原創 Blender 母版及瀏覽器衍生"
            : "A · 本機程序生成",
      license:
        "原創素材，詳見 https://lucypigr.github.io/Assest-maker-boss/credits.txt",
      tools:
        "AssetForge 0.2.0 / Babylon.js " +
        BABYLON.Engine.Version +
        (k <= 4 || k === 9 ? " / Blender 4.3.2" : ""),
      params: p,
      seed: p.seed,
      ms: Math.round(performance.now() - begin),
      preview: "preview.png",
      status: "待逐件驗收",
      pending: ["目標遊戲匯入", "iPhone 實機"],
      ...meta,
      bytes: Object.fromEntries(
        Object.entries(files).map(([n, b]) => [n, b.size]),
      ),
    };
    const projects = await all("projects");
    const a = await item(
      spec[1] + " · " + spec[2][p.variant],
      m,
      files,
      main,
      j.projects.filter((id) => projects.some((x) => x.id === id)),
    );
    signal.throwIfAborted();
    progress("保存正式檔案", 94);
    committing = true;
    $("#cancel").hidden = true;
    try {
      await save(a, files, j);
    } catch (e) {
      await display(a, files);
      status.textContent = "生成失敗 · " + errorText(e) + " 未存入，請立即下載";
      throw e;
    }
    j.state = "COMPLETED";
    j.result = a.id;
    remember(a);
    await display(a, files);
  } catch (e) {
    if (j.state !== "COMPLETED") {
      j.state = signal.aborted
        ? signal.reason === "hide"
          ? "INTERRUPTED"
          : "CANCELLED"
        : "FAILED";
      j.error = signal.aborted
        ? j.state === "INTERRUPTED"
          ? "頁面離開，請重試"
          : "已取消"
        : errorText(e);
      if (!current) {
        resetView();
        status.textContent = signal.aborted ? j.error : "生成失敗 · " + j.error;
      }
      await put("jobs", j.id, j).catch(report);
    } else status.textContent = "素材已保存，預覽失敗 · " + errorText(e);
  } finally {
    finish();
  }
}
async function run() {
  if (pumping || job || document.hidden) return;
  pumping = true;
  try {
    while (queue.length && !document.hidden) {
      active = queue.shift()!;
      await execute(active);
      active = undefined;
      await refresh();
    }
  } catch (e) {
    report(e);
  } finally {
    active = undefined;
    pumping = false;
  }
}
async function enqueue(p: Params, projects: string[]) {
  if (!job) status.textContent = "";
  if (!ready) throw Error("本機資料庫尚未就緒");
  if (!valid(p)) throw Error("參數超出範圍");
  const j: Job = {
    id: uuid(),
    owner,
    created: Date.now(),
    state: "QUEUED",
    projects,
    p,
  };
  try {
    await write(["jobs", "prefs"], (t) => {
      t.objectStore("jobs").add(j, j.id);
      t.objectStore("prefs").put(p, String(p.kind));
    });
  } catch (e) {
    status.textContent = "任務未建立 · " + errorText(e);
    throw e;
  }
  if (job || queue.length) notify("已加入排隊 · " + specs[p.kind - 1][0]);
  queue.push(j);
  void run();
  await refresh();
}
async function cancel(id: string) {
  if (active?.id === id) {
    if (!committing) job?.abort();
    return;
  }
  const i = queue.findIndex((j) => j.id === id);
  if (i < 0) {
    notify("這個工作由其他分頁執行");
    return;
  }
  const [j] = queue.splice(i, 1);
  j.state = "CANCELLED";
  await put("jobs", id, j);
  await refresh();
}
async function select(k: number, reset = false) {
  if (!job) status.textContent = "";
  if (!$("#panel").hidden) $("#closePanel").click();
  const p = reset ? undefined : await get("prefs", String(k));
  configure(k, p && valid(p) ? p : undefined);
  document.body.classList.remove("types");
  await enqueue(currentParams(), destination());
}
function params(p: Params) {
  configure(p.kind, p);
  document.body.classList.remove("fold");
  $("#expand").textContent = "收合參數";
  status.textContent = "已套用參數，請重新生成";
}
specs.forEach((s, i) =>
  button(s[0], () => select(i + 1).catch(report), $("nav")).prepend(icon(s[0])),
);
$("#reset").onclick = () => select(kind, true).catch(report);
$("#roll").replaceChildren(icon("洗牌"));
$("#roll").onclick = () => {
  seed.value = String(Math.floor(Math.random() * 1e6));
  status.textContent = "參數已變更，請重新生成";
};
$("#cancel").onclick = () => {
  if (!committing) job?.abort();
};
$("form").oninput = () => {
  labels();
  clearTimeout(draftTimer);
  if (kind === 9 && $<HTMLInputElement>("#auto").checked)
    draftTimer = window.setTimeout(draft, 650);
  if (!job) status.textContent = "待生成 · 下載仍為前次結果";
};
async function draft() {
  if (kind !== 9 || job || pumping || document.hidden || !$("#panel").hidden)
    return;
  const p = currentParams();
  if (!valid(p)) return;
  const signal = start("即時試算");
  try {
    await provider.generate(p, signal, {});
    signal.throwIfAborted();
    title(9, titles[p.variant]);
    views();
    status.textContent = "試算未保存 · 按重新生成以保存及匯出";
  } catch (e) {
    status.textContent = signal.aborted ? "已停止試算" : errorText(e);
  } finally {
    finish();
    void run();
  }
}
$("form").onsubmit = (e) => {
  clearTimeout(draftTimer);
  e.preventDefault();
  enqueue(currentParams(), destination()).catch(report);
};
$("#generate").prepend(icon("生成"));
$("#choose").onclick = () => {
  document.body.classList.toggle("types");
  window.scrollTo(0, 0);
};
$("#expand").onclick = () => {
  const folded = document.body.classList.toggle("fold");
  $("#expand").textContent = folded ? "展開參數" : "收合參數";
  if (!folded) $("#inspector").scrollIntoView({ block: "nearest" });
};
$("#expand").textContent = "收合參數";
function full() {
  const yes = document.body.classList.toggle("full");
  $("#full").replaceChildren(icon(yes ? "返回" : "全螢幕"));
  $("#full").ariaLabel = yes ? "離開全螢幕" : "全螢幕預覽";
  if (webgl && !job) {
    S.resize();
    S.render();
  }
}
$("#full").append(icon("全螢幕"));
$("#full").onclick = full;
window.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && document.body.classList.contains("full")) full();
});
let pinch = 0;
flat.addEventListener(
  "touchmove",
  (e) => {
    if (e.touches.length !== 2) return;
    e.preventDefault();
    const [a, b] = Array.from(e.touches),
      distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    if (pinch) zoomFlat((zoom * distance) / pinch);
    pinch = distance;
  },
  { passive: false },
);
flat.addEventListener("touchend", () => (pinch = 0));
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    last = performance.now();
    void run();
  }
});
window.addEventListener("pagehide", () => {
  if (!committing) job?.abort("hide");
});
window.addEventListener("pageshow", () => {
  if (ready) void run();
});
async function boot() {
  await init();
  // A live tab holds its own lock. Don't mark another tab's running work as interrupted.
  const locks = navigator.locks;
  if (locks)
    void locks.request(
      "forge-" + owner,
      () =>
        new Promise<void>((resolve) =>
          window.addEventListener("pagehide", () => resolve(), { once: true }),
        ),
    );
  const liveTabs = (await locks?.query())?.held?.map((l) => l.name) || [];
  let interrupted = 0;
  for (const j of await all("jobs"))
    if (
      ["RUNNING", "QUEUED"].includes(j.state) &&
      !liveTabs.includes("forge-" + j.owner)
    ) {
      j.state = "INTERRUPTED";
      j.error = "上次頁面已關閉，請使用原參數重試";
      await put("jobs", j.id, j);
      interrupted++;
    }
  setup({
    open: openItem,
    queue: (p, refs) => {
      configure(p.kind, p);
      return enqueue(p, refs);
    },
    cancel,
    params,
    active: () => active?.id || "",
    progress: () => $("#progress").textContent || "",
    deleted: (id) => {
      if (id === current) resetView();
    },
  });
  ready = true;
  await refresh();
  let first = 1,
    opened = "";
  try {
    first = Number(localStorage.getItem("last")) || 1;
    opened = localStorage.getItem("af-open") || "";
  } catch {}
  if (!specs[first - 1]) first = 1;
  configure(first, await get("prefs", String(first)));
  const a = opened ? await get("items", opened) : undefined;
  if (a) await openItem(a);
  else if (!interrupted) await select(first);
  if (interrupted) notify(interrupted + " 筆工作已中斷，可到任務重試");
}
boot().catch((e) => {
  status.textContent = "開啟失敗 · " + errorText(e);
  report(e);
});
