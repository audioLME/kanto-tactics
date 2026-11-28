# Kanto Tactics

Kanto Tactics is a browser-based, turn-based grid tactics roguelite using the original 151 Kanto Pokémon.

## Run locally

Serve the repository root over HTTP (do not open index.html directly as a file). If Python is installed, open a terminal in the project folder and run `python -m http.server 8000`; then open http://localhost:8000.

No build step or backend is required. Run progress autosaves to localStorage in the current browser profile.

## Controls

- **Move:** during your Pokémon's turn, click a highlighted blue tile. Movement is optional and can be used once before attacking.
- **Attack:** choose a move, then point or click in the direction you want to face. The orange preview shows the move's affected tiles. Click **Use Move** to execute it. WASD or the arrow keys also change aim direction; Escape cancels aiming.
- **Wait / items:** Wait, use a Potion, or attempt a capture instead of attacking. Capture is available only when one wild Pokémon remains alive. A failed attempt uses your turn.
- **Between encounters:** use the party/reserve controls to add, swap, or revive Pokémon. Trainers and Gym/League teams are limited by your current party capacity; wild groups can contain up to four Pokémon.

## Survivor mode (prototype)

Hidden experiment, not linked from the game. Open `survivors.html` directly to try it. It's a real-time, top-down survivors-style mode. Pick a starter, move with WASD/arrow keys (or drag on touch), and your moves fire automatically. Collect XP gems and pick one of three upgrades each level: a new move (up to four), a move upgrade (up to ★5), or a held item. Your starter evolves mid-run. Press Space for an Ultimate once the meter fills, and defeat the boss when the five-minute timer ends. A move's type decides how it attacks: Fire/Water/Ice and special moves shoot, Electric/Flying strike from above, Grass/Bug orbit, Poison/Psychic/Ghost make an aura, Ground/Rock send a shockwave, and physical Normal/Fighting moves swipe.

## Included in this build

- Main menu, new run, continue, three-Pokémon starter selection, Pokédex search.
- 151 Kanto Pokémon with Showdown data: base stats, abilities, real level-up learnsets (421 moves with accuracy, priority, PP, added effects, drain, recoil and multi-hit), evolutions during runs.
- Natures (+10%/−10%), random IVs, EVs earned from defeated foes, gender.
- Abilities: about 70 have battle effects (Blaze/Torrent/Overgrow, Levitate, Intimidate, Static, Sturdy, Technician, No Guard, …); the rest are shown but inactive (marked *).
- 37 held items (Leftovers, berries, Choice items, Life Orb, Focus Sash, type boosters, …), sold in shops and given from the roster.
- Move areas on the grid come from move data: line, cone, burst or self; lines and cones stop at obstacles.
- Tactical grid combat, optional movement before one move, speed-based turn order, AI opponent turns, type effectiveness, STAB, critical hits, stat stages, status moves, PP and directional area targeting.
- Capture attempt when the last wild Pokémon remains alive; groups may contain multiple wild Pokémon.
- Wild, trainer, and special event encounters (shop, Pokémon trader, or choose one of three Pokémon).
- Gym encounters at 10–80, Elite Four at 90/100/110/120, Champion at 130.
- Party size increases after badges 2, 4 and 6; trainers and bosses are capped by the same party capacity; reserves, revives, potions and relics.
- 24 reusable area palettes/templates and local autosave/resume.
- Animated HGSS four-direction overworld APNG sprites loaded from the source repository.

## Data and asset sources

- Species, moves, abilities, items, learnsets and natures: Pokémon Showdown data (MIT License, see `data/SHOWDOWN-LICENSE.txt`), https://github.com/smogon/pokemon-showdown. Rebuild with `node tools/build-showdown-data.mjs <showdown>/data`.
- Original species data: https://github.com/fanzeyi/pokemon.json
- Animated sprites: https://github.com/teobz/pkmn-hgss-animated-overworld-sprites
- Pokémon characters are the property of their respective rights holders. This fan project is unofficial.

## Accuracy / balance notes

Learnsets use the newest generation with level-up data for each species. Item and trade evolutions happen at a set level (Lv. 30 for stones, Lv. 36 for trades). Weather, terrain, switching and a few complex moves are not simulated, so those moves report that they have no effect. Encounter pacing and balance still need playtesting.
