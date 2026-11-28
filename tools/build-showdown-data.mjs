// Builds data/pokemon.json, data/moves.json, data/abilities.json and data/items.json for the 151 Kanto Pokémon
// from Pokémon Showdown's data files (MIT License, https://github.com/smogon/pokemon-showdown).
//
// Usage (Node 22+, which can import .ts files directly):
//   git clone --depth 1 https://github.com/smogon/pokemon-showdown /tmp/ps
//   node tools/build-showdown-data.mjs /tmp/ps/data
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const dir = resolve(process.argv[2] || "");
const load = async f => Object.values(await import(pathToFileURL(resolve(dir, f + ".ts")).href))[0];
const [Pokedex, Moves, Abilities, Items, Learnsets, MovesText, AbilitiesText, ItemsText] = await Promise.all(
  ["pokedex", "moves", "abilities", "items", "learnsets", "text/moves", "text/abilities", "text/items"].map(load));

const toID = s => String(s).toLowerCase().replace(/[^a-z0-9]/g, "");
const STAT = { hp: "hp", atk: "attack", def: "defense", spa: "specialAttack", spd: "specialDefense", spe: "speed", accuracy: "accuracy", evasion: "evasion" };
const STATUS = { par: "paralysis", slp: "sleep", psn: "poison", tox: "poison", brn: "burn", frz: "freeze" };
const VOLATILE = { confusion: "confusion", leechseed: "seeded" };
const old = JSON.parse(readFileSync("data/pokemon.json", "utf8"));
const oldById = new Map(old.pokemon.map(p => [p.id, p]));

// Evolutions that need an item or a trade get a level so they can happen during a run.
const SPECIAL_EVO_LEVEL = { useItem: 30, trade: 36, levelFriendship: 22, levelExtra: 30 };

// ---------- species ----------
const kanto = Object.values(Pokedex).filter(p => p.num >= 1 && p.num <= 151 && !p.forme);
const byName = new Map(kanto.map(p => [p.name, p]));
const usedMoves = new Set(), usedAbilities = new Set();

function levelUpLearnset(id) {
  const ls = Learnsets[id] && Learnsets[id].learnset; if (!ls) return [];
  // Use the newest generation that has level-up data for this species.
  let best = 0;
  for (const codes of Object.values(ls)) for (const c of codes) { const m = /^(\d)L(\d+)$/.exec(c); if (m) best = Math.max(best, +m[1]); }
  const out = [];
  for (const [moveId, codes] of Object.entries(ls)) for (const c of codes) {
    const m = /^(\d)L(\d+)$/.exec(c); if (!m || +m[1] !== best) continue;
    const mv = Moves[moveId]; if (!mv || mv.isZ || mv.isMax) continue;
    out.push([Math.max(1, +m[2]), mv.num]); usedMoves.add(moveId);
  }
  // inherit pre-evolution learnsets so evolved Pokémon keep their early moves
  const sp = Pokedex[id];
  if (sp && sp.prevo) for (const [lv, num] of levelUpLearnset(toID(sp.prevo))) if (!out.some(x => x[1] === num)) out.push([lv, num]);
  return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
}

const pokemon = kanto.sort((a, b) => a.num - b.num).map(p => {
  const prev = oldById.get(p.num) || {};
  const abilities = Object.entries(p.abilities).map(([slot, name]) => ({ name, hidden: slot === "H" }));
  abilities.forEach(a => usedAbilities.add(toID(a.name)));
  const evolutions = (p.evos || []).map(n => byName.get(n)).filter(Boolean).map(e => ({
    to: e.num, level: e.evoLevel || SPECIAL_EVO_LEVEL[e.evoType] || 30, method: e.evoType || "level", item: e.evoItem || undefined,
  }));
  const learnset = levelUpLearnset(toID(p.name));
  return {
    id: p.num, name: p.name, types: p.types,
    base: { hp: p.baseStats.hp, attack: p.baseStats.atk, defense: p.baseStats.def, specialAttack: p.baseStats.spa, specialDefense: p.baseStats.spd, speed: p.baseStats.spe },
    abilities, heightm: p.heightm, weightkg: p.weightkg, genderRatio: p.genderRatio || (p.gender ? { [p.gender]: 1 } : { M: 0.5, F: 0.5 }),
    evolutions, prevo: p.prevo ? byName.get(p.prevo)?.num : undefined,
    spriteFolder: prev.spriteFolder || String(p.num).padStart(3, "0") + "_" + toID(p.name),
    learnset,
    moves: prev.moves || [],
  };
});

// ---------- moves ----------
// Keep every Gen I move too, so older saves still resolve their move ids.
for (const [id, mv] of Object.entries(Moves)) if (mv.num >= 1 && mv.num <= 165) usedMoves.add(id);

function tacticsShape(mv) {
  const t = mv.target, f = mv.flags || {}, power = mv.basePower || 0, name = mv.name;
  if (["self", "allySide", "allies", "adjacentAllyOrSelf", "adjacentAlly", "allyTeam", "all", "foeSide"].includes(t)) return { kind: "self", range: 0 };
  if (t === "allAdjacent") return { kind: "burst", range: power >= 90 || /explo|destruct/i.test(name) ? 2 : 1 };
  if (t === "randomNormal") return { kind: "burst", range: 1 };
  if (t === "allAdjacentFoes") return { kind: "cone", range: f.sound || mv.category === "Status" ? 3 : 2 };
  if (f.sound) return { kind: "cone", range: 3 };
  if (f.powder) return { kind: "cone", range: 2 };
  if (mv.category === "Status") return { kind: "line", range: 3 };
  if (f.contact) return { kind: "line", range: (mv.priority || 0) > 0 ? 2 : 1 };
  if (f.bullet || f.pulse || /beam|pump|thrower|cannon|blast|bolt|thunder|psychic|hurricane|solar/i.test(name)) return { kind: "line", range: 4 };
  return { kind: "line", range: power >= 100 ? 4 : 3 };
}
function effectOf(mv) {
  const e = {};
  const tgtSelf = mv.target === "self" || mv.target === "allySide" || mv.target === "adjacentAllyOrSelf" || mv.target === "allies";
  if (mv.target === "all") e.target = "all"; else e.target = tgtSelf ? "self" : "opponent";
  if (mv.boosts) e.boosts = Object.fromEntries(Object.entries(mv.boosts).map(([k, v]) => [STAT[k] || k, v]));
  if (mv.status) e.status = STATUS[mv.status];
  if (mv.volatileStatus && VOLATILE[mv.volatileStatus]) e.status = VOLATILE[mv.volatileStatus];
  if (mv.heal) e.heal = mv.heal[0] / mv.heal[1];
  if (mv.id === "rest" || mv.name === "Rest") { e.heal = 1; e.cure = true; e.status = undefined; e.selfSleep = true; }
  if (mv.name === "Haze") e.reset = true;
  if (mv.self && mv.self.boosts && !mv.basePower) e.boosts = Object.fromEntries(Object.entries(mv.self.boosts).map(([k, v]) => [STAT[k] || k, v]));
  return Object.keys(e).length > 1 ? e : undefined;
}
function secondaries(mv) {
  const list = mv.secondaries || (mv.secondary ? [mv.secondary] : []);
  return list.map(s => ({
    chance: s.chance || 100,
    status: s.status ? STATUS[s.status] : s.volatileStatus && VOLATILE[s.volatileStatus] ? VOLATILE[s.volatileStatus] : undefined,
    flinch: s.volatileStatus === "flinch" || undefined,
    boosts: s.boosts ? Object.fromEntries(Object.entries(s.boosts).map(([k, v]) => [STAT[k] || k, v])) : undefined,
    selfBoosts: s.self && s.self.boosts ? Object.fromEntries(Object.entries(s.self.boosts).map(([k, v]) => [STAT[k] || k, v])) : undefined,
  })).filter(s => s.status || s.boosts || s.selfBoosts || s.flinch);
}
const moves = [...usedMoves].map(id => Moves[id]).filter(Boolean).sort((a, b) => a.num - b.num).map(mv => {
  const text = MovesText[toID(mv.name)] || {};
  const out = {
    id: mv.num, name: mv.name, type: mv.type, category: mv.category.toLowerCase(), power: mv.basePower || null,
    accuracy: mv.accuracy === true ? null : mv.accuracy, pp: mv.pp, priority: mv.priority || 0, target: mv.target,
    generationOne: mv.num <= 165,
    flags: Object.keys(mv.flags || {}).filter(k => ["contact", "sound", "punch", "bite", "powder", "bullet", "pulse", "slicing"].includes(k)),
    shape: tacticsShape(mv),
    desc: text.shortDesc || text.desc || "",
  };
  const eff = effectOf(mv); if (eff && !mv.basePower) out.effect = eff;
  const sec = secondaries(mv); if (sec.length) out.secondary = sec;
  if (mv.drain) out.drain = mv.drain[0] / mv.drain[1];
  if (mv.recoil) out.recoil = mv.recoil[0] / mv.recoil[1];
  if (mv.multihit) out.multihit = Array.isArray(mv.multihit) ? mv.multihit : [mv.multihit, mv.multihit];
  if (mv.critRatio && mv.critRatio > 1) out.critRatio = mv.critRatio;
  if (mv.ohko) out.ohko = true;
  if (mv.self && mv.self.boosts && mv.basePower) out.selfBoosts = Object.fromEntries(Object.entries(mv.self.boosts).map(([k, v]) => [STAT[k] || k, v]));
  if (mv.isNonstandard) out.nonstandard = mv.isNonstandard;
  return out;
});
const movesById = new Map(moves.map(m => [m.id, m]));

// starting fallback loadout: four latest level-up moves at level 5, at least one that deals damage
for (const p of pokemon) {
  const known = p.learnset.filter(([lv]) => lv <= 10).map(([, n]) => n);
  let pick = [...new Set(known)].slice(-4);
  if (!pick.some(n => movesById.get(n)?.power)) { const dmg = p.learnset.map(([, n]) => n).find(n => movesById.get(n)?.power); if (dmg) pick = [dmg, ...pick].slice(0, 4); }
  if (pick.length) p.moves = pick;
}

// ---------- abilities ----------
const abilities = [...usedAbilities].map(id => Abilities[id]).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name)).map(a => {
  const t = AbilitiesText[toID(a.name)] || {};
  return { id: toID(a.name), name: a.name, desc: t.shortDesc || t.desc || "" };
});

// ---------- held items (a curated set that works in this game) ----------
const HELD = ["leftovers", "oranberry", "sitrusberry", "lumberry", "choiceband", "choicespecs", "lifeorb", "expertbelt", "muscleband", "wiseglasses",
  "focussash", "scopelens", "brightpowder", "shellbell", "rockyhelmet", "eviolite", "assaultvest", "quickclaw", "lightball", "thickclub",
  "charcoal", "mysticwater", "miracleseed", "magnet", "nevermeltice", "blackbelt", "poisonbarb", "softsand", "sharpbeak", "twistedspoon",
  "silverpowder", "hardstone", "spelltag", "dragonfang", "silkscarf", "blacksludge", "kingsrock"];
const items = HELD.map(id => Items[id]).filter(Boolean).map(it => {
  const t = ItemsText[it.id || toID(it.name)] || ItemsText[toID(it.name)] || {};
  return { id: toID(it.name), name: it.name, desc: t.shortDesc || t.desc || "", berry: !!it.isBerry, typeBoost: it.onBasePower && /Plate|^/.test(it.name) ? undefined : undefined };
});

const SRC = "Pokémon Showdown data (MIT License, https://github.com/smogon/pokemon-showdown)";
const write = (f, key, list, note) => writeFileSync(f, JSON.stringify({ source: SRC, note, [key]: list }, null, 1) + "\n");
write("data/pokemon.json", "pokemon", pokemon, "Kanto 151: base stats, abilities, evolutions and level-up learnsets (newest generation with level-up data, plus pre-evolution moves). Sprites: teobz/pkmn-hgss-animated-overworld-sprites. Item and trade evolutions are given a level so they can happen in a run.");
write("data/moves.json", "moves", moves, "Every move the 151 can learn by level-up plus all Gen I moves. 'shape' is this game's tactical area: self, line (range tiles ahead), cone, or burst (radius around the user).");
write("data/abilities.json", "abilities", abilities, "Abilities the 151 can have. Effects implemented in the battle engine are listed in src/core.js (ABILITY_EFFECTS).");
write("data/items.json", "items", items, "Held items available in runs.");
console.log("pokemon", pokemon.length, "moves", moves.length, "abilities", abilities.length, "items", items.length);
