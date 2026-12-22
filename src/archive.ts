// Small ZIP32 subset. Keep file payloads as Blob parts, bound inflation before committing anything.
import { Inflate } from "fflate";
import type { Files } from "./store";
export const MB = 1024 * 1024,
  limit = 128 * MB;
export function check(ok: unknown, msg = "格式錯誤或檔案損壞"): asserts ok {
  if (!ok) throw Error(msg);
}
export function safe(path: string) {
  check(
    path.length > 0 &&
      path.length <= 240 &&
      path
        .split("/")
        .every(
          (p) =>
            p &&
            p.trim() === p &&
            !p.startsWith(".") &&
            !/[\\:\x00-\x1f%?#]/.test(p) &&
            !["constructor", "prototype", "__proto__"].includes(p),
        ),
    "不安全的路徑或檔名",
  );
  return path.normalize("NFC").toLowerCase();
}
const crcTable = Uint32Array.from({ length: 256 }, (_, x) => {
  for (let i = 0; i < 8; i++) x = x & 1 ? 0xedb88320 ^ (x >>> 1) : x >>> 1;
  return x;
});
async function crc(b: Blob) {
  let v = -1;
  for (let off = 0; off < b.size; off += MB) {
    const a = new Uint8Array(await b.slice(off, off + MB).arrayBuffer());
    for (let j = 0; j < a.length; j++)
      v = crcTable[(v ^ a[j]) & 255] ^ (v >>> 8);
  }
  return (v ^ -1) >>> 0;
}
const header = (bytes: number, magic: number) => {
  const v = new DataView(new ArrayBuffer(bytes));
  v.setUint32(0, magic, true);
  return v;
};
export async function pack(files: Files) {
  const payload: BlobPart[] = [],
    index: BlobPart[] = [];
  let offset = 0,
    total = 0;
  const count = Object.keys(files).length;
  check(count <= 4096, "超過 4096 個檔案，請分批匯出");
  for (const [path, b] of Object.entries(files)) {
    safe(path);
    const name = new TextEncoder().encode(path),
      sum = await crc(b);
    const local = header(30, 0x04034b50),
      entry = header(46, 0x02014b50);
    for (const d of [local, entry]) {
      const extra = d === entry ? 2 : 0;
      d.setUint16(4, 20, true);
      d.setUint16(4 + extra, 20, true);
      d.setUint16(6 + extra, 2048, true);
      d.setUint16(12 + extra, 33, true);
      d.setUint32(14 + extra, sum, true);
      d.setUint32(18 + extra, b.size, true);
      d.setUint32(22 + extra, b.size, true);
      d.setUint16(26 + extra, name.length, true);
    }
    entry.setUint32(42, offset, true);
    payload.push(local.buffer, name, b);
    index.push(entry.buffer, name);
    offset += 30 + name.length + b.size;
    total += 46 + name.length;
    check(
      offset + total + 22 <= limit,
      "封包超過 128 MiB，請依專案或選取項目分批備份",
    );
  }
  const end = header(22, 0x06054b50);
  end.setUint16(8, count, true);
  end.setUint16(10, count, true);
  end.setUint32(12, total, true);
  end.setUint32(16, offset, true);
  return new Blob([...payload, ...index, end.buffer], {
    type: "application/zip",
  });
}
export async function unpack(zip: Blob) {
  check(zip.size <= limit && zip.size >= 22, "ZIP 過大或不完整");
  const end = new DataView(await zip.slice(-22).arrayBuffer());
  check(
    end.getUint32(0, true) === 0x06054b50 && end.getUint32(4, true) === 0,
    "僅支援無註解的單卷 ZIP32",
  );
  const count = end.getUint16(10, true),
    start = end.getUint32(16, true);
  check(
    count &&
      count <= 4096 &&
      count === end.getUint16(8, true) &&
      start + end.getUint32(12, true) === zip.size - 22 &&
      zip.size - start < 4 * MB,
  );
  const dir = new DataView(await zip.slice(start, -22).arrayBuffer());
  const decode = new TextDecoder("utf-8", { fatal: true });
  let cursor = 0,
    budget = 0;
  const seen = new Set<string>(),
    files: Files = Object.create(null);
  for (let i = 0; i < count; i++) {
    const u = (n: number) => dir.getUint16(cursor + n, true),
      v = (n: number) => dir.getUint32(cursor + n, true);
    check(
      v(0) === 0x02014b50 && !(u(8) & ~0x80e) && [0, 8].includes(u(10)),
      "ZIP 加密或壓縮方式不受支援",
    );
    const path = decode.decode(new Uint8Array(dir.buffer, cursor + 46, u(28))),
      canonical = safe(path);
    check(!seen.has(canonical), "ZIP 含重複檔案");
    seen.add(canonical);
    const len = v(24),
      size = v(20),
      pos = v(42);
    budget += len;
    check(len <= 32 * MB && budget <= limit, "ZIP 解壓容量超限");
    const h = new DataView(await zip.slice(pos, pos + 30).arrayBuffer());
    check(
      h.getUint32(0, true) === 0x04034b50 &&
        h.getUint16(8, true) === u(10) &&
        h.getUint16(6, true) === u(8) &&
        h.getUint16(26, true) === u(28),
    );
    check(
      decode.decode(
        await zip.slice(pos + 30, pos + 30 + u(28)).arrayBuffer(),
      ) === path,
    );
    const off = pos + 30 + u(28) + h.getUint16(28, true);
    check(off + size <= start);
    let b = zip.slice(off, off + size);
    if (u(10) === 8) {
      let expanded = 0;
      const parts: BlobPart[] = [];
      const inflate = new Inflate((chunk) => {
        expanded += chunk.length;
        check(expanded <= len, "ZIP 展開超限");
        parts.push(chunk.slice().buffer);
      });
      for (let p = 0; p < size; p += 8192)
        inflate.push(
          new Uint8Array(await b.slice(p, p + 8192).arrayBuffer()),
          p + 8192 >= size,
        );
      b = new Blob(parts);
    }
    check(b.size === len && (await crc(b)) === v(16), "ZIP 校驗失敗");
    files[path] = b;
    cursor += 46 + u(28) + u(30) + u(32);
  }
  check(cursor === dir.byteLength);
  return files;
}
