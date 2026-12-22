import { canvas, png, random } from "./art";
import type { Params } from "./glb";
import type { Files } from "./store";
export const palette: Record<string, string> = {
  Steel: "acbbca",
  Edge: "dae3ec",
  Night: "394762",
  Brass: "edb257",
  Bronze: "b36b43",
  Hide: "773b29",
  Wine: "a32a3c",
  Soul: "50fafa",
  Wood: "8e4e2c",
  Ash: "b06b39",
  Stone: "807a80",
  Slate: "656273",
  Tile: "325473",
  Bark: "70442e",
  Jade: "143f37",
  Leaf: "326c50",
  Moss: "657238",
  Granite: "696170",
};
export const metals = ["Steel", "Edge", "Night", "Brass", "Bronze"];
const clamp = (x: number) => Math.max(0, Math.min(1, x));
export async function surface(
  p: Params,
  mode: string,
  signal: AbortSignal,
  files: Files,
) {
  const r = p.forge!,
    n = r.res / 4,
    N = n * n,
    rand = random(p.seed + 293),
    c = canvas(n),
    ctx = c.getContext("2d")!,
    height = new Float32Array(N),
    tone = new Float32Array(N),
    wear = new Float32Array(N);
  const metal = mode === "Metal",
    wood = mode === "Wood" || mode === "Bark",
    stone = mode === "Stone";
  const relief = new Image();
  if (metal) {
    relief.src = "./forge/relief.png";
    await relief.decode();
    ctx.drawImage(relief, 0, 0, n, n);
  }
  const baked = ctx.getImageData(0, 0, n, n).data;
  ctx.clearRect(0, 0, n, n);
  ctx.strokeStyle = "#fff";
  for (let i = 0; i < r.scratch * 2; i++) {
    const x = rand() * n,
      y = rand() * n,
      dx = (rand() - 0.5) * n * 0.27,
      dy = (rand() - 0.5) * n * 0.07;
    ctx.lineWidth = ((rand() + 0.22) * n) / 350;
    for (const a of [-n, 0, n])
      for (const b of [-n, 0, n]) {
        ctx.beginPath();
        ctx.moveTo(x + a, y + b);
        ctx.lineTo(x + a + dx, y + b + dy);
        ctx.stroke();
      }
  }
  const lines = ctx.getImageData(0, 0, n, n).data;
  function octave(k: number) {
    const q = Float32Array.from({ length: k * k }, () => rand() - 0.5);
    return (x: number, y: number) => {
      const u = (x * k) / n,
        v = (y * k) / n,
        i = u | 0,
        j = v | 0,
        a = u - i,
        b = v - j;
      const s = (x: number, y: number) => q[(y % k) * k + (x % k)];
      return (
        (s(i, j) * (1 - a) + s(i + 1, j) * a) * (1 - b) +
        (s(i, j + 1) * (1 - a) + s(i + 1, j + 1) * a) * b
      );
    };
  }
  const wide = octave(5),
    mid = octave(16),
    fine = octave(53),
    sin = Math.sin,
    tau = 2 * Math.PI;
  for (let i = 0; i < N; i++) {
    const x = i % n,
      y = (i / n) | 0,
      u = ((r.grain ? y : x) / n) * tau,
      v = ((r.grain ? x : y) / n) * tau;
    const a = wide(x, y),
      b = mid(x, y),
      d = fine(x, y),
      noise = rand() - 0.5,
      scar = lines[i * 4 + 3] / 255;
    const fiber = sin(
      19 * u + 1.6 * sin(v) + sin(3 * v) + a * 3 + sin(3 * u - v) * 2,
    );
    const mark = metal
      ? noise * 0.043 + d * 0.06 + sin((y * 13 * tau) / n) * 0.018 - scar * 0.45
      : wood
        ? (fiber * 0.09 +
            sin(u * 87 + fiber * 3) * 0.048 +
            noise * 0.053 +
            a * 0.14) *
          (mode === "Bark" ? 1.65 : 1)
        : stone
          ? a * 0.31 + b * 0.24 + ((d * 0.27 + noise * 0.14) * r.grit) / 50
          : mode === "Cloth"
            ? 0.086 * (sin(64 * u) + sin(64 * v))
            : b * 0.16 + d * 0.22 + noise * 0.11;
    height[i] = mark;
    const patina = clamp(((-a - b * 0.46 - 0.09) * r.dirt) / 25);
    wear[i] = patina;
    tone[i] = clamp(
      0.91 +
        mark * (wood ? 1.12 : 0.62) +
        a * 0.07 +
        d * 0.06 -
        patina * 0.38 +
        scar * 0.13,
    );
  }
  const big = canvas(r.res),
    out = big.getContext("2d")!;
  for (const channel of ["BaseColor", "Normal", "ORM"]) {
    signal.throwIfAborted();
    const img = ctx.createImageData(n, n),
      data = img.data;
    for (let i = 0; i < N; i++) {
      const j = i * 4,
        t = tone[i],
        a = wear[i],
        x = i % n,
        y = (i / n) | 0;
      let R = 255 * t,
        G = R * (1 - a * 0.12),
        B = R * (1 - a * 0.28);
      if (channel === "Normal") {
        let dx =
            (height[i + (x === 0 ? n - 1 : -1)] -
              height[i + (x === n - 1 ? 1 - n : 1)]) *
            1.4,
          dy = (height[(i + n) % N] - height[(i + N - n) % N]) * 1.4;
        if (metal) {
          dx += ((baked[j] - 128) * r.cut) / 7100;
          dy += ((baked[j + 1] - 128) * r.cut) / 7100;
        }
        const s = 127 / Math.hypot(dx, dy, 1);
        R = 128 + s * dx;
        G = 128 + s * dy;
        B = 128 + s;
      } else if (channel === "ORM") {
        R = 255 * clamp(1 + height[i] * 0.53 - a * 0.17);
        G =
          255 *
          clamp(
            (metal ? 0.54 + p.tone / 260 : 0.84) + a * 0.23 - height[i] * 0.39,
          );
        B = metal ? 255 * (1 - 0.67 * a) : 0;
      }
      data[j] = R;
      data[j + 1] = G;
      data[j + 2] = B;
      data[j + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 4; x++) out.drawImage(c, x * n, y * n);
    files[mode + "-" + channel + ".png"] = await png(big);
  }
  big.width = c.width = 1;
}
