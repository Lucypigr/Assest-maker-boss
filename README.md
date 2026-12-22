# AssetForge Studio｜素材生成大全

[開啟手機測試工作台](https://lucypigr.github.io/Assest-maker-boss/) · [線上版本](https://lucypigr.github.io/Assest-maker-boss/version.txt)

## M01 · 工作站 0.1.0

手機點「專案」建立遊戲資料夾，回「製作」選類型、專案和參數。生成完成會自動保存。到「素材」開啟紀錄可下載原檔、引用到其他專案或以原參數生成新版本。勾選兩件可對照。右上角可放大預覽，檢視設定不會改寫素材。

「任務」可取消、複製參數和重跑。Safari 在背景或鎖屏可能暫停，重開後請檢查中斷項目。「專案」可下載專案 ZIP。「傳輸」可選取本機檔案、匯出完整備份或合併還原。還原會建立新副本，重複匯入也會新增紀錄。儲存空間可在「設定」查看。

**請定期將完整備份存到「檔案」。** 本機資料依瀏覽器與網站來源分開，清除網站資料或系統回收空間都可能造成遺失。單一輸入檔上限 32 MiB，ZIP 與解開總量上限 128 MiB。大型資料庫請分批匯出素材，分批包不含完整任務歷史。無登入、雲端同步或 AI 推論。

[操作證據](m01/workflows) · [直橫式測試](m01/mobile) · [成品比對](m01/quality.json) · [格式與限制](DESIGN.md)

## M00 原始樣本與操作紀錄

**M00 · 暮誓聖堂 · 0.0.1**　以原創低多邊形硬甲、金屬長劍與地牢檢查手機端可行性。遊戲素材實驗工作台，無登入與付費推論。

選取上方類型會立即產生樣本。調整樣式、Seed 或滑桿後，按「重新生成」。選「素材包 ZIP」取得全部檔案與 asset.json。手機可在 Safari 的下載項目中儲存。3D 拖曳旋轉、雙指縮放。烘焙時間較長時可按取消。地牢使用畫面方向鍵，從青色起點前往金色門。

|素材|範例輸出|
|---|---|
|R01 奇幻長劍|[誓約](evidence/R01.zip) · [荊棘](evidence/R01v1.zip) · [轉台](public/turn)|
|R02 模組禮拜堂|[雙燈](evidence/R02.zip) · [無燈](evidence/R02v0.zip)|
|R03 守誓者|[重盾](evidence/R03.zip) · [輕裝](evidence/R03v0.zip)|
|R04 角色動畫|[三組圖集](evidence/R04.zip) · [輕裝](evidence/R04v0.zip)|
|R05 地牢|[圖塊與地圖](evidence/R05.zip)|
|R06 512px PBR|[鋼](evidence/R06.zip) · [石](evidence/R06v1.zip) · [木](evidence/R06v2.zip)|
|R07 技能|[三組特效](evidence/R07.zip) · [實錄轉檔](evidence/skills.mp4)|
|R08 道具與技能|[六款雙尺寸](evidence/R08.zip)|

[素材來源與權利](ASSET_CREDITS.md) · [架構與整合契約](DESIGN.md) · [重建和驗收](TESTING.md) · [交接](HANDOFF.md) · [日誌](docs/DEVLOG.md)

![工作台](evidence/R03.png)
![技能實際畫格](evidence/vfx-samples.jpg)
![四方向圖集回放](evidence/sentinel.gif)
