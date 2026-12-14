# 疊樓高手

單手 H5 小遊戲：樓板左右滑動，看準時機點一下放下，超出下面那層的部分會被切掉，蓋到目標樓層就過關。沒疊上或逾時，立刻可以「馬上再蓋」。

線上玩：https://yuanmi-dev.github.io/die-lou-gaoshou/

## 玩法重點
- 8 關：打地基、小公寓、辦公樓、忽快忽慢、商場大樓、窄地基、高速電梯、天際線，每關都有明確樓層目標。
- 對得很準（誤差 0.2 以內）會自動吸附、不切邊；連續 3 次完美，樓板會長回一點寬度。
- 星等依頂樓剩下的寬度：70% 以上三星、40% 以上兩星。

## 架構
- 純 HTML + Canvas + JavaScript，無外部相依，`index.html` + `game.js`。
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
