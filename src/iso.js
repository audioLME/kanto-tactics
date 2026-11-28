// Isometric battle renderer for Kanto Tactics.
// Everything except the Pokémon sprites and the small atlas props is drawn procedurally as pixel art,
// so new maps need no hand-made tiles. Heights are generated per map (stored on map.heights) and are
// purely visual for now; gameplay rules can read them later.

export const TW = 64, TH = 32, HS = 14;   // tile width/height of the diamond, pixels per height step
const BASE_DEPTH = 1.6;                    // how far the island extends below height 0 (in steps)

// ---------- deterministic helpers ----------
function hash(x, y, s) {
  let h = Math.imul((x + 31) ^ s, 374761393) + Math.imul(y + 17, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const c = [n >> 16, (n >> 8) & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f))));
  return "rgb(" + c.join(",") + ")";
}

// ---------- map heights ----------
export function ensureHeights(map) {
  if (map.heights && map.heights.length === map.rows) return map.heights;
  const s = (map.seed >>> 0) || 1, heights = [];
  // Two or three plateaus per map; deployment columns stay low so teams start on even ground.
  const hills = [];
  const n = 2 + Math.floor(hash(1, 2, s) * 2);
  for (let i = 0; i < n; i++) hills.push({ x: 3 + hash(i, 5, s) * (map.cols - 6), y: hash(i, 9, s) * map.rows, r: 1.6 + hash(i, 13, s) * 1.8, h: hash(i, 21, s) < 0.35 ? 2 : 1 });
  for (let y = 0; y < map.rows; y++) {
    const row = [];
    for (let x = 0; x < map.cols; x++) {
      const c = map.cells[y][x];
      let h = 0;
      if (c.terrain !== "water" && c.terrain !== "path") {
        for (const hl of hills) {
          const d = Math.hypot((x - hl.x) * 0.9, y - hl.y);
          if (d < hl.r) h = Math.max(h, d < hl.r * 0.5 ? hl.h : 1);
        }
        if (x <= 1 || x >= map.cols - 2) h = Math.min(h, 1);
      }
      row.push(h);
    }
    heights.push(row);
  }
  map.heights = heights;
  return heights;
}
export const heightAt = (map, x, y) => (ensureHeights(map)[y] || [])[x] || 0;

// ---------- terrain info (for the info panel) ----------
export function terrainInfo(map, x, y, mon) {
  const c = map.cells[y] && map.cells[y][x]; if (!c) return null;
  const h = heightAt(map, x, y), hs = h ? " Height " + h + "." : "";
  if (c.blocked) return { name: c.decor === "crystal" ? "Crystal" : "Obstacle", desc: "Blocks movement and attacks pass around it." + hs, kind: "rock" };
  if (isBridge(map, x, y)) return { name: "Bridge", desc: "Wooden planks over water. Normal terrain.", kind: "bridge" };
  switch (c.terrain) {
    case "water": return { name: "Water", desc: "Only Water and Flying types can enter.", kind: "water" };
    case "tall": return { name: "Tall grass", desc: "Attacks into or out of it lose 10% accuracy, except for Grass types." + hs, kind: "tall" };
    case "path": return { name: "Path", desc: "Normal terrain. No special effects." + hs, kind: "path" };
    case "stone": return { name: "Cave floor", desc: "Normal terrain. No special effects." + hs, kind: "stone" };
    case "hot": return { name: "Hot ground", desc: "Too hot to stand on." + hs, kind: "hot" };
    default: return { name: "Grass", desc: "Normal terrain. No special effects." + hs, kind: "grass" };
  }
}
function isBridge(map, x, y) {
  const c = map.cells[y][x]; if (c.terrain !== "path") return false;
  const w = (cx, cy) => map.cells[cy] && map.cells[cy][cx] && map.cells[cy][cx].terrain === "water";
  return (w(x - 1, y) || w(x + 1, y)) || (w(x, y - 1) && w(x, y + 1));
}

// ---------- palettes ----------
const TOPS = {
  grass: ["#7cbf4f", "#6aae43", "#8fcf5c"],
  tall: ["#4f9a3a", "#3f8530", "#66b04a"],
  path: ["#d8c088", "#c8ae74", "#e6d29c"],
  stone: ["#9b97a8", "#8a8698", "#aeaabb"],
  hot: ["#a8583e", "#94492f", "#c9774f"],
  water: ["#3f8fd8", "#3580c8", "#6cb4f0"],
  bridge: ["#a8743e", "#8d5e2e", "#c48a4c"],
};
const SIDE_DIRT = "#7a5634", SIDE_STONE = "#6f6a78";

// ---------- layout ----------
// Returns a camera that fits the island into the canvas area left free by the HUD panels.
export function layout(map, cw, ch, insets = { top: 0, bottom: 0, left: 0, right: 0 }) {
  const maxH = 2;
  const w = (map.cols + map.rows) * TW / 2, h = (map.cols + map.rows) * TH / 2 + (maxH + BASE_DEPTH) * HS + 48;
  const aw = Math.max(100, cw - insets.left - insets.right), ah = Math.max(100, ch - insets.top - insets.bottom);
  let s = Math.min(aw / w, ah / h);
  s = s >= 1 ? Math.floor(s * 4) / 4 : s;           // quarter steps keep pixels crisp at common sizes
  const ox = insets.left + (aw - w * s) / 2 + (map.rows * TW / 2) * s;
  const oy = insets.top + (ah - h * s) / 2 + (48 + maxH * HS) * s;
  return { s, ox, oy };
}
function toScreen(cam, x, y, h) { return { x: cam.ox + ((x - y) * TW / 2) * cam.s, y: cam.oy + ((x + y) * TH / 2 - h * HS) * cam.s }; }

// ---------- picking ----------
export function pickTile(map, cam, px, py) {
  ensureHeights(map);
  for (let sum = map.cols + map.rows - 2; sum >= 0; sum--) {
    for (let x = Math.min(map.cols - 1, sum); x >= 0; x--) {
      const y = sum - x; if (y < 0 || y >= map.rows) continue;
      const h = map.cells[y][x].terrain === "water" ? -0.3 : heightAt(map, x, y);
      const top = toScreen(cam, x, y, h), cx = top.x, cy = top.y + TH / 2 * cam.s;
      const dx = Math.abs(px - cx) / (TW / 2 * cam.s), dy = Math.abs(py - cy) / (TH / 2 * cam.s);
      if (dx + dy <= 1) return { x, y };
    }
  }
  return null;
}

// ---------- drawing ----------
const display = new Map();   // uid -> smoothed screen-space tile position, survives re-renders
function diamond(ctx, cx, ty, s) {
  ctx.beginPath(); ctx.moveTo(cx, ty); ctx.lineTo(cx + TW / 2 * s, ty + TH / 2 * s); ctx.lineTo(cx, ty + TH * s); ctx.lineTo(cx - TW / 2 * s, ty + TH / 2 * s); ctx.closePath();
}

function drawBackdrop(ctx, cw, ch, t, atlas, atlasFrames, seed) {
  const g = ctx.createLinearGradient(0, 0, 0, ch);
  g.addColorStop(0, "#1f4a2c"); g.addColorStop(0.55, "#2b5e34"); g.addColorStop(1, "#1d3f50");
  ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch);
  // pixel speckle of distant foliage
  const step = 18;
  for (let y = 0; y < ch; y += step) for (let x = 0; x < cw; x += step) {
    const v = hash(x / step | 0, y / step | 0, seed);
    if (v < 0.22) { ctx.fillStyle = v < 0.08 ? "rgba(140,200,110,.10)" : "rgba(10,30,15,.25)"; ctx.fillRect(x + (v * 97 % step), y + (v * 53 % step), 6, 6); }
  }
  // a ring of trees around the frame
  if (atlas && atlas.complete && atlas.naturalWidth) {
    const names = ["tree_pine", "tree_round", "tree_tall", "tree_pine", "tree_small"];
    const sc = Math.max(1.5, Math.min(3, ch / 300));
    const place = (x, y, i) => {
      const f = atlasFrames[names[i % names.length]]; if (!f) return;
      ctx.drawImage(atlas, f[0], f[1], f[2], f[3], Math.round(x - f[2] * sc / 2), Math.round(y - f[3] * sc), f[2] * sc, f[3] * sc);
    };
    let i = 0;
    for (let x = -20; x < cw + 60; x += 70 * sc / 2) { place(x + hash(i, 1, seed) * 30, 40 + hash(i, 2, seed) * 50, i); i++; }
    for (let y = 120; y < ch; y += 90 * sc / 2) { place(10 + hash(i, 3, seed) * 30, y, i); i++; place(cw - 10 - hash(i, 4, seed) * 30, y + 40, i); i++; }
  }
}

function drawTop(ctx, kind, cx, ty, s, x, y, seed, t) {
  const pal = TOPS[kind] || TOPS.grass;
  diamond(ctx, cx, ty, s); ctx.fillStyle = pal[0]; ctx.fill();
  ctx.save(); diamond(ctx, cx, ty, s); ctx.clip();
  const px = Math.max(2, Math.round(2 * s));
  if (kind === "water") {
    const phase = Math.floor(t / 400);
    for (let i = 0; i < 4; i++) {
      const v = hash(x * 7 + i, y * 5 + phase, seed);
      ctx.fillStyle = v < 0.5 ? pal[2] : "rgba(255,255,255,.55)";
      ctx.fillRect(cx + (v - 0.5) * TW * 0.6 * s, ty + (0.3 + hash(i, x + y, seed) * 0.45) * TH * s, px * 4, px);
    }
  } else if (kind === "bridge") {
    ctx.fillStyle = pal[1];
    for (let i = -4; i <= 4; i++) { ctx.fillRect(cx + i * 8 * s - s, ty, Math.max(1, s * 1.5), TH * s); }
  } else {
    for (let i = 0; i < 10; i++) {
      const v = hash(x * 13 + i, y * 11 - i, seed);
      ctx.fillStyle = v < 0.5 ? pal[1] : pal[2];
      ctx.fillRect(cx + (hash(i, x, seed + y) - 0.5) * TW * 0.8 * s, ty + hash(i, y, seed - x) * TH * s, px * (kind === "tall" ? 1 : 2), px * (kind === "tall" ? 3 : 1));
    }
  }
  ctx.restore();
  // crisp top-left light edge
  ctx.strokeStyle = "rgba(255,255,255,.18)"; ctx.lineWidth = Math.max(1, s);
  ctx.beginPath(); ctx.moveTo(cx - TW / 2 * s, ty + TH / 2 * s); ctx.lineTo(cx, ty); ctx.lineTo(cx + TW / 2 * s, ty + TH / 2 * s); ctx.stroke();
}

function drawSides(ctx, kind, cx, ty, s, hTop, hBottom) {
  const depth = (hTop - hBottom) * HS * s; if (depth <= 0) return;
  const side = kind === "stone" ? SIDE_STONE : kind === "water" ? "#2a5f94" : SIDE_DIRT;
  const lip = kind === "grass" || kind === "tall" ? (TOPS[kind][1]) : null;
  const L = cx - TW / 2 * s, R = cx + TW / 2 * s, M = ty + TH / 2 * s, B = ty + TH * s;
  // left face
  ctx.beginPath(); ctx.moveTo(L, M); ctx.lineTo(cx, B); ctx.lineTo(cx, B + depth); ctx.lineTo(L, M + depth); ctx.closePath();
  ctx.fillStyle = shade(side.startsWith("#") ? side : "#7a5634", -0.05); ctx.fill();
  // right face
  ctx.beginPath(); ctx.moveTo(R, M); ctx.lineTo(cx, B); ctx.lineTo(cx, B + depth); ctx.lineTo(R, M + depth); ctx.closePath();
  ctx.fillStyle = shade(side.startsWith("#") ? side : "#7a5634", -0.3); ctx.fill();
  // grass lip and stone courses
  if (lip) {
    ctx.fillStyle = lip;
    ctx.beginPath(); ctx.moveTo(L, M); ctx.lineTo(cx, B); ctx.lineTo(R, M); ctx.lineTo(R, M + 3 * s); ctx.lineTo(cx, B + 3 * s); ctx.lineTo(L, M + 3 * s); ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = "rgba(0,0,0,.18)"; ctx.lineWidth = Math.max(1, s * 0.75);
  for (let d = HS * s; d < depth; d += HS * s) {
    ctx.beginPath(); ctx.moveTo(L, M + d); ctx.lineTo(cx, B + d); ctx.lineTo(R, M + d); ctx.stroke();
  }
}

function drawProp(ctx, atlas, frames, name, cx, by, s, alpha = 1) {
  const f = frames[name]; if (!f || !atlas || !atlas.complete || !atlas.naturalWidth) return;
  const sc = s * 1.25;
  ctx.globalAlpha = alpha;
  ctx.drawImage(atlas, f[0], f[1], f[2], f[3], Math.round(cx - f[2] * sc / 2), Math.round(by - f[3] * sc), Math.round(f[2] * sc), Math.round(f[3] * sc));
  ctx.globalAlpha = 1;
}

/**
 * Draw a whole battle.
 * opts: { atlas, frames, sprite(mon)->Image, wooded, activeId, reach:[{x,y}], attack:[[x,y]], hover:{x,y}, effectiveness:{uid:mult}, smoke:[[x,y]], insets, time, animate }
 */
export function drawBattle(canvas, b, opts) {
  const ctx = canvas.getContext("2d"), dpr = Math.min(2, window.devicePixelRatio || 1);
  const cw = canvas.clientWidth, ch = canvas.clientHeight;
  if (canvas.width !== Math.round(cw * dpr) || canvas.height !== Math.round(ch * dpr)) { canvas.width = Math.round(cw * dpr); canvas.height = Math.round(ch * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.imageSmoothingEnabled = false;
  const map = b.map, t = opts.time || 0, seed = (map.seed >>> 0) || 1;
  ensureHeights(map);
  const cam = layout(map, cw, ch, opts.insets); const s = cam.s;
  drawBackdrop(ctx, cw, ch, t, opts.atlas, opts.frames, seed);

  const reach = new Set((opts.reach || []).map(p => p.x + "," + p.y));
  const attack = new Set((opts.attack || []).map(p => p[0] + "," + p[1]));
  const smoke = new Set((opts.smoke || []).map(p => p[0] + "," + p[1]));
  const monAt = new Map();
  for (const m of b.mons) {
    // smooth movement between tiles
    let d = display.get(m.uid);
    if (!d || !opts.animate) d = { x: m.x, y: m.y };
    d.x += (m.x - d.x) * 0.35; d.y += (m.y - d.y) * 0.35;
    if (Math.abs(m.x - d.x) < 0.01) d.x = m.x; if (Math.abs(m.y - d.y) < 0.01) d.y = m.y;
    display.set(m.uid, d);
    const key = Math.round(d.x) + "," + Math.round(d.y);
    (monAt.get(key) || monAt.set(key, []).get(key)).push(m);
  }

  // island underside shadow
  const corners = [toScreen(cam, 0, 0, -BASE_DEPTH), toScreen(cam, map.cols, 0, -BASE_DEPTH), toScreen(cam, map.cols, map.rows, -BASE_DEPTH), toScreen(cam, 0, map.rows, -BASE_DEPTH)];
  ctx.fillStyle = "rgba(0,0,0,.28)"; ctx.beginPath(); corners.forEach((p, i) => i ? ctx.lineTo(p.x + 10, p.y + 14) : ctx.moveTo(p.x + 10, p.y + 14)); ctx.closePath(); ctx.fill();

  for (let sum = 0; sum <= map.cols + map.rows - 2; sum++) {
    for (let x = 0; x <= sum; x++) {
      const y = sum - x; if (x >= map.cols || y < 0 || y >= map.rows) continue;
      const c = map.cells[y][x], h = heightAt(map, x, y);
      const kind = c.blocked && c.terrain !== "water" ? (c.terrain === "stone" ? "stone" : "grass") : isBridge(map, x, y) ? "bridge" : c.terrain === "ground" ? "grass" : c.terrain;
      const water = kind === "water", top = water ? -0.3 : h;
      const p = toScreen(cam, x, y, top), cx = p.x, ty = p.y;
      // side faces: only those facing the camera that are exposed (edge of map or lower neighbour)
      const below = (nx, ny) => (nx >= map.cols || ny >= map.rows) ? -BASE_DEPTH : (map.cells[ny][nx].terrain === "water" ? -0.3 : heightAt(map, nx, ny));
      const lowest = Math.min(below(x, y + 1), below(x + 1, y));
      drawSides(ctx, water ? "water" : kind === "bridge" ? "path" : kind, cx, ty, s, top, (x === map.cols - 1 || y === map.rows - 1) ? -BASE_DEPTH : Math.min(top, lowest));
      drawTop(ctx, kind, cx, ty, s, x, y, seed, t);
      if (kind === "bridge") { ctx.fillStyle = "#6b4520"; ctx.fillRect(cx - 2 * s, ty + TH * s - 4 * s, 4 * s, 10 * s); }

      const k = x + "," + y;
      if (smoke.has(k)) { diamond(ctx, cx, ty, s); ctx.fillStyle = "rgba(120,120,120,.35)"; ctx.fill(); }
      if (reach.has(k)) { diamond(ctx, cx, ty + s, s * 0.94); ctx.fillStyle = "rgba(80,160,255,.50)"; ctx.fill(); ctx.strokeStyle = "rgba(190,230,255,.95)"; ctx.lineWidth = Math.max(1, s); ctx.stroke(); }
      if (attack.has(k)) { diamond(ctx, cx, ty + s, s * 0.94); ctx.fillStyle = "rgba(235,70,55,.62)"; ctx.fill(); ctx.strokeStyle = "rgba(255,190,170,.95)"; ctx.lineWidth = Math.max(1, s); ctx.stroke(); }
      if (opts.hover && opts.hover.x === x && opts.hover.y === y) { diamond(ctx, cx, ty, s); ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = Math.max(1, s * 1.5); ctx.stroke(); }

      // flowers / small decor
      if (!c.blocked && !water && kind !== "bridge" && c.decor === "flower") drawProp(ctx, opts.atlas, opts.frames, ["fl_p", "fl_b", "fl_w1", "fl_p2", "fl_b2"][Math.floor(hash(x, y, seed) * 5)], cx + (hash(y, x, seed) - 0.5) * 20 * s, ty + TH * 0.65 * s, s * 0.8);
      if (kind === "tall") for (let i = 0; i < 3; i++) drawProp(ctx, opts.atlas, opts.frames, "sprout2", cx + (i - 1) * 14 * s, ty + (TH * 0.45 + (i % 2) * 6) * s, s);
      // obstacles
      if (c.blocked) {
        const roll = hash(x + 4, y + 11, seed), by = ty + TH * 0.62 * s;
        if (opts.wooded && roll < 0.6) drawProp(ctx, opts.atlas, opts.frames, ["tree_round", "tree_pine", "tree_small", "bush3"][Math.floor(roll * 6.6) % 4], cx, by, s * 0.85);
        else drawProp(ctx, opts.atlas, opts.frames, c.decor === "crystal" ? "rock_b1" : ["rock_g1", "rock_m1", "rock_g2"][Math.floor(roll * 3)], cx, by, s);
      }
      // Pokémon on this tile
      for (const m of monAt.get(k) || []) drawMon(ctx, cam, map, m, display.get(m.uid), opts, t);
    }
  }
  return cam;
}

function drawMon(ctx, cam, map, m, d, opts, t) {
  const s = cam.s, h = map.cells[Math.round(d.y)][Math.round(d.x)].terrain === "water" ? -0.3 : heightAt(map, Math.round(d.x), Math.round(d.y));
  const p = toScreen(cam, d.x, d.y, h), cx = p.x, feet = p.y + TH * 0.62 * s;
  const fainted = m.hp <= 0, active = m.uid === opts.activeId;
  if (active) { diamond(ctx, cx, p.y + s, s * 0.9); ctx.strokeStyle = "#fff"; ctx.lineWidth = Math.max(2, s * 2); ctx.stroke(); }
  ctx.fillStyle = "rgba(0,0,0,.3)"; ctx.beginPath(); ctx.ellipse(cx, feet, 13 * s, 5 * s, 0, 0, Math.PI * 2); ctx.fill();
  const img = opts.sprite(m), size = 32 * 2.2 * s, bob = active && opts.animate ? Math.round(Math.abs(Math.sin(t / 180)) * 2 * s) : 0;
  ctx.globalAlpha = fainted ? 0.25 : 1;
  if (img && img.complete && img.naturalWidth) ctx.drawImage(img, Math.round(cx - size / 2), Math.round(feet - size * 0.92 - bob), Math.round(size), Math.round(size));
  else { ctx.fillStyle = m.team ? "#e05a4a" : "#4a8ae0"; ctx.beginPath(); ctx.arc(cx, feet - 14 * s, 10 * s, 0, Math.PI * 2); ctx.fill(); }
  ctx.globalAlpha = 1;
  if (fainted) return;
  // HP strip under the feet, blue for your team and red for opponents
  const bw = 30 * s, bh = Math.max(3, 3.5 * s), bx = cx - bw / 2, by = feet + 5 * s;
  ctx.fillStyle = "#0b1020"; ctx.fillRect(bx - s, by - s, bw + 2 * s, bh + 2 * s);
  ctx.fillStyle = "#2a3248"; ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = m.team ? "#e8524a" : "#4aa8ff"; ctx.fillRect(bx, by, bw * Math.max(0, Math.min(1, m.hp / m.maxHp)), bh);
  if (m.status) { ctx.fillStyle = { psn: "#b65ed8", brn: "#ff7a3a", par: "#ffd83a", slp: "#9aa4b8", frz: "#9ff0ff" }[m.status] || "#fff"; ctx.fillRect(bx + bw + 3 * s, by - s, 4 * s, 4 * s); }
  const eff = opts.effectiveness && opts.effectiveness[m.uid];
  if (eff != null) {
    ctx.font = "700 " + Math.round(11 * s) + "px 'Pixelify Sans', monospace"; ctx.textAlign = "center";
    ctx.lineWidth = 3; ctx.strokeStyle = "#0b1020"; const txt = eff === 0 ? "×0" : "×" + eff;
    ctx.strokeText(txt, cx, feet - size - 2 * s); ctx.fillStyle = eff > 1 ? "#ffe181" : eff === 0 ? "#d3d9e2" : eff < 1 ? "#a9c9ff" : "#fff"; ctx.fillText(txt, cx, feet - size - 2 * s);
  }
}
