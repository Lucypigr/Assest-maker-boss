import { canvas, png, random } from "./art";
import { ids, family } from "./recipe";
import { surface, metals, palette } from "./surface";
import type { Params } from "./glb";
import type { Files } from "./store";
import { pack, MB } from "./archive";

// Keep only two recently encoded map sets. Cache by every pixel-affecting parameter.
const cache = new Map<string, Files>();
function read(buffer: ArrayBuffer) {
  const len = new DataView(buffer).getUint32(12, true);
  return {
    g: JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, len))),
    base: len + 28,
  };
}
// Only Blender files shipped with this build are edited. User uploads never enter this path.
export async function forge(
  p: Params,
  signal: AbortSignal,
  files: Files,
  progress: (s: string, n: number) => void,
) {
  const r = p.forge!,
    name = ids[p.variant],
    f = family(p.variant),
    guard = f === 5,
    rand = random(p.seed ^ 0x76a21);
  rand();
  const shape = rand() - 0.5,
    style = r.style;
  const response = await fetch(
    "./forge/" + name + (r.fine ? "-fine" : "") + ".glb",
    { signal },
  );
  if (!response.ok) throw Error("無法讀取 Blender 母模 " + response.status);
  const raw = await response.arrayBuffer(),
    { g, base } = read(raw),
    roots = g.scenes[0].nodes;
  const dims = [0, 0, 0],
    low = [Infinity, Infinity, Infinity],
    high = low.map((x) => -x);
  function data(id: number, n: number) {
    const a = g.accessors[id],
      v = g.bufferViews[a.bufferView];
    if (v.byteStride || a.componentType !== 5126) throw Error("母模格式不符");
    return new Float32Array(
      raw,
      base + (v.byteOffset || 0) + (a.byteOffset || 0),
      n * a.count,
    );
  }
  const edges: { prim: any; color: Uint8Array }[] = [];
  const touched = new Set<number>(),
    enabled: string[] = [];
  const height = p.value / 100,
    bend = (r.bend - 50) / 100;
  const width = (r.width / 100) * (style === 1 ? 0.93 : style === 2 ? 1.14 : 1),
    depth = r.depth / 100;
  const fixed = f === 2;
  const profile = (y: number, part: string, gem = false) => {
    const t = Math.max(0, y - 0.093),
      blade = name === "sword" || name === "knife";
    if (guard) {
      const extra = part.startsWith("Plume") || part.startsWith("Crest");
      const armor = part.startsWith("Pauldron") || part.startsWith("Cuffs");
      const a = extra ? 1 : armor ? 0.55 : 0;
      return [
        1 + ((width - 1) * 0.29 + shape * 0.19) * a,
        y + (extra ? Math.max(0, y - 1.8) * (height - 1 + shape * 0.4) : 0),
        1 + (depth - 1) * a * 0.49,
        extra ? t * bend * 0.012 : 0,
      ];
    }
    if (blade) {
      const wave = t / (name === "knife" ? 0.44 : 1.02);
      return [
        (part === "Grip" ? Math.sqrt(width) : width) *
          (part === "Guard" || part.startsWith("Crest") ? r.guard / 100 : 1) *
          (gem ? r.gem / 100 : 1) *
          (1 + 0.45 * shape * Math.sin(wave * 4) + 0.19 * bend * wave),
        y + t * (height - 1) + Math.min(y, 0) * (r.grip / 100 - 1),
        depth * (1 - 0.13 * wave),
        bend * t * t * 0.32,
      ];
    }
    const factor = fixed ? (name === "roof" ? y : Math.max(0, y - 1.94)) : y;
    const pulse = Math.sin(factor * (fixed ? 2 : 3));
    if (fixed && name !== "arch") {
      const module = name === "roof" || y > 3.4;
      const z = module ? (name === "roof" ? y : y - 3.4) : 0;
      return [
        width,
        y * height + z * (bend * 0.38 + shape * 0.22),
        depth * (1 + 0.085 * shape * pulse + 0.06 * bend * pulse),
        0,
      ];
    }
    return [
      width * (1 + (fixed ? 0.045 : 0.15) * pulse * (shape + bend)),
      y * height,
      depth * (1 + shape * 0.09 * pulse),
      fixed ? 0 : factor * factor * bend * (f === 4 ? 0.056 : 0.09),
    ];
  };
  for (const [i, node] of g.nodes.entries()) {
    if (node.mesh === undefined) continue;
    const part = node.name as string;
    const alternate = Boolean(r.part);
    if (
      part.startsWith(alternate ? "Crest.A" : "Crest.B") ||
      (!r.detail && /^(Runes|Carving|Plume|Filigree)/.test(part)) ||
      (style === 1 && /^(Runes|Plume|Carving|Filigree)/.test(part))
    ) {
      delete node.mesh;
      delete node.skin;
      continue;
    }
    if (node.skin !== undefined) roots.push(i);
    enabled.push(part);
    for (const prim of g.meshes[node.mesh].primitives) {
      const a = prim.attributes,
        id = a.POSITION;
      if (touched.has(id)) continue;
      touched.add(id);
      const pos = data(id, 3),
        normal = data(a.NORMAL, 3),
        tangent = a.TANGENT !== undefined ? data(a.TANGENT, 4) : null;
      const edge = metals.includes(g.materials[prim.material].name)
        ? new Uint8Array((pos.length / 3) * 4)
        : null;
      if (edge) edges.push({ prim, color: edge });
      const gem =
        part === "Guard" && g.materials[prim.material].name === "Soul";
      const min = [Infinity, Infinity, Infinity],
        max = min.map((x) => -x);
      for (let j = 0; j < pos.length; j += 3) {
        if (edge) {
          const i = (j / 3) * 4;
          // Highlight sloping bevels independently from the tiled surface.
          const slope = Math.max(
            Math.abs(normal[j]),
            Math.abs(normal[j + 1]),
            Math.abs(normal[j + 2]),
          );
          const value =
            255 - r.wear * 0.89 * Math.max(0, (slope - 0.76) / 0.24);
          edge[i] = edge[i + 1] = edge[i + 2] = value;
          edge[i + 3] = 255;
        }
        const x = pos[j],
          y = pos[j + 1],
          z = pos[j + 2],
          [u, v, w, k] = profile(y, part, gem);
        const [U, V, W, K] = profile(y + 0.0001, part, gem),
          dx = ((U - u) * x + K - k) * 1e4,
          dy = (V - v) * 1e4,
          dz = (W - w) * z * 1e4;
        pos[j] = x * u + k;
        pos[j + 1] = v;
        pos[j + 2] = z * w;
        // Transform normals with inverse transpose of the local deformation Jacobian.
        const nx = normal[j] / u,
          nz = normal[j + 2] / w,
          ny = (normal[j + 1] - dx * nx - dz * nz) / dy,
          h = Math.hypot(nx, ny, nz);
        normal[j] = nx / h;
        normal[j + 1] = ny / h;
        normal[j + 2] = nz / h;
        if (tangent) {
          const l = (j / 3) * 4,
            b = tangent[l + 1],
            tx = tangent[l] * u + b * dx,
            ty = b * dy,
            tz = tangent[l + 2] * w + b * dz,
            len = Math.hypot(tx, ty, tz);
          tangent[l] = tx / len;
          tangent[l + 1] = ty / len;
          tangent[l + 2] = tz / len;
        }
        for (let c = 0; c < 3; c++) {
          min[c] = Math.min(min[c], pos[j + c]);
          max[c] = Math.max(max[c], pos[j + c]);
        }
      }
      for (let c = 0; c < 3; c++) {
        low[c] = Math.min(low[c], min[c]);
        high[c] = Math.max(high[c], max[c]);
      }
      Object.assign(g.accessors[id], { min, max });
    }
  }
  if (guard)
    g.nodes.find((n: any) => n.name === "Armature").children = [
      g.skins[0].joints[0],
    ];
  for (let j = 0; j < 3; j++) dims[j] = +(high[j] - low[j]).toFixed(4);
  const socket = (name: string, x: number, y: number, z: number) =>
    roots.push(g.nodes.push({ name, translation: [x, y, z] }) - 1);
  if (fixed) {
    socket("Snap.Left", -1.5 * width, 0, 0);
    socket("Snap.Right", 1.5 * width, 0, 0);
    socket("Snap.Top", 0, name === "wall" ? 3.4 * height : high[1], 0);
    if (name === "roof") socket("Snap.Base", 0, 0, 0);
  }
  if (f === 0) socket("GripSocket", 0, 0, 0);
  g.asset.generator = "AssetForge 0.2.0 / Blender 4.3.2";
  g.asset.extras = { unit: "m", seed: p.seed, recipe: 2 };
  const secondary =
    f === 2 || name === "rock"
      ? "Stone"
      : name === "tree"
        ? "Bark"
        : f === 3 || name === "axe" || name === "staff"
          ? "Wood"
          : guard
            ? "Cloth"
            : "Hide";
  g.images = [];
  g.textures = [];
  const parts: BlobPart[] = [raw.slice(base)];
  let size = raw.byteLength - base;
  for (const { prim, color } of edges) {
    const view =
      g.bufferViews.push({
        buffer: 0,
        byteOffset: size,
        byteLength: color.length,
        target: 34962,
      }) - 1;
    size += color.length;
    parts.push(color.buffer as ArrayBuffer);
    prim.attributes.COLOR_0 =
      g.accessors.push({
        bufferView: view,
        componentType: 5121,
        normalized: true,
        type: "VEC4",
        count: color.length / 4,
      }) - 1;
  }
  function append(file: Blob, n: string) {
    const index =
      g.bufferViews.push({
        buffer: 0,
        byteOffset: size,
        byteLength: file.size,
      }) - 1;
    const pad = (4 - (file.size % 4)) % 4;
    parts.push(file, new Uint8Array(pad));
    size += file.size + pad;
    return (
      g.textures.push({
        source:
          g.images.push({ bufferView: index, mimeType: "image/png", name: n }) -
          1,
      }) - 1
    );
  }
  const sets: Record<string, number> = {};
  for (const mode of ["tree", "rock"].includes(name)
    ? [secondary]
    : ["Metal", secondary]) {
    progress(
      "製作 " + mode + " · " + r.res + " px",
      mode === "Metal" ? 24 : 48,
    );
    const key = [
      mode,
      p.seed,
      p.tone,
      r.res,
      r.cut,
      r.scratch,
      r.grit,
      r.dirt,
      r.grain,
    ].join("/");
    if (!cache.has(key)) {
      const maps: Files = {};
      await surface(p, mode, signal, maps);
      signal.throwIfAborted();
      if (cache.size >= 2) cache.delete(cache.keys().next().value!);
      cache.set(key, maps);
    }
    Object.assign(files, cache.get(key));
    sets[mode] = g.images.length;
    for (const key of ["BaseColor", "Normal", "ORM"]) {
      const n = mode + "-" + key + ".png";
      append(files[n], n);
    }
  }
  let glow = -1;
  if (g.materials.some((m: any) => m.name === "Soul")) {
    const c = canvas(r.res),
      ctx = c.getContext("2d")!;
    ctx.fillStyle = style === 2 ? "#ffc581" : "#a6ffff";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 14;
    for (let i = -c.width; i < c.width; i += 128) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(c.width + i, c.height);
      ctx.stroke();
    }
    files["Emission.png"] = await png(c);
    c.width = 1;
    glow = append(files["Emission.png"], "Emission.png");
  }
  for (const m of g.materials) {
    const key = m.name,
      metal = metals.includes(key),
      trim = ["Brass", "Bronze"].includes(key);
    const tint = trim
      ? ["Brass", "Steel", "Bronze"][r.trim]
      : metal
        ? [key, key, "Bronze", "Brass"][r.finish]
        : key;
    const col = palette[tint] || palette.Steel,
      idx = sets[metal ? "Metal" : secondary],
      tone = (r.hue - 50) / 200;
    const rgb = [0, 1, 2].map((i) =>
      Math.min(
        1,
        (parseInt(col.slice(2 * i, 2 * i + 2), 16) / 255) ** 2.2 *
          (1 + (1 - i) * tone) *
          (style === 1 ? 0.81 : style === 2 ? 1.24 : 1) *
          (key === "Night" && r.finish > 1 ? 0.32 : 1),
      ),
    );
    const rough = metal
      ? Math.min(1, p.tone / 100 + (r.finish === 1 ? 0.33 : 0.06))
      : 0.66 + p.tone / 300;
    m.pbrMetallicRoughness = {
      baseColorFactor: [...rgb, 1],
      baseColorTexture: { index: idx },
      metallicFactor: metal ? r.metal / 100 : 0,
      roughnessFactor: rough,
      metallicRoughnessTexture: { index: idx + 2 },
    };
    m.normalTexture = { index: idx + 1, scale: style === 2 ? 0.55 : 1 };
    m.occlusionTexture = { index: idx + 2 };
    delete m.extensions;
    if (key === "Soul") {
      m.normalTexture.scale = 0.08;
      m.pbrMetallicRoughness.roughnessFactor = 0.19;
      m.emissiveTexture = { index: glow };
      m.emissiveFactor = (
        style === 1
          ? [0.9, 0.31, 0.022]
          : style === 2
            ? [0.96, 0.35, 0.11]
            : [0.01, 0.81, 1]
      ).map((v) => (v * r.glow) / 100);
    }
  }
  delete g.extensionsUsed;
  g.buffers = [{ byteLength: size }];
  const j = new TextEncoder().encode(JSON.stringify(g)),
    l = Math.ceil(j.length / 4) * 4;
  const file = new Blob(
    [
      new Uint32Array([0x46546c67, 2, 28 + l + size, l, 0x4e4f534a]),
      j,
      new Uint8Array(l - j.length).fill(32),
      new Uint32Array([size, 0x004e4942]),
      ...parts,
    ],
    { type: "model/gltf-binary" },
  );
  if (file.size > 30 * MB) throw Error("模型超出安全容量 30 MiB，請調整配方");
  progress("讀取模型與 PBR", 73);
  return {
    name,
    file,
    bones: undefined,
    clips: undefined,
    dimensions: dims,
    components: enabled,
    textures: g.images.length,
    loadStart: performance.now(),
  };
}
// Split self-contained GLB into a portable sibling .gltf, .bin and maps.
export async function external(file: Blob) {
  const raw = await file.arrayBuffer(),
    { g, base } = read(raw);
  if (!Array.isArray(g.images) || !g.images.length)
    throw Error("模型沒有內嵌圖像");
  const f: Files = {};
  let end = raw.byteLength - base;
  for (const [i, im] of g.images.entries()) {
    const v = g.bufferViews[im.bufferView];
    end = Math.min(end, v.byteOffset);
    const n = "texture" + i + ".png";
    f[n] = file.slice(
      base + v.byteOffset,
      base + v.byteOffset + v.byteLength,
      "image/png",
    );
    im.uri = n;
    delete im.bufferView;
  }
  g.bufferViews = g.bufferViews.filter((v: any) => (v.byteOffset || 0) < end);
  g.buffers = [{ uri: "mesh.bin", byteLength: end }];
  f["mesh.bin"] = file.slice(base, base + end);
  f["model.gltf"] = new Blob([JSON.stringify(g)]);
  return pack(f);
}
