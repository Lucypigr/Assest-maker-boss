import { validateBytes } from "gltf-validator";
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";
import { unzipSync } from "fflate";
import assert from "node:assert/strict";
mkdirSync(".work/import", { recursive: true });
const summary = [];
for (const path of readdirSync("evidence").filter((n) =>
  /^R0[123].*zip$/.test(n),
)) {
  const files = unzipSync(readFileSync("evidence/" + path));
  const name = Object.keys(files).find((p) => p.endsWith(".glb"));
  const out = path.slice(0, -4) + "-" + name;
  writeFileSync(".work/import/" + out, files[name]);
  const { issues, info } = await validateBytes(files[name]);
  const stats = {
    out,
    errors: issues.numErrors,
    warnings: issues.numWarnings,
    triangles: info.totalTriangleCount,
    animations: info.animationCount,
    examples: [...new Set(issues.messages.map((m) => m.code))],
  };
  console.log(stats);
  summary.push(stats);
}
writeFileSync("evidence/validation.json", JSON.stringify(summary, null, 2));
assert(summary.length >= 6 && summary.every((r) => !r.errors));
