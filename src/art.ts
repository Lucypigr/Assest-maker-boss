export function canvas(w: number, h = w) {
  let c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}
export function random(seed: number) {
  let x = seed | 0;
  return () => (x = (Math.imul(1664525, x) + 1013904223) >>> 0) / 4294967296;
}
type C = CanvasRenderingContext2D;
export const png = (c: HTMLCanvasElement) =>
  new Promise<Blob>((ok, no) =>
    c.toBlob((b) => (b ? ok(b) : no(Error("PNG 編碼失敗，請降低尺寸")))),
  );
export async function pbr(
  kind: number,
  seed: number,
  strength: number,
  n = 512,
  signal?: AbortSignal,
) {
  const r = random(seed),
    h = new Float32Array(n * n),
    grit = h.slice(),
    pi = Math.PI * 2;
  function noise(size: number) {
    let a = Float32Array.from({ length: size ** 2 }, () => r() - 0.5);
    return (x: number, y: number) => {
      let u = x * size,
        v = y * size,
        i = Math.floor(u),
        j = Math.floor(v),
        s = u - i,
        t = v - j;
      s *= s * (3 - 2 * s);
      t *= t * (3 - 2 * t);
      const k = (i: number, j: number) =>
        a[((i + size) % size) + size * ((j + size) % size)];
      return (
        (k(i, j) * (1 - s) + k(i + 1, j) * s) * (1 - t) +
        (k(i, j + 1) * (1 - s) + k(i + 1, j + 1) * s) * t
      );
    };
  }
  const oct = [4, 8, 16, 32, 64, 128, 256].map(noise);
  const cells = Array.from({ length: 24 }, () => [r(), r(), r()]);
  for (let i = 0; i < h.length; i++) {
    if (i % 16384 === 0) {
      signal?.throwIfAborted();
      await new Promise((ok) => setTimeout(ok, 0));
    }
    let x = ((i % n) / n + 0.118) % 1,
      y = (Math.floor(i / n) / n + 0.166) % 1,
      f = 0;
    for (let j = 0; j < 7; j++) f += oct[j](x, y) * 0.64 ** j;
    let g = oct[6](x, y),
      v = f * 0.16;
    if (kind === 0) {
      const u = ((x + Math.floor(y * 3) / 6) * 3) % 1,
        b = (y * 3) % 1,
        d = Math.min(u, 1 - u, b, 1 - b);
      const riv = Math.hypot(
        Math.min(u, 1 - u) - 0.081,
        Math.min(b, 1 - b) - 0.081,
      );
      v +=
        oct[6](x, y) * 0.085 +
        Math.min(0.024, d) * 11 +
        Math.max(0, 0.043 - riv) * 5 +
        0.035 * Math.sin(pi * 79 * y + f);
    } else if (kind === 1) {
      let a = 2,
        b = 2,
        t = 0;
      for (let [u, w, c] of cells) {
        let dx = x - u + f * 0.032,
          dy = y - w + g * 0.009;
        let d = (dx - Math.round(dx)) ** 2 + (dy - Math.round(dy)) ** 2;
        if (d < a) {
          b = a;
          a = d;
          t = c;
        } else if (d < b) b = d;
      }
      v += Math.min(0.004, b - a) * 89 + 0.22 * t + 0.09 * g;
    } else {
      let b = (x * 5) % 1,
        z = pi * (31 * x + 1.7 * f + 0.41 * Math.sin(pi * 3 * y));
      v +=
        0.115 * Math.sin(z) +
        0.034 * Math.cos(z * 4) +
        Math.min(0.045, b, 1 - b) * 5 +
        0.046 * Math.cos((pi * Math.floor(x * 5)) / 5) +
        0.081 * g;
    }
    h[i] = v;
    grit[i] = g;
  }
  const maps = Array.from({ length: 4 }, () => canvas(n)),
    data = maps.map((c) => c.getContext("2d")!.createImageData(n, n));
  const put = (k: number, i: number, a: number, b = a, c = a) =>
    data[k].data.set([a, b, c, 255], i * 4);
  const base = [
    [128, 147, 166],
    [120, 115, 126],
    [136, 78, 48],
  ][kind];
  for (let i = 0; i < h.length; i++) {
    if (i % 16384 === 0) {
      signal?.throwIfAborted();
      await new Promise((ok) => setTimeout(ok, 0));
    }
    let x = i % n,
      y = i - x,
      H = (u: number, v: number) => h[((u + n) % n) + ((v + n * n) % (n * n))];
    let a = ((H(x - 1, y) - H(x + 1, y)) * strength) / 42,
      b = ((H(x, y + n) - H(x, y - n)) * strength) / 42,
      l = 127 / Math.hypot(a, b, 1);
    let v = 0.51 + h[i] * 1.14 + grit[i] * 0.19;
    put(0, i, base[0] * v, base[1] * v, base[2] * v);
    put(1, i, 128 + a * l, 128 + b * l, 128 + l);
    put(2, i, [112, 233, 198][kind] - 82 * h[i] + grit[i] * 56);
    put(3, i, kind ? 0 : 255);
  }
  maps.forEach((c, i) => c.getContext("2d")!.putImageData(data[i], 0, 0));
  return maps;
}
function path(
  c: C,
  d: string,
  fill: string | CanvasGradient,
  stroke = "#151425",
  w = 4,
) {
  let p = new Path2D(d);
  c.fillStyle = fill;
  c.fill(p);
  if (w) {
    c.lineJoin = "round";
    c.strokeStyle = stroke;
    c.lineWidth = w;
    c.stroke(p);
  }
}
function glow(c: C, x: number, y: number, s: number, col: string) {
  if (s <= 0) return;
  let g = c.createRadialGradient(x, y, 0, x, y, s);
  g.addColorStop(0, col);
  g.addColorStop(1, col.slice(0, 7) + "00");
  c.fillStyle = g;
  c.fillRect(x - s, y - s, 2 * s, 2 * s);
}
function grad(c: C, ...cols: string[]) {
  let g = c.createLinearGradient(-80, -80, 70, 86);
  cols.forEach((k, i) => g.addColorStop(i / (cols.length - 1), k));
  return g;
}
const colors = ["#ff6119", "#41cbff", "#ac73ff"];
function shard(c: C, s: number, h: number, col: string) {
  path(
    c,
    `M0 0 L${-s} ${-h * 0.63} L0 ${-h} L${s} ${-h * 0.54} Z`,
    col,
    "#ddffff",
    1,
  );
  path(c, `M0 0 L${-s} ${-h * 0.63} L0 ${-h} Z`, "#ffffffbb", "", 0);
  path(c, `M0 0 L${s} ${-h * 0.54} L2 ${-h * 0.68} Z`, "#1740acaa", "", 0);
}
export function icons(seed: number, scale: number, n: number) {
  const atlas = canvas(n * 3, n * 2),
    list = [];
  for (let i = 0; i < 6; i++) {
    let r = random(seed + i),
      tile = canvas(n),
      c = tile.getContext("2d")!;
    c.scale(n / 256, n / 256);
    c.translate(128, 128);
    c.scale(scale / 100, scale / 100);
    let gold = grad(c, "#85442c", "#ffec96", "#bd7235", "#fff3a7", "#663528"),
      steel = grad(c, "#1b2444", "#acdbec", "#34476d", "#13203d", "#6285a2"),
      a = colors[i - 3] || "#49eacf";
    glow(c, 0, 0, 114, a + "70");
    for (let j = 0; j < 28; j++) {
      let x = r() * 204 - 102,
        y = r() * 184 - 92;
      if (Math.hypot(x, y) < 109) {
        glow(c, x, y, 7, a);
        c.fillStyle = "#fffdd6";
        c.fillRect(x, y, 2, 2);
      }
    }
    if (i === 0) {
      c.rotate(0.74);
      path(c, "M-9 40H9V114H-9Z", "#772d36");
      for (let y = 49; y < 111; y += 10)
        path(c, `M-10 ${y}l20 -7v5l-20 7Z`, gold, "", 0);
      path(c, "M0 -140L21 -91L16 12L28 35H-28L-16 12L-21 -91Z", steel);
      path(c, "M0 -135L-17 -89L-12 11L0 25Z", "#e4ffff", "", 0);
      path(c, "M0 -89L5 -4L0 16L-5 -4Z", a, "#174461", 2);
      path(
        c,
        "M0 15L49 34L76 3L65 48L0 58L-65 48L-76 3L-49 34Z M0 101L16 119L0 137L-16 119Z",
        gold,
      );
      path(c, "M0 13L19 39L0 66L-19 39Z", a);
    } else if (i === 1) {
      path(
        c,
        "M-60 -74L-37 -94L0 -67L37 -94L60 -74L69 18L46 89L0 109L-46 89L-69 18Z",
        steel,
      );
      for (let s of [-1, 1]) {
        c.save();
        c.scale(s, 1);
        path(c, "M0 -49L55 -85L87 -74L111 -19L72 -28L50 -8L0 19Z", steel);
        path(c, "M43 -64L81 -91L114 -24L75 -38L52 -17L80 -50Z", gold);
        for (let y = 0; y < 3; y++)
          path(c, `M0 ${5 + y * 28}l59 -32l-10 22l-49 28Z`, gold, "#3a2231", 2);
        c.restore();
      }
      path(c, "M0 -48L22 -16L0 22L-22 -16Z", a);
    } else if (i === 2) {
      c.rotate(0.32);
      path(c, "M-26 -103H26V-42C134 43 53 104 0 104S-134 43 -26 -42Z", steel);
      path(
        c,
        "M-62 15Q-35 -8 0 10T62 15C93 115 -92 115 -62 15Z",
        grad(c, "#fff", "#ff6697", "#cc164b", "#530f40"),
        "#ffb187",
        3,
      );
      path(
        c,
        "M-34 -91H34V-67H-34Z M-28 -49L0 -28L28 -49L33 -34L0 0L-33 -34Z",
        gold,
      );
      path(c, "M-48 3Q-74 39 -45 68Q-56 31 -35 13Z", "#ffffffab", "", 0);
      for (let k = 0; k < 8; k++)
        glow(c, r() * 67 - 33, 20 + r() * 47, 5, "#fffac7");
    } else if (i === 3) {
      path(
        c,
        "M-5 108Q-104 87 -78 -25Q-55 19 -43 6Q-65 -25 4 -115Q-5 -64 27 -36Q62 -10 51 13Q74 3 71 -39Q116 83 -5 108Z",
        grad(c, "#ffeb82", "#ff651b", "#d51921", "#71102a"),
        "#ffbf45",
        4,
      );
      path(
        c,
        "M0 97Q-60 77 -42 22Q-4 66 -11 -42Q79 66 0 97Z",
        "#ffdf49",
        "#ff9333",
      );
      path(c, "M0 86Q-19 67 7 28Q33 67 0 86Z", "#fffde0", "", 0);
    } else if (i === 4) {
      for (let j = -2; j <= 2; j++) {
        c.save();
        c.translate(j * 9, 58);
        c.rotate(j * 0.49);
        shard(c, 23, 167 - Math.abs(j) * 34, a);
        c.restore();
      }
      shard(c, 28, 62, "#abfcff");
    } else {
      for (let j = 0; j < 2; j++) {
        c.rotate(Math.PI);
        path(c, "M-97 22Q-120 -39 -46 -86L-69 -47L-44 -54Z", a, "#d5aaff", 2);
      }
      path(
        c,
        "M15 -109L-77 22L-13 10L-48 113L79 -33L18 -19L76 -109Z",
        grad(c, "#a36bff", "#fff", "#d3a9ff", "#6631fc"),
        "#6a26c9",
        8,
      );
      path(
        c,
        "M29 -101L-54 7L-3 1L-31 84L57 -19L7 -8L57 -101Z",
        "#fffce4",
        "",
        0,
      );
    }
    atlas.getContext("2d")!.drawImage(tile, (i % 3) * n, Math.floor(i / 3) * n);
    list.push(tile);
  }
  return { atlas, list };
}
export function effect(k: number, seed: number, power: number) {
  const sheet = canvas(1024, 1024),
    c = sheet.getContext("2d")!,
    color = colors[k];
  for (let f = 0; f < 16; f++) {
    const t = f / 15,
      r = random(seed),
      fade = 1 - t,
      q = Math.sin(t * Math.PI);
    c.save();
    c.translate((f % 4) * 256 + 128, Math.floor(f / 4) * 256 + 142);
    c.beginPath();
    c.rect(-128, -142, 256, 256);
    c.clip();
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = Math.min(1, fade * 3);
    c.save();
    c.scale(1, 0.35);
    glow(c, 0, 0, 119, color + "44");
    c.strokeStyle = color;
    c.lineWidth = 4 * fade;
    c.beginPath();
    c.arc(0, 0, 16 + 99 * (1 - fade ** 3), 0, Math.PI * 2);
    c.stroke();
    c.restore();
    if (k === 0) {
      for (let j = 0; j < power * 1.6; j++) {
        let a = r() * 6.283,
          u = r(),
          v = (t + u * 0.29) * 0.82,
          x = Math.cos(a) * v * (45 + r() * 109) + Math.sin(v * 12 + a) * 9,
          y = Math.sin(a) * 32 * v - v * (54 + r() * 84) + 26 * v * v;
        let s = (11 + r() * 23) * (1 - v);
        if (j % 4 === 1 && s > 0) {
          c.save();
          c.translate(x, y);
          c.rotate(Math.sin(a) * 0.51);
          const g = c.createLinearGradient(0, 0, 0, -2 * s);
          g.addColorStop(0, "#ffab39c6");
          g.addColorStop(0.48, "#ff480495");
          g.addColorStop(1, "#ff170000");
          path(
            c,
            `M0 0 Q${-s} ${-s} ${0.63 * s} ${-2.53 * s} Q${s * 0.29} ${-s * 0.42} 0 0`,
            g,
            "",
            0,
          );
          c.restore();
        }
        glow(c, x, y, s * 1.45, "#ed2508bb");
        glow(c, x, y, s * 0.75, "#ff9c1acc");
        if (j % 3 === 0) glow(c, x + 11 * Math.cos(a), y - 21, 3, "#ffef94");
      }
    } else if (k === 1) {
      for (let j = 0; j < 9; j++) {
        c.save();
        c.rotate((j * 6.283) / 9);
        c.strokeStyle = "#7bd8ff";
        c.lineWidth = 1.7 * fade;
        c.beginPath();
        c.moveTo(0, 0);
        let d = (0.18 + 0.82 * Math.min(1, t * 4)) * 102;
        c.lineTo(d * 0.31, 7);
        c.lineTo(d * 0.62, -6);
        c.lineTo(d * 0.73, 4);
        c.lineTo(d, 1);
        c.stroke();
        c.restore();
      }
      for (let j = 0; j < power / 2; j++) {
        let a = r() * 6.28,
          u = r(),
          v = Math.max(0, t - 0.22),
          d = (0.1 + v * 1.36) * (39 + 62 * u);
        c.save();
        c.translate(
          Math.cos(a) * d,
          Math.sin(a) * d * 0.69 - v * 96 + v * v * 159,
        );
        c.rotate(a + 1.57 + v * (u - 0.5) * 9);
        shard(
          c,
          2 + u * 7,
          (18 + 52 * u) * Math.min(1, 0.2 + t * 6) * fade,
          color,
        );
        c.restore();
      }
    } else {
      for (let j = 0; j < Math.round(power / 8); j++) {
        let a = r() * 6.28,
          d = r() * 52 + 56;
        c.beginPath();
        c.moveTo(0, 0);
        for (let m = 1; m <= 12; m++) {
          let x = j ? (Math.cos(a + f * 0.33) * d * m) / 12 : 0,
            y = j ? ((Math.sin(a + f * 0.33) * d * m) / 12) * 0.85 : -m * 12;
          c.lineTo(x + Math.sin(f * 3 + r() * 17) * 11, y + r() * 12 - 6);
        }
        c.strokeStyle = color + "77";
        c.lineWidth = 8 * fade;
        c.stroke();
        c.strokeStyle = "#f9ebff";
        c.lineWidth = (j ? 1.6 : 4) * fade;
        c.stroke();
      }
    }
    glow(
      c,
      0,
      0,
      (k === 2 ? 28 + Math.abs(Math.cos(t * 11)) * 39 : 83 * fade) + 2,
      "#fff3cd",
    );
    glow(c, 0, 0, 27 * fade + 1, "#ffffff");
    c.restore();
  }
  return sheet;
}
export function dungeon(seed: number, count: number) {
  const r = random(seed),
    w = 25,
    h = 17,
    grid = Array.from({ length: h }, () => Array<number>(w).fill(0));
  let x = 3,
    y = 3;
  function room(a: number, b: number) {
    for (let j = b - 2; j <= b + 2; j++)
      for (let i = a - 2; i <= a + 2; i++) grid[j][i] = 1;
  }
  room(x, y);
  for (let k = 0; k < count; k++) {
    let a = k === count - 1 ? w - 4 : 3 + Math.floor(r() * (w - 6)),
      b = k === count - 1 ? h - 4 : 3 + Math.floor(r() * (h - 6));
    while (x !== a) {
      grid[y][x] = 1;
      x += Math.sign(a - x);
    }
    while (y !== b) {
      grid[y][x] = 1;
      y += Math.sign(b - y);
    }
    room(a, b);
  }
  grid[y][x] = 2;
  for (let j = 2; j < h - 2; j++)
    for (let i = 2; i < w - 2; i++) {
      if (
        r() < 0.066 &&
        !(i === 3 && j === 3) &&
        grid[j][i] === 1 &&
        grid
          .slice(j - 1, j + 2)
          .every((row) => row.slice(i - 1, i + 2).every((t) => t === 1))
      )
        grid[j][i] = 3;
    }
  const mask = (i: number, j: number) =>
    [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0],
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ].reduce((n, [a, b], k) => n + (grid[j + b]?.[i + a] ? 1 << k : 0), 0);
  const tiles = grid.map((row, j) =>
    row.map((v, i) =>
      v === 0 ? mask(i, j) : v === 1 ? 256 + Math.floor(r() * 4) : 258 + v,
    ),
  );
  const atlas = canvas(16 * 32, 17 * 32),
    c = atlas.getContext("2d")!;
  const rect = (x: number, y: number, w: number, h: number, col: string) => {
    c.fillStyle = col;
    c.fillRect(x, y, w, h);
  };
  for (let id = 0; id < 262; id++) {
    c.save();
    c.translate((id % 16) * 32, Math.floor(id / 16) * 32);
    rect(0, 0, 32, 32, "#10121e");
    if (id < 256 && id) {
      rect(0, 0, 32, 32, "#27283c");
      for (let j = 0; j < 4; j++) {
        if (id & (1 << j)) {
          rect(0, 0, 32, 11, "#131424");
          for (let b = 0; b < 2; b++) {
            rect(16 * b, 0, 15, 9, "#51536a");
            rect(16 * b, 1, 15, 2, "#868493");
            rect(16 * b, 7, 15, 2, "#363349");
          }
        } else if (id & (16 << j)) {
          rect(0, 0, 10, 10, "#51536a");
          rect(0, 0, 9, 2, "#868493");
          rect(0, 0, 2, 9, "#868493");
        }
        c.translate(32, 0);
        c.rotate(Math.PI / 2);
      }
    } else if (id >= 256) {
      rect(1, 1, 31, 31, ["#555268", "#514f63", "#59596b", "#5a596b"][id % 4]);
      rect(1, 1, 31, 2, "#706d7e");
      rect(1, 28, 31, 4, "#393a4d");
      for (let i = 0; i < 37; i++)
        rect(
          (3 + r() * 25) | 0,
          (4 + r() * 23) | 0,
          (r() * 4 + 1) | 0,
          2,
          i % 2 ? "#ffffff0d" : "#0000001a",
        );
      if (id === 260) {
        rect(3, 2, 26, 28, "#191724");
        rect(6, 5, 20, 25, "#a45c36");
        for (let j = 0; j < 3; j++) rect(7, 8 + j * 8, 18, 2, "#402939");
        glow(c, 16, 16, 15, "#ffbe42");
      }
      if (id === 261) {
        rect(2, 3, 28, 28, "#202333");
        rect(4, 1, 24, 20, "#aa947b");
        rect(6, 4, 20, 16, "#695765");
        rect(14, 5, 4, 14, "#bc9161");
      }
    }
    c.restore();
  }
  return {
    atlas,
    grid,
    tiles,
    w,
    h,
    start: [3, 3],
    exit: [x, y],
    tileSize: 32,
    solid: [0, 3],
    columns: 16,
  };
}
