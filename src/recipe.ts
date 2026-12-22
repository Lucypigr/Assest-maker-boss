import type { Params } from "./glb";
export const ids =
  "sword axe knife staff helm shield chestplate wall arch roof chapel coffer bench barrel lamp rock tree sentinel".split(
    " ",
  );
export const titles =
  "刻誓長劍 月蝕戰斧 棘葉匕首 星環法杖 翼冠戰盔 星芒盾 龍鱗胸甲 門窗石牆 石雕拱門 魚鱗屋頂 暮誓會堂 祕藏寶箱 工匠桌 箍鐵木桶 引魂燈 斷層岩 蒼古樹 守誓近衛".split(
    " ",
  );
export const groups = ["武器", "護甲", "建築", "道具", "自然", "角色"];
export const limits = [4, 7, 11, 15, 17, 18];
export const family = (v: number) => limits.findIndex((n) => v < n);
export const modules = [
  "羽刃／環首",
  "輪刃／背刺",
  "羽刃／環首",
  "日冕／月牙",
  "角冠／羽飾",
  "尖翼／圓環",
  "披肩／護頸",
  "木門／格窗",
  "尖塔／垛口",
  "尖脊／銅飾",
  "木門／格窗",
  "晶鎖／銅鎖",
  "抽屜／層架",
  "龍頭／徽記",
  "頂冠／提環",
  "晶簇／碎岩",
  "枝葉／枯枝",
  "翼盔／耳甲",
];
export const defaults = {
  rev: 2,
  style: 0,
  fine: 1,
  res: 1024,
  part: 0,
  width: 100,
  depth: 100,
  bend: 50,
  detail: 1,
  finish: 0,
  trim: 0,
  hue: 50,
  metal: 85,
  scratch: 32,
  wear: 34,
  dirt: 29,
  grain: 0,
  grit: 48,
  cut: 50,
  glow: 75,
  grip: 100,
  guard: 100,
  gem: 100,
};
export type Recipe = typeof defaults;
export const fields: [keyof Recipe, string, number, number, string[]?][] = [
  ["style", "風格", 0, 2, ["黑暗奇幻", "寫實中古", "高品質風格化"]],
  ["fine", "幾何品質", 0, 1, ["標準遊戲", "高精細"]],
  ["res", "貼圖 px", 1024, 2048, ["1024", "2048"]],
  ["part", "替換組件", 0, 1, []],
  ["width", "截面寬度 %", 72, 135],
  ["depth", "結構厚度 %", 70, 140],
  ["bend", "曲率／收束", 0, 100],
  ["detail", "雕飾", 0, 1, ["簡約", "完整"]],
  ["finish", "主金屬", 0, 3, ["拋光鋼", "磨損鋼", "青銅", "黃銅"]],
  ["trim", "鑲邊", 0, 2, ["黃銅", "白鋼", "赤銅"]],
  ["hue", "基色冷暖", 0, 100],
  ["metal", "金屬度", 0, 100],
  ["scratch", "刮痕", 0, 100],
  ["wear", "邊緣磨耗", 0, 100],
  ["dirt", "積垢", 0, 100],
  ["grain", "木紋方向", 0, 1, ["縱向", "橫向"]],
  ["grit", "石材顆粒", 0, 100],
  ["cut", "刻紋深度", 0, 100],
  ["glow", "發光強度", 0, 100],
  ["grip", "握柄長度 %", 80, 135],
  ["guard", "護手展幅 %", 75, 135],
  ["gem", "寶石寬度 %", 75, 125],
];
export function validRecipe(p: Params) {
  const r = p.forge;
  return (
    !!r &&
    r.rev === 2 &&
    [1024, 2048].includes(r.res) &&
    fields.every(
      ([key, , a, b]) => Number.isInteger(r[key]) && r[key] >= a && r[key] <= b,
    )
  );
}
export function specId(p: Params) {
  return [
    "M02",
    ids[p.variant],
    p.seed,
    p.value,
    p.tone,
    ...Object.keys(defaults).map((k) => p.forge![k as keyof Recipe]),
  ].join("-");
}
