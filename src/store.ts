import { validRecipe } from "./recipe";
import type { Params } from "./glb";
import { canvas } from "./art";
export type Files = Record<string, Blob>;
export type Meta = {
  asset_id: string;
  type: string;
  source: string;
  license: string;
  params?: Params;
  seed?: number;
  preview?: string;
  status: string;
  bytes: Record<string, number>;
  [key: string]: unknown;
};
export type Item = {
  id: string;
  spec: string;
  name: string;
  created: number;
  version: number;
  projects: string[];
  tags: string;
  favorite: boolean;
  review: string;
  size: number;
  thumb: string;
  meta: Meta;
  main: string;
};
export type Project = {
  id: string;
  name: string;
  style: string;
  palette: string;
  engine: string;
  platform: string;
  material: string;
  tile: string;
  pixel: string;
  scale: string;
  output: string;
};
export type Job = {
  id: string;
  owner: string;
  created: number;
  p: Params;
  projects: string[];
  state:
    "QUEUED" | "RUNNING" | "FAILED" | "COMPLETED" | "CANCELLED" | "INTERRUPTED";
  error?: string;
  result?: string;
};
type Tables = {
  items: Item;
  files: Files;
  jobs: Job;
  projects: Project;
  prefs: Params;
};
type Table = keyof Tables;
export const uuid = () => crypto.randomUUID();
export const json = (o: unknown) =>
  new Blob([JSON.stringify(o, null, 2)], { type: "application/json" });
export const errorText = (e: unknown) =>
  e instanceof DOMException && e.name === "QuotaExceededError"
    ? "裝置空間不足，請先備份並釋放空間。"
    : e instanceof Error
      ? e.message
      : String(e);
let db: IDBDatabase;
export const all = <T extends Table>(name: T) =>
  read<Tables[T][]>(name, (s) => s.getAll());
type Stored = Record<string, { data: ArrayBuffer; type: string }>;
// WebKit ephemeral stores can stall committing Blob values. Persist bytes + MIME instead.
export async function encodeFiles(files: Files) {
  const values: Stored = Object.create(null);
  for (const [n, b] of Object.entries(files))
    values[n] = { data: await b.arrayBuffer(), type: b.type };
  return values;
}
export async function get<T extends Table>(
  name: T,
  id: string,
): Promise<Tables[T] | undefined> {
  if (name === "files") {
    const data = await read<Stored | undefined>(name, (s) => s.get(id));
    if (!data) return;
    return Object.fromEntries(
      Object.entries(data).map(([n, b]) => [
        n,
        new Blob([b.data], { type: b.type }),
      ]),
    ) as Tables[T];
  }
  return read<Tables[T] | undefined>(name, (s) => s.get(id));
}
function read<T>(name: Table, fetch: (s: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((yes, no) => {
    const q = fetch(db.transaction(name).objectStore(name));
    q.onsuccess = () => yes(q.result);
    q.onerror = () => no(q.error);
  });
}
export function write(names: Table[], fn: (t: IDBTransaction) => void) {
  return new Promise<void>((yes, no) => {
    const t = db.transaction(names, "readwrite");
    t.oncomplete = () => yes();
    t.onabort = () => no(t.error || Error("交易未完成，未寫入資料"));
    try {
      fn(t);
    } catch (e) {
      t.abort();
      no(e);
    }
  });
}
export function put<K extends Table>(name: K, id: string, value: Tables[K]) {
  return write([name], (t) => t.objectStore(name).put(value, id));
}
export async function init() {
  db = await new Promise<IDBDatabase>((yes, no) => {
    const q = indexedDB.open("assetforge.studio", 1);
    q.onupgradeneeded = () => {
      for (const k of ["items", "files", "jobs", "projects", "prefs"])
        q.result.createObjectStore(k);
    };
    q.onsuccess = () => yes(q.result);
    q.onerror = () => no(q.error);
    q.onblocked = () => no(Error("請關閉舊分頁再開啟"));
  });
  db.onversionchange = () => db.close();
  // M00 keys remain untouched. Import only valid, missing settings.
  for (let n = 1; n <= 8; n++) {
    let p;
    try {
      p = JSON.parse(localStorage.getItem("forge" + n) || "null");
    } catch {
      continue;
    }
    if (p?.kind === n && valid(p) && !(await get("prefs", String(n))))
      await put("prefs", String(n), p);
  }
}
export const bounds = [
  [75, 145, 2],
  [75, 135, 2],
  [60, 160, 2],
  [60, 160, 2],
  [3, 16, 2],
  [10, 95, 3],
  [16, 60, 3],
  [75, 100, 2],
  [75, 135, 18],
];
export function valid(p: Params) {
  if (
    !p ||
    ![p.kind, p.value, p.variant, p.seed, p.tone].every(Number.isInteger)
  )
    return false;
  const a = bounds[p.kind - 1];
  return (
    !!a &&
    (p.kind !== 9 || validRecipe(p)) &&
    p.value >= a[0] &&
    p.value <= a[1] &&
    p.variant >= 0 &&
    p.variant < a[2] &&
    p.seed >= 0 &&
    p.seed <= 999999 &&
    p.tone >= 12 &&
    p.tone <= 98
  );
}
export async function decode(blob: Blob) {
  const img = new Image(),
    url = URL.createObjectURL(blob);
  try {
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function item(
  name: string,
  meta: Meta,
  files: Files,
  main: string,
  projects: string[],
): Promise<Item> {
  let thumb = "";
  const preview = files[meta.preview || "preview.png"];
  if (preview) {
    const img = await decode(preview),
      c = canvas(160, 120),
      s = Math.min(160 / img.width, 120 / img.height),
      w = s * img.width,
      h = s * img.height;
    c.getContext("2d")!.drawImage(img, (160 - w) / 2, (120 - h) / 2, w, h);
    thumb = c.toDataURL("image/png");
  }
  return {
    id: uuid(),
    spec: meta.asset_id,
    name,
    created: Date.now(),
    version: 1,
    projects,
    tags: "",
    favorite: false,
    review: "待驗收",
    size: Object.values(files).reduce((s, b) => s + b.size, 0),
    thumb,
    meta,
    main,
  };
}
export async function save(a: Item, files: Files, j?: Job) {
  await ensureRoom(a.size);
  const encoded = await encodeFiles(files);
  return write(["items", "files", "jobs"], (t) => {
    t.objectStore("files").add(encoded, a.id);
    const s = t.objectStore("items"),
      q = s.getAll();
    q.onsuccess = () => {
      a.version =
        1 +
        Math.max(
          0,
          ...q.result.filter((x) => x.spec === a.spec).map((x) => x.version),
        );
      s.add(a, a.id);
      if (j)
        t.objectStore("jobs").put(
          { ...j, state: "COMPLETED", result: a.id },
          j.id,
        );
    };
  });
}
export function erase(id: string) {
  return write(["items", "files"], (t) => {
    for (const k of ["items", "files"]) t.objectStore(k).delete(id);
  });
}
export function unlink(id: string) {
  return write(["items", "projects"], (t) => {
    t.objectStore("projects").delete(id);
    const s = t.objectStore("items"),
      q = s.openCursor();
    q.onsuccess = () => {
      const c = q.result;
      if (!c) return;
      const a = c.value as Item;
      if (a.projects.includes(id)) {
        a.projects = a.projects.filter((k) => k !== id);
        c.update(a);
      }
      c.continue();
    };
  });
}
// Capacity is advisory. The transaction remains the final authority on available space.
export async function ensureRoom(size: number) {
  const usage = await navigator.storage?.estimate?.().catch(() => undefined);
  if (
    usage?.quota !== undefined &&
    usage.usage !== undefined &&
    usage.quota - usage.usage < size
  )
    throw new DOMException("儲存空間不足", "QuotaExceededError");
}
