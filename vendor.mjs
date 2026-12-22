import { copyFileSync as cp } from "node:fs";
cp("node_modules/babylonjs/babylon.js", "public/babylon.js");
cp(
  "node_modules/babylonjs-loaders/babylon.glTFFileLoader.min.js",
  "public/gltf.js",
);
import { writeFileSync, readFileSync } from "node:fs";
cp("ASSET_CREDITS.md", "public/credits.txt");
writeFileSync(
  "public/THIRD_PARTY.txt",
  ["babylonjs/license.md", "babylonjs-loaders/license.md", "fflate/LICENSE"]
    .map((p) => p + "\n" + readFileSync("node_modules/" + p, "utf8"))
    .join("\n"),
);
