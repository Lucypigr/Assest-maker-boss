import {
  get,
  all,
  put,
  erase,
  unlink,
  save,
  uuid,
  json,
  errorText,
  type Item,
  type Project,
  type Job,
  type Files,
} from "./store";
import { ingest, backup, bundle, specFile } from "./exchange";
import { pack } from "./archive";
import { icon } from "./icons";
import type { Params } from "./glb";
const $ = <T extends HTMLElement = HTMLElement>(q: string) =>
  document.querySelector<T>(q)!;
const panel = $("#panel"),
  content = $("#content"),
  target = $<HTMLSelectElement>("#target"),
  dialog = $<HTMLDialogElement>("#edit"),
  editor = $("#editor");
export const destination = () => (target.value ? [target.value] : []);
const titles = [
  "製作中心",
  "我的素材",
  "生成任務",
  "專案資料夾",
  "匯入與匯出",
  "設定及儲存空間",
];
let route = 0,
  query = "",
  type = "",
  filter = "",
  sort = "最新",
  page = 0,
  star = false,
  timer = 0,
  serial = 0;
const selected = new Set<string>(),
  links: string[] = [];
type Hooks = {
  open: (i: Item) => Promise<void>;
  params: (p: Params) => void;
  queue: (p: Params, projects: string[]) => Promise<void>;
  cancel: (id: string) => void;
  progress: () => string;
  active: () => string;
  deleted: (id: string) => void;
};
let hooks: Hooks;
function el<K extends keyof HTMLElementTagNameMap>(
  parent: HTMLElement,
  tag: K,
  text = "",
  css = "",
) {
  const b = document.createElement(tag);
  b.className = css;
  b.textContent = text;
  parent.append(b);
  return b;
}
const div = (p: HTMLElement, c = "") => el(p, "div", "", c);
const actions = (p: HTMLElement) => div(p, "actions");
export function notify(msg: string) {
  const n = $("#note");
  n.textContent = msg;
  n.hidden = false;
  clearTimeout(timer);
  timer = window.setTimeout(() => (n.hidden = true), 4300);
}
export function report(e: unknown) {
  notify(errorText(e));
}
function btn(
  parent: HTMLElement,
  title: string,
  fn: () => unknown,
  style = "",
) {
  const b = el(parent, "button", title, style);
  b.type = "button";
  b.onclick = async () => {
    b.disabled = true;
    try {
      await fn();
    } catch (e) {
      report(e);
      if (dialog.open) el(editor, "p", errorText(e), "danger");
    } finally {
      b.disabled = false;
    }
  };
  return b;
}
function input(p: HTMLElement, title: string, value = "", placeholder = "") {
  const label = el(p, "label", title),
    i = el(label, "input");
  i.value = value;
  i.placeholder = placeholder;
  i.maxLength = 140;
  return i;
}
function select(
  p: HTMLElement,
  values: [string, string][],
  value: string,
  fn: (s: string) => void,
) {
  const s = el(p, "select");
  for (const [v, t] of values) s.add(new Option(t, v));
  s.value = value;
  s.onchange = () => fn(s.value);
  return s;
}
function toggle(p: HTMLElement, title: string, on: boolean) {
  const label = el(p, "label", title, "row"),
    b = el(label, "input");
  b.type = "checkbox";
  b.checked = on;
  return b;
}
const date = (t: number) =>
  new Date(t).toLocaleString("zh-TW", {
    timeZone: "Asia/Taipei",
    hour12: false,
  });
const bytes = (b: number) =>
  b > 1048576
    ? (b / 1048576).toFixed(1) + " MiB"
    : Math.ceil(b / 1024) + " KiB";
function show(title: string) {
  editor.replaceChildren();
  el(editor, "h2", title);
  if (!dialog.open) dialog.showModal();
}
function link(p: HTMLElement, b: Blob, name: string) {
  const a = el(p, "a", name + " · " + bytes(b.size));
  a.href = URL.createObjectURL(b);
  a.download = name;
  links.push(a.href);
}
function release() {
  links.splice(0).forEach((u) => URL.revokeObjectURL(u));
}
dialog.onclose = () => {
  release();
  editor.replaceChildren();
};
$("#closeEdit").onclick = () => dialog.close();
async function exportZip(list: Item[], projects: Project[], full = false) {
  show("整理封包中…");
  const zip = await backup(list, projects, full);
  if (!dialog.open) return;
  show("封包已備妥");
  link(editor, zip, full ? "AssetForge-backup.zip" : "AssetForge-project.zip");
  el(editor, "p", list.length + " 件素材 · 請點選連結儲存至「檔案」。");
}
function thumb(parent: HTMLElement, a: Item) {
  if (a.thumb) {
    const img = el(parent, "img");
    img.loading = "lazy";
    img.src = a.thumb;
    img.alt = a.name;
  } else el(parent, "span", a.meta.type);
}
export async function refresh() {
  const [items, projects, jobs] = await Promise.all([
    all("items"),
    all("projects"),
    all("jobs"),
  ]);
  let v = target.value;
  if (!target.options.length)
    try {
      v = localStorage.getItem("af-target") || "";
    } catch {}
  target.replaceChildren(
    new Option("未分類", ""),
    ...projects.map((p) => new Option(p.name, p.id)),
  );
  target.value = projects.some((p) => p.id === v) ? v : "";
  $("#projectLabel").textContent = target.value
    ? target.selectedOptions[0].text
    : "專案資料夾";
  $("#projectLabel").prepend(icon(titles[3]));
  const recent = $("#recent");
  recent.replaceChildren();
  el(recent, "span", "最近輸出 · " + items.length, "caption");
  for (const a of items.sort((a, b) => b.created - a.created).slice(0, 8)) {
    const b = btn(recent, "", () => open(a));
    thumb(b, a);
    el(b, "span", a.name + " · v" + a.version);
  }
  if (!items.length) el(recent, "span", "生成後自動保存至本機", "weak");
  $("#jobsLink").textContent =
    "任務 " +
    jobs.filter((j) => ["RUNNING", "QUEUED"].includes(j.state)).length +
    "  ／  素材 " +
    items.length;
  if ([1, 2].includes(route)) await render(route);
}
function changeProject() {
  try {
    localStorage.setItem("af-target", target.value);
  } catch {}
  refresh().catch(report);
}
target.onchange = changeProject;
async function open(a: Item) {
  await hooks.open(a);
  dialog.close();
  await render(0);
  window.scrollTo(0, 0);
}
async function detail(a: Item) {
  const [projects, files] = await Promise.all([
    all("projects"),
    get("files", a.id),
  ]);
  if (!files) throw Error("檔案不存在");
  show("素材資訊 · v" + a.version);
  const name = input(editor, "名稱", a.name),
    tags = input(editor, "標籤", a.tags, "用逗號分隔"),
    review = input(editor, "品質驗收紀錄", a.review);
  el(editor, "h3", "所屬專案 · 可複選");
  const refs = projects.map(
    (p) => [p.id, toggle(editor, p.name, a.projects.includes(p.id))] as const,
  );
  if (!refs.length) el(editor, "p", "可先到專案資料夾建立專案。", "weak");
  const row = actions(editor);
  btn(
    row,
    "保存變更",
    async () => {
      if (!name.value.trim()) throw Error("請輸入素材名稱");
      const updated = {
        ...a,
        name: name.value.trim(),
        tags: tags.value,
        review: review.value,
        projects: refs.filter(([, b]) => b.checked).map(([id]) => id),
      };
      await put("items", a.id, updated);
      dialog.close();
      await refresh();
    },
    "primary",
  );
  btn(row, "複製素材", async () => {
    await save(
      { ...a, id: uuid(), name: a.name + " 副本", created: Date.now() },
      files,
    );
    dialog.close();
    await refresh();
  });
  btn(
    row,
    "刪除素材",
    async () => {
      if (
        !confirm(
          "刪除「" + a.name + "」的正式檔案及所有專案引用？此操作無法復原。",
        )
      )
        return;
      await erase(a.id);
      selected.delete(a.id);
      hooks.deleted(a.id);
      dialog.close();
      await refresh();
    },
    "danger",
  );
  el(
    editor,
    "p",
    date(a.created) +
      " · " +
      bytes(a.size) +
      " · " +
      a.meta.source +
      " · " +
      a.meta.license,
  );
  const downloads = actions(editor);
  if (a.meta.params) {
    const p = a.meta.params;
    btn(downloads, "套用參數", () => {
      hooks.params(p);
      dialog.close();
      return render(0);
    });
    btn(downloads, "依原參數生成", async () => {
      await hooks.queue(p, a.projects);
      dialog.close();
      await render(0);
    });
    link(downloads, specFile(p), "spec.json");
  }
  btn(downloads, "打包 ZIP", async () =>
    link(downloads, await pack(bundle(a, files)), a.id + ".zip"),
  );
  const filesArea = actions(editor);
  for (const [n, b] of Object.entries(bundle(a, files))) link(filesArea, b, n);
  el(editor, "pre", JSON.stringify({ ...a, thumb: undefined }, null, 2));
}
async function library(items: Item[], projects: Project[]) {
  const row = actions(content),
    q = el(row, "input");
  q.type = "search";
  q.placeholder = "搜尋名稱、標籤、規格或 seed";
  q.value = query;
  const tools = actions(content),
    cards = div(content, "cards"),
    pager = actions(content);
  function draw() {
    const list = items.filter(
      (a) =>
        (!type || a.meta.type === type) &&
        (!star || a.favorite) &&
        (!filter || a.projects.includes(filter)) &&
        [a.name, a.tags, a.spec, a.meta.type]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()),
    );
    list.sort((a, b) =>
      sort === "名稱"
        ? a.name.localeCompare(b.name)
        : sort === "大小"
          ? b.size - a.size
          : b.created - a.created,
    );
    page = Math.min(page, Math.max(0, Math.ceil(list.length / 12) - 1));
    tools.replaceChildren();
    cards.replaceChildren();
    pager.replaceChildren();
    const chosen = items.filter((a) => selected.has(a.id));
    el(tools, "span", list.length + " 件  ·  已選 " + chosen.length, "weak");
    btn(tools, "選取全部結果", () => {
      list.forEach((a) => selected.add(a.id));
      draw();
    });
    if (chosen.length) {
      btn(tools, "清除選取", () => {
        selected.clear();
        draw();
      });
      btn(
        tools,
        "批次匯出",
        () =>
          exportZip(
            chosen,
            projects.filter((p) =>
              chosen.some((a) => a.projects.includes(p.id)),
            ),
          ),
        "primary",
      );
    }
    if (chosen.length === 2)
      btn(tools, "版本對照", () => {
        show("版本對照");
        const c = div(editor, "compare");
        for (const a of chosen) {
          const side = div(c);
          thumb(side, a);
          el(side, "h3", a.name + " v" + a.version);
          el(side, "p", date(a.created) + " · " + bytes(a.size));
          el(
            side,
            "pre",
            JSON.stringify(
              {
                spec: a.spec,
                params: a.meta.params,
                review: a.review,
                files: a.meta.bytes,
              },
              null,
              2,
            ),
          );
        }
      });
    if (!list.length) el(cards, "p", "沒有符合的素材", "weak");
    for (const a of list.slice(page * 12, page * 12 + 12)) {
      const card = div(cards, "card"),
        b = btn(card, "", () => open(a), "preview");
      b.title = "開啟 " + a.name;
      thumb(b, a);
      el(card, "h3", a.name);
      el(
        card,
        "small",
        a.meta.type + " · v" + a.version + " · " + bytes(a.size),
      );
      const r = actions(card),
        check = toggle(r, "", selected.has(a.id));
      check.ariaLabel = "選取 " + a.name;
      check.onchange = () => {
        check.checked ? selected.add(a.id) : selected.delete(a.id);
        draw();
      };
      btn(r, a.favorite ? "★" : "☆", async () => {
        a.favorite = !a.favorite;
        await put("items", a.id, a);
        draw();
      }).ariaLabel = "收藏";
      btn(r, "管理", () => detail(a));
    }
    if (page > 0)
      btn(pager, "上一頁", () => {
        page--;
        draw();
        panel.scrollTop = 0;
      });
    el(
      pager,
      "span",
      page + 1 + " / " + Math.max(1, Math.ceil(list.length / 12)),
    );
    if ((page + 1) * 12 < list.length)
      btn(pager, "下一頁", () => {
        page++;
        draw();
        panel.scrollTop = 0;
      });
  }
  const reset = () => {
    page = 0;
    draw();
  };
  q.oninput = () => {
    query = q.value;
    reset();
  };
  select(
    row,
    [
      ["", "所有分類"],
      ...Array.from(
        new Set(items.map((a) => a.meta.type)),
        (v) => [v, v] as [string, string],
      ),
    ],
    type,
    (s) => {
      type = s;
      reset();
    },
  );
  select(
    row,
    [
      ["", "所有專案"],
      ...projects.map((p) => [p.id, p.name] as [string, string]),
    ],
    filter,
    (s) => {
      filter = s;
      reset();
    },
  );
  select(
    row,
    ["最新", "大小", "名稱"].map((k) => [k, k]),
    sort,
    (s) => {
      sort = s;
      reset();
    },
  );
  const fav = btn(
    row,
    "只看收藏",
    () => {
      star = !star;
      fav.classList.toggle("active", star);
      reset();
    },
    star ? "active" : "",
  );
  draw();
}
const labels = {
  name: "專案名稱",
  style: "美術方向",
  palette: "預設色盤",
  engine: "引擎及版本",
  platform: "目標平台",
  material: "材質偏好",
  tile: "預設圖塊尺寸",
  pixel: "像素尺寸",
  scale: "模型比例",
  output: "匯出偏好",
};
function projectForm(p?: Project) {
  show(p ? "編輯專案" : "新增專案");
  const fields = Object.keys(labels).map((k) => {
    const key = k as keyof typeof labels;
    return [
      key,
      input(
        editor,
        labels[key],
        p?.[key] || "",
        key === "name" ? "例如：池畔手記" : "",
      ),
    ] as const;
  });
  btn(
    editor,
    "保存專案",
    async () => {
      const data = Object.fromEntries(
        fields.map(([k, i]) => [k, i.value.trim()]),
      ) as Project;
      if (!data.name) throw Error("專案須有名稱");
      data.id = p?.id || uuid();
      await put("projects", data.id, data);
      dialog.close();
      await refresh();
      target.value = data.id;
      changeProject();
      await render(3);
    },
    "primary",
  );
}
function folders(items: Item[], projects: Project[]) {
  btn(content, "＋ 新增專案", () => projectForm(), "primary");
  el(
    content,
    "p",
    "專案保存製作偏好與共用引用。設定不會修改遊戲程式或改變 M00 輸出尺寸。",
    "weak",
  );
  const cards = div(content, "cards");
  for (const p of projects) {
    const list = items.filter((a) => a.projects.includes(p.id)),
      card = div(cards, "card");
    el(card, "h3", p.name);
    el(
      card,
      "p",
      [p.engine, p.platform, p.style].filter(Boolean).join(" · "),
      "weak",
    );
    const r = actions(card);
    btn(r, "素材 " + list.length, () => {
      filter = p.id;
      star = false;
      type = query = "";
      return render(1);
    });
    btn(r, "存入此處", () => {
      target.value = p.id;
      changeProject();
      return render(0);
    });
    btn(r, "編輯", () => projectForm(p));
    btn(r, "專案 ZIP", () => exportZip(list, [p]));
    btn(
      r,
      "移除專案",
      async () => {
        if (confirm("移除專案和引用？所有素材將保留。")) {
          await unlink(p.id);
          filter = "";
          await refresh();
          await render(3);
        }
      },
      "danger",
    );
  }
}
function historyList(jobs: Job[], items: Item[]) {
  const state = {
    QUEUED: "排隊中",
    RUNNING: "生成中",
    COMPLETED: "已完成",
    CANCELLED: "已取消",
    INTERRUPTED: "已中斷",
    FAILED: "失敗",
  };
  el(
    content,
    "p",
    "依序在本機執行。Safari 可能在背景暫停，重新開啟後可使用原參數重試。",
    "weak",
  );
  for (const j of jobs.sort((a, b) => b.created - a.created)) {
    const box = div(content, "box"),
      a = items.find((a) => a.id === j.result);
    el(
      box,
      "h3",
      state[j.state] + " · R0" + j.p.kind + "  /  Seed " + j.p.seed,
    );
    el(box, "small", date(j.created) + " · " + j.state);
    if (hooks.active() === j.id)
      el(box, "p", hooks.progress()).id = "taskProgress";
    if (j.error) el(box, "p", j.error, "danger");
    const r = actions(box);
    if (["RUNNING", "QUEUED"].includes(j.state))
      btn(r, "取消任務", () => hooks.cancel(j.id));
    else btn(r, "重新執行", () => hooks.queue(j.p, j.projects));
    btn(r, "複製參數", () => {
      hooks.params(j.p);
      return render(0);
    });
    if (a) btn(r, "查看結果", () => open(a));
  }
}
async function transfer(items: Item[], projects: Project[]) {
  const box = div(content, "box");
  el(box, "h3", "從「檔案」匯入");
  el(
    box,
    "p",
    "ZIP、GLB、同層 glTF 與 BIN／貼圖、PNG、JPEG、WebP、.blend、AssetForge JSON。單檔上限 32 MiB，ZIP 解壓及整包上限 128 MiB。",
    "weak",
  );
  el(
    box,
    "p",
    '一般圖集請同時選取圖片與 JSON，範例 {"format":"assetforge-sprite-1","columns":8,"rows":4,"frameMs":125}。Blender 原始檔只保存，不執行。',
  );
  const file = el(box, "input");
  file.type = "file";
  file.multiple = true;
  file.accept = ".zip,.glb,.gltf,.bin,.png,.jpg,.jpeg,.webp,.json,.blend";
  const source = input(box, "來源", "使用者本機匯入"),
    license = input(box, "授權", "", "未知，使用前請查證");
  el(
    box,
    "p",
    "封包內的來源與授權為提供者聲明，未經核實。還原採合併新增，保留既有素材，依原關聯建立專案副本。",
    "weak",
  );
  btn(
    box,
    "匯入／還原",
    async () => {
      const result = await ingest(
        Array.from(file.files || []),
        target.value,
        license.value || "未知，未核實",
        source.value || "未知來源",
      );
      if (result.params) {
        hooks.params(result.params);
        await render(0);
        notify("已載入規格，請確認後生成");
        return;
      }
      selected.clear();
      type = query = filter = "";
      star = false;
      await refresh();
      await render(1);
      notify("已匯入 " + result.count + " 件素材");
    },
    "primary",
  );
  const out = div(content, "box");
  content.prepend(out);
  el(out, "h3", "本機資料庫備份");
  el(
    out,
    "p",
    items.length +
      " 件素材、" +
      projects.length +
      " 個專案，以及任務與生成偏好。僅在裝置上封裝，不上傳。",
  );
  btn(out, "匯出完整備份", () => exportZip(items, projects, true));
  btn(out, "選取素材", () => render(1));
}
async function storage(items: Item[]) {
  const box = div(content, "box");
  el(box, "h3", "本機儲存空間");
  el(
    box,
    "p",
    items.length +
      " 件素材 · 正式檔案 " +
      bytes(items.reduce((n, i) => n + i.size, 0)),
  );
  const manager = navigator.storage;
  try {
    const info = await manager?.estimate?.();
    el(
      box,
      "p",
      info?.quota
        ? "此網站估計已用 " + bytes(info.usage || 0) + " / " + bytes(info.quota)
        : "瀏覽器未提供容量估算",
    );
    const persistent = await manager?.persisted?.();
    el(
      box,
      "p",
      persistent
        ? "持久化已獲准"
        : persistent === false
          ? "持久化尚未獲准"
          : "瀏覽器未提供持久化狀態",
    );
    if (!persistent && manager?.persist)
      btn(box, "請求持久化", async () => {
        const ok = await manager.persist();
        notify(ok ? "已獲准" : "未獲准，請定期備份");
        await render(5);
      });
  } catch {
    el(box, "p", "無法取得瀏覽器空間或持久化權限");
  }
  el(
    box,
    "p",
    "Safari 可能清理本機資料，清除網站資料也會刪除素材。請定期下載備份。",
  );
  const row = actions(box);
  btn(row, "前往備份", () => render(4));
  el(row, "a", "來源與授權").href = "./credits.txt";
}
async function render(i: number) {
  route = i;
  const n = ++serial;
  panel.hidden = i === 0;
  $("#desk").inert = i !== 0;
  document.body.classList.remove("types");
  Array.from($("#menu").children).forEach((b, k) =>
    b.classList.toggle("on", k === i),
  );
  if (!i) {
    content.replaceChildren();
    return;
  }
  panel.scrollTop = 0;
  $("h2").textContent = titles[i];
  const [items, projects, jobs] = await Promise.all([
    all("items"),
    all("projects"),
    all("jobs"),
  ]);
  if (n !== serial) return;
  content.replaceChildren();
  if (i === 1) await library(items, projects);
  if (i === 2) historyList(jobs, items);
  if (i === 3) folders(items, projects);
  if (i === 4) await transfer(items, projects);
  if (i === 5) await storage(items);
}
export function setup(h: Hooks) {
  hooks = h;
  const menu = $("#menu");
  titles.forEach((v, i) => {
    const b = btn(
      menu,
      ["製作", "素材", "任務", "專案", "傳輸", "設定"][i],
      () => render(i),
    );
    b.title = v;
    b.ariaLabel = v;
    b.prepend(icon(v));
  });
  $("#jobsLink").onclick = () => render(2);
  $("#storage").onclick = () => render(5);
  $("#projectLabel").onclick = () => render(3);
  $("#closePanel").onclick = () => render(0);
  $("#storage").prepend(icon(titles[5]));
  render(0);
}
