# M02｜0.2.0 驗收，2026-12-23（台灣）

基準 974514d。Linux 軟體渲染，npm ci 後使用鎖檔版本、系統 Chromium、Playwright WebKit、Blender 4.3.2、Godot 4.7.2、NumPy、Pillow 與 X11。以下指令在庫根執行。重建會改寫測試產物，請在獨立工作樹操作。使用既有套件時可以跳過 Blender 母模重建。

```bash
mkdir -p .work/m02 m02/godot m02/compare
blender -b -t 3 --python-exit-code 1 -P bridge/relief.py
blender -b -t 3 --python-exit-code 1 -P bridge/forge.py --
python bridge/basis.py public/forge/*.glb
npm run build
MODELS=$(seq -s, 0 17) node tests/factory.mjs
MODELS=0,8,11,17 HIGH=1 node tests/factory.mjs
python tests/mesh.py .work/m02/batch
python tests/report.py .work/m02/batch
WK=1 MODELS=0,8,11,17,1,2,3,4,5,6,7,9,10,12,13,14,15,16 OUT=.work/m02/final node tests/models.mjs
node tests/mobile.mjs
blender -b -t 2 --python-exit-code 1 -P tests/blender.py -- .work/m02/final/raw
godot --audio-driver Dummy --display-driver x11 --rendering-method gl_compatibility --resolution 720x720 --path tests --script render.gd -- "$PWD/m02/godot" "$PWD"/m02/models/*.glb
python tests/gallery.py
```

- tsc、Vite 通過。兩個靜態 Babylon script 由 vendor.mjs 提供。Chromium 18 件各五種條件，預設、種子、幾何修改、另一風格與組件的標準版、重複預設。另測四件 2048。94 個輸出 glTF Validator 零錯誤、零警告。預設重跑逐位元組相同。網格測試排除整體軸縮放，再量測位置差異、非零面積、有限值及法線切線。見 [生成大小](m02/factory.txt)、[網格](m02/geometry.txt)、[模型與雜湊](m02/models.json)。
- [WebKit](m02/mobile/results.json) 透過 390 × 844 觸控介面切換原型、下載 GLB、驗證內容，四件另取得 844 × 390 橫式畫面和兩種 ZIP。先前守衛在捲動後直接讀取畫布曾出現透明幀，測試改在可見範圍取樣並拒絕空白結果。[攻擊](m02/attack.jpg) 為連續擷取，非固定時間間隔。Chromium [手勢及資源](m02/metrics.json) 在 390 × 844 透過 CDP 送出觸控，讀取 Babylon 相機角度及半徑。原先雙指被當作旋轉，改由模型畫布追蹤兩個 Pointer。另驗證參數、重開、配方、GLB、外部 glTF ZIP、完整 ZIP 與備份還原。
- [Godot](m02/godot.txt) 透過 Xvfb、Mesa llvmpipe 實際渲染全部高精細樣本，檢查材質貼圖、尺度、17 骨及三段動畫。[Blender](m02/blender.txt) 讀回四組 GLB 和拆分 glTF。[對照](m02/comparison.jpg) 使用 tests/compare.gd，與 render.gd 同環境，參數改為 M00 解包目錄和 m02/models。前者將 vow.glb、sentinel.glb、chapel.glb 分別命名 old-sword.glb、old-sentinel.glb、old-chapel.glb。各對取共同邊界，720 × 720，同鏡頭同光，0 為舊、1 為新。會堂造型和大小改變，舊版部分窗格細節較多，非全項提升。獨立拱門與寶箱沒有 M00 同款基準。
- M00／M01 依下章跑回歸，分別設定 RESULT_DIR 至獨立暫存目錄，QUALITY=m02/compat.json。[18 包 63 個正式檔](m02/compat.json) 位元組或解碼 RGBA 完全一致，預覽只驗有效性與尺寸。另跑 PNG、GLB、手機八類、21 項操作、17 項安全及異常、8 組資料流程。涵蓋 39 件混合庫、13 筆 120 檔還原與 2 個專案。最後兩處只改 M02 手勢與檢視灰模，重跑受影響手機流程。沒有清除舊資料。
- [回歸摘要](m02/regression.json)。最後 WebKit 18 件生成 1.934～11.915 秒，載入 0.326～1.579 秒。Chromium 長劍自轉 3.66 秒記錄 23 次場景幀更新，未測實際顯示器呈現率。7,405,568 texels 是 Babylon 快取計數，不含所有 GPU 緩衝。測試曾因重複進入傳輸而選檔後逾時，改在原表單確認檔名後還原。43,475,245 bytes 備份合併後 6 筆變為 12 筆，核對包內原始 GLB。部分多角度預覽緊貼畫面邊界，檢視全貌可縮小或查看 Godot 圖。
- 軟體渲染和 JS heap 不代表 iPhone 的 RAM、VRAM 或幀率。尚需真機驗收長時間溫度、Safari 背景回復、下載到「檔案」及極端比例穿插。Unity 未測。通過格式檢查無法證明所有視角、UV 接縫或動畫無瑕。

正式程式 [4a25fdd](https://github.com/Lucypigr/Assest-maker-boss/commit/4a25fdd01c4e7748d0a587d0aceac9fef50aa653)，gh-pages bf5b60d，[Pages 51156924132](https://github.com/Lucypigr/Assest-maker-boss/actions/runs/51156924132) 成功。[正式站](https://lucypigr.github.io/Assest-maker-boss/) 79 個檔案逐位元組吻合。WebKit 在正式站生成長劍、拱門、寶箱與守衛，四件 GLB 均與本地 WebKit 下載一致。見 m02/live。後續提交只回填驗收資料。

# M01｜0.1.0 驗收，2026-12-23（台灣）

Linux 軟體渲染，Playwright 1.56.1 WebKit、系統 Chromium，Godot 4.7.2 headless。以 main b267dbcf 中的 evidence/ 為唯讀基準。npm ci 後準備 Playwright WebKit、/usr/bin/chromium、Pillow、NumPy 和 Godot。以下各組皆以結束碼 0 完成。建置會提示兩個傳統 Babylon script 由靜態目錄提供，已檢查實際載入。

```sh
npm run build
WDESK=1 CASES=12345678 npm test
PATHS=1 RESULT_DIR=m01/paths npm test
WK=1 npm test
node tests/studio.mjs
CHROME=1 SECURITY=1 node tests/studio.mjs
python tests/quality.py
RESULT_DIR=m01/generated node tests/validate.mjs
RESULT_DIR=m01/generated python tests/pixels.py
godot --headless --path tests --script import.gd -- "$PWD"/.work/import/*.glb
```

|證據|結果|
|---|---|
|[成品雜湊](m01/quality.json) · [三視圖](m01/cameras.jpg)|1024×760 固定 seed 187，18 包，63 個正式 GLB / PNG 逐位元組相同，核對參數和適用的骨架、材質、地圖、影格等欄位。三視圖每組上 M00 下 M01，目視輪廓與相機一致，檢視圖尺寸可不同，未算入雜湊。未沿用舊自評為新素材評分。|
|[GLB](m01/generated/validation.json) · [Godot](m01/godot.txt) · [PNG](m01/pixels.txt)|6 模型 0 錯誤 0 警告。兩套角色待機、攻擊、行走各推進 0.3 秒。64、128、192px 圖集重複生成一致並測試速度，三組 512px 貼圖、透明圖示和三種技能通過原測試。|
|[Chromium M00](m01/paths/paths.json) · [錄影](m01/paths)|21 項，包含種子、參數、地圖碰撞與可達、VFX、取消、模擬 503 和重試。|
|[WebKit 工作站](m01/workflows/results.json) · [觸控](m01/mobile)|8 組工作流程，含舊設定、CRUD、跨專案引用、版本、下載、8 種舊包。完整備份在獨立乾淨 context 還原 13 筆，120 個非 manifest / asset.json 檔案名稱和 SHA-256 集合相符。另測 390×844 和 844×390 八類生成與操作，全頁長截圖中的固定導覽位於首屏底部。|
|[Chromium 防護與任務](m01/chromium/results.json)|17 組，含 CRC、重複、路徑、腳本、容量、glTF、圖集、規格、重整後中斷與重新執行。模擬 visibilitychange 和 IndexedDB QuotaExceededError，檢查資料筆數與重試。無實體容量耗盡測試。|
|[量測](m01/measurements.json)|39 件混合清單，搜尋、分頁及批次操作合計 6560 ms，下載 43,573,763 bytes。六類預覽 282–1435 ms。觸控生成 537–26723 ms，最慢為動畫烘焙。Chromium JS heap 抽樣約 30–67 MiB，不含 GPU、整機和峰值。各輪有並行工作，僅供定位瓶頸。|

初測修復暫時 WebKit Blob 寫入停滯、手機按鈕被導覽遮住和 VFX 輸出微差，改用位元組保存並恢復原繪製順序。乾淨還原使用全新瀏覽器環境。未驗證實機 Safari 持久化、鎖屏、低空間與「檔案」下載。尚需 iPhone 建專案、生成、重開、下載專案與完整備份，再用檔案選擇器還原。
[正式站](https://lucypigr.github.io/Assest-maker-boss/) 程式 b5e1313，gh-pages 0702b37，[Pages 51145792150](https://github.com/Lucypigr/Assest-maker-boss/actions/runs/51145792150) 成功。回讀版本標記與 33 個檔案比對相符，正式入口 WebKit 軟體渲染八類直橫式操作通過。後續驗收紀錄提交不改變部署程式。

[16 張正式站截圖與 SHA-256](m01/live) 以 `WK=1 VIEWPORT_ONLY=1 URL=https://lucypigr.github.io/Assest-maker-boss/ RESULT_DIR=m01/live npm test` 取得截圖。公開檔案比對包含 dist 的 26 檔、6 張驗收圖和 version.txt。Pages 內建流程提示 upload-artifact@v4 的 Node 20 相容性警告，平台以 Node 24 完成。沒有新增 workflow。

執行 WebKit 工作流程後可再跑 `python tests/restore.py`。核對 2 專案、13 筆素材、3 筆任務與 1 組偏好。歷史任務可能指向使用者已移除的專案，還原只重建仍存在的關聯，不復活已刪專案。


# M00｜驗收與重建

## 重建

使用已提交的模型可直接 npm ci && npm run build。產物位於 dist/，用 HTTP 在子目錄提供服務。供應商程式由 vendor.mjs 從鎖定版本複製至 public/。Vite 會提示兩個傳統 script 不參與打包，產物仍有本機腳本，無外站 CDN。測試版本為 Debian 13、Node 24.22.3、TypeScript 5.9.3、Vite 7.3.8、Babylon.js 8.56.2、Playwright 1.56.1。

重建母版及離線附加檔前先備份既有檔案。在根目錄使用 Blender 4.3.2，修改 bridge/spec.json 必須在腳本允許的範圍內。Cycles CPU 不需 GPU，未使用降噪。發布時排除 Blender 自動備份檔。

```sh
blender -b -t 4 --python-exit-code 1 -P bridge/build.py -- bridge/spec.json
blender -b public/vow.blend --python-exit-code 1 -P bridge/finish.py
blender -b public/sentinel.blend --python-exit-code 1 -P tests/pose.py
npm ci
npm run build
npx playwright install webkit
WDESK=1 npm test
WK=1 npm test
PATHS=1 npm test
node tests/validate.mjs
godot --headless --path tests --script import.gd -- "$PWD"/.work/import/*.glb
python tests/pixels.py
bash tests/record.sh
```

需要 Playwright WebKit 執行期及系統函式庫、/usr/bin/chromium、Godot 4.7.2、Pillow、NumPy、FFmpeg 與 ImageMagick。這台 Cloud 電腦將缺少的 Debian WebKit 函式庫解壓到測試專用目錄，用本機 WebKit 啟動腳本載入。測試需要本機 IPC 與 loopback。沒有真機 WebKit 授權或實體裝置。WDESK 執行全部生成、ZIP 長度、視角及畫格切換，會覆寫 evidence/；WK 測手機直橫式，截圖存放於 .work/webkit。PATHS 在 Chromium 做互動與錄影，503 為刻意注入，須接著重試成功。RIG=1 PATHS=1 可單測角色。CASES=34 可選擇 WebKit 子集。

## 成本與服務

2026-12-23 查閱 [GitHub 額外產品條款](https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features)、[標準 runner 規格](https://docs.github.com/en/actions/reference/runners/github-hosted-runners) 與 [帳務文件](https://docs.github.com/en/billing/concepts/product-billing/github-actions)。公開庫標準 runner 可免費使用，較大型 runner、儲存與用量需分別核對。此專案未建立自訂 workflow，未上傳 Actions artifact，未租用任何運算資源。建模、測試均使用既有工作環境，瀏覽器本機重算。GitHub Pages 僅提供公開靜態檔。未查詢私人帳單。

## 驗收說明

固定測試種子 187。evidence 下有下載包、模型相機畫面、技能實錄與逐幀截圖。裝置變動與軟體渲染會影響時間，紀錄的 JS heap 為單一取樣，不代表顯卡、系統峰值或 iPhone 用量。樣本預設「待逐件驗收」以避免把參考分數套用到任意參數。

## 2026-12-23 驗證紀錄

- 嚴格型別檢查與 production build 通過。WebKit 桌面 1024×760 檢查 8 組預設與 10 組變體，包含 ZIP 內容位元組。WebKit 26.0 Linux 軟體渲染在 390×844 及 844×390 測過八類，含點擊分類、橫向暫停再播放、等距方向和多特效。iPhone Safari 下載、溫度、記憶體與效能尚未實測。
- Chromium 路徑共 21 項斷言群組，含 R01–03、05–08 的產物重現和參數反應、地圖完整走訪與實際 28 步操作、影片擷取、重載、範圍、取消、模擬 503 與重試。R04 在桌面 WebKit 分別比對重烘三張 PNG 的每個 byte，並驗證速度 100→101 的格時。第一次負半徑造成的 IndexSizeError 已修正，已重驗 R07。
- 角色修正後重建 GLB，重跑受影響的 R03、R04 案例。使用 Blender 每個整數影格量測最低鞋底、掛點和首尾矩陣。原走路鞋底高度 -46.1 至 +75.0 mm，改以兩節式 IK 計算後最低鞋底固定約 2 mm。量測誤差及遊戲端移速不符仍會影響落腳，沒有驗證所有裝備在任意混合動作下的接觸。
- Khronos glTF Validator 對 6 份工作台下載的 GLB 為 0 errors、0 warnings。修正前蒙皮物件掛於非根節點，已移至根層。無盾及無燈變體有未使用資料的資訊提示。Godot 4.7.2 headless 以 GLTFDocument 載入六份 GLB，兩套角色各播放三段動作到 0.3 秒，未做 Godot 畫面驗收。
- 288 格含透明角色，每格未觸及圖框，64px alpha 二值。三種 PBR 做環狀差分、邊界對照與 A/B 光照檢查。木紋左右接縫 Base Color 平均絕對差 24.71 降至 3.89（8-bit），相鄰列內部均差 5.26。12 張單圖與圖集切片逐像素相同，技能各 16 不同影格，末格 alpha 歸零。MP4 是四段 Chromium Canvas 實錄串接；GIF 是下載圖集按格時合成。
- 原始結果見 evidence/validation.json、godot.txt、pose.txt、paths.json、pixels.txt、metrics.json、mobile/ 及其餘 ZIP、PNG 和 WebM。機器與並行工作會影響耗時。測試過程未使用付費運算或使用者素材。

## 工程自評

評分次序為造型 20、細節 20、統一性 15、動作／接合／功能 15、整合 15、體積及效能 15。靜態素材以形狀可讀性、地塊接合、貼圖無縫或圖示切分代替動畫。材質的造型項以紋理結構與表面辨識度取代輪廓。這是對固定樣本的當次工程判斷，並無人工玩家評測。PASS 限本表所列 M00 測試環境，沒有代表 Q5 或 iPhone 實機認證。

|項目|六項|總分|狀態與限制|
|---|---|---:|---|
|R01|18/16/14/13/14/12|87|PASS　兩種刃形和護手，握柄細節可見。局部紋飾依賴幾何，近景缺少磨耗細節。|
|R02|16/14/14/13/14/10|81|PASS　模組、兩種燈配置及接合可用，側牆已加強。屋瓦較簡化，門沒有開關動作。|
|R03|16/15/14/12/14/11|82|PASS　硬甲分件動畫，走路修正落腳。非柔性布料蒙皮，快速揮劍與肩甲接縫仍有改善空間。|
|R04|16/14/14/14/14/9|81|PASS　四方向、三動作、三解析度均可播放，細部在 64px 會合併。軟體烘焙時間長。|
|R05|14/13/13/15/13/14|82|PASS　地牢可走通，牆角和門口有區分，圖塊裝飾變化較少。|
|R06|16/15/13/14/14/12|84|PASS　三種材質與法線光照成立，木材屬風格化木紋，非掃描材質。|
|R07|16/14/13/14/14/11|82|PASS　爆發、碎冰、枝狀閃電均可區分。疊加高亮時核心有過曝，未測特定遊戲引擎 shader。|
|R08|18/16/14/14/14/13|89|PASS　六款雙尺寸透明圖示與圖集可讀，整體偏幾何風格。|

未通過整體手機驗收。長時間烘焙、Safari 檔案保存及觸控縮放仍需實機確認，建議先保留在 M00。

## 公開測試入口

[線上版本](https://lucypigr.github.io/Assest-maker-boss/version.txt) 對應 228c24e。2026-12-23 已以 Linux WebKit 在公開站使用觸控模擬進入所有分類，直向 390×844 生成後轉橫向 844×390，再切回直向。兩批 CASES=13578 與 CASES=246 結束碼均為 0。單次直向生成耗時如下，與本機回歸的並行負載不同，不能解讀為優化幅度。

|類別|R01|R02|R03|R04|R05|R06|R07|R08|
|---|---:|---:|---:|---:|---:|---:|---:|---:|
|毫秒|1042|2595|1405|14366|116|1744|1528|530|

公開站截圖在 evidence/live/。僅做過 WebKit 自動化，實際 iPhone 未驗收。
