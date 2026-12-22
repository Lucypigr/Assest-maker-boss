# M01 交接｜2026-12-23

以 main b267dbcf 和已發布 228c24e 為基準，0.1.0 工作站沿用 M00 的 8 類生成器、Blender 4.3.2 母版、Babylon.js 8.56.2、TS 5.9.3、Vite 7.3.8。由製作選專案生成，素材開啟與版本對照，任務重試，傳輸備份。見 TESTING.md 及 m01/。保留 evidence/ 和 localStorage。無新增費用，維持 gh-pages 靜態部署。

下一步先確認實機下載、還原、背景中斷與大型圖集。M02 尚未開始，後續建模接現有 AssetProvider、生成規格與 IndexedDB 儲存交易，不改正式輸出品質。未指定專案 Notion 日誌，未改寫共用技術庫。
[正式站](https://lucypigr.github.io/Assest-maker-boss/) 程式 b5e1313，gh-pages 0702b37，[Pages 51145792150](https://github.com/Lucypigr/Assest-maker-boss/actions/runs/51145792150) 成功。回讀版本標記與 33 個檔案比對相符，正式入口 WebKit 軟體渲染八類直橫式操作通過。後續驗收紀錄提交不改變部署程式。


# M00 交接｜2026-12-23

專案 Lucypigr/Assest-maker-boss，main 初始基準 d8034ec。0.0.1 候選包含八類原創樣本，詳見 README、TESTING、DESIGN 和 evidence。最新程式提交請使用 git log -1 -- src bridge public，Pages 來源以實際部署記錄為準。

瀏覽器選類即生成。原創建模在既有 Cloud 環境以 Blender 離線完成。瀏覽器不呼叫 Blender，不接受任意文字生成人物，不接收使用者上傳。AI 3D 缺少已授權、費用可控的推論環境。共用 Notion 技術庫已讀，未指定專案日誌頁面，未回寫。

接續先以 iPhone Safari 實機使用預設 187，檢查角色縮放、等距攻擊、長時間烘焙取消、ZIP 下載及解壓、直橫切換和背景恢復。保留零新增費用與不依賴 Windows 常駐的條件。未獲指示不得推進 M01，未完成實機前不作全面驗收結論。

已上線 [Pages 測試站](https://lucypigr.github.io/Assest-maker-boss/)，程式 228c24e，靜態分支 65eed9a，run 51126218822 成功。由 main 建置後將 dist 內容與 version.txt、samples/、.nojekyll 更新至既有 gh-pages，不要強推。詳見 docs/DEVLOG.md。
