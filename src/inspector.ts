import { defaults, fields, groups, limits, family, modules } from "./recipe";
import type { Params } from "./glb";
const form = document.querySelector("form")!,
  variant = document.querySelector<HTMLSelectElement>("#variant")!;
const first = variant.parentElement!;
const panel = document.createElement("section");
panel.id = "recipe";
const cat = document.createElement("label"),
  type = document.createElement("select");
type.id = "family";
cat.append("模型家族", type);
first.before(cat);
type.replaceChildren(...groups.map((n) => new Option(n)));
document.querySelector("#finish")!.after(panel);
const parts = document.createElement("details");
parts.innerHTML = "<summary>表面加工與細節</summary>";
const input = new Map<string, HTMLInputElement | HTMLSelectElement>();
const auto = document.createElement("input");
auto.type = "checkbox";
auto.id = "auto";
const autoLabel = document.createElement("label");
autoLabel.className = "draft";
autoLabel.append(auto, "參數變更後即時試算（不保存）");
for (const [key, title, min, max, list] of fields) {
  const line = document.createElement("label");
  line.append(title);
  const control = list
    ? document.createElement("select")
    : document.createElement("input");
  control.id = "f-" + key;
  input.set(key, control);
  if (control instanceof HTMLSelectElement) {
    control.replaceChildren(
      ...list!.map((v, i) => new Option(v, String(key === "res" ? v : i))),
    );
  } else {
    control.type = "range";
    control.min = String(min);
    control.max = String(max);
    const out = document.createElement("output");
    line.append(out);
    control.oninput = () => {
      out.value = control.value;
    };
  }
  line.append(control);
  (fields.findIndex((a) => a[0] === key) < 10 ? panel : parts).append(line);
}
panel.append(parts, autoLabel);
function update(v: number, part = 0) {
  type.selectedIndex = family(v);
  const visible = (key: string, show: boolean) =>
    (input.get(key)!.parentElement!.hidden = !show);
  for (const key of ["grip", "guard", "gem"]) visible(key, v === 0 || v === 2);
  visible("grain", [1, 3, 11, 12, 13, 16].includes(v));
  visible("grit", [7, 8, 9, 10, 15].includes(v));
  for (const key of ["metal", "trim", "wear", "cut", "finish"])
    visible(key, v !== 15 && v !== 16);
  visible("glow", ![9, 12, 13, 16].includes(v));
  visible("detail", [0, 2, 3, 7, 8, 10, 15, 17].includes(v));

  for (const [i, o] of Array.from(variant.options).entries())
    o.hidden = family(i) !== family(v);
  const control = input.get("part") as HTMLSelectElement;
  control.replaceChildren(
    ...modules[v].split("／").map((s, i) => new Option(s, String(i))),
  );
  control.selectedIndex = part;
}
type.onchange = () => {
  variant.selectedIndex = limits[type.selectedIndex - 1] || 0;
  update(variant.selectedIndex);
  form.dispatchEvent(new Event("input"));
};
variant.onchange = () => {
  if (!cat.hidden) update(variant.selectedIndex);
};
export function setupRecipe(k: number, p?: Params) {
  panel.hidden = cat.hidden = k !== 9;
  first.firstChild!.textContent = k === 9 ? "原型" : "樣式";
  if (k !== 9) return;
  const r = p?.forge || defaults;
  update(variant.selectedIndex, r.part);
  for (const [key] of fields) {
    const el = input.get(key)!;
    el.value = String(r[key]);
    if (el instanceof HTMLInputElement)
      (el.previousElementSibling as HTMLOutputElement).value = el.value;
  }
}
export function readRecipe() {
  const recipe = { ...defaults };
  for (const [key] of fields) recipe[key] = Number(input.get(key)!.value);
  return recipe;
}
