# 疊樓高手

單手 H5 小遊戲：樓板左右滑動，看準時機點一下放下，超出下面那層的部分會被切掉，蓋到目標樓層就過關。沒疊上或逾時，立刻可以「馬上再蓋」。

線上玩：https://yuanmi-dev.github.io/die-lou-gaoshou/

## 玩法重點
- 8 關：打地基、小公寓、辦公樓、忽快忽慢、商場大樓、窄地基、高速電梯、天際線，每關都有明確樓層目標。
- 對得很準（誤差 0.2 以內）會自動吸附、不切邊；連續 3 次完美，樓板會長回一點寬度。
- 星等依頂樓剩下的寬度：70% 以上三星、40% 以上兩星。

## 破完 8 關之後
- 8 關是教學／主線。第 8 關過關後解鎖兩個模式；在那之前，選單上兩個模式都顯示「破完 8 關解鎖」。第 8 關過關的結算畫面，主按鈕直接是「挑戰無限模式」。
- **無限模式**：樓板速度隨樓層連續上升（3.0→7.4），第 8 層起部分樓層改成忽快忽慢，每層限 8 秒內放下。分數 = 樓層數，最佳存在 localStorage；失敗後「馬上再蓋」，沒有廣告。
- **每日挑戰**：用亞洲／台北日期當種子，每一層的速度、移動方式、從哪邊進來當天都一樣。可以重來，選單與結算都會顯示今天日期與今日最佳；同時記錄連續玩了幾天（昨天有玩、今天接著玩才累計）。沒有伺服器、沒有帳號，全部存在本機。
- 舊存檔（`dieLouGaoshou.v1`）相容：只多加 `endless`、`daily` 欄位，關卡星等不動。
- 測試介面：`beatRun('endless'|'daily', {driver, seed, date, cap})`、`dailyHash(date)`、`setToday(date)`、`streakAfterPlay`；結果見 `screenshots/modes-test.json`。

## 架構
- 純 HTML + JavaScript：`index.html` + `game.js`（遊戲邏輯、關卡、模式、存檔、`window.__DIELOU__` 測試介面）+ `scene3d.js`（Three.js 3D 畫面）。
- 3D 畫面：溫暖日光（半球光＋方向光）、柔和陰影、霧面粉彩材質、淡藍天空與遠方山丘。鏡頭是正面略俯的 3/4 視角，隨樓層上升平滑上移；手機直向時依樓板移動範圍自動調整距離，讓左右對齊看得清楚。首頁背景是一座慢慢左右轉動的粉彩小樓與小鎮。
- 樓層是粉彩木屋樓板：本體、底部飾條與圓角屋簷會沿寬度方向縮放；正面窗戶、陽台、一樓小門是獨立零件，依目前寬度重新排列或隱藏（窄樓層只留一扇窗）。被切掉的部分會以同款樓板碎塊掉落旋轉。過關時頂樓會蓋上小斜屋頂。移動中的樓板吊在吊鉤下左右滑動。
- 3D 模型全部由 Sculta 建置，`.sculta` 原始檔與 `.glb` 都在 `assets/models/`：`floor`（樓層）、`roof`（頂樓屋頂）、`crane`（吊鉤與吊繩）、`town`（果樹、路燈、籬笆、花、灌木）。預覽圖在 `assets/models/previews/`。重新匯出：`npx -y sculta-3d eval --strict --scene --out floor.glb --render previews/floor-quad.png --view quad < floor.sculta`。
- Three.js（v0.170.0）只放必要檔案在 `vendor/`（`three.module.min.js`、`addons/loaders/GLTFLoader.js`、`addons/utils/BufferGeometryUtils.js`、`LICENSE`），用 importmap 以相對路徑載入，GitHub Pages 子路徑可直接執行。載入中顯示「載入小鎮中…」；模型載入失敗時以簡單方塊代替，不會黑屏。
- 固定 60 Hz 更新，`pointerdown` 立即放下，沒有點擊延遲；切到背景自動暫停；音效用 Web Audio 合成。
- 進度存在 localStorage。

## 廣告
- `CFG.ADS_ENABLED = false`：預留廣告位但預設關閉。
- 即使開啟，也只會在「下一關」時出現；遊玩中不放橫幅、失敗後與重來時一律不出廣告。

## 驗證
- `window.__DIELOU__` 提供自動測試介面（beatLevel / beatAll / startLevel）。
- 熟練機器人 8 關全三星；不操作、一直點、亂點、隨機點的機器人全部失敗。結果在 `screenshots/bot-results.json`。
- `screenshots/` 內的圖片都是無頭瀏覽器實際遊玩截圖（`promo.png` 只是在實機截圖外加標題）。

---
玩咖 WANT CAR｜聯絡：hanfourhuang@gmail.com
