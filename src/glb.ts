export type Params = {
  forge?: import("./recipe").Recipe;
  kind: number;
  seed: number;
  value: number;
  variant: number;
  tone: number;
};
export async function model(p: Params, signal: AbortSignal) {
  const name =
    p.kind === 1
      ? p.variant
        ? "thorn"
        : "vow"
      : p.kind === 2
        ? "chapel"
        : "sentinel";
  const res = await fetch("./" + name + ".glb", { signal });
  if (!res.ok) throw Error("GLB 載入失敗 " + res.status);
  const raw = await res.arrayBuffer(),
    len = new DataView(raw).getUint32(12, true);
  const gltf = JSON.parse(
    new TextDecoder().decode(new Uint8Array(raw, 20, len)),
  );
  const nodes = gltf.nodes,
    roots = gltf.scenes[0].nodes;
  let tint = p.tone / 100,
    variation = ((p.seed * 2654435761) >>> 0) / 4294967296;
  for (let m of gltf.materials) {
    let b = m.pbrMetallicRoughness;
    if (["Night", "Steel", "Slate", "Wine", "Tile", "Hide"].includes(m.name)) {
      const col = b.baseColorFactor;
      col[0] *= 0.55 + variation * 1.14;
      col[2] *= 1.35 - variation * 0.8;
      b.roughnessFactor = tint;
    }
    if (m.name === "Soul") {
      m.emissiveFactor = [0.06, 0.45 + variation * 0.55, 1 - variation * 0.82];
    }
  }
  for (const [i, n] of nodes.entries()) {
    if (n.name === "Blade") {
      n.scale = [0.81 + 0.4 * variation, p.value / 100, 1];
      n.translation = [0, 0.11 * (1 - p.value / 100), 0];
    }
    if (n.name === "Gear" && !p.variant && p.kind >= 3) {
      delete n.mesh;
      delete n.skin;
    }
    if (p.kind === 2) {
      if (n.name.startsWith("Lantern") && !p.variant)
        roots.splice(roots.indexOf(i), 1);
      else n.scale = [p.value / 100, 1, 1];
    }
  }
  if (p.kind >= 3) {
    // Blender exports the skinned parts under an identity transform. glTF expects world-space skins.
    const rig = nodes.find(
      (node: { name: string }) => node.name === "Armature",
    );
    if (rig && !rig.matrix && !rig.translation && !rig.rotation && !rig.scale) {
      rig.children = rig.children.filter((i: number) => {
        if (nodes[i].skin === undefined) return true;
        roots.push(i);
        return false;
      });
    }
  }
  if (p.kind === 3) {
    for (const a of gltf.animations) {
      for (const id of new Set<number>(
        a.samplers.map((s: { input: number }) => s.input),
      )) {
        const acc = gltf.accessors[id];
        if (acc.changed) continue;
        const v = gltf.bufferViews[acc.bufferView],
          times = new Float32Array(
            raw,
            28 + len + (v.byteOffset || 0) + (acc.byteOffset || 0),
            acc.count,
          );
        for (let j = 0; j < times.length; j++) times[j] *= 100 / p.value;
        acc.max = [times[times.length - 1]];
        acc.changed = true;
      }
    }
    for (const a of gltf.accessors) delete a.changed;
  }
  const json = new TextEncoder().encode(JSON.stringify(gltf)),
    l = Math.ceil(json.length / 4) * 4;
  const data = new Uint8Array(raw.byteLength - len + l);
  data.set(new Uint8Array(raw, 0, 20));
  data.fill(32, 20, 20 + l);
  data.set(json, 20);
  data.set(new Uint8Array(raw, 20 + len), 20 + l);
  const view = new DataView(data.buffer);
  view.setUint32(8, data.length, true);
  view.setUint32(12, l, true);
  return {
    file: new Blob([data], { type: "model/gltf-binary" }),
    name,
    bones: gltf.skins?.[0].joints.length,
    clips: gltf.animations?.map((a: { name: string }) => a.name),
  };
}
