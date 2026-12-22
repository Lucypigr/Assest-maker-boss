# 暮誓聖堂 · M00 素材清冊

2026-12-23（台灣）　AssetForge Studio 0.0.1

所有造型、護甲、骨架、姿勢、紋飾、像素烘焙、地牢、貼圖、圖示與技能均為此專案以程式製作的原創內容。未引入外部美術、模型權重、示範檔案、音效或付費服務。供專案擁有者使用及修改，未代替擁有者向公眾授予 CC0 或其他再散布許可。公開測試頁供試用。Notion 僅供技術研究。

來源 https://github.com/Lucypigr/Assest-maker-boss
- C　bridge/build.py、spec.json → Blender 4.3.2 建置 vow、thorn、chapel、sentinel 的 .blend 與 GLB。Blender 是 GPL 工具，https://www.blender.org/about/license/ 。未散布 Blender。
- C + A　src/glb.ts 與 stage.ts → 修改上述模型的造型、表面及動畫資料並烘焙方向圖格。R01–04。
- A　src/art.ts → 以程序規則繪製 R05–08 圖集、地圖、PBR 通道、技能與圖示。
- 網頁執行期使用 Babylon.js、Babylon.js loaders 8.56.2（Babylon.js Contributors，Apache-2.0，https://github.com/BabylonJS/Babylon.js ）與 fflate 0.8.4（Arjun Barrett，MIT，https://github.com/101arrowz/fflate ）。隨附授權見 THIRD_PARTY.txt。建置相依版本和 SPDX 見 package-lock.json。Vite、Playwright、TypeScript、Prettier 供建置、測試與格式化。

## 0.1.0 工作站

src/icons.ts 是本專案繪製的導覽 SVG。沿用上述原創母版與授權，沒有新增外部美術、模型權重或執行期依賴。ZIP 解壓沿用 fflate 0.8.4。使用者匯入檔案的權利仍歸原權利人，封包中的授權聲明須另行核實。

## 0.2.0 · M02

Author / source — AssetForge Studio 專案原創，詳見本庫 bridge/forge.py、bridge/relief.py、bridge/basis.py、src/forge.ts、src/surface.ts 與 m02/。延用本清冊首段的使用與修改條件。沒有外部模型、權重或下載材質。

- Blender 4.3.2 製作 sword、axe、knife、staff、helm、shield、chestplate、wall、arch、roof、chapel、coffer、bench、barrel、lamp、rock、tree、sentinel。最後一款基於本庫 public/sentinel.blend 的骨架和硬甲。兩套組件檔位於 public/forge，供本機編輯輸出。
- 拋光鋼、磨損鋼、青銅、黃銅、皮革、木材、石材、布料、寶石、樹皮與發光材質均由本庫程序、配色與材質因子組合。relief.png 是本專案 Cycles 以原創高模烘至平面的切線空間紋理。
- 開發驗證用 Godot、Blender、Playwright 與 Xvfb 均不隨網站發布。沒有新增瀏覽器執行期套件。
