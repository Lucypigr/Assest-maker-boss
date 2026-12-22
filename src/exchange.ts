import {
  ensureRoom,
  encodeFiles,
  all,
  get,
  item,
  write,
  json,
  uuid,
  valid,
  decode,
  type Files,
  type Item,
  type Job,
  type Meta,
  type Project,
} from "./store";
import { safe, unpack, pack, MB, check, limit } from "./archive";
import type { Params } from "./glb";
export const ext = (name: string) => name.split(".").pop()!.toLowerCase();
export const imageFile = (name: string) => /\.(png|jpe?g|webp)$/i.test(name);
export const specFile = (params: Params) =>
  json({ format: "assetforge-spec-1", params });
const parse = async (b: Blob) => {
  check(b && b.size <= 4 * MB, "缺少 metadata 或 JSON 過大");
  return JSON.parse(await b.text());
};
const string = (s: unknown) => typeof s === "string" && s.length <= 2048;
const mime = (n: string) => "image/" + (ext(n) === "jpg" ? "jpeg" : ext(n));
async function validateImage(name: string, b: Blob) {
  check(b.size >= 24, "圖片標頭不完整");
  const bytes = new Uint8Array(await b.slice(0, 128 * 1024).arrayBuffer()),
    d = new DataView(bytes.buffer);
  const ascii = (i: number, n: number) =>
    String.fromCharCode(...bytes.slice(i, i + n));
  let w = 0,
    h = 0;
  switch (ext(name)) {
    case "png":
      check(d.getUint32(0) === 0x89504e47 && d.getUint32(4) === 0x0d0a1a0a);
      w = d.getUint32(16);
      h = d.getUint32(20);
      break;
    case "jpeg":
    case "jpg": {
      check(d.getUint16(0) === 0xffd8);
      for (
        let i = 2;
        i + 9 < bytes.length && bytes[i] === 255;
        i += 2 + d.getUint16(i + 2)
      ) {
        if ([192, 193, 194].includes(bytes[i + 1])) {
          h = d.getUint16(i + 5);
          w = d.getUint16(i + 7);
          break;
        }
      }
      break;
    }
    case "webp": {
      check(ascii(0, 4) === "RIFF" && ascii(8, 4) === "WEBP");
      const tag = ascii(12, 4);
      if (tag === "VP8X") {
        check(!(bytes[20] & 2), "暫不支援動態 WebP");
        w = 1 + (d.getUint32(24, true) & 0xffffff);
        h = 1 + (d.getUint32(27, true) & 0xffffff);
      }
      if (tag === "VP8L") {
        w = (d.getUint16(21, true) & 16383) + 1;
        h = ((d.getUint32(21, true) >>> 14) & 16383) + 1;
      }
      if (tag === "VP8 ") {
        w = d.getUint16(26, true) & 16383;
        h = d.getUint16(28, true) & 16383;
      }
    }
  }
  check(
    w && h && w * h <= 16777216 && Math.max(w, h) <= 8192,
    "影像格式錯誤或超過 16 MP",
  );
  const img = await decode(b);
  check(img.naturalHeight * img.naturalWidth === w * h);
  return [w, h];
}
function validateScene(g: any) {
  check(
    g.asset?.version === "2.0" &&
      g.meshes?.length > 0 &&
      g.nodes?.length <= 10000,
    "僅支援 glTF 2.0 網格",
  );
  check(
    !g.extensionsUsed?.some((s: string) =>
      /draco|meshopt|basisu|audio|video/i.test(s),
    ),
    "不載入外部解碼器",
  );
  let total = 0;
  for (const a of g.accessors || []) {
    check(
      Number.isSafeInteger(a.count) && a.count > 0 && !a.sparse,
      "不支援此 accessor",
    );
    total += a.count;
  }
  check(total <= 10000000, "模型資料量超限");
  for (const v of g.bufferViews || [])
    check(
      v.byteLength > 0 &&
        (v.byteOffset || 0) >= 0 &&
        (v.byteOffset || 0) + v.byteLength <= g.buffers[v.buffer]?.byteLength,
      "bufferView 越界",
    );
  const stack = new Set<number>(),
    done = new Set<number>();
  function visit(i: number) {
    if (done.has(i)) return;
    check(g.nodes[i] && stack.size < 128 && !stack.has(i), "節點結構錯誤");
    stack.add(i);
    for (const j of g.nodes[i].children || []) visit(j);
    stack.delete(i);
    done.add(i);
  }
  g.nodes.forEach((_: unknown, i: number) => visit(i));
}
async function validateGLB(b: Blob) {
  const d = new DataView(await b.arrayBuffer()),
    u = (n: number) => d.getUint32(n, true);
  check(
    u(0) === 0x46546c67 &&
      u(4) === 2 &&
      u(8) === b.size &&
      u(16) === 0x4e4f534a &&
      u(12) < 4 * MB,
    "GLB 標頭或版本錯誤",
  );
  const g = JSON.parse(
      new TextDecoder().decode(new Uint8Array(d.buffer, 20, u(12))),
    ),
    off = 20 + u(12);
  check(
    u(off + 4) === 0x004e4942 &&
      off + 8 + u(off) === b.size &&
      g.buffers?.length === 1 &&
      g.buffers[0].byteLength <= u(off),
    "缺少 GLB 二進位資料",
  );
  check(
    !JSON.stringify(g).match(/"uri"\s*:/i),
    "禁止外部 URI，請匯入內嵌 GLB 或完整本地 glTF",
  );
  validateScene(g);
  let pixels = 0;
  for (const im of g.images || []) {
    const v = g.bufferViews[im.bufferView];
    check(v && ["image/png", "image/jpeg", "image/webp"].includes(im.mimeType));
    const p = off + 8 + (v.byteOffset || 0);
    const [w, h] = await validateImage(
      "map." + im.mimeType.slice(6),
      b.slice(p, p + v.byteLength, im.mimeType),
    );
    pixels += w * h;
    check(pixels <= 32000000, "模型貼圖過大");
  }
}
// Convert a local glTF package to one self-contained viewing copy. Retain all source files.
async function convert(name: string, files: Files) {
  const g = await parse(files[name]);
  validateScene(g);
  const parts: BlobPart[] = [],
    bases: number[] = [];
  let len = 0;
  function append(uri: string) {
    check(
      typeof uri === "string" &&
        !uri.includes("/") &&
        !!safe(uri) &&
        Object.hasOwn(files, uri),
      "缺少本地貼圖或 buffer，請一起選取同層檔案",
    );
    const b = files[uri],
      at = len;
    len += Math.ceil(b.size / 4) * 4;
    check(len <= 30 * MB, "glTF 合併後過大");
    parts.push(b, new Uint8Array(len - at - b.size));
    return at;
  }
  for (const buf of g.buffers) {
    bases.push(append(buf.uri));
    check(files[buf.uri].size === buf.byteLength && ext(buf.uri) === "bin");
  }
  for (const view of g.bufferViews) {
    view.byteOffset = bases[view.buffer] + (view.byteOffset || 0);
    view.buffer = 0;
  }
  for (const im of g.images || [])
    if (im.uri) {
      const offset = append(im.uri);
      im.bufferView =
        g.bufferViews.push({
          buffer: 0,
          byteOffset: offset,
          byteLength: files[im.uri].size,
        }) - 1;
      im.mimeType = mime(im.uri);
      delete im.uri;
    }
  g.buffers = [{ byteLength: len }];
  const j = new TextEncoder().encode(JSON.stringify(g)),
    n = Math.ceil(j.length / 4) * 4;
  const h = new Uint32Array([0x46546c67, 2, 28 + n + len, n, 0x4e4f534a]);
  return new Blob(
    [
      h,
      j,
      new Uint8Array(n - j.length).fill(32),
      new Uint32Array([len, 0x004e4942]),
      ...parts,
    ],
    { type: "model/gltf-binary" },
  );
}
export function bundle(a: Item, files: Files): Files {
  const { thumb, ...info } = a;
  return {
    ...files,
    "asset.json": json({
      ...a.meta,
      record: info.id,
      version: a.version,
      review: a.review,
      projects: a.projects,
      usage:
        "AssetForge 0.2 · 原始檔依副檔名開啟。圖集依列優先取樣，時間為毫秒，索引與混合模式見 metadata。",
      library: { ...info, meta: undefined },
    }),
  };
}
export async function backup(items: Item[], projects: Project[], full = false) {
  const entries: Files = Object.create(null);
  let size = 0;
  for (const a of items) {
    const f = await get("files", a.id);
    check(f, "素材已變更，請重新整理");
    for (const [k, b] of Object.entries(bundle(a, f))) {
      size += b.size;
      check(size <= limit, "超過 128 MiB，請分批備份");
      entries[a.id + "/" + k] = b;
    }
  }
  entries["manifest.json"] = json({
    format: "assetforge-backup-1",
    items: items.map((a) => a.id),
    projects,
    jobs: full ? await all("jobs") : [],
    prefs: full ? await all("prefs") : [],
  });
  return pack(entries);
}
function checkMeta(m: Meta) {
  check(
    string(m.asset_id) &&
      string(m.type) &&
      string(m.source) &&
      string(m.license) &&
      m.bytes &&
      (!m.params || valid(m.params)),
    "未知的 asset.json 規格",
  );
}
async function prepare(
  f: Files,
  projects: string[],
  license: string,
  source: string,
) {
  const names = Object.keys(f),
    seen = new Set<string>(),
    dims: Record<string, number[]> = {};
  for (const n of names) {
    const key = safe(n);
    check(!n.includes("/") && !seen.has(key), "檔案重複或不是同層檔案");
    seen.add(key);
    const b = f[n],
      x = ext(n);
    check(b.size && b.size <= 32 * MB, "單檔必須大於 0 且不超過 32 MiB");
    if (imageFile(n)) {
      f[n] = b.slice(0, b.size, mime(n));
      dims[n] = await validateImage(n, f[n]);
    } else if (x === "glb") {
      await validateGLB(b);
      f[n] = b.slice(0, b.size, "model/gltf-binary");
    } else if (x === "blend") {
      const header = new TextDecoder().decode(
        await b.slice(0, 40).arrayBuffer(),
      );
      check(
        /^BLENDER[_-][vV]\d{3}/.test(header) ||
          (new DataView(await b.slice(0, 4).arrayBuffer()).getUint32(0) ===
            0x28b52ffd &&
            /BLENDER[_-][vV]\d{3}/.test(header)),
        "無法辨識 Blender 標頭",
      );
    } else
      check(
        ["bin", "gltf", "json"].includes(x),
        "未支援的檔案類型，已拒絕整包",
      );
  }
  const gltf = names.filter((n) => ext(n) === "gltf");
  check(
    gltf.length <= 1 && !names.some((n) => ext(n) === "bin" && !gltf.length),
  );
  if (gltf.length) {
    const copy = await convert(gltf[0], f);
    await validateGLB(copy);
    if (f["local-view.glb"]) {
      check(
        !!f["asset.json"] && f["local-view.glb"].size === copy.size,
        "與預覽檔名稱衝突",
      );
    } else f["local-view.glb"] = copy;
  }
  const metaName = f["asset.json"]
    ? "asset.json"
    : names.find((n) => ext(n) === "json");
  check(
    names.filter((n) => ext(n) === "json").length <= 1 ||
      (!!f["asset.json"] &&
        names
          .filter((n) => ext(n) === "json")
          .every((n) =>
            ["original.json", "sheet.json", "asset.json"].includes(n),
          )),
    "多份 metadata，請分批匯入",
  );
  const m = metaName ? await parse(f[metaName]) : null;
  const library = m?.library;
  if (m?.asset_id) {
    checkMeta(m);
    if (names.length === 1) {
      const original = f[metaName!];
      delete f[metaName!];
      f["original.json"] = original;
      return item(
        m.type + " · metadata",
        {
          ...m,
          type: "JSON",
          preview: undefined,
          source,
          license,
          bytes: { "original.json": f["original.json"].size },
        },
        f,
        "original.json",
        projects,
      );
    }
    for (const [n, s] of Object.entries(m.bytes))
      check(Object.hasOwn(f, n) && f[n].size === s, "缺檔或大小不符：" + n);
    delete f[metaName!];
    check(
      Object.keys(f).every((n) => Object.hasOwn(m.bytes, n)),
      "封包內含未宣告檔案",
    );
    if (m.preview) check(dims[m.preview], "預覽檔案無效");
    const main =
      library?.main ||
      names.find((n) => ext(n) === "glb") ||
      (m.selected ? m.selected + ".png" : Object.keys(m.bytes)[0]);
    check(Object.hasOwn(f, main));
    const kind = m.type === "JSON" ? 0 : m.params?.kind;
    if ((kind >= 1 && kind <= 3) || kind === 9)
      check(ext(main) === "glb", "缺少 GLB");
    if (kind === 5) {
      check(
        m.w === 25 &&
          m.h === 17 &&
          dims["tiles.png"] &&
          Array.isArray(m.start) &&
          Array.isArray(m.exit),
        "不相容地圖規格",
      );
      for (const grid of [m.grid, m.tiles])
        check(
          Array.isArray(grid) &&
            grid.length === m.h &&
            grid.every(
              (r: unknown) =>
                Array.isArray(r) &&
                r.length === m.w &&
                r.every(Number.isInteger),
            ),
          "地圖資料損壞",
        );
    }
    if (kind === 6)
      for (const n of ["BaseColor", "Normal", "Roughness", "Metallic"])
        check(dims[n + ".png"]?.join() === "512,512", "缺少 512px PBR 通道");
    if (kind === 7)
      for (const n of ["flame", "frost", "storm"])
        check(dims[n + ".png"]?.join() === "1024,1024", "缺少技能圖集");
    if (kind === 8)
      for (const n of [128, 256])
        check(
          dims["icons" + n + ".png"]?.join() === [n * 3, n * 2].join(),
          "缺少圖示集",
        );
    if (kind === 4)
      for (const n of [64, 128, 192])
        check(
          dims["sprite" + n + ".png"]?.join() === [n * 8, n * 12].join(),
          "圖集尺寸不符",
        );
    delete m.library;
    const a = await item(
      string(library?.name)
        ? library.name
        : m.type + " · " + (m.seed ?? "匯入"),
      m,
      f,
      main,
      projects,
    );
    if (library) {
      check(
        string(library.tags) &&
          string(library.review) &&
          Number.isSafeInteger(library.version) &&
          library.version > 0 &&
          Number.isFinite(library.created),
      );
      Object.assign(a, {
        tags: library.tags,
        favorite: !!library.favorite,
        review: library.review,
        version: library.version,
        created: library.created,
      });
    }
    return a;
  }
  const main = gltf.length
    ? "local-view.glb"
    : names.find((n) => ext(n) !== "json");
  check(main, "未知 JSON，僅支援 AssetForge 規格、素材紀錄或圖集描述");
  check(gltf.length || names.length === (m ? 2 : 1), "請分開匯入獨立素材");
  let type = ext(main).toUpperCase();
  if (m) {
    check(
      m.format === "assetforge-sprite-1" &&
        dims[main] &&
        [m.columns, m.rows, m.frameMs].every(
          (i) => Number.isSafeInteger(i) && i > 0,
        ) &&
        dims[main][0] % m.columns === 0 &&
        dims[main][1] % m.rows === 0,
      "圖集需 assetforge-sprite-1、整數 columns、rows 與 frameMs",
    );
    type = "Sprite Sheet";
    if (metaName === "asset.json") {
      f["sheet.json"] = f[metaName!];
      delete f[metaName!];
    }
  }
  const id = uuid();
  return item(
    main,
    {
      asset_id: id,
      type,
      status: "待驗收",
      license,
      source,
      preview: imageFile(main) ? main : undefined,
      sheet: m,
      resolutions: dims,
      bytes: Object.fromEntries(Object.entries(f).map(([n, b]) => [n, b.size])),
    },
    f,
    main,
    projects,
  );
}
export async function ingest(
  input: File[],
  project: string,
  license: string,
  source: string,
) {
  check(
    input.length > 0 && input.reduce((n, b) => n + b.size, 0) <= limit,
    "請選取不超過 128 MiB 的檔案",
  );
  let f: Files = Object.create(null);
  for (const b of input) {
    check(!Object.hasOwn(f, b.name), "重複檔案");
    f[b.name] = b;
  }
  if (input.length === 1 && ext(input[0].name) === "zip")
    f = await unpack(input[0]);
  if (Object.keys(f).length === 1 && ext(Object.keys(f)[0]) === "json") {
    const data = await parse(Object.values(f)[0]);
    if (data.format === "assetforge-spec-1") {
      check(valid(data.params), "規格參數無效");
      return { params: data.params as Params, count: 0 };
    }
  }
  const manifest = f["manifest.json"] ? await parse(f["manifest.json"]) : null;
  const pairs: { a: Item; f: Files }[] = [],
    projects: Project[] = [],
    jobs: Job[] = [],
    prefs: Params[] = [];
  const existing = await all("items");
  if (manifest) {
    check(
      manifest.format === "assetforge-backup-1" &&
        Array.isArray(manifest.items) &&
        Array.isArray(manifest.projects) &&
        Array.isArray(manifest.jobs) &&
        Array.isArray(manifest.prefs),
    );
    const ids = new Map<string, string>(),
      pids = new Map<string, string>();
    for (const p of manifest.projects) {
      check(
        string(p.id) &&
          string(p.name) &&
          !pids.has(p.id) &&
          Object.values(p).every(string),
      );
      const id = uuid();
      pids.set(p.id, id);
      projects.push({ ...p, id });
    }
    const refs = (list: string[]) =>
      list.map((s) => pids.get(s)).filter((s): s is string => !!s);
    delete f["manifest.json"];
    for (const id of manifest.items) {
      check(string(id) && !ids.has(id) && !id.includes("/") && safe(id));
      const files: Files = Object.create(null);
      for (const n of Object.keys(f))
        if (n.startsWith(id + "/")) {
          files[n.slice(id.length + 1)] = f[n];
          delete f[n];
        }
      const data = await parse(files["asset.json"]);
      check(data.record === id && Array.isArray(data.projects));
      const a = await prepare(files, refs(data.projects), license, source);
      ids.set(id, a.id);
      pairs.push({ a, f: files });
    }
    check(!Object.keys(f).length, "備份有未登錄檔案");
    for (const j of manifest.jobs) {
      check(
        valid(j.p) &&
          [
            "RUNNING",
            "QUEUED",
            "COMPLETED",
            "FAILED",
            "CANCELLED",
            "INTERRUPTED",
          ].includes(j.state) &&
          Number.isFinite(j.created),
      );
      jobs.push({
        ...j,
        id: uuid(),
        owner: "restore",
        projects: refs(j.projects),
        result: ids.get(j.result),
        state: ["RUNNING", "QUEUED"].includes(j.state)
          ? "INTERRUPTED"
          : j.state,
      });
    }
    for (const p of manifest.prefs) {
      check(valid(p));
      prefs.push(p);
    }
  } else {
    const a = await prepare(f, project ? [project] : [], license, source);
    a.version =
      1 +
      Math.max(
        0,
        ...existing.filter((v) => v.spec === a.spec).map((v) => v.version),
      );
    pairs.push({ a, f });
  }
  // Validate every entry first. A failed restore rolls back the entire batch.
  await ensureRoom(pairs.reduce((n, p) => n + p.a.size, 0));
  const encoded = [] as Awaited<ReturnType<typeof encodeFiles>>[];
  for (const pair of pairs) encoded.push(await encodeFiles(pair.f));
  await write(["items", "files", "projects", "jobs", "prefs"], (t) => {
    for (const pair of pairs) {
      t.objectStore("items").add(pair.a, pair.a.id);
      t.objectStore("files").add(encoded.shift()!, pair.a.id);
    }
    for (const p of projects) t.objectStore("projects").add(p, p.id);
    for (const j of jobs) t.objectStore("jobs").add(j, j.id);
    for (const p of prefs) t.objectStore("prefs").put(p, String(p.kind));
  });
  return { count: pairs.length };
}
