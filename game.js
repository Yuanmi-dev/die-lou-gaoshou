/* 疊樓高手 — 點一下放下滑動的樓板，對準才不會被切掉。vanilla canvas。 */
(function () {
  "use strict";

  const CFG = {
    TICK: 1 / 60,
    BH: 1,               // 樓板厚度
    PERFECT: 0.2,       // 剛好對準容差（會吸附，不切）
    GROW_EVERY: 3,       // 連續幾次剛好對準就加寬
    GROW: 0.3,
    SPAWN_GAP: 0.8,      // 生成時比板寬再多出的距離（馬上點必失敗）
    ADS_ENABLED: false, ADS_CLIENT: "",
    STORE_KEY: "dieLouGaoshou.v1"
  };

  const LEVELS = [
    { id: 1, name: "打地基", goal: 8, u: 3.0, w0: 6, ease: false, hint: "教學：等樓板滑到正上方再點。亂點或一直點都會失敗。" },
    { id: 2, name: "小公寓", goal: 10, u: 3.6, w0: 6, ease: false, hint: "沒對準的部分會被切掉。剛好對準會有「剛好」提示。" },
    { id: 3, name: "辦公樓", goal: 12, u: 4.2, w0: 6, ease: false, hint: "連續三次剛好對準，樓板會變寬一點。" },
    { id: 4, name: "忽快忽慢", goal: 12, u: 4.4, w0: 6, ease: true, hint: "這關樓板在中間最快、兩邊變慢。看準節奏再點。" },
    { id: 5, name: "商場大樓", goal: 14, u: 5.0, w0: 6, ease: false, hint: "速度變快。眼睛看塔頂邊緣，比看樓板中間準。" },
    { id: 6, name: "窄地基", goal: 12, u: 4.4, w0: 4.2, ease: false, hint: "地基變窄，容錯變少。寧可慢一點點再點。" },
    { id: 7, name: "高速電梯", goal: 16, u: 5.6, w0: 6, ease: true, hint: "快又忽快忽慢。剛好對準可以把寬度救回來。" },
    { id: 8, name: "天際線", goal: 16, u: 6.2, w0: 5.4, ease: true, hint: "最後一棟。蓋到 16 樓就完工。" }
  ];
  LEVELS.forEach(function (L) {
    const A = L.w0 + CFG.SPAWN_GAP;
    L.A = A;
    L.time = Math.ceil(L.goal * (2 * A / L.u) * 1.1 + 10);
  });

  // ---------- 種子亂數／日期／連續天數 ----------
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(str) {
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  let todayOverride = null;
  function todayStr() { return todayOverride || new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10); }
  function dayShift(date, n) {
    const a = date.split("-").map(Number);
    return new Date(Date.UTC(a[0], a[1] - 1, a[2] + n)).toISOString().slice(0, 10);
  }
  function streakAfterPlay(dl, date) {
    const o = Object.assign({}, dl);
    if (o.last === date) return o;
    o.streak = (o.last === dayShift(date, -1)) ? (o.streak || 0) + 1 : 1;
    o.last = date; o.maxStreak = Math.max(o.maxStreak || 0, o.streak);
    return o;
  }
  function streakShown(dl, today) { return (dl.last === today || dl.last === dayShift(today, -1)) ? (dl.streak || 0) : 0; }

  // ---------- 無限／每日：每一層的速度、移動方式、起始邊由種子決定 ----------
  // 基礎速度隨樓層連續上升 3.0→7.2，再乘上 0.9–1.15 的抖動；第 8 層起有些層改成忽快忽慢。
  function makePlan(seed, offset) {
    const R = rng(seed), list = [];
    return function (f) {
      while (list.length <= f) {
        const k = list.length + offset;
        const base = Math.min(7.2, 3.0 + 0.11 * k);
        const jit = 0.9 + R() * 0.25;
        const ease = k >= 8 && R() < Math.min(0.55, 0.2 + (k - 8) * 0.012);
        list.push({ u: +Math.min(7.4, base * jit).toFixed(3), ease: ease, from: R() < 0.5 ? -1 : 1 });
      }
      return list[f];
    };
  }
  function dailySetup(date) { return { date: date, seed: hashStr("dielou-daily-" + date) }; }

  const $ = function (id) { return document.getElementById(id); };
  const canvas = $("c"), ctx = canvas.getContext("2d");
  const el = {
    hud: $("hud"), hudTitle: $("hudTitle"), hudSub: $("hudSub"), btnMute: $("btnMute"), btnPause: $("btnPause"),
    hint: $("hint"), hintText: $("hintText"), sheet: $("sheet"), resTitle: $("resTitle"), resStars: $("resStars"),
    resBody: $("resBody"), btnRetry: $("btnRetry"), btnNext: $("btnNext"), btnMenu: $("btnMenu"), menu: $("menu"), levels: $("levels"), modes: $("modes")
  };
  let store = {};
  try { store = JSON.parse(localStorage.getItem(CFG.STORE_KEY) || "{}") || {}; } catch (e) { store = {}; }
  store.best = store.best || {};
  store.endless = store.endless || { best: 0, runs: 0 };
  store.daily = store.daily || { date: "", best: 0, last: "", streak: 0, maxStreak: 0, runs: 0 };
  function save() { try { localStorage.setItem(CFG.STORE_KEY, JSON.stringify(store)); } catch (e) {} }
  let muted = !!store.muted;

  let ac = null;
  function unlock() { if (ac) return; try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; } }
  function tone(f, dur, type, g, slide) {
    if (muted || !ac) return;
    const t = ac.currentTime, o = ac.createOscillator(), v = ac.createGain();
    o.type = type || "sine"; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    v.gain.setValueAtTime(g || 0.05, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(v); v.connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
  }

  let level = null, st = "menu", paused = false, t = 0, mode = "level", actPri = null, actSec = null, runDate = null, planOf = null;
  let stack = [], mover = null, chunks = [], combo = 0, perfects = 0, result = null, cam = 0, flash = null;
  let bot = null;

  function startLevel(id, opts) {
    opts = opts || {};
    mode = "level"; planOf = null;
    level = LEVELS.find(function (L) { return L.id === id; }) || LEVELS[0];
    begin(opts, "第 " + level.id + " 關　" + level.name);
  }
  // 無限模式（endless）與每日挑戰（daily）
  function startRun(kind, opts) {
    opts = opts || {};
    mode = kind;
    let seed, offset, title, hint;
    if (kind === "daily") {
      runDate = opts.date || todayStr();
      seed = dailySetup(runDate).seed; offset = 6;
      title = "每日挑戰　" + runDate.slice(5).replace("-", "/");
      hint = "今天每個人的樓板節奏都一樣。可以一直重來，刷新今天的最佳樓層。";
    } else {
      runDate = null;
      seed = opts.seed != null ? opts.seed >>> 0 : (Math.random() * 4294967295) >>> 0;
      offset = 0;
      title = "無限模式";
      hint = "樓板會越來越快，還會忽快忽慢。每層 8 秒內要放下。蓋越高越好。";
    }
    planOf = makePlan(seed, offset);
    const w0 = 6;
    level = { id: kind, name: title, goal: Infinity, u: planOf(0).u, w0: w0, ease: false, A: w0 + CFG.SPAWN_GAP, time: Infinity, floorLimit: 8, hint: hint };
    begin(opts, title);
  }
  function begin(opts, title) {
    stack = [{ x: 0, w: level.w0, c: 0 }];
    chunks = []; combo = 0; perfects = 0; result = null; t = 0; cam = 0; flash = null; paused = false;
    bot = opts.bot ? { style: opts.bot, last: -1, r: 12345 } : null;
    spawn();
    st = "play";
    el.menu.hidden = true; el.sheet.classList.remove("on"); el.hud.hidden = false;
    el.btnPause.hidden = false; el.btnPause.textContent = "暫停";
    el.hint.hidden = false; el.hintText.textContent = level.hint;
    el.hudTitle.textContent = title;
    hud();
  }
  function top() { return stack[stack.length - 1]; }
  function floors() { return stack.length - 1; }
  function spawn() {
    let from = floors() % 2 === 0 ? -1 : 1, ease = level.ease;
    if (planOf) { const P = planOf(floors()); from = P.from; ease = P.ease; level.u = P.u; }
    mover = { w: top().w, ph: from < 0 ? -Math.PI / 2 : Math.PI / 2, dir: from < 0 ? 1 : -1, pos: from * level.A, ease: ease, age: 0 };
    mover.x = top().x + mover.pos;
  }
  function moverPos() {
    if (mover.ease) return level.A * Math.sin(mover.ph);
    return mover.pos;
  }
  function bestNow() {
    if (mode === "endless") return store.endless.best;
    return store.daily.date === runDate ? store.daily.best : 0;
  }
  function hud() {
    if (!level) return;
    if (mode !== "level") {
      const warn = mover && level.floorLimit - mover.age < 4 ? "　本層剩 " + Math.ceil(level.floorLimit - mover.age) + " 秒" : "";
      el.hudSub.textContent = floors() + " 樓　" + (mode === "daily" ? "今日最佳 " : "最佳 ") + bestNow() + " 樓" + warn;
      return;
    }
    const left = Math.max(0, level.time - t);
    el.hudSub.textContent = floors() + " / " + level.goal + " 樓　寬 " + Math.round(top().w / level.w0 * 100) + "%　剩 " + Math.ceil(left) + " 秒";
  }

  function drop() {
    if (st !== "play" || paused || !mover) return;
    const T = top();
    let x = mover.x, w = mover.w;
    const off = x - T.x;
    if (Math.abs(off) <= CFG.PERFECT) {
      x = T.x; combo++; perfects++;
      if (combo % CFG.GROW_EVERY === 0) w = Math.min(level.w0, w + CFG.GROW);
      flash = { text: combo >= CFG.GROW_EVERY && combo % CFG.GROW_EVERY === 0 ? "剛好！變寬" : "剛好！", t: 0.7 };
      if (!bot) tone(660 + Math.min(combo, 8) * 60, 0.12, "triangle", 0.05);
    } else {
      combo = 0;
      const overlap = w - Math.abs(off);
      if (overlap <= 0) {
        chunks.push({ x: x, w: w, y: floors() + 1, vy: 0, vx: off > 0 ? 1.5 : -1.5, c: stack.length });
        mover = null;
        if (!bot) tone(140, 0.4, "sawtooth", 0.06, 60);
        finish(false, "沒疊上");
        return;
      }
      const nx = T.x + off / 2;
      const cutW = w - overlap;
      const cutX = off > 0 ? nx + overlap / 2 + cutW / 2 : nx - overlap / 2 - cutW / 2;
      chunks.push({ x: cutX, w: cutW, y: floors() + 1, vy: 0, vx: off > 0 ? 1.2 : -1.2, c: stack.length });
      x = nx; w = overlap;
      if (!bot) tone(330, 0.08, "square", 0.04);
    }
    stack.push({ x: x, w: w, c: stack.length });
    if (floors() >= level.goal) { mover = null; finish(true, "完工了"); return; }
    spawn();
  }

  function step(dt) {
    if (st !== "play" || paused) return;
    if (bot) driveBot();
    if (st !== "play") return;
    t += dt;
    if (mover) {
      mover.age += dt;
      if (mover.ease) {
        mover.ph += dt * level.u / level.A * 1.15;
      } else {
        mover.pos += mover.dir * level.u * dt;
        if (mover.pos > level.A) { mover.pos = level.A; mover.dir = -1; }
        if (mover.pos < -level.A) { mover.pos = -level.A; mover.dir = 1; }
      }
      mover.x = top().x + moverPos();
    }
    if (t >= level.time || (mover && level.floorLimit && mover.age >= level.floorLimit)) finish(false, "逾時");
  }

  function driveBot() {
    const s = bot.style;
    if (s === "idle" || !mover) return;
    if (s === "full") { drop(); return; }
    if (s === "mash") {
      const k = Math.floor(t / 0.35);
      if (k !== bot.last) { bot.last = k; if (k > 0) drop(); }
      return;
    }
    if (s === "random") {
      bot.r = (bot.r * 1103515245 + 12345) & 0x7fffffff;
      if (bot.r % 40 === 0) drop();
      return;
    }
    // skilled / late：對準就點；late 模擬人手延遲 0.05 秒（以位置誤差表示）
    const err = mover.x - top().x;
    const lead = s === "late" ? 0.05 * level.u : 0;
    const moving = mover.ease ? Math.cos(mover.ph) : mover.dir;
    if (Math.abs(err + (s === "late" ? Math.sign(moving) * lead : 0)) < 0.06) drop();
  }

  function stars() {
    const r = top().w / level.w0;
    if (r >= 0.7) return 3;
    if (r >= 0.4) return 2;
    return 1;
  }
  function finishRun(reason) {
    st = "result";
    const score = floors();
    const o = { mode: mode, ok: false, score: score, floors: score, perfects: perfects, time: t, reason: reason, newBest: false, u: +level.u.toFixed(2) };
    if (mode === "endless") {
      store.endless.runs++;
      if (score > store.endless.best) { store.endless.best = score; o.newBest = true; }
    } else {
      const d = store.daily;
      if (d.date !== runDate) { d.date = runDate; d.best = 0; }
      d.runs++;
      if (score > d.best) { d.best = score; o.newBest = true; }
      store.daily = Object.assign(d, streakAfterPlay(d, runDate));
      o.streak = store.daily.streak;
    }
    save();
    o.best = bestNow();
    result = o;
    if (bot) return;
    setTimeout(showResult, 650);
  }
  function finish(ok, reason) {
    if (mode !== "level") { finishRun(reason); return; }
    st = "result";
    const s = ok ? stars() : 0;
    result = { id: level.id, ok: ok, stars: s, time: t, reason: reason, floors: floors(), width: +(top().w / level.w0).toFixed(2), perfects: perfects };
    if (ok) {
      const b = store.best[level.id] || { stars: 0 };
      if (s > b.stars) store.best[level.id] = { stars: s };
      save();
      if (!bot) [523, 659, 784, 1046].forEach(function (f, i) { setTimeout(function () { tone(f, 0.14, "triangle", 0.05); }, i * 90); });
    }
    if (bot) return;
    setTimeout(showResult, ok ? 300 : 650);
  }
  function showResult() {
    if (st !== "result") return;
    el.sheet.classList.add("on"); el.btnPause.hidden = true;
    el.btnNext.hidden = false;
    if (mode !== "level") {
      const kind = mode, dateAtRun = runDate;
      el.resTitle.textContent = (result.reason === "逾時" ? "時間到了　" : "沒疊上　") + result.score + " 樓";
      el.resStars.textContent = result.newBest ? "新紀錄！" : "";
      el.resBody.textContent = (kind === "daily"
        ? "今天（" + dateAtRun.slice(5).replace("-", "/") + "）最佳 " + result.best + " 樓，連續玩了 " + streakShown(store.daily, dateAtRun) + " 天。"
        : "最佳 " + result.best + " 樓。") + "剛好對準 " + result.perfects + " 次。";
      el.btnRetry.textContent = "馬上再蓋";
      actPri = function () { startRun(kind); };
      el.btnNext.hidden = true; actSec = null;
      el.btnMenu.textContent = "回選單";
      return;
    }
    el.btnMenu.textContent = "關卡選單";
    const lid = level.id;
    el.resTitle.textContent = result.ok ? "完工了" : (result.reason === "逾時" ? "時間到了" : "沒疊上");
    el.resStars.textContent = result.ok ? "★".repeat(result.stars) + "☆".repeat(3 - result.stars) : "";
    el.resBody.textContent = result.ok
      ? "蓋到 " + result.floors + " 樓，頂樓還有 " + Math.round(result.width * 100) + "% 寬，剛好對準 " + result.perfects + " 次。"
      : "蓋到 " + result.floors + " / " + level.goal + " 樓。按「馬上再蓋」立刻重來，不用等。";
    if (result.ok && lid === LEVELS.length) {
      // 破完最後一關：下一步只有一個——去無限模式
      el.resBody.textContent += "　無限模式和每日挑戰解鎖了！";
      el.btnRetry.textContent = "挑戰無限模式";
      actPri = function () { startRun("endless"); };
      el.btnNext.textContent = "再玩這關"; actSec = function () { startLevel(lid); };
    } else {
      el.btnRetry.textContent = "馬上再蓋";
      actPri = function () { startLevel(lid); };
      el.btnNext.textContent = "下一關";
      actSec = function () { maybeAd("next"); startLevel(lid + 1); };
      el.btnNext.hidden = !(result.ok && lid < LEVELS.length);
    }
  }
  function maybeAd(where) {
    if (!CFG.ADS_ENABLED || !CFG.ADS_CLIENT || where !== "next") return false;
    try { if (typeof window.adBreak === "function") window.adBreak({ type: "next", name: "level-next" }); } catch (e) {}
    return true;
  }
  function menu() {
    st = "menu"; bot = null;
    el.sheet.classList.remove("on"); el.menu.hidden = false; el.hud.hidden = true; el.btnPause.hidden = true; el.hint.hidden = true;
    renderMenu();
  }
  function unlocked(id) { return id === 1 || !!(store.best[id - 1] && store.best[id - 1].stars); }
  function modesOpen() { const b = store.best[LEVELS.length]; return !!(b && b.stars); }
  function renderModes() {
    const open = modesOpen(), today = todayStr();
    el.modes.className = open ? "on" : "";
    const dl = store.daily, shown = streakShown(dl, today), played = dl.date === today;
    const cards = [
      { id: "endless", title: "無限模式", sub: open ? (store.endless.best ? "最佳 " + store.endless.best + " 樓" : "還沒玩過，越蓋越快") : "破完 " + LEVELS.length + " 關解鎖",
        go: function () { startRun("endless"); } },
      { id: "daily", title: "每日挑戰　" + today.slice(5).replace("-", "/"),
        sub: open ? (played ? "今日最佳 " + dl.best + " 樓" : "今天還沒玩") + "　連續 " + shown + " 天" : "破完 " + LEVELS.length + " 關解鎖",
        go: function () { startRun("daily"); } }
    ];
    el.modes.innerHTML = open ? '<div class="mh">闖關完成，接下來玩這個</div>' : '<div class="mh">闖關之後</div>';
    cards.forEach(function (c, i) {
      const b = document.createElement("button");
      b.id = "mode-" + c.id; b.disabled = !open;
      b.className = open && (i === 0 ? !store.endless.runs : (store.endless.runs > 0 && !played)) ? "go" : "";
      b.innerHTML = '<span class="n">' + c.title + '</span><span class="s">' + c.sub + "</span>";
      b.addEventListener("click", function () { unlock(); c.go(); });
      el.modes.appendChild(b);
    });
  }
  function renderMenu() {
    renderModes();
    el.levels.innerHTML = "";
    LEVELS.forEach(function (L) {
      const b = document.createElement("button");
      const best = store.best[L.id];
      b.disabled = !unlocked(L.id);
      b.innerHTML = '<span class="n">' + L.id + "　" + L.name + '</span><span class="s">' + L.goal + " 樓　" +
        (best ? "★".repeat(best.stars) + "☆".repeat(3 - best.stars) : (b.disabled ? "未解鎖" : "未過關")) + "</span>";
      b.addEventListener("click", function () { unlock(); startLevel(L.id); });
      el.levels.appendChild(b);
    });
  }

  // ---------- 繪圖 ----------
  let W = 0, H = 0;
  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth; H = window.innerHeight;
    canvas.width = Math.floor(W * dpr); canvas.height = Math.floor(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  const HUES = ["#c0563b", "#d9733f", "#e08a4a", "#e9a94f", "#f0c05a", "#a7c46a", "#6fb07a", "#4f9a94", "#4a7fb0", "#6a68b0", "#9a5fa8", "#c0587f"];
  function floorColor(i) { return HUES[i % HUES.length]; }
  function drawFloor(x, w, y, c, sc, cx, by, alpha) {
    const px = cx + (x - w / 2) * sc, py = by - (y + 1) * CFG.BH * sc, pw = w * sc, ph = CFG.BH * sc;
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.fillStyle = floorColor(c); ctx.fillRect(px, py, pw, ph);
    ctx.fillStyle = "rgba(255,255,255,.18)"; ctx.fillRect(px, py, pw, ph * 0.16);
    ctx.fillStyle = "rgba(0,0,0,.14)"; ctx.fillRect(px, py + ph * 0.84, pw, ph * 0.16);
    // 窗戶
    const win = Math.max(1, Math.floor(w / 0.8));
    ctx.fillStyle = "rgba(255,248,220,.75)";
    for (let k = 0; k < win; k++) {
      const wx = px + (k + 0.5) * pw / win - ph * 0.14;
      if (wx > px + 2 && wx + ph * 0.28 < px + pw - 2) ctx.fillRect(wx, py + ph * 0.3, ph * 0.28, ph * 0.38);
    }
    ctx.globalAlpha = 1;
  }
  function draw() {
    if (!level) return;
    const h = floors();
    const g = ctx.createLinearGradient(0, 0, 0, H);
    const k = Math.min(1, h / 18);
    g.addColorStop(0, k > 0.6 ? "#2a3f73" : "#7fb3d5"); g.addColorStop(1, k > 0.6 ? "#e6a36a" : "#d8ecf5");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    const sc = Math.min(W * 0.92 / (level.A * 2), 46);
    const targetCam = Math.max(0, h - 5);
    cam += (targetCam - cam) * 0.12;
    const cx = W / 2;
    const by = H - Math.max(120, H * 0.16) + cam * CFG.BH * sc;
    // 遠景城市
    ctx.fillStyle = "rgba(60,80,110,.25)";
    for (let i = 0; i < 12; i++) {
      const bw = W / 10, bh = 60 + ((i * 53) % 90);
      ctx.fillRect(i * bw - 10, by - bh + cam * sc * 0.6 * CFG.BH - 0, bw - 6, bh + 400);
    }
    ctx.fillStyle = "#6d8a4f"; ctx.fillRect(0, by, W, H);
    ctx.fillStyle = "#8a7a64"; ctx.fillRect(cx - level.w0 * sc / 2 - 8, by, level.w0 * sc + 16, 10);
    // 目標樓層線
    const gy = by - (level.goal + 1) * CFG.BH * sc;
    if (mode === "level" && gy > -10) {
      ctx.strokeStyle = "rgba(255,255,255,.7)"; ctx.setLineDash([8, 8]); ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = "#fff"; ctx.font = "bold 13px sans-serif"; ctx.textAlign = "left"; ctx.fillText("目標 " + level.goal + " 樓", 12, gy - 6);
    }
    for (let i = 0; i < stack.length; i++) {
      const f = stack[i];
      drawFloor(f.x, f.w, i, f.c, sc, cx, by);
    }
    if (mover && st === "play") {
      drawFloor(mover.x, mover.w, h + 1, stack.length, sc, cx, by);
      // 對準輔助：塔頂邊緣淡線
      ctx.strokeStyle = "rgba(255,255,255,.35)"; ctx.lineWidth = 1;
      const T = top();
      [T.x - T.w / 2, T.x + T.w / 2].forEach(function (ex) { const X = cx + ex * sc; ctx.beginPath(); ctx.moveTo(X, by - (h + 1) * sc); ctx.lineTo(X, by - (h + 3) * sc); ctx.stroke(); });
    }
    chunks.forEach(function (c) { drawFloor(c.x, c.w, c.y, c.c, sc, cx, by, 0.9); });
    if (flash && flash.t > 0) {
      ctx.globalAlpha = Math.min(1, flash.t * 2);
      ctx.fillStyle = "#fff"; ctx.font = "bold 26px sans-serif"; ctx.textAlign = "center";
      ctx.fillText(flash.text, cx, by - (h + 3) * sc);
      ctx.globalAlpha = 1;
    }
  }

  let last = 0, acc = 0;
  function loop(ts) {
    requestAnimationFrame(loop);
    const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0); last = ts;
    if (st === "play" && !paused) {
      acc += dt;
      while (acc >= CFG.TICK) { step(CFG.TICK); acc -= CFG.TICK; if (st !== "play") break; }
      hud();
    } else acc = 0;
    chunks.forEach(function (c) { c.vy += 18 * dt; c.y -= c.vy * dt; c.x += c.vx * dt; });
    chunks = chunks.filter(function (c) { return c.y > -30; });
    if (flash) flash.t -= dt;
    if (st !== "menu") draw();
  }

  // 輸入：pointerdown 立即放下（畫面任何地方）
  canvas.addEventListener("pointerdown", function (e) { e.preventDefault(); unlock(); drop(); if (t > 1) el.hint.hidden = true; });
  window.addEventListener("keydown", function (e) {
    if (e.repeat) return;
    if (e.key === " " || e.key === "Enter" || e.key === "ArrowDown") {
      if (st === "play") drop();
      else if (st === "result" && el.sheet.classList.contains("on") && actPri) actPri();
    }
  });
  el.btnMute.textContent = muted ? "聲音 關" : "聲音 開";
  el.btnMute.addEventListener("click", function () { muted = !muted; store.muted = muted; save(); el.btnMute.textContent = muted ? "聲音 關" : "聲音 開"; });
  el.btnPause.addEventListener("click", function () { if (st !== "play") return; paused = !paused; el.btnPause.textContent = paused ? "繼續" : "暫停"; });
  el.btnRetry.addEventListener("click", function () { unlock(); if (actPri) actPri(); });
  el.btnNext.addEventListener("click", function () { unlock(); if (actSec) actSec(); });
  el.btnMenu.addEventListener("click", menu);
  document.addEventListener("visibilitychange", function () { if (document.hidden && st === "play") { paused = true; el.btnPause.textContent = "繼續"; } });
  window.addEventListener("resize", resize);
  resize(); renderMenu(); requestAnimationFrame(loop);

  function beatLevel(id, opts) {
    opts = opts || {};
    startLevel(id, { bot: opts.driver || "skilled" });
    let n = 0;
    while (st === "play" && n++ < 60 * 300) step(CFG.TICK);
    const out = Object.assign({ driver: bot.style }, result);
    menu();
    return out;
  }
  // 無限／每日機器人：蓋到 cap 層不失敗就算通過
  function beatRun(kind, opts) {
    opts = opts || {};
    startRun(kind, { bot: opts.driver || "skilled", date: opts.date, seed: opts.seed });
    const cap = opts.cap || 100;
    let n = 0;
    while (st === "play" && floors() < cap && n++ < 60 * 1200) step(CFG.TICK);
    const out = { driver: bot ? bot.style : null, crashed: st === "result", floors: floors(), t: +t.toFixed(1), u: +level.u.toFixed(2), reason: result && result.reason, score: floors() };
    menu();
    return out;
  }
  function dailyHash(date, n) {
    const f = makePlan(dailySetup(date).seed, 6), a = [];
    for (let i = 0; i < (n || 60); i++) a.push(f(i));
    return { hash: hashStr(JSON.stringify(a)), first: a.slice(0, 3) };
  }
  function beatAll(opts) {
    opts = opts || {};
    const d = opts.driver || "skilled";
    const rows = LEVELS.map(function (L) { return beatLevel(L.id, { driver: d }); });
    const ok = d === "skilled" ? rows.every(function (r) { return r.ok && r.stars === 3; }) : rows.every(function (r) { return !r.ok; });
    return { driver: d, ok: ok, rows: rows };
  }
  window.__DIELOU__ = {
    CFG: CFG, LEVELS: LEVELS.map(function (L) { return { id: L.id, name: L.name, goal: L.goal, u: L.u, ease: L.ease, time: L.time }; }),
    startLevel: startLevel, beatLevel: beatLevel, beatAll: beatAll, drop: drop,
    startEndless: function (o) { startRun("endless", o); }, startDaily: function (o) { startRun("daily", o); },
    showResult: showResult, beatRun: beatRun, setToday: function (d) { todayOverride = d || null; renderModes(); }, today: todayStr, dailyHash: dailyHash,
    planAt: function (i, kind, seed) { const f = makePlan(seed || 1, kind === "daily" ? 6 : 0); return f(i); },
    streakAfterPlay: streakAfterPlay, streakShown: streakShown, dayShift: dayShift, modesOpen: modesOpen, store: function () { return JSON.parse(JSON.stringify(store)); },
    get: function () { return { st: st, mode: mode, id: level && level.id, floors: floors(), t: t, u: level && level.u }; },
    adsState: function () { return { enabled: CFG.ADS_ENABLED, client: CFG.ADS_CLIENT }; }
  };
})();
