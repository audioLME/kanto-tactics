// Kanto Tactics — Survivor mode prototype.
// Real-time, top-down arena: move with WASD/arrows (or drag on touch), moves fire automatically,
// collect XP gems, pick upgrades on level-up, evolve, charge an Ultimate, and beat the boss at the end of the timer.
import { calcStats, typeEffectiveness, calculateDamage } from "./core.js";
import { TILE_ART, TILE_ATLAS } from "./tilesets.js";

const SPRITE_BASE = "https://raw.githubusercontent.com/teobz/pkmn-hgss-animated-overworld-sprites/main/APNG/by-variant/regular/";
const STAGE_SECONDS = 300;           // boss arrives when the timer hits this
const MAX_MOVES = 4, MAX_MOVE_LEVEL = 5, MAX_PASSIVE_LEVEL = 5;
const SCALE = 2;                     // pixel-art scale for sprites/tiles
const STARTERS = [1, 4, 7, 25];
// Evolution levels are compressed for a five-minute stage.
const EVOLVE = { 1: [2, 8], 2: [3, 16], 4: [5, 8], 5: [6, 16], 7: [8, 8], 8: [9, 16], 25: [26, 12] };
// Wild pool by minute of the stage (route → forest → cave flavour).
const WAVES = [
  [19, 16, 10, 13],
  [19, 16, 21, 43, 29, 32],
  [21, 23, 56, 41, 69, 27],
  [41, 74, 56, 23, 27, 60],
  [74, 41, 56, 20, 22, 75],
];
const BOSS_ID = 95; // Onix, the "gym" at the end of the route

const TYPE_COLOR = { Normal: "#c8c4a8", Fire: "#ff7a3a", Water: "#4ea0ff", Electric: "#ffd83a", Grass: "#5ed46a", Ice: "#9ff0ff",
  Fighting: "#d0563a", Poison: "#b65ed8", Ground: "#d8b25e", Flying: "#a4b4ff", Psychic: "#ff6aa8", Bug: "#a8c83a", Rock: "#b8a060",
  Ghost: "#7a6ad0", Dragon: "#7a5aff", Dark: "#6a5a4e", Steel: "#b8b8d0", Fairy: "#ffaad8" };

const PASSIVES = {
  speed: { name: "Quick Feet", desc: "+10% move speed" },
  hp: { name: "Sturdy Body", desc: "+15% max HP, heal 15%" },
  magnet: { name: "Gem Magnet", desc: "+35% pickup range" },
  regen: { name: "Leftovers", desc: "Regenerate 0.6% max HP/s" },
  power: { name: "Power Band", desc: "+10% damage on every move" },
  haste: { name: "Quick Claw", desc: "-7% move cooldowns" },
};

// ---------- data ----------
const data = {};
async function loadData() {
  const [p, m] = await Promise.all([fetch("./data/pokemon.json").then(r => r.json()), fetch("./data/moves.json").then(r => r.json())]);
  data.pokemon = p.pokemon; data.moves = m.moves;
  data.pokemonById = new Map(p.pokemon.map(x => [x.id, x]));
  data.movesById = new Map(m.moves.map(x => [x.id, x]));
  data.attackMoves = m.moves.filter(x => x.generationOne && Number(x.power) > 0 && Number(x.power) < 160);
}

// Each move becomes an auto-firing "weapon"; the move's type decides how it behaves.
function archetypeOf(mv) {
  const t = mv.type;
  if (t === "Electric" || t === "Flying") return "strike";     // bolt from above onto a random nearby foe
  if (t === "Grass" || t === "Bug") return "orbit";            // leaves/needles circling the user
  if (t === "Poison" || t === "Ghost" || t === "Psychic") return "aura"; // damaging field around the user
  if (t === "Ground" || t === "Rock") return "quake";          // radial shockwave
  if (mv.category === "physical" && (t === "Normal" || t === "Fighting" || t === "Dark")) return "melee"; // swipe in facing direction
  return "shot";                                               // projectile at nearest foe (Fire, Water, Ice, special Normal…)
}
const ARCH_LABEL = { strike: "Strikes a random foe", orbit: "Orbits around you", aura: "Damaging field", quake: "Shockwave around you", melee: "Swipe where you face", shot: "Fires at the nearest foe" };
function baseCooldown(mv) { return 0.45 + Number(mv.power) / 65; }

// ---------- images ----------
const images = new Map();
function img(src) {
  let i = images.get(src);
  if (!i) { i = new Image(); i.crossOrigin = "anonymous"; i.src = src; images.set(src, i); }
  return i;
}
function spriteFor(id, dir) { const p = data.pokemonById.get(id); return p ? img(SPRITE_BASE + p.spriteFolder + "/" + dir + ".png") : null; }
function dirFrom(dx, dy, prev) {
  if (Math.abs(dx) < 1e-3 && Math.abs(dy) < 1e-3) return prev || "down";
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up");
}

// ---------- canvas / input ----------
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const ui = document.getElementById("ui");
let W = 0, H = 0, DPR = 1;
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.floor(W * DPR); canvas.height = Math.floor(H * DPR);
  canvas.style.width = W + "px"; canvas.style.height = H + "px";
}
window.addEventListener("resize", resize);

const keys = new Set();
window.addEventListener("keydown", e => {
  const k = e.key.toLowerCase();
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
  keys.add(k);
  if (!game) return;
  if ((k === " " || k === "e") && game.state === "play") useUltimate();
  if ((k === "escape" || k === "p") && (game.state === "play" || game.state === "pause")) togglePause();
  if (game.state === "levelup" && ["1", "2", "3"].includes(k)) chooseUpgrade(Number(k) - 1);
});
window.addEventListener("keyup", e => keys.delete(e.key.toLowerCase()));
window.addEventListener("blur", () => { keys.clear(); if (game && game.state === "play") togglePause(); });

// Touch: drag anywhere for a floating joystick.
const stick = { active: false, id: null, sx: 0, sy: 0, x: 0, y: 0 };
canvas.addEventListener("pointerdown", e => { stick.active = true; stick.id = e.pointerId; stick.sx = stick.x = e.clientX; stick.sy = stick.y = e.clientY; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener("pointermove", e => { if (stick.active && e.pointerId === stick.id) { stick.x = e.clientX; stick.y = e.clientY; } });
const endStick = e => { if (e.pointerId === stick.id) stick.active = false; };
canvas.addEventListener("pointerup", endStick); canvas.addEventListener("pointercancel", endStick);

let inputOverride = null;
function inputVector() {
  if (inputOverride) return inputOverride();
  let x = 0, y = 0;
  if (keys.has("a") || keys.has("arrowleft")) x -= 1;
  if (keys.has("d") || keys.has("arrowright")) x += 1;
  if (keys.has("w") || keys.has("arrowup")) y -= 1;
  if (keys.has("s") || keys.has("arrowdown")) y += 1;
  if (stick.active) {
    const dx = stick.x - stick.sx, dy = stick.y - stick.sy, d = Math.hypot(dx, dy);
    if (d > 8) { x = dx / Math.max(d, 50); y = dy / Math.max(d, 50); }
  }
  const len = Math.hypot(x, y);
  return len > 1 ? { x: x / len, y: y / len } : { x, y };
}

// ---------- game state ----------
let game = null;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

function makePlayer(speciesId) {
  const sp = data.pokemonById.get(speciesId);
  const p = { speciesId, name: sp.name, types: sp.types.slice(), level: 1, xp: 0, x: 0, y: 0, dir: "down", face: { x: 0, y: 1 },
    stages: {}, moves: [], passives: {}, iframes: 0, ult: 0, radius: 14 };
  applyStats(p, true);
  p.moves.push(newWeapon(starterMove(sp)));
  return p;
}
function applyStats(p, fill) {
  const sp = data.pokemonById.get(p.speciesId);
  // Survivor levels run 1..~30; map them onto the Pokémon stat curve.
  const statLevel = 5 + p.level * 1.6;
  const st = calcStats(sp, statLevel);
  const hpMult = 1 + 0.15 * (p.passives.hp || 0);
  const oldMax = p.maxHp || 1, ratio = p.hp != null ? p.hp / oldMax : 1;
  p.statLevel = statLevel;
  p.maxHp = Math.round(st.maxHp * 3 * hpMult);
  p.hp = fill ? p.maxHp : Math.max(1, Math.round(p.maxHp * ratio));
  Object.assign(p, { attack: st.attack, defense: st.defense, specialAttack: st.specialAttack, specialDefense: st.specialDefense });
  p.speed = (115 + sp.base.speed * 0.5) * (1 + 0.1 * (p.passives.speed || 0));
}
const STARTER_MOVE = { 1: "Vine Whip", 4: "Ember", 7: "Water Gun", 25: "Thunder Shock" };
function starterMove(sp) {
  const named = data.attackMoves.find(m => m.name === STARTER_MOVE[sp.id]); if (named) return named;
  const own = data.attackMoves.filter(m => m.type === sp.types[0] && m.power >= 30).sort((a, b) => a.power - b.power);
  return own[0] || data.movesById.get(33);
}
function newWeapon(mv) { return { id: mv.id, mv, arch: archetypeOf(mv), level: 1, cd: 0.5, angle: 0 }; }
function weaponStats(w) {
  const L = w.level, pw = game.player.passives;
  return {
    dmgMult: (1 + 0.25 * (L - 1)) * (1 + 0.1 * (pw.power || 0)),
    cooldown: baseCooldown(w.mv) * Math.pow(0.9, L - 1) * Math.pow(0.93, pw.haste || 0),
    count: 1 + (L >= 3 ? 1 : 0) + (L >= 5 ? 1 : 0),
    area: 1 + 0.15 * (L - 1),
    pierce: L >= 4 ? 2 : 0,
  };
}

function newGame(speciesId) {
  game = { state: "play", t: 0, kills: 0, player: makePlayer(speciesId), enemies: [], shots: [], gems: [], fx: [], texts: [],
    spawnAcc: 0, nextElite: 60, bossSpawned: false, boss: null, pendingLevels: 0, choices: [], seed: Math.floor(Math.random() * 1e9) };
  ui.innerHTML = ""; renderHud();
}

// ---------- enemies ----------
function spawnEnemy(id, opts = {}) {
  const sp = data.pokemonById.get(id); if (!sp) return;
  const p = game.player, ang = Math.random() * Math.PI * 2, dist = Math.max(W, H) * 0.6 + rand(20, 120);
  const minute = game.t / 60, lvl = 2 + minute * 4 + (opts.elite ? 4 : 0) + (opts.boss ? 10 : 0);
  const st = calcStats(sp, lvl);
  const hpMult = opts.boss ? 14 : opts.elite ? 6 : 1;
  const mvs = sp.moves.map(i => data.movesById.get(i)).filter(m => m && m.power > 0);
  const e = { id, name: sp.name, types: sp.types.slice(), level: lvl, x: p.x + Math.cos(ang) * dist, y: p.y + Math.sin(ang) * dist,
    hp: Math.round(st.maxHp * 0.7 * hpMult), maxHp: Math.round(st.maxHp * 0.7 * hpMult), attack: st.attack, specialAttack: st.specialAttack,
    defense: st.defense, specialDefense: st.specialDefense, stages: {}, speed: 60 + sp.base.speed * 0.5 + minute * 8, dir: "down",
    radius: opts.boss ? 34 : opts.elite ? 22 : 13, size: opts.boss ? 3 : opts.elite ? 1.6 : 1, elite: !!opts.elite, boss: !!opts.boss,
    contact: mvs.sort((a, b) => a.power - b.power)[0] || data.movesById.get(33), hit: 0, slow: 0, knock: { x: 0, y: 0 } };
  if (e.boss) e.speed *= 0.7;
  game.enemies.push(e);
  return e;
}
function spawnTick(dt) {
  const t = game.t;
  if (t >= STAGE_SECONDS) {
    if (!game.bossSpawned) { game.bossSpawned = true; game.boss = spawnEnemy(BOSS_ID, { boss: true }); banner("A wild ONIX blocks the route!"); }
    return;
  }
  const rate = 1 + t / 40;                // enemies per second ramps up
  game.spawnAcc += dt * rate;
  const pool = WAVES[Math.min(WAVES.length - 1, Math.floor(t / 60))];
  while (game.spawnAcc >= 1 && game.enemies.length < 260) { game.spawnAcc -= 1; spawnEnemy(pick(pool)); }
  if (t >= game.nextElite) { game.nextElite += 60; spawnEnemy(pick(pool), { elite: true }); banner("A strong wild Pokémon appeared!"); }
}

// ---------- combat ----------
function hitEnemy(e, w, mult = 1) {
  if (e.hp <= 0) return;
  const p = game.player, s = weaponStats(w);
  const attacker = { level: p.statLevel, attack: p.attack, specialAttack: p.specialAttack, types: p.types, stages: {} };
  const r = calculateDamage(attacker, e, w.mv);
  const dmg = Math.max(1, Math.round(r.damage * s.dmgMult * mult));
  e.hp -= dmg; e.hit = 0.12;
  const eff = r.effectiveness;
  addText(e.x, e.y - 18 * e.size, String(dmg), r.critical ? "#fff36a" : eff > 1 ? "#ff8a5a" : eff < 1 ? "#9aa" : "#fff", r.critical || eff > 1);
  if (!e.boss) { const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1; e.knock.x += dx / d * 90; e.knock.y += dy / d * 90; }
  if (e.hp <= 0) killEnemy(e);
}
function killEnemy(e) {
  game.kills++;
  game.player.ult = Math.min(100, game.player.ult + (e.boss ? 0 : e.elite ? 12 : 1.2));
  const value = Math.round((2 + e.level * 0.6) * (e.elite ? 10 : 1));
  game.gems.push({ x: e.x, y: e.y, v: value, big: e.elite || e.boss });
  game.fx.push({ kind: "poof", x: e.x, y: e.y, t: 0, life: 0.35, color: "#fff" });
  if (e.elite) game.gems.push({ x: e.x + 10, y: e.y, heal: true });
  if (e.boss) victory();
}
function nearestEnemy(x, y, maxD = 1e9, exclude) {
  let best = null, bd = maxD * maxD;
  for (const e of game.enemies) { if (e.hp <= 0 || e === exclude) continue; const d = (e.x - x) ** 2 + (e.y - y) ** 2; if (d < bd) { bd = d; best = e; } }
  return best;
}
function enemiesIn(x, y, r) { return game.enemies.filter(e => e.hp > 0 && (e.x - x) ** 2 + (e.y - y) ** 2 <= (r + e.radius) ** 2); }

function fireWeapon(w) {
  const p = game.player, s = weaponStats(w), color = TYPE_COLOR[w.mv.type] || "#fff";
  switch (w.arch) {
    case "shot": {
      const target = nearestEnemy(p.x, p.y, 520); if (!target) return false;
      const base = Math.atan2(target.y - p.y, target.x - p.x);
      for (let i = 0; i < s.count; i++) {
        const a = base + (i - (s.count - 1) / 2) * 0.18;
        game.shots.push({ x: p.x, y: p.y, vx: Math.cos(a) * 420, vy: Math.sin(a) * 420, life: 1.4, r: 7 * s.area, w, pierce: s.pierce, hitSet: new Set(), color });
      }
      return true;
    }
    case "strike": {
      let any = false;
      for (let i = 0; i < s.count; i++) {
        const cands = enemiesIn(p.x, p.y, 420); if (!cands.length) break;
        const e = pick(cands); any = true;
        game.fx.push({ kind: "bolt", x: e.x, y: e.y, t: 0, life: 0.25, color });
        for (const o of enemiesIn(e.x, e.y, 40 * s.area)) hitEnemy(o, w);
      }
      return any;
    }
    case "quake": {
      const r = 110 * s.area;
      game.fx.push({ kind: "ring", x: p.x, y: p.y, t: 0, life: 0.4, r, color });
      for (const e of enemiesIn(p.x, p.y, r)) hitEnemy(e, w);
      return true;
    }
    case "melee": {
      const r = 80 * s.area, fa = Math.atan2(p.face.y, p.face.x);
      for (let i = 0; i < s.count; i++) {
        const a = fa + (i === 0 ? 0 : i === 1 ? Math.PI : Math.PI / 2);
        game.fx.push({ kind: "arc", x: p.x, y: p.y, a, t: 0, life: 0.2, r, color });
        for (const e of enemiesIn(p.x, p.y, r)) {
          let da = Math.atan2(e.y - p.y, e.x - p.x) - a; da = Math.atan2(Math.sin(da), Math.cos(da));
          if (Math.abs(da) < 1.0) hitEnemy(e, w);
        }
      }
      return true;
    }
    case "aura": {
      const r = 75 * s.area;
      for (const e of enemiesIn(p.x, p.y, r)) { hitEnemy(e, w, 0.45); e.slow = 0.4; }
      return true;
    }
    case "orbit": return true; // handled continuously in updateOrbit
  }
  return false;
}
function updateOrbit(w, dt) {
  const p = game.player, s = weaponStats(w), n = s.count + 1, r = 70 * s.area;
  w.angle += dt * 3.2;
  w.orbs = [];
  for (let i = 0; i < n; i++) {
    const a = w.angle + i * Math.PI * 2 / n, ox = p.x + Math.cos(a) * r, oy = p.y + Math.sin(a) * r;
    w.orbs.push({ x: ox, y: oy });
    for (const e of enemiesIn(ox, oy, 12 * s.area)) {
      e.orbHit = e.orbHit || {};
      if ((e.orbHit[w.id] || 0) <= game.t) { e.orbHit[w.id] = game.t + s.cooldown * 0.6; hitEnemy(e, w, 0.8); }
    }
  }
}
function useUltimate() {
  const p = game.player; if (p.ult < 100) return;
  p.ult = 0;
  const mv = p.moves.slice().sort((a, b) => b.mv.power - a.mv.power)[0];
  const ultMove = { ...mv.mv, power: Math.max(120, mv.mv.power * 2) };
  const w = { ...mv, mv: ultMove };
  game.fx.push({ kind: "flash", x: p.x, y: p.y, t: 0, life: 0.6, color: TYPE_COLOR[mv.mv.type] || "#fff" });
  banner(p.name.toUpperCase() + " unleashed its ULTIMATE!");
  for (const e of enemiesIn(p.x, p.y, Math.max(W, H))) hitEnemy(e, w, e.boss ? 1 : 3);
}

// ---------- progression ----------
const xpForLevel = L => Math.round(8 + L * 7 + L * L * 0.6);
function gainXp(v) {
  const p = game.player; p.xp += v;
  while (p.xp >= xpForLevel(p.level)) { p.xp -= xpForLevel(p.level); p.level++; game.pendingLevels++; applyStats(p, false); checkEvolution(); }
  if (game.pendingLevels > 0 && game.state === "play") openLevelUp();
}
function checkEvolution() {
  const p = game.player, evo = EVOLVE[p.speciesId];
  if (!evo || p.level < evo[1]) return;
  const from = p.name; p.speciesId = evo[0];
  const sp = data.pokemonById.get(evo[0]); p.name = sp.name; p.types = sp.types.slice();
  applyStats(p, false); p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.3));
  game.fx.push({ kind: "flash", x: p.x, y: p.y, t: 0, life: 0.8, color: "#ffffff" });
  banner(from + " evolved into " + sp.name + "!");
}
function buildChoices() {
  const p = game.player, out = [];
  for (const w of p.moves) if (w.level < MAX_MOVE_LEVEL) out.push({ kind: "up", w });
  if (p.moves.length < MAX_MOVES) {
    const have = new Set(p.moves.map(w => w.id));
    const pool = data.attackMoves.filter(m => !have.has(m.id) && (p.types.includes(m.type) || m.type === "Normal"));
    const archesHave = new Set(p.moves.map(w => w.arch));
    const fresh = pool.filter(m => !archesHave.has(archetypeOf(m)));
    for (let i = 0; i < 2; i++) { const m = pick(fresh.length ? fresh : pool); if (m && !out.some(c => c.mv && c.mv.id === m.id)) out.push({ kind: "new", mv: m }); }
  }
  for (const k of Object.keys(PASSIVES)) if ((p.passives[k] || 0) < MAX_PASSIVE_LEVEL) out.push({ kind: "passive", k });
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  // Bias: always offer at least one move option when available.
  const firstMove = out.findIndex(c => c.kind !== "passive");
  if (firstMove > 2) [out[0], out[firstMove]] = [out[firstMove], out[0]];
  return out.slice(0, 3);
}
function openLevelUp() {
  game.state = "levelup"; game.choices = buildChoices();
  if (!game.choices.length) { game.pendingLevels = 0; game.state = "play"; return; }
  renderOverlay();
}
function chooseUpgrade(i) {
  const c = game.choices[i]; if (!c || game.state !== "levelup") return;
  const p = game.player;
  if (c.kind === "up") c.w.level++;
  else if (c.kind === "new") p.moves.push(newWeapon(c.mv));
  else { p.passives[c.k] = (p.passives[c.k] || 0) + 1; applyStats(p, false); if (c.k === "hp") p.hp = Math.min(p.maxHp, p.hp + Math.round(p.maxHp * 0.15)); }
  game.pendingLevels--;
  if (game.pendingLevels > 0) { game.choices = buildChoices(); renderOverlay(); }
  else { game.state = "play"; ui.querySelector(".overlay")?.remove(); }
}

// ---------- update ----------
function update(dt) {
  const p = game.player;
  game.t += dt;
  // move
  const v = inputVector();
  p.x += v.x * p.speed * dt; p.y += v.y * p.speed * dt;
  if (v.x || v.y) { p.face = { x: v.x, y: v.y }; p.dir = dirFrom(v.x, v.y, p.dir); p.moving = true; } else p.moving = false;
  p.iframes = Math.max(0, p.iframes - dt);
  if (p.passives.regen) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.006 * p.passives.regen * dt);

  spawnTick(dt);

  // weapons
  for (const w of p.moves) {
    if (w.arch === "orbit") updateOrbit(w, dt);
    w.cd -= dt;
    if (w.cd <= 0 && w.arch !== "orbit") { if (fireWeapon(w)) w.cd = weaponStats(w).cooldown; else w.cd = 0.15; }
  }

  // projectiles
  for (const s of game.shots) {
    s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt;
    for (const e of enemiesIn(s.x, s.y, s.r)) {
      if (s.hitSet.has(e)) continue;
      s.hitSet.add(e); hitEnemy(e, s.w);
      if (s.pierce-- <= 0) { s.life = 0; break; }
    }
  }
  game.shots = game.shots.filter(s => s.life > 0);

  // enemies: chase, separate, touch damage
  const cell = 32, grid = new Map();
  for (const e of game.enemies) { if (e.hp <= 0) continue; const k = ((e.x / cell) | 0) + "," + ((e.y / cell) | 0); (grid.get(k) || grid.set(k, []).get(k)).push(e); }
  for (const e of game.enemies) {
    if (e.hp <= 0) continue;
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
    const sp = e.speed * (e.slow > 0 ? 0.5 : 1);
    e.slow = Math.max(0, e.slow - dt); e.hit = Math.max(0, e.hit - dt);
    let mx = dx / d * sp, my = dy / d * sp;
    const cx = (e.x / cell) | 0, cy = (e.y / cell) | 0;
    for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gy = cy - 1; gy <= cy + 1; gy++) {
      const list = grid.get(gx + "," + gy); if (!list) continue;
      for (const o of list) { if (o === e) continue; const ox = e.x - o.x, oy = e.y - o.y, od = Math.hypot(ox, oy), min = e.radius + o.radius; if (od > 0 && od < min) { mx += ox / od * (min - od) * 8; my += oy / od * (min - od) * 8; } }
    }
    e.x += (mx + e.knock.x) * dt; e.y += (my + e.knock.y) * dt;
    e.knock.x *= Math.pow(0.001, dt); e.knock.y *= Math.pow(0.001, dt);
    e.dir = dirFrom(dx, dy, e.dir);
    // far-away stragglers get recycled near the player
    if (d > Math.max(W, H) * 1.3 && !e.boss) { const a = Math.random() * Math.PI * 2, r = Math.max(W, H) * 0.6; e.x = p.x + Math.cos(a) * r; e.y = p.y + Math.sin(a) * r; }
    if (d < e.radius + p.radius && p.iframes <= 0) {
      const r = calculateDamage({ level: e.level, attack: e.attack, specialAttack: e.specialAttack, types: e.types, stages: {} }, { ...p, stages: {} }, e.contact);
      const dmg = Math.max(1, Math.round(r.damage * 0.7 * (e.boss ? 2.5 : e.elite ? 1.6 : 1)));
      p.hp -= dmg; p.iframes = 0.45;
      addText(p.x, p.y - 26, "-" + dmg, "#ff5a5a", true);
      if (p.hp <= 0) { p.hp = 0; defeat(); return; }
    }
  }
  game.enemies = game.enemies.filter(e => e.hp > 0);

  // gems
  const magnet = 90 * (1 + 0.35 * (p.passives.magnet || 0));
  for (const g of game.gems) {
    const dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy);
    if (g.pull || d < magnet) { g.pull = true; const sp = 520; g.x += dx / (d || 1) * sp * dt; g.y += dy / (d || 1) * sp * dt; }
    if (d < 16) {
      g.taken = true;
      if (g.heal) { p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.3); addText(p.x, p.y - 26, "+HP", "#7cf08a", true); }
      else gainXp(g.v);
    }
  }
  game.gems = game.gems.filter(g => !g.taken);
  if (game.gems.length > 400) { // merge distant gems so the list stays small
    const extra = game.gems.splice(0, game.gems.length - 300);
    const sum = extra.reduce((s, g) => s + (g.v || 0), 0);
    game.gems.push({ x: extra[0].x, y: extra[0].y, v: sum, big: true });
  }

  for (const f of game.fx) f.t += dt;
  game.fx = game.fx.filter(f => f.t < f.life);
  for (const t of game.texts) { t.t += dt; t.y -= 30 * dt; }
  game.texts = game.texts.filter(t => t.t < 0.8);
}
function addText(x, y, s, color, big) { if (game.texts.length < 120) game.texts.push({ x: x + rand(-6, 6), y, s, color, big, t: 0 }); }

// ---------- world rendering ----------
const grassImg = img(TILE_ART.grass), atlasImg = img(TILE_ART.atlas);
const DECOR = ["fl_b", "fl_p", "fl_w1", "sprout1", "sprout2", "clover", "fl_p2", "fl_b2", "mush_r", "fl_w2"];
const PROPS = ["tree_round", "tree_pine", "tree_small", "bush1", "bush2", "bush3", "tree_round", "rock_g1", "tree_tall"];
function hash(x, y, s) { let h = Math.imul(x ^ s, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function drawAtlas(name, x, y, alpha = 1) {
  const r = TILE_ATLAS[name]; if (!r || !atlasImg.complete || !atlasImg.naturalWidth) return;
  ctx.globalAlpha = alpha;
  ctx.drawImage(atlasImg, r[0], r[1], r[2], r[3], Math.round(x - r[2] * SCALE / 2), Math.round(y - r[3] * SCALE), r[2] * SCALE, r[3] * SCALE);
  ctx.globalAlpha = 1;
}
function draw() {
  const p = game.player;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.imageSmoothingEnabled = false;
  const camX = Math.round(p.x - W / 2), camY = Math.round(p.y - H / 2);
  ctx.fillStyle = "#6fae4f"; ctx.fillRect(0, 0, W, H);
  ctx.save(); ctx.translate(-camX, -camY);
  // ground tiles
  const T = 32 * SCALE;
  if (grassImg.complete && grassImg.naturalWidth) {
    for (let ty = Math.floor(camY / T); ty * T < camY + H; ty++) for (let tx = Math.floor(camX / T); tx * T < camX + W; tx++) ctx.drawImage(grassImg, tx * T, ty * T, T, T);
  }
  // small decor (flat, under everything)
  const D = 48;
  for (let gy = Math.floor(camY / D) - 1; gy * D < camY + H + D; gy++) for (let gx = Math.floor(camX / D) - 1; gx * D < camX + W + D; gx++) {
    const h = hash(gx, gy, game.seed); if (h < 0.16) drawAtlas(DECOR[Math.floor(h * 1000) % DECOR.length], gx * D + 24, gy * D + 36);
  }
  // y-sorted list: props, enemies, player
  const list = [];
  const PC = 160;
  for (let gy = Math.floor(camY / PC) - 1; gy * PC < camY + H + 2 * PC; gy++) for (let gx = Math.floor(camX / PC) - 1; gx * PC < camX + W + PC; gx++) {
    const h = hash(gx, gy, game.seed + 7);
    if (h < 0.22) { const ox = hash(gx, gy, 3) * 120, oy = hash(gx, gy, 5) * 120; list.push({ y: gy * PC + oy, kind: "prop", name: PROPS[Math.floor(h * 997) % PROPS.length], x: gx * PC + ox }); }
  }
  for (const e of game.enemies) list.push({ y: e.y, kind: "mon", e });
  list.push({ y: p.y, kind: "player" });
  list.sort((a, b) => a.y - b.y);

  // gems under monsters
  for (const g of game.gems) {
    ctx.fillStyle = g.heal ? "#ff6b8a" : g.big ? "#ffd84a" : "#62d6ff";
    const s = g.big || g.heal ? 7 : 4;
    ctx.beginPath(); ctx.moveTo(g.x, g.y - s); ctx.lineTo(g.x + s, g.y); ctx.lineTo(g.x, g.y + s); ctx.lineTo(g.x - s, g.y); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = "rgba(0,0,0,.35)"; ctx.lineWidth = 1; ctx.stroke();
  }
  // aura fields under monsters
  for (const w of p.moves) if (w.arch === "aura") {
    const r = 75 * weaponStats(w).area; ctx.fillStyle = (TYPE_COLOR[w.mv.type] || "#fff") + "30";
    ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = (TYPE_COLOR[w.mv.type] || "#fff") + "88"; ctx.lineWidth = 2; ctx.stroke();
  }

  for (const it of list) {
    if (it.kind === "prop") {
      const nearPlayer = Math.abs(it.x - p.x) < 50 && p.y < it.y && it.y - p.y < 120;
      drawAtlas(it.name, it.x, it.y, nearPlayer ? 0.5 : 1);
    } else if (it.kind === "mon") drawMon(it.e.id, it.e.dir, it.e.x, it.e.y, it.e.size, it.e.hit > 0, it.e);
    else drawMon(p.speciesId, p.dir, p.x, p.y, 1.25, false, null, p.iframes > 0 && Math.floor(game.t * 20) % 2 === 0);
  }
  // projectiles & fx
  for (const s of game.shots) { ctx.fillStyle = s.color; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = "#fff"; ctx.lineWidth = 2; ctx.stroke(); }
  for (const w of p.moves) if (w.orbs) for (const o of w.orbs) { ctx.fillStyle = TYPE_COLOR[w.mv.type] || "#fff"; ctx.beginPath(); ctx.arc(o.x, o.y, 9 * weaponStats(w).area, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = "#173"; ctx.lineWidth = 2; ctx.stroke(); }
  for (const f of game.fx) {
    const k = f.t / f.life; ctx.globalAlpha = 1 - k;
    ctx.strokeStyle = f.color; ctx.fillStyle = f.color; ctx.lineWidth = 4;
    if (f.kind === "ring") { ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (0.3 + 0.7 * k), 0, Math.PI * 2); ctx.stroke(); }
    else if (f.kind === "arc") { ctx.lineWidth = 10; ctx.beginPath(); ctx.arc(f.x, f.y, f.r * 0.8, f.a - 1, f.a + 1); ctx.stroke(); }
    else if (f.kind === "bolt") { ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(f.x + 10, f.y - 220); ctx.lineTo(f.x - 8, f.y - 120); ctx.lineTo(f.x + 8, f.y - 60); ctx.lineTo(f.x, f.y); ctx.stroke(); ctx.beginPath(); ctx.arc(f.x, f.y, 26, 0, Math.PI * 2); ctx.globalAlpha *= 0.4; ctx.fill(); }
    else if (f.kind === "poof") { ctx.beginPath(); ctx.arc(f.x, f.y, 6 + 16 * k, 0, Math.PI * 2); ctx.lineWidth = 2; ctx.stroke(); }
    else if (f.kind === "flash") { ctx.globalAlpha = 0.6 * (1 - k); ctx.fillRect(camX, camY, W, H); }
    ctx.globalAlpha = 1;
  }
  for (const t of game.texts) {
    ctx.globalAlpha = 1 - t.t / 0.8; ctx.font = (t.big ? "700 18px" : "600 14px") + " 'Pixelify Sans', monospace"; ctx.textAlign = "center";
    ctx.lineWidth = 3; ctx.strokeStyle = "#111"; ctx.strokeText(t.s, t.x, t.y); ctx.fillStyle = t.color; ctx.fillText(t.s, t.x, t.y); ctx.globalAlpha = 1;
  }
  ctx.restore();
  // touch stick
  if (stick.active) {
    ctx.globalAlpha = 0.35; ctx.fillStyle = "#fff";
    ctx.beginPath(); ctx.arc(stick.sx, stick.sy, 50, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.6; ctx.beginPath(); const dx = stick.x - stick.sx, dy = stick.y - stick.sy, d = Math.min(50, Math.hypot(dx, dy)), a = Math.atan2(dy, dx);
    ctx.arc(stick.sx + Math.cos(a) * d, stick.sy + Math.sin(a) * d, 22, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  }
}
function drawMon(id, dir, x, y, size, flash, e, blink) {
  const im = spriteFor(id, dir), s = 32 * SCALE * size;
  const bob = Math.abs(Math.sin(game.t * 10 + x * 0.05)) * 2 * size;
  ctx.fillStyle = "rgba(0,0,0,.25)"; ctx.beginPath(); ctx.ellipse(x, y + 2, 12 * size, 5 * size, 0, 0, Math.PI * 2); ctx.fill();
  if (blink) return;
  if (im && im.complete && im.naturalWidth) {
    ctx.drawImage(im, Math.round(x - s / 2), Math.round(y - s * 0.85 - bob), s, s);
    if (flash) { ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = 0.5; ctx.drawImage(im, Math.round(x - s / 2), Math.round(y - s * 0.85 - bob), s, s); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; }
  } else { ctx.fillStyle = "#c33"; ctx.beginPath(); ctx.arc(x, y - 10 * size, 10 * size, 0, Math.PI * 2); ctx.fill(); }
  if (e && (e.elite || e.boss || e.hp < e.maxHp)) {
    const bw = 28 * size, by = y - s * 0.85 - 6;
    ctx.fillStyle = "#111"; ctx.fillRect(x - bw / 2 - 1, by - 1, bw + 2, 5);
    ctx.fillStyle = e.boss ? "#ff5a5a" : e.elite ? "#ffb84a" : "#7ad39b"; ctx.fillRect(x - bw / 2, by, bw * Math.max(0, e.hp / e.maxHp), 3);
  }
}

// ---------- HUD / overlays (DOM) ----------
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
function fmtTime(t) { t = Math.max(0, Math.floor(t)); return String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0"); }
let hudEls = null;
function renderHud() {
  ui.innerHTML = '<div class="hud">' +
    '<div class="hud-top"><div class="xpbar"><b></b><span class="lv"></span></div></div>' +
    '<div class="hud-left"><div class="who"><span class="nm"></span><div class="hp"><b></b><span></span></div></div><div class="moves"></div></div>' +
    '<div class="hud-center"><div class="timer"></div><div class="kills"></div></div>' +
    '<div class="hud-right"><button class="ult" type="button" title="Ultimate (Space)"><span>ULT</span><i></i></button><button class="pause-btn" type="button" title="Pause (Esc)">II</button></div>' +
    '<div class="bossbar" hidden><span>ONIX</span><div><b></b></div></div>' +
    '<div class="banner"></div></div>';
  hudEls = { xp: ui.querySelector(".xpbar b"), lv: ui.querySelector(".xpbar .lv"), nm: ui.querySelector(".who .nm"), hp: ui.querySelector(".hp b"), hpt: ui.querySelector(".hp span"),
    moves: ui.querySelector(".moves"), timer: ui.querySelector(".timer"), kills: ui.querySelector(".kills"), ult: ui.querySelector(".ult"), ulti: ui.querySelector(".ult i"),
    boss: ui.querySelector(".bossbar"), bossb: ui.querySelector(".bossbar b"), banner: ui.querySelector(".banner"), movesKey: "" };
  hudEls.ult.addEventListener("click", () => game && game.state === "play" && useUltimate());
  ui.querySelector(".pause-btn").addEventListener("click", togglePause);
}
function updateHud() {
  if (!hudEls) return;
  const p = game.player;
  hudEls.xp.style.width = (p.xp / xpForLevel(p.level) * 100) + "%";
  hudEls.lv.textContent = "Lv " + p.level;
  hudEls.nm.textContent = p.name;
  hudEls.hp.style.width = (p.hp / p.maxHp * 100) + "%";
  hudEls.hp.style.background = p.hp / p.maxHp < 0.25 ? "#ed6e70" : p.hp / p.maxHp < 0.5 ? "#e7b458" : "#5ed46a";
  hudEls.hpt.textContent = Math.ceil(p.hp) + "/" + p.maxHp;
  hudEls.timer.textContent = game.t < STAGE_SECONDS ? fmtTime(STAGE_SECONDS - game.t) : "BOSS";
  hudEls.kills.textContent = game.kills + " KO";
  hudEls.ulti.style.height = p.ult + "%";
  hudEls.ult.classList.toggle("ready", p.ult >= 100);
  const key = p.moves.map(w => w.id + ":" + w.level).join("|") + "|" + JSON.stringify(p.passives);
  if (key !== hudEls.movesKey) {
    hudEls.movesKey = key;
    hudEls.moves.innerHTML = p.moves.map(w => '<div class="mv" style="--c:' + (TYPE_COLOR[w.mv.type] || "#fff") + '"><span class="dot"></span>' + esc(w.mv.name) + '<em>' + "★".repeat(w.level) + '</em></div>').join("") +
      '<div class="pass">' + Object.entries(p.passives).map(([k, l]) => '<span>' + esc(PASSIVES[k].name) + ' ' + l + '</span>').join("") + '</div>';
  }
  if (game.boss) { hudEls.boss.hidden = false; hudEls.bossb.style.width = Math.max(0, game.boss.hp / game.boss.maxHp * 100) + "%"; }
}
let bannerTimer = 0;
function banner(text) {
  if (!hudEls) return; hudEls.banner.textContent = text; hudEls.banner.classList.add("show");
  clearTimeout(bannerTimer); bannerTimer = setTimeout(() => hudEls && hudEls.banner.classList.remove("show"), 2200);
}
function choiceHtml(c, i) {
  if (c.kind === "up") { const nx = c.w.level + 1; return card(i, c.w.mv.type, c.w.mv.name + " ★" + nx, upgradeText(nx), "UPGRADE"); }
  if (c.kind === "new") return card(i, c.mv.type, c.mv.name, ARCH_LABEL[archetypeOf(c.mv)] + " · " + c.mv.type + " · power " + c.mv.power, "NEW MOVE");
  const ps = PASSIVES[c.k], l = (game.player.passives[c.k] || 0) + 1;
  return card(i, null, ps.name + " " + l, ps.desc, "ITEM");
}
function upgradeText(L) { return L === 3 || L === 5 ? "+1 hit, +25% damage, faster" : L === 4 ? "Pierces 2 foes, +25% damage, faster" : "+25% damage, -10% cooldown, bigger"; }
function card(i, type, title, desc, tag) {
  const c = type ? TYPE_COLOR[type] : "#e8e6dc";
  return '<button class="choice" data-i="' + i + '" style="--c:' + c + '"><kbd>' + (i + 1) + '</kbd><small>' + tag + (type ? " · " + esc(type) : "") + '</small><b>' + esc(title) + '</b><span>' + esc(desc) + '</span></button>';
}
function renderOverlay() {
  ui.querySelector(".overlay")?.remove();
  const o = document.createElement("div"); o.className = "overlay";
  if (game.state === "levelup") {
    o.innerHTML = '<div class="panel"><h2>LEVEL UP! <small>Lv ' + game.player.level + '</small></h2><div class="choices">' + game.choices.map(choiceHtml).join("") + '</div></div>';
    o.querySelectorAll(".choice").forEach(b => b.addEventListener("click", () => chooseUpgrade(Number(b.dataset.i))));
  } else if (game.state === "pause") {
    o.innerHTML = '<div class="panel small"><h2>PAUSED</h2><button class="btn" data-a="resume">Resume</button><button class="btn" data-a="restart">Restart</button><a class="btn ghost" href="./index.html">Back to Kanto Tactics</a></div>';
  } else if (game.state === "over" || game.state === "won") {
    const won = game.state === "won";
    o.innerHTML = '<div class="panel small"><h2>' + (won ? "ROUTE CLEARED!" : "FAINTED…") + '</h2><p>' + esc(game.player.name) + ' · Lv ' + game.player.level + ' · ' + game.kills + ' KO · ' + fmtTime(game.t) + '</p>' +
      '<button class="btn" data-a="restart">Play again</button><button class="btn ghost" data-a="menu">Choose another starter</button></div>';
  }
  o.querySelectorAll("[data-a]").forEach(b => b.addEventListener("click", () => {
    const a = b.dataset.a;
    if (a === "resume") togglePause(); else if (a === "restart") newGame(game.startId); else if (a === "menu") showStart();
  }));
  ui.appendChild(o);
}
function togglePause() {
  if (game.state === "play") { game.state = "pause"; renderOverlay(); }
  else if (game.state === "pause") { game.state = game.pendingLevels > 0 ? "levelup" : "play"; ui.querySelector(".overlay")?.remove(); if (game.state === "levelup") renderOverlay(); }
}
function defeat() { game.state = "over"; renderOverlay(); }
function victory() { game.state = "won"; renderOverlay(); }

function showStart() {
  game = null; hudEls = null;
  ui.innerHTML = '<div class="overlay start"><div class="panel"><p class="eyebrow">KANTO TACTICS · SURVIVOR MODE (PROTOTYPE)</p><h1>Survive the route</h1>' +
    '<p class="sub">Move with <kbd>WASD</kbd> or drag. Moves fire on their own. Grab gems, pick upgrades, evolve, and press <kbd>Space</kbd> for your Ultimate. Beat the boss when the timer runs out.</p>' +
    '<div class="starters">' + STARTERS.map(id => { const p = data.pokemonById.get(id); return '<button class="starter" data-id="' + id + '" style="--c:' + TYPE_COLOR[p.types[0]] + '"><img src="' + SPRITE_BASE + p.spriteFolder + '/down.png" alt=""><b>' + esc(p.name) + '</b><small>' + esc(starterMove(p).name) + '</small></button>'; }).join("") + '</div>' +
    '<a class="back" href="./index.html">← Back to Kanto Tactics</a><p class="legal">Unofficial fan project. Pokémon are property of Nintendo, Creatures Inc., GAME FREAK and The Pokémon Company.</p></div></div>';
  ui.querySelectorAll(".starter").forEach(b => b.addEventListener("click", () => { const id = Number(b.dataset.id); newGame(id); game.startId = id; }));
}

// ---------- loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (game) {
    if (game.state === "play") update(dt);
    draw(); updateHud();
  } else drawIdle(now / 1000);
  requestAnimationFrame(frame);
}
function drawIdle(t) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#4f8a3c"; ctx.fillRect(0, 0, W, H);
  const T = 64, ox = (t * 20) % T;
  if (grassImg.complete && grassImg.naturalWidth) for (let y = -T; y < H + T; y += T) for (let x = -T; x < W + T; x += T) ctx.drawImage(grassImg, x - ox, y, T, T);
}

(async function boot() {
  resize();
  try { await loadData(); } catch (err) { ui.innerHTML = '<div class="overlay"><div class="panel small"><h2>Could not load game data</h2><p>Serve the folder over HTTP (see README).</p></div></div>'; return; }
  showStart();
  requestAnimationFrame(frame);
})();
// Exposed for quick balance testing from the console.
window.__survivor = { get game() { return game; }, typeEffectiveness, step: dt => game && game.state === "play" && update(dt), choose: chooseUpgrade, setInput: f => { inputOverride = f; } };
