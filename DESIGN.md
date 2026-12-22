# 暮誓聖堂｜M00 技術決策

美術基準採靛藍夜鋼、暖黃銅、酒紅皮革、青色魂晶與菱形刻紋。比例以公尺為單位。固定 seed 187，預設鏡頭、各向光源與相同光照參數的輸出保留在 evidence/。此主題只適用本輪。

## 選型與邊界

已讀 Notion 攻略本第 11 章、文獻資料庫結構、Advanced Game Architecture 及關聯條目。技術庫僅用於提取方法，沒有搬運美術或依賴外部模型。
- AI Procedural Blender Asset Pipeline、Multipart Character Rig 採用參數驗證、可重建網格、分件蒙皮、骨骼掛點和動作接觸驗證。建模邏輯全部明寫，未使用 AI 3D 推論。
- 3D-to-2D Pixel Sprite Baking、Modular Pixel Character Spritesheets、Sprite Atlas & 2D Batching 採用同一角色及裝備驅動圖集、固定格與 pivot。2D Skeletal Animation、Structured AI Sprite Generation 本輪沒有額外的骨架或推論需求。
- Autotile Tileset Synthesis、2D Tilemap & Auto-Layers、Graph-Based 2D Level Generation 採用先連路、後放障礙、再算八鄰接。未引入 WFC、地形體素及編輯器。
- Procedural PBR Materials 選用週期噪聲、環狀距離、材質高度差分。AI Flipbook VFX、Realtime VFX Runtime & Batching 採用確定性繪製、圖集取樣與疊加，不使用影片模型。GPU Texture Compression 延後至有指定目標格式，避免手機二次轉碼。
- Concept-Art Driven Visual QA 採固定原創樣本和視角比對。Local AI 3D Asset Pipeline 尚無已核實可免費運算、可合法交付權重與成果的後端。未開通 API、GPU 或訂閱。

前端使用嚴格 TypeScript、原生 DOM、Vite、Babylon.js WebGL 與 Canvas 2D。單一工作台沒有跨頁狀態需求。localStorage 僅保存最近分類與各類參數，結果須用 ZIP 下載，尚無 IndexedDB 素材庫、OPFS、背景佇列或 WebGPU 測試。生成期間鎖定參數，烘焙逐批讓出主執行緒，取消於檢查點生效。PBR 和圖像繪圖仍有同步區段。來源 A 為手機端程序規則，C 為離線 Blender 建置。B、D、E 目前不開放。

## 匯出契約

每包 asset.json 保存生成耗時（含載入和主要輸出，未含最後 ZIP 包裝）、位元組、解析度、來源、參數與適用模型資訊。asset_id 由規格組成，不是逐次執行流水號。跨 GPU 可能有色彩及反鋸齒差異。ZIP 無損封裝，沒有執行遠端上傳。

- R01 握柄中心附近為原點，+Y 向劍尖。Blade 以護手端為錨縮放，色彩和寬度隨 seed 變化。更換刀型使用不同截面母版。GLB 使用金屬與粗糙度因子及 UV，另有獨立 Cycles 烘焙 PNG。R02 保持世界原點組合，選用燈具，所有組件沿 X 等比調整以保持接合。
- R03 17 bones，武器追隨 WeaponSocket，Shield 追隨左手。硬甲頂點單骨權重。無盾版不在場景繪製盾牌，二進位緩衝仍保留原資料。行走原地循環，遊戲端按 0.88 m/s × 速度百分比前進。戰鬥判定須由遊戲設定。
- R04 八欄、12 列。row = 4 × 動作 + 方向。64 以原生低解析度渲染並量化色階與二值 alpha，128 保留細節，192 等距增加 45° 偏航與 35.264° 俯角。每格時間以毫秒記錄。使用最近鄰、無 mipmap。64px 表示畫格尺寸。動畫節奏變更寫入 JSON，像素內容取相同相位。
- R05 grid 0、3 阻擋，1 道路，2 出口。tiles 索引以 16 欄切分 32px 格。牆遮罩位元依序北東南西、西北東北東南西南。256–259 為地板，260 門，261 箱。點方向鍵探索。未提供 Tiled 或 Godot TileSet。
- R06 BaseColor 以 sRGB 採樣，另三張為線性，Normal 採 +Y。R07 圖集從左上依列取樣，用 straight alpha、SRC_ALPHA / ONE 加法，最後一格全透明，循環間隔 5 格。R08 三欄二列，順序見 JSON。沒有宣稱通過其他引擎的著色或打包。
