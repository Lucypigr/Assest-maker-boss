# 開發紀錄

## 2026-12-23　0.2.0／M02

以 974514d 為基準。新增製作中心的模型類別、六家族十八原型、兩級幾何、三種風格、程序 PBR 與外部 glTF ZIP。保留既有 IndexedDB 與舊版生成器。修正倒角切線、雙指縮放與灰模過曝。Blender 4.3.2 讀回四對模型，Godot 4.7.2 實際渲染 18 件，Chromium 94 個生成案例、WebKit 手機工作站、舊版 18 包 63 個正式檔回歸見 [驗收](../TESTING.md)。iPhone 真機、極端參數及 Q5 最終美術驗收仍待確認。

正式程式 [4a25fdd](https://github.com/Lucypigr/Assest-maker-boss/commit/4a25fdd01c4e7748d0a587d0aceac9fef50aa653)，gh-pages bf5b60d，[Pages 51156924132](https://github.com/Lucypigr/Assest-maker-boss/actions/runs/51156924132) 成功。[正式站](https://lucypigr.github.io/Assest-maker-boss/) 79 個檔案逐位元組吻合。WebKit 在正式站生成長劍、拱門、寶箱與守衛，四件 GLB 均與本地 WebKit 下載一致。見 m02/live。後續提交只回填驗收資料。

## 2026-12-23　0.1.0／M01

從 b267dbcf 接續。工作站加入 IndexedDB、專案共用、任務中斷與重試、檢視器及本地檔案交換。保留 M00 全部母版。18 包 63 個正式檔一致，WebKit 39 件壓測與乾淨環境備份還原通過，詳見 [驗收](../TESTING.md)。實機 Safari 儲存和下載仍待確認。
[正式站](https://lucypigr.github.io/Assest-maker-boss/) 程式 b5e1313，gh-pages 0702b37，[Pages 51145792150](https://github.com/Lucypigr/Assest-maker-boss/actions/runs/51145792150) 成功。回讀版本標記與 33 個檔案比對相符，正式入口 WebKit 軟體渲染八類直橫式操作通過。後續驗收紀錄提交不改變部署程式。


## 2026-12-23　0.0.1／M00

- 從 d8034ec 建立原創暮誓聖堂。bridge/ 建模及 Cycles 烘焙，src/ 提供瀏覽器衍生、圖集與地牢，evidence/ 保存實際輸出。
- 調整 WebKit 選單、3D 正面、蒙皮節點、鞋底 IK、木紋平鋪與火焰半徑。桌面和手機模擬回歸、下載包驗證、Godot 匯入結果見 TESTING.md。
- 無訂閱、AI 推論、付費 runner 或常駐運算。尚缺 iPhone 實機驗證。未指定 Notion 專案日誌，僅保留此增量交接。
- 程式 [228c24e](https://github.com/Lucypigr/Assest-maker-boss/commit/228c24e5a1e68046dcc3fb62b2437f74deadd764)，靜態來源 [gh-pages / 65eed9a](https://github.com/Lucypigr/Assest-maker-boss/commit/65eed9a06b28bf938703ecf1fc34c545dbdef979)。Pages 設定請求曾回 403，後續回讀已由 gh-pages 根目錄建置。[自動部署](https://github.com/Lucypigr/Assest-maker-boss/actions/runs/51126218822) build、deploy、report-build-status 全部成功。
- [公開測試站](https://lucypigr.github.io/Assest-maker-boss/) 回傳正確 version.txt，逐一核對公開的 40 個檔案與本機靜態檔相同。WebKit 26.0 公開站直橫向 R01–R08 通過。日誌更新不改變部署內容。
