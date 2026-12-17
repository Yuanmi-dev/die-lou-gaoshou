// 疊樓高手 — Three.js 3D 場景（模型由 Sculta 建置，原始檔在 assets/models/*.sculta）
// 遊戲邏輯仍在 game.js；這裡只負責把每一幀的遊戲狀態畫成 3D。
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const canvas = document.getElementById("c");
const loadingEl = document.getElementById("loading");
const flashEl = document.getElementById("flash");
const goalEl = document.getElementById("goalTag");

const MODEL_W = 6.0;      // floor.sculta 的名義寬度
const FILES = ["floor", "roof", "crane", "town"];
window.__MODELS_LOADED__ = 0;
window.__MODEL_FILES__ = {};
window.__SCENE3D_READY__ = false;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
} catch (e) {
  renderer = null;
}
if (!renderer) {
  if (loadingEl) loadingEl.textContent = "這個瀏覽器無法顯示 3D，請換一個瀏覽器開啟。";
} else {
  init();
}

function init() {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;

  const scene = new THREE.Scene();
  const SKY = new THREE.Color("#c4e6f3");
  scene.background = SKY;
  scene.fog = new THREE.Fog("#d2edf6", 60, 120);
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 160);

  // 溫暖日光（沿用核准樣品的燈光手法）
  scene.add(new THREE.HemisphereLight("#fff6e0", "#9ccf7a", 1.25));
  const sun = new THREE.DirectionalLight("#fff0cf", 2.3);
  sun.position.set(6, 12, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 14, bottom: -10, near: 1, far: 40 });
  sun.shadow.radius = 6;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  scene.add(sun.target);
  const fill = new THREE.DirectionalLight("#d8ecff", 0.35);
  fill.position.set(-6, 5, -5);
  scene.add(fill);

  const mat = (c, r = 0.9) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: 0 });

  // ---------- 小鎮地基：草地、土丘側面 ----------
  const ground = new THREE.Group();
  scene.add(ground);
  const grassTop = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 11.5, 0.3, 96), mat("#9fd36b", 0.92));
  grassTop.scale.z = 0.8;
  grassTop.position.y = -0.15;
  grassTop.receiveShadow = true;
  ground.add(grassTop);
  const soil = new THREE.Mesh(new THREE.CylinderGeometry(11.45, 10.6, 1.6, 96), mat("#c9a57a", 0.95));
  soil.scale.z = 0.8;
  soil.position.y = -1.1;
  soil.receiveShadow = true;
  ground.add(soil);
  const patchMat = mat("#aada76", 0.92);
  for (const [x, z, r] of [[-6.5, 2.6, 1.6], [6.8, 1.8, 1.4], [4.2, 4.6, 1.2], [-4.6, -4.8, 1.3], [7.5, -3.5, 1.0]]) {
    const p = new THREE.Mesh(new THREE.CircleGeometry(r, 40), patchMat);
    p.rotation.x = -Math.PI / 2; p.scale.y = 0.7;
    p.position.set(x, 0.006, z);
    p.receiveShadow = true;
    ground.add(p);
  }
  // 遠方柔和山丘
  const hillMat = [mat("#b5dfa0", 0.95), mat("#a6d694", 0.95)];
  [[-16, -22, 9, 4], [2, -26, 12, 5], [18, -21, 8, 3.6], [-30, -30, 14, 6], [30, -30, 13, 5.5]].forEach(([x, z, r, h], i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 20), hillMat[i % 2]);
    m.scale.y = h / r;
    m.position.set(x, -1.2, z);
    scene.add(m);
  });
  // 地基石台（樓的底座）
  const baseStone = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.06, 0.34, 64), mat("#e9dcc2", 0.9));
  baseStone.position.y = 0.0;
  baseStone.receiveShadow = true;
  baseStone.castShadow = true;
  ground.add(baseStone);
  const pathMat = mat("#efdcb0", 0.95);
  const path = new THREE.Mesh(new THREE.CircleGeometry(1.0, 32), pathMat);
  path.rotation.x = -Math.PI / 2; path.scale.set(1.1, 2.4, 1);
  path.position.set(0.2, 0.008, 3.6);
  path.receiveShadow = true;
  ground.add(path);

  // ---------- 載入模型 ----------
  const loader = new GLTFLoader();
  const load = (n) => new Promise((res) => {
    loader.load("./assets/models/" + n + ".glb", (g) => {
      window.__MODELS_LOADED__++;
      window.__MODEL_FILES__[n] = true;
      res(g.scene);
    }, undefined, (err) => {
      console.warn("model load failed:", n, err && err.message);
      window.__MODEL_FILES__[n] = false;
      res(null);
    });
  });
  function prep(o) {
    o.traverse((n) => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
    return o;
  }
  function pick(root, test) {
    const g = new THREE.Group();
    for (const c of [...root.children]) if (test(c.name)) g.add(c);
    return g;
  }

  // 粉彩樓層配色：牆面 / 屋簷
  const PAL = [
    ["#fff1dc", "#f4a9a8"], ["#fff4e2", "#f7c98b"], ["#fbf6df", "#f2dd8a"], ["#f1f7e4", "#b9d98f"],
    ["#e9f5ee", "#93cfb0"], ["#e7f3f6", "#93c9dc"], ["#eeedf8", "#aaa9dd"], ["#f6ecf6", "#d3a6d6"],
    ["#fdeef0", "#f2a7bd"], ["#fff3e6", "#f5b48f"]
  ];
  const FOUND = ["#f3e3c8", "#dcbd95"];

  let floorTpl = null, roofTpl = null, craneTpl = null, town = null;
  const tower = new THREE.Group(); scene.add(tower);
  const decoRoot = new THREE.Group(); scene.add(decoRoot);
  const chunkRoot = new THREE.Group(); scene.add(chunkRoot);
  const menuTower = new THREE.Group(); scene.add(menuTower);
  let moverObj = null, craneObj = null, roofObj = null, goalObj = null;

  // 後備：模型載入失敗時用圓角感的簡單方塊，不黑屏
  function fallbackFloor() {
    const g = new THREE.Group();
    const b = new THREE.Mesh(new THREE.BoxGeometry(5.8, 0.84, 2.4), mat("#fff1dc"));
    b.position.y = 0.46; b.name = "body"; g.add(b);
    const e = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.18, 2.6), mat("#f4a9a8"));
    e.position.y = 0.91; e.name = "eave"; g.add(e);
    return prep(g);
  }

  Promise.all(FILES.map(load)).then(([floor, roof, crane, townG]) => {
    floorTpl = floor ? prep(floor) : fallbackFloor();
    roofTpl = roof ? prep(roof) : null;
    craneTpl = crane ? prep(crane) : null;
    town = townG ? prep(townG) : null;
    if (town) placeTown();
    moverObj = makeFloor();
    scene.add(moverObj);
    if (craneTpl) {
      craneObj = craneTpl;
      craneObj.scale.setScalar(1.35);
      scene.add(craneObj);
    }
    if (roofTpl) { roofObj = roofTpl; roofObj.visible = false; scene.add(roofObj); }
    // 目標樓層：柔和的粉彩橫桿 + 小旗
    goalObj = new THREE.Group();
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 17, 12), new THREE.MeshStandardMaterial({ color: "#fff7ea", roughness: 0.8, transparent: true, opacity: 0.85 }));
    bar.rotation.z = Math.PI / 2;
    goalObj.add(bar);
    scene.add(goalObj);
    buildMenuTower();
    if (loadingEl) loadingEl.hidden = true;
    window.__SCENE3D_READY__ = true;
    window.__MODELS_OK__ = FILES.every((n) => window.__MODEL_FILES__[n]);
  });

  function placeTown() {
    const tree = pick(town, (n) => n.startsWith("tree_"));
    const lamp = pick(town, (n) => n.startsWith("lamp_"));
    const fence = pick(town, (n) => n.startsWith("fence_"));
    const bush = pick(town, (n) => n.startsWith("bush_"));
    const stems = pick(town, (n) => n === "fl_stems");
    const heads = { pink: pick(town, (n) => n === "pink_heads"), yellow: pick(town, (n) => n === "yellow_heads"), white: pick(town, (n) => n === "white_heads") };
    const put = (obj, x, z, s = 1, ry = 0) => { const o = obj.clone(); o.position.set(x, 0, z); o.scale.setScalar(s); o.rotation.y = ry; decoRoot.add(o); return o; };
    put(tree, -6.6, -2.6, 1.25, 0.3);
    put(tree, 6.9, -3.4, 1.05, 2.2);
    put(tree, -8.6, -6.2, 0.95, 1.1);
    put(tree, 8.8, -7.0, 1.15, 0.4);
    put(lamp, -4.6, 1.6, 1.0);
    put(lamp, 4.8, 1.2, 1.0, Math.PI);
    for (const [x, z, ry] of [[-6.2, 3.4, 0.25], [-3.2, 4.3, 0.12], [3.4, 4.3, -0.12], [6.4, 3.3, -0.28], [-8.8, 1.2, 1.2], [8.9, 0.8, -1.2]]) put(fence, x, z, 1, ry);
    put(bush, -5.2, -0.6, 1.0);
    put(bush, 5.6, -1.0, 0.9, 1.0);
    put(bush, 8.2, 2.6, 1.1, 2.0);
    const flower = (col, x, z, s = 1) => { const g = new THREE.Group(); g.add(stems.clone()); g.add(heads[col].clone()); g.position.set(x, 0, z); g.scale.setScalar(s); decoRoot.add(g); };
    [["pink", -3.0, 2.6], ["yellow", -3.8, 3.1], ["white", 3.2, 2.8], ["pink", 3.9, 2.3], ["yellow", -7.4, 0.4], ["white", 7.2, -0.2],
     ["pink", -1.9, 4.9], ["yellow", 2.0, 5.0], ["white", -6.0, 4.6], ["pink", 6.3, 4.4], ["yellow", 0.0, 5.8, 1.1]].forEach(([c, x, z, s]) => flower(c, x, z, s || 1));
  }

  // ---------- 樓層 ----------
  function makeFloor() {
    const src = floorTpl;
    const g = new THREE.Group();
    const body = new THREE.Group();   // 會沿 X 縮放的本體
    const deco = new THREE.Group();   // 不縮放、依寬度重排的裝飾
    g.add(body); g.add(deco);
    const clones = {};
    for (const c of src.children) {
      const m = c.clone();
      if (m.isMesh && /^(body|eave)$/.test(c.name)) m.material = m.material.clone();
      clones[c.name] = m;
    }
    for (const n of ["body", "trim_b", "eave", "side_frame", "side_glass"]) if (clones[n]) body.add(clones[n]);
    const win = (p) => { const w = new THREE.Group(); for (const s of ["frame", "glass", "bar"]) if (clones[p + "_" + s]) w.add(clones[p + "_" + s]); return w; };
    const wL = win("wL"), wC = win("wC"), wR = win("wR");
    // 窗戶幾何在模型座標（wL 在 x=-2.3），把每一扇窗包成以自己為中心的群組
    const centerWin = (w, x0) => { const o = new THREE.Group(); w.position.x = -x0; o.add(w); return o; };
    const wins = [centerWin(wL, -2.3), centerWin(wC, 0), centerWin(wR, 2.3)];
    // 額外窗戶（窄樓層以外、很寬時不用）；預先複製兩扇備用
    for (let k = 0; k < 3; k++) wins.push(wins[1].clone());
    wins.forEach((w) => deco.add(w));
    const bal = new THREE.Group();
    for (const n of Object.keys(clones)) if (n.startsWith("bal_")) bal.add(clones[n]);
    deco.add(bal);
    const door = new THREE.Group();
    for (const n of ["door", "door_frame", "door_knob"]) if (clones[n]) door.add(clones[n]);
    deco.add(door);
    g.userData = { body, deco, wins, bal, door, key: "", born: -1 };
    return g;
  }

  function tint(g, pal) {
    g.userData.body.traverse((m) => {
      if (!m.isMesh) return;
      if (m.name === "body") m.material.color.set(pal[0]);
      if (m.name === "eave") m.material.color.set(pal[1]);
    });
  }

  // 依寬度擺裝飾：回傳使用的窗戶位置
  function layout(g, w, kind) {
    const key = w.toFixed(3) + kind;
    if (g.userData.key === key) return;
    g.userData.key = key;
    const U = g.userData;
    const s = Math.max(0.02, w / MODEL_W);
    U.body.scale.x = s;
    const wins = U.wins;
    wins.forEach((x) => { x.visible = false; });
    U.bal.visible = false; U.door.visible = false;
    const put = (i, x) => { wins[i].visible = true; wins[i].position.x = x; };
    if (kind === "chunk") {
      if (w >= 1.0) put(1, 0);
      return;
    }
    if (kind === "ground") {
      if (w >= 3.2) { U.door.visible = true; put(0, -w / 2 + 0.95); put(2, w / 2 - 0.95); }
      else if (w >= 1.2) U.door.visible = true;
      return;
    }
    if (w >= 5.3) {
      U.bal.visible = true;
      const off = w / 2 - 0.95;
      put(0, -off); put(2, off);
      if (w >= 7.2) { put(3, -off - 1.35); put(4, off + 1.35); }
    } else if (w >= 3.0) {
      U.bal.visible = true;
    } else if (w >= 1.0) {
      put(1, 0);
    }
    // 側面窗：跟著本體縮放，太窄就不顯示
    for (const n of ["side_frame", "side_glass"]) {
      const m = U.body.children.find((c) => c.name === n);
      if (m) m.visible = w >= 3.0;
    }
  }

  function buildMenuTower() {
    const heights = [6, 6, 5.4, 4.9, 4.9, 4.3];
    heights.forEach((w, i) => {
      const f = makeFloor();
      tint(f, i === 0 ? FOUND : PAL[(i - 1) % PAL.length]);
      layout(f, w, i === 0 ? "ground" : "upper");
      f.position.set(0, i, 0);
      menuTower.add(f);
    });
    if (roofTpl) {
      const r = roofTpl.clone();
      r.visible = true;
      r.scale.x = 4.3 / MODEL_W;
      r.position.set(0, heights.length, 0);
      menuTower.add(r);
    }
  }

  // ---------- 尺寸 ----------
  let W = 1, H = 1;
  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    camera.updateProjectionMatrix();
  }
  window.addEventListener("resize", resize);
  resize();

  // ---------- 每幀同步 ----------
  const floorObjs = [];   // 對應 stack
  const chunkObjs = new Map();
  let lastStackRef = null, camY = 0, menuAngle = 0, roofT = 0, lastTime = performance.now();
  const tmpV = new THREE.Vector3();

  function syncTower(S) {
    if (S.stack !== lastStackRef) {
      lastStackRef = S.stack;
      while (floorObjs.length) tower.remove(floorObjs.pop());
      roofT = 0;
    }
    while (floorObjs.length < S.stack.length) {
      const i = floorObjs.length;
      const f = makeFloor();
      tint(f, i === 0 ? FOUND : PAL[(i - 1) % PAL.length]);
      f.userData.born = performance.now();
      tower.add(f);
      floorObjs.push(f);
    }
    S.stack.forEach((b, i) => {
      const f = floorObjs[i];
      f.position.set(b.x, i, 0);
      layout(f, b.w, i === 0 ? "ground" : "upper");
      // 放下時輕輕彈一下
      const age = (performance.now() - f.userData.born) / 1000;
      const k = i > 0 && age < 0.28 ? 1 - 0.10 * Math.sin(Math.PI * age / 0.28) : 1;
      f.scale.set(1, k, 1);
    });
  }

  function syncChunks(S) {
    const seen = new Set();
    S.chunks.forEach((c, idx) => {
      seen.add(c);
      let o = chunkObjs.get(c);
      if (!o) {
        o = makeFloor();
        tint(o, PAL[((c.c || 1) - 1 + PAL.length) % PAL.length]);
        layout(o, c.w, "chunk");
        chunkRoot.add(o);
        chunkObjs.set(c, o);
      }
      o.position.set(c.x, c.y, 0);
      o.rotation.z = -(c.vx || 0) * 0.12 * Math.min(1, Math.max(0, c.y0 != null ? 1 : 1));
    });
    for (const [c, o] of chunkObjs) if (!seen.has(c)) { chunkRoot.remove(o); chunkObjs.delete(c); }
  }

  function frame() {
    requestAnimationFrame(frame);
    const now = performance.now();
    const dt = Math.min(0.05, (now - lastTime) / 1000); lastTime = now;
    const S = window.__DIELOU_VIEW__ ? window.__DIELOU_VIEW__() : null;
    if (!S || !floorTpl) { renderer.render(scene, camera); return; }

    const portrait = H > W;
    const inMenu = S.st === "menu";
    menuTower.visible = inMenu;
    tower.visible = !inMenu;
    chunkRoot.visible = !inMenu;
    if (goalObj) goalObj.visible = false;
    if (goalEl) goalEl.hidden = true;

    if (inMenu) {
      if (moverObj) moverObj.visible = false;
      if (craneObj) craneObj.visible = false;
      if (roofObj) roofObj.visible = false;
      menuAngle += dt * 0.25;
      menuTower.rotation.y = Math.sin(menuAngle) * 0.35;
      baseStone.scale.set(3.7, 1, 2.1);
      const d = portrait ? 1.18 : 0.86;
      camera.fov = portrait ? 38 : 34;
      camera.position.set(7.0 * d, portrait ? 7.6 : 9.2, 23.0 * d);
      camera.lookAt(0, portrait ? 0.35 : 3.25, 0);
      scene.fog.near = 40; scene.fog.far = 90;
      camera.updateProjectionMatrix();
      sun.position.set(6, 12, 7); sun.target.position.set(0, 2, 0);
      if (flashEl) flashEl.hidden = true;
      renderer.render(scene, camera);
      return;
    }

    const L = S.level;
    const h = S.stack.length - 1;
    const span = Math.max(L.A * 2 + L.w0, 12);
    syncTower(S);
    syncChunks(S);
    baseStone.scale.set(L.w0 / 2 + 0.7, 1, 1.9);

    // 移動中的樓板＋吊鉤
    const showMover = !!(S.mover && S.st === "play");
    if (moverObj) {
      moverObj.visible = showMover;
      if (showMover) {
        moverObj.position.set(S.mover.x, h + 1, 0);
        layout(moverObj, S.mover.w, "upper");
        tint(moverObj, PAL[(S.stack.length - 1) % PAL.length]);
      }
    }
    if (craneObj) {
      craneObj.visible = showMover;
      if (showMover) craneObj.position.set(S.mover.x, h + 2.02, 0.35);
    }

    // 頂樓屋頂（過關時蓋上）
    if (roofObj) {
      const win = S.st === "result" && S.result && S.result.ok;
      roofObj.visible = !!win;
      if (win) {
        const T = S.stack[h];
        roofT = Math.min(1, roofT + dt * 2.2);
        const e = 1 - Math.pow(1 - roofT, 3);
        roofObj.position.set(T.x, h + 0.9 + (1 - e) * 3.0, 0);
        roofObj.scale.x = Math.max(0.2, Math.min(1.15, (T.w + 0.3) / MODEL_W));
      }
    }

    // 目標樓層指示
    if (goalObj && S.mode === "level" && isFinite(L.goal)) {
      const gy = L.goal + 1;
      goalObj.visible = true;
      goalObj.position.set(0, gy, -1.6);
      if (goalEl) {
        tmpV.set(-span / 2 + 0.2, gy, 0).project(camera);
        // 用上一幀相機，位置近似即可
      }
    }

    // 鏡頭：正面略俯的 3/4 視角，隨樓層上升
    const targetCam = Math.max(0, h - 3);
    camY += (targetCam - camY) * Math.min(1, dt * 5);
    if (S.t < 0.05) camY = targetCam;
    const vfov = THREE.MathUtils.degToRad(portrait ? 38 : 32);
    camera.fov = THREE.MathUtils.radToDeg(vfov);
    const dist = (span / 2) / (Math.tan(vfov / 2) * camera.aspect) * 0.94;
    const focusY = camY + 3.3;
    camera.position.set(dist * 0.20, focusY + dist * 0.30, dist * 0.935);
      scene.fog.near = dist + 14; scene.fog.far = dist + 60;
    camera.lookAt(0, focusY, 0);
    camera.updateProjectionMatrix();
    sun.position.set(6, focusY + 11, 7);
    sun.target.position.set(0, focusY - 2, 0);

    // 目標標籤（DOM）
    if (goalEl) {
      if (goalObj && goalObj.visible) {
        tmpV.set(0, L.goal + 1, 0).project(camera);
        const sx = (tmpV.x * 0.5 + 0.5) * W, sy = (-tmpV.y * 0.5 + 0.5) * H;
        goalEl.hidden = !(sy > 70 && sy < H - 40 && tmpV.z < 1);
        goalEl.style.transform = "translate(0," + sy.toFixed(1) + "px)";
        goalEl.textContent = "目標 " + L.goal + " 樓";
      }
    }

    // 「剛好！」提示
    if (flashEl) {
      if (S.flash && S.flash.t > 0) {
        tmpV.set(S.stack[h].x, h + 2.3, 1.4).project(camera);
        flashEl.hidden = false;
        flashEl.textContent = S.flash.text;
        flashEl.style.opacity = String(Math.min(1, S.flash.t * 2));
        flashEl.style.left = ((tmpV.x * 0.5 + 0.5) * W).toFixed(1) + "px";
        flashEl.style.top = ((-tmpV.y * 0.5 + 0.5) * H).toFixed(1) + "px";
      } else flashEl.hidden = true;
    }

    renderer.render(scene, camera);
    window.__DRAW_CALLS__ = renderer.info.render.calls;
  }
  requestAnimationFrame(frame);
  window.__SCENE3D__ = { scene, camera, get renderer() { return renderer; } };
}
