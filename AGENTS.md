# AssetForge Studio

- 本輪只限 M02，保護 M00 成品與 M01 工作站。手機 Safari 優先，額外費用 NT$0。勿接入計費模型、常駐伺服器、付費 runner 或未核實授權的美術。不可用其他專案的範例冒充原創。
- 先讀 HANDOFF.md、DESIGN.md、TESTING.md 與 ASSET_CREDITS.md。只提交必要程式、可追溯產物與驗收資料。
- 編輯 bridge 後以 Blender 4.3.2 重建受影響模型，更新衍生圖集與匯入驗證。不要提交 .blend1、安裝快取、秘密或私有資料。
- 真機與 WebKit 分開記錄。修改主要入口要測試下載內容。保持 Pages 子路徑相容，僅在授權後發佈。技術庫與專案日誌分開處理。
- 保留 evidence/ 原始基準，M01 驗收使用 m01/。IndexedDB 結構變動要先驗證舊檔和備份，禁止清庫重建。不要把測試者私人資料加入驗收或 Pages。
- M02 使用 kind 9 與 forge.rev 2。母模和證據放 m02/，部署套件放 public/forge/。變更幾何時重跑 basis、Validator、網格檢查及引擎讀回，不以三角面數代替視覺審查。
