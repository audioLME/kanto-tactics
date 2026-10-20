# Kanto Tactics

Kanto Tactics is a browser-based, turn-based grid tactics roguelite using the original 151 Kanto Pokémon.

## Run locally

Serve the repository root over HTTP (do not open index.html directly as a file). If Python is installed, open a terminal in the project folder and run `python -m http.server 8000`; then open http://localhost:8000.

No build step or backend is required. Run progress autosaves to localStorage in the current browser profile.

## Included in this build

- Main menu, new run, continue, three-Pokémon starter selection, Pokédex search.
- 151 Kanto Pokémon, species types and base stats, 612 move records, generated four-move starting loadouts.
- Tactical grid combat, optional movement before one move, speed-based turn order, AI opponent turns, type effectiveness, STAB, critical hits, stat stages, status moves, PP and directional area targeting.
- Capture attempt when the last wild Pokémon remains alive; groups may contain multiple wild Pokémon.
- Wild, trainer, and special event encounters (shop, Pokémon trader, or choose one of three Pokémon).
- Gym encounters at 10–80, Elite Four at 90/100/110/120, Champion at 130.
- Party size increases after badges 2, 4 and 6; trainers and bosses are capped by the same party capacity; reserves, revives, potions and relics.
- 24 reusable area palettes/templates and local autosave/resume.
- Animated HGSS four-direction overworld APNG sprites loaded from the source repository.

## Data and asset sources

- Species data and move records: https://github.com/fanzeyi/pokemon.json
- Animated sprites: https://github.com/teobz/pkmn-hgss-animated-overworld-sprites
- Pokémon characters are the property of their respective rights holders. This fan project is unofficial.

## Accuracy / balance notes

The current move catalogue has 612 records. The current four-move loadouts are generated from a first-generation move pool by type and role; they are not an audited canonical level-up learnset for each individual species. Encounter generation, special move effects, enemy AI, encounter pacing and balance all need further playtesting. Saving is local to the browser and does not sync between browsers or devices.
