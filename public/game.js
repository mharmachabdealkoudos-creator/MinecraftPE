/* Craft — لعبة عالم مكعبات (وضع أوفلاين + أونلاين) */
import * as THREE from './vendor/three.module.js';

/* ================= إعدادات العالم ================= */
const CH = 16;              // عرض القطعة
const WH = 40;              // ارتفاع العالم
const WX = 6, WZ = 6;       // عدد القطع
const SX = CH * WX, SZ = CH * WZ;
const SEA = 13;

const AIR = 0, GRASS = 1, DIRT = 2, STONE = 3, SAND = 4, WOOD = 5, LEAVES = 6, WATER = 7, BRICK = 8;

/* tiles في الأطلس: 0 عشب أعلى،1 عشب جانبي،2 تراب،3 حجر،4 رمل،5 خشب جانبي،6 خشب أعلى،7 أوراق،8 ماء،9 طوب */
const BLOCKS = {
  [GRASS]:  { name: 'عشب',  tiles: [0, 1, 2], hotbar: true },
  [DIRT]:   { name: 'تراب', tiles: [2, 2, 2], hotbar: true },
  [STONE]:  { name: 'حجر',  tiles: [3, 3, 3], hotbar: true },
  [SAND]:   { name: 'رمل',  tiles: [4, 4, 4], hotbar: true },
  [WOOD]:   { name: 'خشب',  tiles: [6, 5, 6], hotbar: true },
  [LEAVES]: { name: 'أوراق', tiles: [7, 7, 7], hotbar: true },
  [BRICK]:  { name: 'طوب',  tiles: [9, 9, 9], hotbar: true },
  [WATER]:  { name: 'ماء',  tiles: [8, 8, 8], hotbar: false },
};

/* ================= نسيج الأطلس ================= */
const TILE = 16, COLS = 4, ROWS = 4;
const atlasCanvas = document.createElement('canvas');
atlasCanvas.width = TILE * COLS;
atlasCanvas.height = TILE * ROWS;
const actx = atlasCanvas.getContext('2d');

function rnd(i) { const x = Math.sin(i * 127.1) * 43758.5453; return x - Math.floor(x); }

function paintTile(index, fn) {
  const cx = (index % COLS) * TILE, cy = Math.floor(index / COLS) * TILE;
  fn(cx, cy);
}
function noiseFill(cx, cy, base, spread, seed) {
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
    const n = rnd(seed + x * 3.7 + y * 11.3);
    const d = Math.floor((n - 0.5) * spread);
    actx.fillStyle = `rgb(${clamp255(base[0] + d)},${clamp255(base[1] + d)},${clamp255(base[2] + d)})`;
    actx.fillRect(cx + x, cy + y, 1, 1);
  }
}
const clamp255 = v => Math.max(0, Math.min(255, v));

paintTile(0, (cx, cy) => noiseFill(cx, cy, [104, 168, 72], 34, 5));           // عشب أعلى
paintTile(1, (cx, cy) => {                                                    // عشب جانبي
  noiseFill(cx, cy, [134, 102, 68], 30, 9);
  for (let x = 0; x < TILE; x++) {
    const h = 3 + Math.floor(rnd(x * 5.1 + 2) * 3);
    for (let y = 0; y < h; y++) {
      const d = Math.floor((rnd(x * 7.3 + y) - 0.5) * 26);
      actx.fillStyle = `rgb(${clamp255(100 + d)},${clamp255(164 + d)},${clamp255(70 + d)})`;
      actx.fillRect(cx + x, cy + y, 1, 1);
    }
  }
});
paintTile(2, (cx, cy) => noiseFill(cx, cy, [134, 102, 68], 30, 17));          // تراب
paintTile(3, (cx, cy) => noiseFill(cx, cy, [128, 128, 132], 26, 23));         // حجر
paintTile(4, (cx, cy) => noiseFill(cx, cy, [218, 205, 152], 20, 31));         // رمل
paintTile(5, (cx, cy) => {                                                    // خشب جانبي
  noiseFill(cx, cy, [124, 90, 52], 16, 41);
  for (let x = 0; x < TILE; x += 4) {
    actx.fillStyle = 'rgba(70,48,26,0.55)';
    actx.fillRect(cx + x, cy, 1, TILE);
  }
});
paintTile(6, (cx, cy) => {                                                    // خشب أعلى
  noiseFill(cx, cy, [166, 128, 80], 14, 47);
  actx.strokeStyle = 'rgba(90,64,34,0.6)';
  actx.beginPath(); actx.arc(cx + 8, cy + 8, 5, 0, Math.PI * 2); actx.stroke();
});
paintTile(7, (cx, cy) => noiseFill(cx, cy, [58, 132, 56], 40, 53));           // أوراق
paintTile(8, (cx, cy) => noiseFill(cx, cy, [56, 118, 206], 22, 61));          // ماء
paintTile(9, (cx, cy) => {                                                    // طوب
  noiseFill(cx, cy, [166, 78, 62], 18, 67);
  actx.fillStyle = 'rgba(230,225,215,0.75)';
  for (let y = 0; y < TILE; y += 8) actx.fillRect(cx, cy + y, TILE, 1);
  for (let y = 0; y < TILE; y += 8) {
    const off = (y / 8) % 2 === 0 ? 0 : 4;
    for (let x = off; x < TILE; x += 8) actx.fillRect(cx + x, cy + y, 1, 8);
  }
});

const atlas = new THREE.CanvasTexture(atlasCanvas);
atlas.magFilter = THREE.NearestFilter;
atlas.minFilter = THREE.NearestFilter;
atlas.colorSpace = THREE.SRGBColorSpace;

/* ================= توليد التضاريس ================= */
function hash2(x, z, seed) {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(seed, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}
function noise2(x, z, seed) {
  const x0 = Math.floor(x), z0 = Math.floor(z), fx = x - x0, fz = z - z0;
  const s = t => t * t * (3 - 2 * t), u = s(fx), v = s(fz);
  const a = hash2(x0, z0, seed), b = hash2(x0 + 1, z0, seed);
  const c = hash2(x0, z0 + 1, seed), d = hash2(x0 + 1, z0 + 1, seed);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}
function heightAt(x, z) {
  let h = noise2(x / 30, z / 30, 1) * 11 + noise2(x / 12, z / 12, 2) * 4.5 + noise2(x / 5, z / 5, 3) * 1.6;
  return Math.max(3, Math.min(WH - 9, Math.round(7 + h)));
}

const world = new Uint8Array(SX * SZ * WH);
const inWorld = (x, y, z) => x >= 0 && x < SX && y >= 0 && y < WH && z >= 0 && z < SZ;
const wIndex = (x, y, z) => (y * SZ + z) * SX + x;

function getBlock(x, y, z) {
  x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
  if (y < 0) return STONE;
  if (!inWorld(x, y, z)) return AIR;
  return world[wIndex(x, y, z)];
}
function setBlockRaw(x, y, z, b) {
  if (!inWorld(x, y, z)) return;
  world[wIndex(x, y, z)] = b;
}
const isOpaque = b => b !== AIR && b !== WATER;

function generateWorld(seed) {
  world.fill(AIR);
  for (let x = 0; x < SX; x++) {
    for (let z = 0; z < SZ; z++) {
      const h = heightAt(x, z);
      const beach = h <= SEA + 1;
      for (let y = 0; y <= h; y++) {
        let b = STONE;
        if (y === h) b = beach ? SAND : GRASS;
        else if (y > h - 4) b = beach ? SAND : DIRT;
        setBlockRaw(x, y, z, b);
      }
      for (let y = h + 1; y <= SEA; y++) setBlockRaw(x, y, z, WATER);
    }
  }
  // أشجار
  for (let x = 2; x < SX - 2; x++) {
    for (let z = 2; z < SZ - 2; z++) {
      const h = heightAt(x, z);
      if (h <= SEA + 1) continue;
      if (hash2(x, z, 91) > 0.985) {
        const trunk = 4 + Math.floor(hash2(x, z, 17) * 3);
        for (let y = 1; y <= trunk; y++) setBlockRaw(x, h + y, z, WOOD);
        const top = h + trunk;
        for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = -1; dy <= 2; dy++) {
          const d = Math.abs(dx) + Math.abs(dz) + Math.abs(dy);
          if (d > 3) continue;
          if (getBlock(x + dx, top + dy, z + dz) === AIR) setBlockRaw(x + dx, top + dy, z + dz, LEAVES);
        }
      }
    }
  }
}

/* ================= المشهد ================= */
const SKY = 0x86c5ee;
const scene = new THREE.Scene();
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 45, 120);

const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 400);
camera.rotation.order = 'YXZ';

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.setSize(innerWidth, innerHeight);
document.getElementById('game').appendChild(renderer.domElement);

/* ================= بناء القطع (meshes) ================= */
const FACES = [
  { n: [1, 0, 0],  c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], s: 0.82 },
  { n: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], s: 0.82 },
  { n: [0, 1, 0],  c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], s: 1.0 },
  { n: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], s: 0.55 },
  { n: [0, 0, 1],  c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], s: 0.7 },
  { n: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], s: 0.7 },
];

const matOpaque = new THREE.MeshBasicMaterial({ map: atlas, vertexColors: true, fog: true });
const matWater = new THREE.MeshBasicMaterial({
  map: atlas, vertexColors: true, transparent: true, opacity: 0.72, depthWrite: false, fog: true,
});

const chunkMeshes = new Map();

function tileUV(tile) {
  const col = tile % COLS, row = Math.floor(tile / COLS);
  const u0 = col / COLS, u1 = (col + 1) / COLS;
  const v1 = 1 - row / ROWS, v0 = 1 - (row + 1) / ROWS;
  return [u0, v0, u1, v1];
}

function buildChunk(cx, cz) {
  const key = cx + ',' + cz;
  const opaque = { pos: [], col: [], uv: [], idx: [] };
  const water = { pos: [], col: [], uv: [], idx: [] };
  const x0 = cx * CH, z0 = cz * CH;

  for (let x = x0; x < x0 + CH; x++) {
    for (let z = z0; z < z0 + CH; z++) {
      for (let y = 0; y < WH; y++) {
        const b = getBlock(x, y, z);
        if (b === AIR) continue;
        const isWater = b === WATER;
        const buf = isWater ? water : opaque;
        const def = BLOCKS[b];
        if (!def) continue;
        for (let fi = 0; fi < 6; fi++) {
          const f = FACES[fi];
          const nb = getBlock(x + f.n[0], y + f.n[1], z + f.n[2]);
          if (isWater) { if (nb === WATER || nb === AIR) { /* ارسم فقط الوجه الملامس للهواء */ if (nb !== AIR) continue; } else continue; }
          else if (isOpaque(nb)) continue;

          const tile = f.n[1] === 1 ? def.tiles[0] : (f.n[1] === -1 ? def.tiles[2] : def.tiles[1]);
          const [u0, v0, u1, v1] = tileUV(tile);
          const base = buf.pos.length / 3;
          const corners = f.c;
          const uvs = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
          for (let i = 0; i < 4; i++) {
            buf.pos.push(x + corners[i][0], y + corners[i][1], z + corners[i][2]);
            buf.col.push(f.s, f.s, f.s);
            buf.uv.push(uvs[i][0], uvs[i][1]);
          }
          buf.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }
    }
  }

  const make = (buf, mat) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(buf.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(buf.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(buf.uv, 2));
    g.setIndex(buf.idx);
    g.computeBoundingSphere();
    return new THREE.Mesh(g, mat);
  };

  const old = chunkMeshes.get(key);
  if (old) {
    old.forEach(m => { scene.remove(m); m.geometry.dispose(); });
  }
  const meshes = [];
  if (opaque.idx.length) { const m = make(opaque, matOpaque); meshes.push(m); scene.add(m); }
  if (water.idx.length) { const m = make(water, matWater); m.renderOrder = 1; meshes.push(m); scene.add(m); }
  chunkMeshes.set(key, meshes);
}

function rebuildAround(x, y, z) {
  const cx = Math.floor(x / CH), cz = Math.floor(z / CH);
  const keys = new Set([cx + ',' + cz]);
  if (x % CH === 0) keys.add((cx - 1) + ',' + cz);
  if (x % CH === CH - 1) keys.add((cx + 1) + ',' + cz);
  if (z % CH === 0) keys.add(cx + ',' + (cz - 1));
  if (z % CH === CH - 1) keys.add(cx + ',' + (cz + 1));
  keys.forEach(k => {
    const [a, b] = k.split(',').map(Number);
    if (a >= 0 && a < WX && b >= 0 && b < WZ) buildChunk(a, b);
  });
}

/* ================= اللاعب ================= */
const RAD = 0.3, HEIGHT = 1.8, EYE = 1.62;
const player = {
  pos: new THREE.Vector3(SX / 2 + 0.5, 0, SZ / 2 + 0.5),
  vel: new THREE.Vector3(),
  yaw: Math.PI * 0.25,
  pitch: -0.35,
  onGround: false,
  inWater: false,
};

function topSolidAt(x, z) {
  for (let y = WH - 1; y >= 0; y--) {
    const b = getBlock(x, y, z);
    if (b !== AIR && b !== WATER) return y;
  }
  return 1;
}

function spawnPlayer() {
  const x = Math.floor(player.pos.x), z = Math.floor(player.pos.z);
  player.pos.y = topSolidAt(x, z) + 1.2;
  player.vel.set(0, 0, 0);
}

function collides(px, py, pz) {
  const minX = Math.floor(px - RAD), maxX = Math.floor(px + RAD);
  const minY = Math.floor(py), maxY = Math.floor(py + HEIGHT - 0.001);
  const minZ = Math.floor(pz - RAD), maxZ = Math.floor(pz + RAD);
  for (let x = minX; x <= maxX; x++)
    for (let y = minY; y <= maxY; y++)
      for (let z = minZ; z <= maxZ; z++)
        if (isOpaque(getBlock(x, y, z))) return true;
  return false;
}

/* ================= مدخلات ================= */
const keys = new Set();
let pointerLocked = false;
let lockUnavailable = false; // المتصفح رفض قفل المؤشر — البناء يستمر بالنقر
let chatGuardUntil = 0;      // أثناء فتح الدردشة لا تُفتح قائمة الإيقاف
let hadLock = false;
let lockGraceUntil = 0; // نتجاهل حركة الفأرة القفزية لحظة القفل
let selected = GRASS;
let paused = false;
let touchMode = 'ontouchstart' in window || navigator.maxTouchPoints > 0;

const hotbar = document.getElementById('hotbar');
const hotbarBlocks = Object.keys(BLOCKS).map(Number).filter(b => BLOCKS[b].hotbar);

function buildHotbar() {
  hotbar.innerHTML = '';
  hotbarBlocks.forEach((b, i) => {
    const slot = document.createElement('div');
    slot.className = 'slot' + (b === selected ? ' active' : '');
    slot.dataset.block = String(b);
    const cv = document.createElement('canvas');
    cv.width = TILE; cv.height = TILE;
    const c = cv.getContext('2d');
    const tile = BLOCKS[b].tiles[0];
    c.drawImage(atlasCanvas, (tile % COLS) * TILE, Math.floor(tile / COLS) * TILE, TILE, TILE, 0, 0, TILE, TILE);
    const num = document.createElement('span');
    num.className = 'num'; num.textContent = String(i + 1);
    slot.appendChild(cv); slot.appendChild(num);
    slot.addEventListener('click', () => { selected = b; buildHotbar(); });
    hotbar.appendChild(slot);
  });
}

function selectSlot(i) {
  const b = hotbarBlocks[i];
  if (b) { selected = b; buildHotbar(); }
}

addEventListener('keydown', e => {
  if (document.activeElement === chatInput) return;
  const k = e.key.toLowerCase();
  if (k === 'escape') { togglePause(); return; }
  if (k === 't') { e.preventDefault(); openChat(); return; }
  if (k >= '1' && k <= '9') { selectSlot(Number(k) - 1); return; }
  keys.add(k);
  if (e.code === 'Space') { keys.add(' '); e.preventDefault(); }
});
addEventListener('keyup', e => {
  keys.delete(e.key.toLowerCase());
  if (e.code === 'Space') keys.delete(' ');
});

const canvasEl = renderer.domElement;

/* ===== الضغط حسب القوة: ضغطة خفيفة تبني، والضغط المستمر (بقوة) يكسر ===== */
const HOLD_MS = 260;         // مدة الضغط التي تعني «بقوة»
const HOLD_REPEAT_MS = 240;  // تكرار الكسر ما دام الضغط مستمراً
const pressGauge = document.getElementById('pressGauge');
const pressFill = document.getElementById('pressFill');
const actToast = document.getElementById('actToast');
let pressActive = false, pressStart = 0, pressBroke = false;
let holdTimer = null, repeatTimer = null, toastTimer = null;

function setGauge(on, ratio) {
  if (!pressGauge) return;
  pressGauge.classList.toggle('on', !!on);
  if (pressFill) pressFill.style.width = Math.round(Math.max(0, Math.min(1, ratio || 0)) * 100) + '%';
}

function flashAction(text) {
  if (!actToast) return;
  actToast.textContent = text;
  actToast.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => actToast.classList.remove('on'), 900);
}

function beginPress() {
  if (pressActive) return;
  pressActive = true;
  pressStart = performance.now();
  pressBroke = false;
  setGauge(true, 0);
  const tick = () => {
    if (!pressActive || pressBroke) return;
    setGauge(true, (performance.now() - pressStart) / HOLD_MS);
    if (pressActive) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  holdTimer = setTimeout(() => {
    if (!pressActive) return;
    pressBroke = true;
    setGauge(true, 1);
    breakBlock();
    flashAction('⛏️ كُسر المكعب');
    repeatTimer = setInterval(() => { if (pressActive) breakBlock(); }, HOLD_REPEAT_MS);
  }, HOLD_MS);
}

function endPress() {
  if (!pressActive) return;
  pressActive = false;
  clearTimeout(holdTimer);
  clearInterval(repeatTimer);
  holdTimer = repeatTimer = null;
  setGauge(false, 0);
  if (pressBroke) return;                        // الكسر تمّ أثناء الضغط المستمر
  if (performance.now() - pressStart < HOLD_MS) {
    placeBlock();                                 // ضغطة خفيفة = بناء
    flashAction('🧱 بُني مكعب');
  }
}

canvasEl.addEventListener('mousedown', e => {
  if (paused) return;
  // نطلب قفل المؤشر إن كان متاحاً، لكن لا نمنع البناء إذا رفضه المتصفح
  // (بعض المتصفحات والبيئات المدمجة ترفض القفل، فيبقى اللاعب قادراً على البناء)
  if (!pointerLocked && !touchMode && !lockUnavailable) {
    try { canvasEl.requestPointerLock(); } catch { lockUnavailable = true; }
  }
  if (e.button === 0) beginPress();
  else if (e.button === 2) { placeBlock(); flashAction('🧱 بُني مكعب'); }
});
canvasEl.addEventListener('mouseup', e => { if (e.button === 0) endPress(); });
canvasEl.addEventListener('mouseleave', () => endPress());
document.addEventListener('mouseup', e => { if (e.button === 0) endPress(); });
canvasEl.addEventListener('contextmenu', e => e.preventDefault());

document.addEventListener('pointerlockerror', () => { lockUnavailable = true; });

document.addEventListener('pointerlockchange', () => {
  pointerLocked = document.pointerLockElement === canvasEl;
  if (pointerLocked) { hadLock = true; lockGraceUntil = performance.now() + 250; return; }
  endPress(); // فقدنا القفل (Esc) فلا نترك ضغطاً معلّقاً يكسر مكعبات
  // القائمة تُفتح عند فقدان قفل كان ممسوكاً (Esc)، لا عند رفض المتصفح للقفل
  // ولا تُفتح عند فتح الدردشة لأن فقدان القفل هناك متعمّد
  const ci = document.getElementById('chatInput');
  if (hadLock && !paused && !touchMode && !(ci && ci.classList.contains('show'))) showMenu(true);
});

document.addEventListener('mousemove', e => {
  if (!pointerLocked) return;
  // عند القفل يقفز المؤشر إلى المركز فيصل حدث حركة ضخم — نتجاهله حتى لا تنقلب الكاميرا
  if (performance.now() < lockGraceUntil) return;
  const dx = Math.max(-120, Math.min(120, e.movementX || 0));
  const dy = Math.max(-120, Math.min(120, e.movementY || 0));
  player.yaw -= dx * 0.0026;
  player.pitch -= dy * 0.0026;
  player.pitch = Math.max(-1.54, Math.min(1.54, player.pitch));
});

document.addEventListener('keydown', e => {
  const tag = (e.target && e.target.tagName) || '';
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (e.code === 'KeyV') thirdPerson = !thirdPerson;   // تبديل منظور الشخصية
});

/* لمس */
let lookTouch = null;
canvasEl.addEventListener('touchstart', e => {
  const t = e.changedTouches[0];
  lookTouch = { id: t.identifier, x: t.clientX, y: t.clientY };
}, { passive: true });
canvasEl.addEventListener('touchmove', e => {
  for (const t of e.changedTouches) {
    if (lookTouch && t.identifier === lookTouch.id) {
      player.yaw -= (t.clientX - lookTouch.x) * 0.006;
      player.pitch -= (t.clientY - lookTouch.y) * 0.006;
      player.pitch = Math.max(-1.54, Math.min(1.54, player.pitch));
      lookTouch.x = t.clientX; lookTouch.y = t.clientY;
    }
  }
}, { passive: true });
canvasEl.addEventListener('touchend', () => { lookTouch = null; }, { passive: true });

const touchWrap = document.getElementById('touch');
if (touchMode) touchWrap.classList.add('on');

const stick = document.getElementById('stick');
const knob = document.getElementById('stickKnob');
const stickVec = { x: 0, y: 0 };
let stickId = null, stickOrigin = { x: 0, y: 0 };

function stickStart(e) {
  const t = e.changedTouches[0];
  stickId = t.identifier;
  const r = stick.getBoundingClientRect();
  stickOrigin = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}
stick.addEventListener('touchstart', e => { e.preventDefault(); stickStart(e); });
stick.addEventListener('touchmove', e => {
  e.preventDefault();
  for (const t of e.changedTouches) {
    if (t.identifier !== stickId) continue;
    let dx = t.clientX - stickOrigin.x, dy = t.clientY - stickOrigin.y;
    const len = Math.hypot(dx, dy) || 1;
    const max = 40;
    const cl = Math.min(len, max);
    const nx = (dx / len) * cl, ny = (dy / len) * cl;
    knob.style.transform = `translate(${nx}px,${ny}px)`;
    stickVec.x = nx / max; stickVec.y = ny / max;
  }
});
const stickEnd = () => { stickId = null; stickVec.x = 0; stickVec.y = 0; knob.style.transform = ''; };
stick.addEventListener('touchend', stickEnd);
stick.addEventListener('touchcancel', stickEnd);

document.getElementById('tJump').addEventListener('touchstart', e => { e.preventDefault(); keys.add(' '); });
document.getElementById('tJump').addEventListener('touchend', e => { e.preventDefault(); keys.delete(' '); });
document.getElementById('tBreak').addEventListener('touchstart', e => { e.preventDefault(); breakBlock(); });
document.getElementById('tPlace').addEventListener('touchstart', e => { e.preventDefault(); placeBlock(); });

/* ================= الدردشة ================= */
const chatLog = document.getElementById('chatLog');
const chatInput = document.getElementById('chatInput');

/* ================= حالة الاتصال بالسيرفر ================= */
let onlineCount = 1;

function setNet(state, text, count) {
  const bar = document.getElementById('netBar');
  if (bar) bar.classList.toggle('on', state === 'on');
  const t = document.getElementById('netText');
  if (t) t.textContent = text;
  const p = document.getElementById('netPlayers');
  if (p) {
    p.textContent = (typeof count === 'number' && count > 0)
      ? (count === 1 ? '— لاعب واحد' : '— ' + count + ' لاعبين')
      : '';
  }
  const pill = document.getElementById('pillMode');
  if (pill && document.documentElement.getAttribute('data-mode') === 'online') {
    pill.textContent = state === 'on' ? 'سيرفر ✓' : (state === 'wait' ? 'سيرفر…' : 'سيرفر — غير متصل');
    pill.classList.toggle('on', state === 'on');
  }
}

function addMessage(name, text) {
  const div = document.createElement('div');
  div.className = 'msg';
  if (name) {
    const b = document.createElement('b');
    b.textContent = name + ': ';
    div.appendChild(b);
  }
  div.appendChild(document.createTextNode(text));
  chatLog.appendChild(div);
  while (chatLog.children.length > 8) chatLog.removeChild(chatLog.firstChild);
  setTimeout(() => { if (div.parentNode) div.remove(); }, 25000);
}

function openChat() {
  chatGuardUntil = performance.now() + 600;
  document.exitPointerLock?.();
  chatInput.classList.add('show');
  chatInput.focus();
  setTimeout(() => chatInput.focus(), 30);
}
chatInput.addEventListener('keydown', e => {
  if (e.key === 'Enter') {
    const text = chatInput.value.trim();
    chatInput.value = '';
    chatInput.classList.remove('show');
    chatInput.blur();
    if (text) sendChat(text);
    if (!touchMode) canvasEl.requestPointerLock?.();
  } else if (e.key === 'Escape') {
    chatInput.value = '';
    chatInput.classList.remove('show');
    chatInput.blur();
  }
});

const chatBtnEl = document.getElementById('chatBtn');
const chatHeadEl = document.getElementById('chatHead');
if (chatBtnEl) chatBtnEl.addEventListener('click', e => { e.preventDefault(); openChat(); });
if (chatHeadEl) chatHeadEl.addEventListener('click', () => openChat());

/* ================= أونلاين ================= */
const MODE = (() => {
  if (window.__CRAFT_MODE__ === 'online' || window.__CRAFT_MODE__ === 'offline') return window.__CRAFT_MODE__;
  const q = new URLSearchParams(location.search).get('mode');
  if (q === 'online' || q === 'server' || q === 'multiplayer') return 'online';
  if (q === 'offline' || q === 'single') return 'offline';
  return document.documentElement.getAttribute('data-mode') === 'online' ? 'online' : 'offline';
})();
const pillModeEl = document.getElementById('pillMode');
if (pillModeEl) pillModeEl.textContent = MODE === 'online' ? 'سيرفر' : 'فردي';
let socket = null;
let thirdPerson = false;   // منظور الشخصية (V)
let selfAvatar = null;     // مجسم اللاعب نفسه (ستيف) في المنظور الثالث
const others = new Map();
const nameSpriteCache = new Map();

function makeAvatar(name, showLabel = true) {
  const g = new THREE.Group();
  const SKIN = 0xc79a6b, SHIRT = 0x00a8a8, PANTS = 0x3b3b8f, SHOE = 0x40404a;

  // وجه ستيف مرسوم على نسيج: شعر بني، عينان زرقاوان، فم
  const fv = document.createElement('canvas');
  fv.width = 64; fv.height = 64;
  const fc = fv.getContext('2d');
  fc.fillStyle = '#c79a6b'; fc.fillRect(0, 0, 64, 64);
  fc.fillStyle = '#3b2a1a'; fc.fillRect(0, 0, 64, 16);
  fc.fillStyle = '#3b2a1a'; fc.fillRect(0, 16, 6, 10); fc.fillRect(58, 16, 6, 10);
  fc.fillStyle = '#ffffff'; fc.fillRect(10, 26, 16, 9); fc.fillRect(38, 26, 16, 9);
  fc.fillStyle = '#4a5cc4'; fc.fillRect(17, 26, 9, 9); fc.fillRect(38, 26, 9, 9);
  fc.fillStyle = '#8a5a3b'; fc.fillRect(20, 46, 24, 5);
  fc.fillStyle = '#3b2a1a'; fc.fillRect(22, 40, 20, 4);
  const faceTex = new THREE.CanvasTexture(fv);
  faceTex.colorSpace = THREE.SRGBColorSpace;

  const skinMat = new THREE.MeshBasicMaterial({ color: SKIN });
  const faceMat = new THREE.MeshBasicMaterial({ map: faceTex });
  // ترتيب أوجه الصندوق: +x, -x, +y, -y, +z, -z — الوجه الأمامي هو -z
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5),
    [skinMat, skinMat, skinMat, skinMat, skinMat, faceMat]);
  head.position.y = 1.71;

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.72, 0.26),
    new THREE.MeshBasicMaterial({ color: SHIRT }));
  body.position.y = 1.09;

  const armGeo = new THREE.BoxGeometry(0.2, 0.72, 0.22);
  const armMat = new THREE.MeshBasicMaterial({ color: SKIN });
  const armL = new THREE.Mesh(armGeo, armMat);
  armL.position.set(-0.36, 1.09, 0);
  const armR = new THREE.Mesh(armGeo, armMat);
  armR.position.set(0.36, 1.09, 0);

  const legGeo = new THREE.BoxGeometry(0.2, 0.66, 0.22);
  const legMat = new THREE.MeshBasicMaterial({ color: PANTS });
  const legL = new THREE.Mesh(legGeo, legMat);
  legL.position.set(-0.13, 0.36, 0);
  const legR = new THREE.Mesh(legGeo, legMat);
  legR.position.set(0.13, 0.36, 0);

  const shoeGeo = new THREE.BoxGeometry(0.2, 0.08, 0.26);
  const shoeMat = new THREE.MeshBasicMaterial({ color: SHOE });
  const shoeL = new THREE.Mesh(shoeGeo, shoeMat);
  shoeL.position.set(-0.13, 0.04, 0.02);
  const shoeR = new THREE.Mesh(shoeGeo, shoeMat);
  shoeR.position.set(0.13, 0.04, 0.02);

  g.add(head, body, armL, armR, legL, legR, shoeL, shoeR);
  if (!showLabel) return g;

  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 64;
  const c = cv.getContext('2d');
  c.fillStyle = 'rgba(0,0,0,0.55)';
  c.fillRect(0, 0, 256, 64);
  c.fillStyle = '#fff';
  c.font = 'bold 34px system-ui, Arial';
  c.textAlign = 'center';
  c.fillText(name || 'لاعب', 128, 44);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false }));
  label.scale.set(1.8, 0.45, 1);
  label.position.y = 2.35;
  g.add(label);
  return g;
}

function upsertOther(id, name, x, y, z, yaw) {
  let o = others.get(id);
  if (!o) {
    o = { group: makeAvatar(name), name };
    others.set(id, o);
    scene.add(o.group);
  }
  o.group.position.set(x, y, z);
  o.group.rotation.y = yaw || 0;
}

function removeOther(id) {
  const o = others.get(id);
  if (o) { scene.remove(o.group); others.delete(id); }
}

/* ================= اسم اللاعب قبل دخول السيرفر ================= */
const NAME_KEY = 'craft_player_name';

function askName() {
  let old = '';
  try { old = localStorage.getItem(NAME_KEY) || ''; } catch { /* التخزين غير متاح */ }
  const wrap = document.createElement('div');
  wrap.id = 'nameGate';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:80;display:flex;align-items:center;justify-content:center;background:rgba(6,10,18,.86);font-family:system-ui,Arial,sans-serif;direction:rtl';
  wrap.innerHTML = '<div style="background:#141c28;border:1px solid #2b3a50;border-radius:16px;padding:26px 24px;max-width:340px;width:88%;text-align:center;color:#e8eef7">'
    + '<div style="font-size:20px;font-weight:700;margin-bottom:6px">اكتب اسمك</div>'
    + '<div style="font-size:13px;color:#93a4bb;margin-bottom:16px">سيظهر اسمك للاعبين الآخرين داخل السيرفر</div>'
    + '<input id="nameInput" maxlength="16" value="' + old.replace(/"/g, '&quot;') + '" placeholder="مثال: ستيف" style="width:100%;box-sizing:border-box;padding:12px 14px;border-radius:10px;border:1px solid #2b3a50;background:#0d1420;color:#e8eef7;font-size:16px;text-align:center;outline:none" />'
    + '<button id="nameGo" style="margin-top:14px;width:100%;padding:12px;border:0;border-radius:10px;background:#3a6fd8;color:#fff;font-size:16px;font-weight:700;cursor:pointer">دخول السيرفر</button>'
    + '</div>';
  document.body.appendChild(wrap);
  const input = wrap.querySelector('#nameInput');
  const go = () => {
    const name = (input.value || '').trim().slice(0, 16) || 'لاعب';
    try { localStorage.setItem(NAME_KEY, name); } catch { /* التخزين غير متاح */ }
    wrap.remove();
    startOnline(name);
  };
  wrap.querySelector('#nameGo').addEventListener('click', go);
  input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
  setTimeout(() => input.focus(), 60);
}

if (MODE === 'online' && !window.io) {
  if (pillModeEl) pillModeEl.textContent = 'سيرفر — تعذر التحميل';
  addMessage('', 'تعذر تحميل مكتبة السيرفر. تحقق من الاتصال ثم أعد تحميل الصفحة.');
} else if (MODE === 'online' && window.io) {
  // لا نتصل بالسيرفر قبل أن يكتب اللاعب اسمه
  askName();
}

let lastName = '';

function startOnline(name) {
  lastName = name || lastName;
  setNet('wait', 'جارٍ الاتصال بالسيرفر…');
  // polling أولاً لأن بعض الوسطاء يرفضون ترقية WebSocket؛ ثم تُحاول الترقية تلقائياً
  socket = io({ transports: ['polling', 'websocket'], tryAllTransports: true, upgrade: true, auth: { mode: 'guest', username: name } });

  socket.on('connect', () => {
    onlineCount = Math.max(1, onlineCount);
    setNet('on', 'متصل بالسيرفر', onlineCount);
    addMessage('', 'تم الاتصال بالسيرفر — أنت أونلاين الآن');
    // نطلب لقطة العالم بعد تسجيل المستمعين حتى لا يضيع عالم السيرفر عند الدخول
    socket.emit('game:data', { type: 'world:request' });
  });
  socket.on('disconnect', () => {
    setNet('off', 'غير متصل بالسيرفر — اضغط هنا لإعادة المحاولة');
    addMessage('', 'انقطع الاتصال بالسيرفر — اضغط شريط الحالة لإعادة الاتصال');
  });
  socket.on('connect_error', () => {
    setNet('off', 'تعذر الاتصال بالسيرفر — اضغط لإعادة المحاولة');
  });
  socket.on('server:welcome', d => {
    if (d && typeof d.online === 'number' && d.online > 0) onlineCount = d.online;
    setNet('on', 'متصل بالسيرفر', onlineCount);
  });
  socket.on('players:list', list => {
    const arr = Array.isArray(list) ? list : [];
    onlineCount = Math.max(1, arr.length + 1);
    setNet('on', 'متصل بالسيرفر', onlineCount);
    arr.forEach(p => { if (p && p.id && p.id !== socket.id) upsertOther(p.id, p.name, p.x || 0, p.y || 0, p.z || 0, p.yaw || 0); });
  });
  socket.on('game:data', msg => {
    if (!msg || !msg.type) return;
    if (msg.type === 'move') upsertOther(msg.id, msg.name, msg.x, msg.y, msg.z, msg.yaw);
    else if (msg.type === 'block') applyRemoteBlock(msg.x, msg.y, msg.z, msg.b);
    else if (msg.type === 'world') applyServerWorld(msg.edits || {});
    else if (msg.type === 'chat') addMessage(msg.name, msg.text);
    else if (msg.type === 'leave') { removeOther(msg.id); onlineCount = Math.max(1, onlineCount - 1); setNet('on', 'متصل بالسيرفر', onlineCount); }
  });
}

/* الضغط على شريط الحالة يعيد الاتصال عند الانقطاع */
const netBarEl = document.getElementById('netBar');
if (netBarEl) netBarEl.addEventListener('click', () => {
  if (MODE !== 'online') return;
  if (socket && socket.connected) { addMessage('', 'أنت متصل بالسيرفر ✓'); return; }
  setNet('wait', 'جارٍ إعادة الاتصال بالسيرفر…');
  if (socket) socket.connect();
  else if (window.io && lastName) startOnline(lastName);
  else location.reload();
});

let lastNetSend = 0;
function netTick(now) {
  if (!socket || !socket.connected) return;
  if (now - lastNetSend < 100) return;
  lastNetSend = now;
  socket.emit('game:data', {
    type: 'move',
    x: +player.pos.x.toFixed(2), y: +player.pos.y.toFixed(2), z: +player.pos.z.toFixed(2),
    yaw: +player.yaw.toFixed(2),
  });
}

function sendChat(text) {
  addMessage('أنت', text);
  if (socket && socket.connected) socket.emit('game:data', { type: 'chat', text: text.slice(0, 200) });
}

/* ================= تعديل المكعبات ================= */
function applyRemoteBlock(x, y, z, b) {
  if (!inWorld(x, y, z)) return;
  setBlockRaw(x, y, z, b);
  rebuildAround(x, y, z);
  if (MODE === 'online') { serverBlocks++; updateWorldInfo(); }
}

// عالم السيرفر يأتي كاملاً من الخادم — لا يُقرأ من ذاكرة الجهاز
function applyServerWorld(snapshot) {
  let applied = 0;
  Object.keys(snapshot).forEach(k => {
    const [x, y, z] = k.split(',').map(Number);
    const b = snapshot[k];
    if (!inWorld(x, y, z) || typeof b !== 'number') return;
    setBlockRaw(x, y, z, b);
    rebuildAround(x, y, z);
    applied++;
  });
  serverBlocks = applied;
  updateWorldInfo();
  addMessage('', applied
    ? `عالم السيرفر جاهز — ${applied} مكعب معدّل من الخادم`
    : 'عالم السيرفر جاهز — لم يبنِ أحد شيئاً بعد');
}

function editBlock(x, y, z, b, broadcast) {
  if (!inWorld(x, y, z)) return false;
  if (getBlock(x, y, z) === b) return false;
  setBlockRaw(x, y, z, b);
  rebuildAround(x, y, z);
  saveEdits(x, y, z, b);
  if (broadcast && socket && socket.connected) {
    socket.emit('game:data', { type: 'block', x, y, z, b });
    if (MODE === 'online') { serverBlocks++; updateWorldInfo(); }
  }
  return true;
}

const raycaster = new THREE.Raycaster();
const centerVec = new THREE.Vector2(0, 0);

function pickBlock(maxDist = 6) {
  raycaster.setFromCamera(centerVec, camera);
  const dir = raycaster.ray.direction, o = raycaster.ray.origin;
  let x = Math.floor(o.x), y = Math.floor(o.y), z = Math.floor(o.z);
  const stepX = dir.x > 0 ? 1 : -1, stepY = dir.y > 0 ? 1 : -1, stepZ = dir.z > 0 ? 1 : -1;
  const dX = Math.abs(1 / dir.x), dY = Math.abs(1 / dir.y), dZ = Math.abs(1 / dir.z);
  let tX = (dir.x > 0 ? x + 1 - o.x : x - o.x) / dir.x;
  let tY = (dir.y > 0 ? y + 1 - o.y : y - o.y) / dir.y;
  let tZ = (dir.z > 0 ? z + 1 - o.z : z - o.z) / dir.z;
  if (!isFinite(tX)) tX = Infinity;
  if (!isFinite(tY)) tY = Infinity;
  if (!isFinite(tZ)) tZ = Infinity;
  let nx = 0, ny = 0, nz = 0, t = 0;
  for (let i = 0; i < 256 && t <= maxDist; i++) {
    const b = getBlock(x, y, z);
    if (isOpaque(b)) return { x, y, z, nx, ny, nz };
    if (tX < tY && tX < tZ) { x += stepX; t = tX; tX += dX; nx = -stepX; ny = 0; nz = 0; }
    else if (tY < tZ) { y += stepY; t = tY; tY += dY; nx = 0; ny = -stepY; nz = 0; }
    else { z += stepZ; t = tZ; tZ += dZ; nx = 0; ny = 0; nz = -stepZ; }
  }
  return null;
}

function breakBlock() {
  const hit = pickBlock();
  if (!hit) return;
  editBlock(hit.x, hit.y, hit.z, AIR, true);
}

function placeBlock() {
  const hit = pickBlock();
  if (!hit) return;
  const x = hit.x + hit.nx, y = hit.y + hit.ny, z = hit.z + hit.nz;
  if (!inWorld(x, y, z)) return;
  const cur = getBlock(x, y, z);
  if (isOpaque(cur)) return;
  // لا تضع مكعباً داخل جسم اللاعب
  const px = player.pos.x, py = player.pos.y, pz = player.pos.z;
  const overlapX = x + 1 > px - RAD && x < px + RAD;
  const overlapZ = z + 1 > pz - RAD && z < pz + RAD;
  const overlapY = y + 1 > py && y < py + HEIGHT;
  if (overlapX && overlapY && overlapZ) return;
  editBlock(x, y, z, selected, true);
}

/* إبراز المكعب المستهدف */
const highlight = new THREE.LineSegments(
  new THREE.EdgesGeometry(new THREE.BoxGeometry(1.002, 1.002, 1.002)),
  new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.55 })
);
highlight.visible = false;
scene.add(highlight);

/* ================= الحفظ ================= */
// لكل وضع تخزينه الخاص: عالم الفردي على جهازك فقط، وعالم السيرفر على الخادم فقط.
// لا يشتركان في أي مفتاح، فلا تتسرّب الأبنية بين الوضعين.
const SAVE_KEY = MODE === 'online' ? 'craft_world_server_cache_v1' : 'craft_world_solo_v1';
let edits = {};
let serverBlocks = 0;

function updateWorldInfo() {
  const el = document.getElementById('worldInfo');
  if (!el) return;
  el.textContent = MODE === 'online'
    ? `عالم السيرفر — ${serverBlocks} مكعب معدّل (محفوظ على الخادم، منفصل عن الفردي)`
    : `عالمك الفردي — ${Object.keys(edits).length} مكعب معدّل (محفوظ على جهازك فقط)`;
}

function saveEdits(x, y, z, b) {
  if (MODE === 'online') return; // عالم السيرفر يُحفظ على الخادم فقط
  edits[`${x},${y},${z}`] = b;
  updateWorldInfo();
  scheduleSave();
}
let saveTimer = null;
function scheduleSave() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 1200);
}
function saveNow() {
  if (MODE === 'online') return false; // لا يُخزَّن عالم السيرفر على الجهاز
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      edits,
      player: {
        x: +player.pos.x.toFixed(2), y: +player.pos.y.toFixed(2), z: +player.pos.z.toFixed(2),
        yaw: +player.yaw.toFixed(3), pitch: +player.pitch.toFixed(3),
      },
      at: Date.now(),
    }));
    return true;
  } catch (err) { return false; }
}
function loadSave() {
  if (MODE === 'online') return false; // عالم السيرفر يأتي من الخادم فقط
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    edits = data.edits || {};
    Object.keys(edits).forEach(k => {
      const [x, y, z] = k.split(',').map(Number);
      setBlockRaw(x, y, z, edits[k]);
    });
    if (data.player) {
      player.pos.set(data.player.x, data.player.y, data.player.z);
      player.yaw = data.player.yaw ?? player.yaw;
      player.pitch = data.player.pitch ?? player.pitch;
    }
    return true;
  } catch (err) { return false; }
}

/* ================= القائمة ================= */
const menu = document.getElementById('menu');
function showMenu(show) {
  paused = show;
  menu.classList.toggle('hidden', !show);
  if (show) document.exitPointerLock?.();
}
function togglePause() {
  if (paused) { showMenu(false); if (!touchMode) canvasEl.requestPointerLock(); }
  else showMenu(true);
}
document.getElementById('btnResume').addEventListener('click', () => {
  showMenu(false);
  if (!touchMode) canvasEl.requestPointerLock();
});
document.getElementById('btnSave').addEventListener('click', () => {
  if (MODE === 'online') {
    addMessage('', 'عالم السيرفر يُحفظ على الخادم تلقائياً — لا يُخزَّن على جهازك');
    return;
  }
  const ok = saveNow();
  addMessage('', ok ? 'تم حفظ العالم على جهازك' : 'تعذّر الحفظ في هذا المتصفح');
});
document.getElementById('btnHome').addEventListener('click', () => {
  saveNow();
  if (window.__craftStandalone) location.reload();   // نسخة الملف الواحد: لا يوجد سيرفر
  else location.href = '/';
});

/* ================= الحلقة الرئيسية ================= */
const clock = new THREE.Clock();
const SPEED = 4.6, SPRINT = 7.4, GRAVITY = 26, JUMP = 8.6;

function updatePlayer(dt) {
  const yaw = player.yaw;
  const fwd = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
  const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  const move = new THREE.Vector3();

  if (keys.has('w') || keys.has('arrowup')) move.add(fwd);
  if (keys.has('s') || keys.has('arrowdown')) move.sub(fwd);
  if (keys.has('d') || keys.has('arrowright')) move.add(right);
  if (keys.has('a') || keys.has('arrowleft')) move.sub(right);

  if (stickVec.x || stickVec.y) {
    move.addScaledVector(right, stickVec.x);
    move.addScaledVector(fwd, -stickVec.y);
  }
  if (move.lengthSq() > 0) move.normalize();

  const sprint = keys.has('shift');
  const speed = (player.inWater ? SPEED * 0.6 : (sprint ? SPRINT : SPEED));
  player.vel.x = move.x * speed;
  player.vel.z = move.z * speed;

  const feet = getBlock(player.pos.x, player.pos.y + 0.2, player.pos.z);
  const head = getBlock(player.pos.x, player.pos.y + EYE, player.pos.z);
  player.inWater = feet === WATER || head === WATER;

  if (player.inWater) {
    player.vel.y -= GRAVITY * 0.25 * dt;
    player.vel.y = Math.max(player.vel.y, -3.2);
    if (keys.has(' ')) player.vel.y = 3.4;
  } else {
    player.vel.y -= GRAVITY * dt;
    if (keys.has(' ') && player.onGround) { player.vel.y = JUMP; player.onGround = false; }
  }
  player.vel.y = Math.max(player.vel.y, -32);

  // حركة محورية مع كشف التصادم
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(player.vel.x * dt), Math.abs(player.vel.z * dt), Math.abs(player.vel.y * dt)) / 0.2));
  const sdt = dt / steps;
  player.onGround = false;
  for (let i = 0; i < steps; i++) {
    const nx = player.pos.x + player.vel.x * sdt;
    if (!collides(nx, player.pos.y, player.pos.z)) player.pos.x = nx; else player.vel.x = 0;

    const nz = player.pos.z + player.vel.z * sdt;
    if (!collides(player.pos.x, player.pos.y, nz)) player.pos.z = nz; else player.vel.z = 0;

    const ny = player.pos.y + player.vel.y * sdt;
    if (!collides(player.pos.x, ny, player.pos.z)) player.pos.y = ny;
    else {
      if (player.vel.y < 0) player.onGround = true;
      player.vel.y = 0;
    }
  }

  if (player.pos.y < -8) spawnPlayer();

  if (thirdPerson) {
    // منظور ثالث: نرى شخصية ستيف الخاصة بنا من الخلف
    if (!selfAvatar) { selfAvatar = makeAvatar(null, false); scene.add(selfAvatar); }
    selfAvatar.visible = true;
    selfAvatar.position.set(player.pos.x, player.pos.y, player.pos.z);
    selfAvatar.rotation.y = player.yaw;
    const dist = 3.4, cp = Math.cos(player.pitch), sp = Math.sin(player.pitch);
    const fx = -Math.sin(player.yaw) * cp, fy = sp, fz = -Math.cos(player.yaw) * cp;
    camera.position.set(player.pos.x - fx * dist, player.pos.y + EYE - fy * dist, player.pos.z - fz * dist);
    camera.rotation.set(player.pitch, player.yaw, 0);
  } else {
    if (selfAvatar) selfAvatar.visible = false;
    camera.position.set(player.pos.x, player.pos.y + EYE, player.pos.z);
    camera.rotation.set(player.pitch, player.yaw, 0);
  }
}

const pillInfo = document.getElementById('pillInfo');

function updateHighlight() {
  const hit = pickBlock();
  if (hit) {
    highlight.visible = true;
    highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
  } else highlight.visible = false;
}

let frames = 0, fpsTime = 0, fps = 0;

function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);
  if (!paused) updatePlayer(dt);
  updateHighlight();
  renderer.render(scene, camera);

  frames++; fpsTime += dt;
  if (fpsTime > 0.5) { fps = Math.round(frames / fpsTime); frames = 0; fpsTime = 0; }
  pillInfo.textContent = `X ${player.pos.x.toFixed(0)} · Y ${player.pos.y.toFixed(0)} · Z ${player.pos.z.toFixed(0)} · ${fps} FPS`;
  netTick(performance.now());
  if (!window.__craft.ready) window.__craft.ready = true;
}

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

/* ================= الإقلاع ================= */
window.__craft = {
  ready: false, mode: MODE, player, world,
  breakBlock, placeBlock, pickBlock, getBlock, setBlock: (x, y, z, b) => editBlock(x, y, z, b, false),
  selected: () => selected, others: () => others.size, saveNow,
};

generateWorld(1);
if (!loadSave()) spawnPlayer();
updateWorldInfo();
for (let cx = 0; cx < WX; cx++) for (let cz = 0; cz < WZ; cz++) buildChunk(cx, cz);
spawnPlayerIfFloating();
buildHotbar();

function spawnPlayerIfFloating() {
  if (collides(player.pos.x, player.pos.y, player.pos.z)) {
    player.pos.y = topSolidAt(Math.floor(player.pos.x), Math.floor(player.pos.z)) + 1.2;
  }
}

const menuSub = document.getElementById('menuSub');
if (menuSub) {
  menuSub.textContent = MODE === 'online'
    ? 'سيرفر — عالم متعدد اللاعبين'
    : 'لعب فردي — بدون سيرفر — عالمك محفوظ على جهازك';
}

addMessage('', MODE === 'online'
  ? 'وضع السيرفر — بانتظار الاتصال…'
  : 'لعب فردي — بدون سيرفر — عالمك محفوظ على جهازك');
if (!touchMode) addMessage('', 'اضغط على الشاشة للبدء (الفأرة للنظر)');
showMenu(true);

loop();

addEventListener('beforeunload', () => saveNow());
