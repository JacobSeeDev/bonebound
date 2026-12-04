# Bonebound — Core Loop (spec: core-loop)

Scope: the single-player core loop described in `.kiro/steering/product.md`, playable end to end in ~3 hours: Crypt hub, graveyard bone gathering, Grave Hound at the Altar, a raid on Hollowmere with direct-control combat and minion command, real drops, extraction banking, Crypt Inventory + LAST RAID recap, and localStorage persistence.

Out of scope (do not build): additional zones, more minion types, multiplayer, leaderboards, backend, build tooling, stretch features.

Terminology:
- **Run** — one life in the graveyard or Hollowmere; ends by extraction or death.
- **Carried loot** — drops picked up during a run, not yet banked.
- **Banked loot** — carried loot converted at the extraction portal; the only loot that counts.
- **Stock** — the shared resource pool (bones, banked loot, recap data) persisted in localStorage.

## Functional requirements

### FR1: Title screen and game entry
- FR1.1 The system shall display a title screen when the page loads, with a Start action (click, tap, Enter, or Space).
- FR1.2 When the player starts, the system shall enter the Home Crypt with fresh or loaded stock.

### FR2: Home Crypt hub
- FR2.1 The system shall present a walkable Crypt area containing the Altar, the Inventory panel, the LAST RAID recap panel, and the graveyard exit.
- FR2.2 The system shall move the necromancer with WASD/arrow keys on desktop and a virtual thumbstick on touch devices.
- FR2.3 The system shall let the player walk to the graveyard exit and press the interact key (or a contextual button) to enter the graveyard.

### FR3: Graveyard gathering
- FR3.1 The system shall scatter a fixed number of bone pickups (8–14) among graves in the graveyard on each entry.
- FR3.2 The system shall add 1 bone to the run's carried bones when the player overlaps a bone pickup, and remove the pickup.
- FR3.3 The system shall let the player return to the Crypt at any time, carrying gathered bones.
- FR3.4 The system shall let the player revisit the graveyard; bone pickups respawn per entry.

### FR4: Altar and the Grave Hound
- FR4.1 When the player interacts with the Altar and carried bones are at least the raise cost (default 5), the system shall deduct the cost and add one Grave Hound to the player's squad (max 1 in this spec).
- FR4.2 When bones are insufficient, the system shall show a short in-world message naming the shortfall.
- FR4.3 Outside a raid, the hound shall exist as squad data only; it persists across runs until it dies.

### FR5: Hollowmere raid
- FR5.1 The Crypt (or graveyard) shall offer an entrance to Hollowmere. Entesting starts a raid with the current squad.
- FR5.2 The raid shall contain 4–8 enemies placed around the town, each with melee attacks telegraphed by a visible windup (a grow/flash indicator over ~0.5–0.8s) before the strike lands.
- FR5.3 An enemy's strike shall hit only the arc/range swept at the end of the windup; a player who moves out during the windup takes no damage.
- FR5.4 The player shall attack by holding the Attack input (mouse hold, or a touch button); while held, the necromancer strikes in the aim direction on the attack cooldown.
- FR5.5 The player shall aim with the mouse (desktop) or the last movement/thumbstick direction (touch).
- FR5.6 The player shall command the hound by selecting a focus target — tap/click an enemy (tap-to-focus) — after which the hound attacks that target; with no focus, the hound follows the leader.
- FR5.7 The player shall be able to clear focus (tap empty ground) so the hound returns to following.
- FR5.8 Enemies shall drop real loot pickups on death (ground drops the player walks over), drawn from a small loot table (e.g., Copper Coin, Silver Ring, Bone Charm, Gravewax Candle) with per-item rarity weights.
- FR5.9 The extraction portal shall spawn in Hollowmere; when the player interacts with it, the run ends as an extraction: carried loot becomes banked loot, and the player returns to the Crypt.
- FR5.10 When the player's HP reaches 0, the run ends as a death: all carried loot and carried bones are lost, the hound (if alive) survives as squad data, and the player returns to the Crypt.
- FR5.11 The player shall be able to leave Hollowmere only by extraction or death (no safe retreat).

### FR6: Crypt Inventory and LAST RAID recap
- FR6.1 The Crypt Inventory panel shall list banked loot by item with counts.
- FR6.2 After each run, the recap panel shall show: outcome (extracted / died), loot extracted by item, kills, and deaths.
- FR6.3 The recap shall persist and display the most recent run until the next run ends.

### FR7: Persistence
- FR7.1 The system shall save banked loot, bones held (outside a run), squad, and last-raid recap to localStorage under a single namespaced key after every state change.
- FR7.2 The system shall load that save on start, and treat a missing or corrupt save as a fresh stock.
- FR7.3 The system shall provide a way to reset the save (button on the title screen), with confirmation.

### FR8: Audio and feel (M4)
- FR8.1 The system shall play procedural WebAudio cues for: pickup, altar raise, player hit, enemy hit, enemy death, windup warning, extraction, death.
- FR8.2 The system shall provide a mute toggle, persisted in the save.
- FR8.3 The system shall render particles for bone pickup, enemy death, and extraction.

### FR9: Mobile layout
- FR9.1 The system shall lay out a virtual thumbstick (left) and Attack + interact buttons (right) on touch devices, and remain playable at phone viewport sizes.
- FR9.2 The canvas shall scale to the viewport while preserving aspect and pixel readability.

### FR10: Rules as testable modules
- FR10.1 Pure rules (stock/banking, bone counting, combat math, loot rolls, recap assembly, minion command state) shall live in `src/rules/*.js`, import no DOM, and be constructible from plain state objects in Node.
- FR10.2 Rendering, input, and audio shall live outside `src/rules/` and may use canvas/DOM/WebAudio.

## Non-functional requirements
- NFR1 The game runs from static files with no build step, bundler, or external network dependency.
- NFR2 Tests run with `node --test "tests/*.test.js"` from the repo root, quoted so the shell does not expand the glob.
- NFR3 Visual tone: dark palette, bold silhouettes, readable telegraphs; combat readable at a glance.
- NFR4 No secrets, credentials, or private URLs in the repo.
- NFR5 New assets get an ASSETS.md entry with origin and license.
