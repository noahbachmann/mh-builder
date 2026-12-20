# MHW Equipment Builder

A fan-made build simulator for **Monster Hunter: World** (base game + Iceborne). It recreates the in-game **Equipment change menu** as closely as possible so builds can be tested quickly, with live skill totals, weapon stats and EFR/EFE.

Fan-made, non-commercial, not affiliated with Capcom.

## Goal

Pick a weapon, armor, charm and decorations and immediately see:

- total skills (levels, max levels, set bonuses, secret-skill cap raises)
- weapon stats (attack, affinity, element/status, sharpness, slots, elderseal)
- defense and elemental resistances
- **EFR** (effective raw) and **EFE** (effective element)
- a stat diff preview (up/down) when hovering a candidate item, like in the game

Everything is unlocked: every weapon and armor piece is available, and armor is always fully upgraded. There is no inventory; crafting materials are shown per item and as a per-build checklist (see "Materials").

## Scope

### v1
- Equipment screen replicating the in-game layout and behavior: slot list (Weapon, Head, Chest, Arms, Waist, Legs, Charm), tabbed right sidebar (Overall Stats / Overall Skills / Selected Equipment), hover-to-compare, info-rich center panel.
- **Weapon selection via crafting tree** (smithy-style), not a flat list.
- Armor selection (all ranks: Low, High, Master), always at max defense.
- Charms (max level).
- Decorations in slots (sizes 1 to 4, including Iceborne size-4 jewels with two skills).
- Skill totals with caps, set bonuses and secret skills.
- EFR/EFE calculator.
- Keyboard navigation and shortcuts alongside mouse (no gamepad: it's a website).
- Saved builds (localStorage) and shareable builds (build encoded in the URL; "Link" on every saved / preset row copies that build's link).
- Preset builds: a "Presets" tab next to "Saved" in the Builds panel with read-only seeded builds (max 40): Iceborne and base game late-game builds plus early / mid-game progression builds (see "Preset builds").
- Build comparison (Overview > Compare): current build + up to 3 saved builds / presets (added with "+") side by side (stats, skills, EFR/EFE incl. "all conditions met" EFR), best values highlighted.
- Monsters page (second major page, like the in-game Monster Field Guide): every large monster with field guide, weaknesses, breakable parts, loot per rank, and damage per hit on every hitzone for the current + up to 3 saved builds (see "Monsters page").

### Later milestones
- Situational toggles on the Equipment page (the Monsters page already has per-condition toggles).
- DPS: per-weapon combo presets (total MV, hits, seconds), editable; weapon mechanics (phials, shelling, bow coatings) separate (bowgun ammo is calculated per shot already). The damage table keeps raw-per-MV and element-per-hit apart for this.

### Non-goals
- No backend, accounts or server-side storage.

## Tech stack

- **Vue 3** (Composition API, `<script setup>`), **Vite**, **TypeScript** in strict mode
- **Pinia** for state (current build, saved builds, UI focus)
- **Vitest** for unit tests
- **Playwright** for end-to-end tests
- Static site only: deployable to any static host (own VPS or GitHub Pages)

## Architecture

```
public/           favicon.svg + apple-touch-icon.png (great sword from MHW_Icons_SVG, recolored)
scripts/
  import/         converts the raw data source into normalized JSON
  icons/          generates src/assets/icons/*.vue from the SVG icon set
src/
  assets/icons/   generated icon components (see "Icons")
  data/           generated, committed JSON (weapons, armor, charms, decorations, skills, set bonuses)
  engine/         pure TypeScript, no Vue imports (summary: src/engine/CLAUDE.md)
    constants.ts      all damage constants with sources
    build.ts          Build model (ids only), equip / setDecoration
    evaluate.ts       build -> all derived stats; build-diff.ts compares two for hover
    armor-stats.ts    defense and resistances
    skills.ts         skill totals, caps, set bonuses, secret skills
    skill-effects.ts  hand-written table: skill + level -> numeric modifiers
    weapon-stats.ts   true raw, element, sharpness, affinity
    efr.ts            EFR / EFE
    tree-layout.ts    weapon tree -> node grid positions + edges
    hitzone-damage.ts damage per hit vs monster hitzones (states, broken, wounded, Weakness Exploit per part)
    ammo.ts           bowgun ammo: damage per shot, firing traits, sidebar list, best-ammo pick
    build-codec.ts    build <-> URL string
    build-compare.ts  side-by-side comparison of several builds
    materials.ts      crafting materials: weapon path from scratch, build totals
    build-name.ts     default saved-build name (weapon / best elemental res)
    presets.ts        preset build definitions (by item name) -> Build
  stores/         Pinia stores (monster.ts: Monsters page state, lazy monster data, ?view=/&m= URL;
                  crafting.ts: lazy recipes + materials checklist)
  components/     slot list, right sidebar (tabs + compare window), center panel, item pickers, weapon tree, decoration screen;
                  monsters/ for the Monsters page
  input/          focus grid + keyboard shortcuts
  icons.ts        icon registry: icon ID -> lazy SVG component or webp URL
tests/
  e2e/            Playwright specs
```

Rules:
- **`engine/` must stay framework-free.** All math and layout logic lives there and is unit tested. Components only display results.
- **The app never calls an external API at runtime.** All data is generated by `scripts/import` and committed to `src/data/`.
- Every selectable UI element registers a position in the focus grid so keyboard navigation works everywhere, not just mouse hover. Keyboard focus triggers the same preview as mouse hover.

## Data

Source: **Gathering Hall Studios' MHWorldData** (MIT, CSV, complete incl. Iceborne/Fatalis/Alatreon), pinned to one commit in `scripts/import/fetch.ts`. `src/data/source.json` records the commit. See `scripts/import/CLAUDE.md` for import gotchas.
Kulve Taroth and Safi'jiiva weapons are imported (`Weapon.special`) but hidden from the trees until the "Special" tab milestone.

The import script normalizes the chosen source into our own types (`Weapon`, `Armor`, `Charm`, `Decoration`, `Skill`, `SetBonus`), so the app never depends on the source format.

Requirements for the generated data:
- Weapons keep a reference to their **previous weapon** in the upgrade path so trees can be built.
- Armor stores only the **max** defense (augmented max for Master Rank armor).
- Charms are stored at their highest level only.
- Skill data includes max level and which set bonus / secret skill can raise it.

Data validation tests: every weapon's parent exists, no cycles in trees, every skill referenced by armor/decorations/charms exists, slot sizes are 1 to 4.

### Skill effects table

Data sources only describe skill effects in text. `engine/skill-effects.ts` is a hand-written table mapping each relevant skill level to numeric modifiers (flat raw, % raw, affinity, crit multiplier, flat element, % element, element crit, etc.) plus whether the effect is conditional. This table is the most likely source of bugs; every entry needs a test.

## Calculation rules

All constants below must be verified against a trusted reference and covered by tests with known in-game values before being treated as final. Keep them in one constants file.

- **True raw** = displayed attack / weapon-class bloat value.
  Bloat values: Great Sword 4.8, Long Sword 3.3, Sword & Shield 1.4, Dual Blades 1.4, Hammer 5.2, Hunting Horn 4.2, Lance 2.3, Gunlance 2.3, Switch Axe 3.5, Charge Blade 3.6, Insect Glaive 3.1, Light Bowgun 1.3, Heavy Bowgun 1.5, Bow 1.2.
- **Displayed element** = true element x 10.
- **Raw sharpness multipliers**: red 0.50, orange 0.75, yellow 1.00, green 1.05, blue 1.20, white 1.32, purple 1.39.
- **Element sharpness multipliers**: red 0.25, orange 0.50, yellow 0.75, green 1.00, blue 1.0625, white 1.15, purple 1.25 (Fextralife "Sharpness"; an older value of 1.27 was wrong).
- **Crit multiplier (raw)**: 1.25 base; Critical Boost raises it (1.30 / 1.35 / 1.40). Negative affinity uses 0.75.
- **EFR** = true raw x raw sharpness multiplier x (1 + affinity x (crit multiplier - 1)), using the negative-affinity multiplier when affinity < 0. Affinity is capped at 100%.
- **EFE** = true element x element sharpness multiplier x (1 + affinity x (element crit multiplier - 1)), element crit only on positive affinity. Critical Element 1.5 (GS / Hammer / HH / HBG), 1.35 (others), 1.25 (LBG); True Critical Element 1.7 / 1.55 / 1.4 (Fextralife).
- **Non-elemental Boost**: x1.05 on base raw (Iceborne), cancelled by any active element or status, or any elemental ammo on a bowgun. **Free Elem**: 33 / 66 / 100 % of the hidden value.
- **Weakness Exploit**: 10 / 15 / 30 % affinity on weak spots (raw HZV >= 45), +5 / 15 / 20 % extra when that weak spot is wounded.
- **"All conditions met"** (comparison): every situational skill except draw-only Critical Draw; Peak Performance (full health) and Heroics / Resentment (low health) never together, the better of the two is kept (`POTENTIAL_CONDITIONS`). The Damage Output toggles enforce the same conflict.
- Skills that change damage but have no numbers in the data or only affect some moves (`UNMODELLED_DAMAGE_SKILLS`) are listed as "not calculated", never guessed.
- Element boosts are limited by the **element cap** (no verified Iceborne rule yet, see Open decisions).
- Raw = base true raw x multipliers (NEB, Offensive Guard, Heroics) + flat bonuses (Fextralife: NEB is "based on the weapon's base raw"; see Open decisions).
- Gunner weapons (bowguns, bow) have no sharpness; EFR uses multiplier 1.0 for that term.
- **Bowgun ammo** (MoonBunnie & Deathcream Iceborne sheets: Weapon Attack Tables "Bowgun Ammo", General Data Sheet "Light Bowgun", Damage Formula "Bowgun Ele Ammo"; values in `engine/ammo.ts` / `constants.ts`): one shot = true raw x ammo base raw/100 x affinity factor x ammo skill x shot HZV, per hit, x hits. Normal 10/20/34; Pierce 7/7/9; Spread 6/7/8 x 3/5/7 pellets; elemental 8 raw + 22 element (Dragon 2 + 18); Slicing 6 x 5 on the sever hitzone at green sharpness; Sticky / Cluster / Wyvern ignore hitzones, cannot crit, add fixed fire. Elemental ammo element = min(22 x elem% + flat (true), 22 x 1.57) x element crit x true raw/100 x elemental HZV (scales with raw). Rapid Fire = 2 extra rounds at 0.5x (x2 per shot; level +4 = 1 extra round, not in the data). Normal / Piercing Shots x1.10 / 1.20, Spread/Power Shots x1.10 / 1.15 (bowgun ammo only; still "not calculated" for the bow). Assumed: within critical range (1.0x; before 0.8x, beyond 0.1x), all pellets hit. Not modelled: reload / recoil timing, mods, deviation, status buildup, Special Ammo Boost, Artillery.

## UI

Goal: replicate the in-game Equipment change menu's **layout and behavior** as closely as possible.

### Layout

Three columns, like MH World:

| Left | Center | Right sidebar |
|------|--------|---------------|
| Slot list (Weapon, Head, Chest, Arms, Waist, Legs, Charm). Selecting a slot opens the item picker. | No player model, so this space shows extra info (see below). | Main information panel, always visible, tabbed. |

### Right sidebar (most important component)

The sidebar holds about 90% of the information. It works like the in-game one: switch tabs with the mouse or the keyboard (`Q` / `E`). The tabs are part of the focus grid.

Tabs:
1. **Overall Stats**: totals for the whole build: attack, affinity, element/status, sharpness, elderseal, defense, elemental resistances, EFR/EFE.
2. **Overall Skills**: every active skill with current level / max level pips, set bonuses (pieces equipped / required) and secret-skill cap raises.
3. **Selected Equipment**: stats, slots, decorations and skills of the equipment in the currently selected slot. Bowguns also list their ammo in in-game order (capacity, Rapid Fire / auto-reload / recoil / reload; tooltip = damage per shot of the weapon alone on a reference hitzone, shot 45 / element 20). Blue arrows at the capacity mark Rapid Fire: one arrow = 2 rounds per shot, two = 3+ (every Rapid Fire ammo in the data fires 3).

Hover / focus compare:
- Hovering or focusing a candidate item (in a picker or the weapon tree) opens a **second window** in the **Selected Equipment** tab. It sits next to the first one: currently equipped item vs. hovered item. Values that differ are colored and get up/down indicators.
- While the hover lasts, the **Overall Stats** and **Overall Skills** tabs show the build totals the change would produce as a diff (up/down, skills gained/lost).
- When the hover ends, the second window closes and every tab goes back to the equipped values.

### Center panel (improvement over the game)

The game shows the hunter model here. We use the space for information the game hides or spreads across several menus:
- The item picker, weapon tree and decoration screen open here when a slot is selected.
- With no picker open, show the **Overview** screen (Builds panel "Overview" button) with sub-tabs (`A` / `D`; `C` / `M` jump; Esc back to Summary):
  - **Summary**: the full equipment list with slots and decorations, an EFR/EFE breakdown (true raw, sharpness multiplier, affinity, crit multiplier) and full descriptions of the active skills.
  - **Compare**: the build comparison. "+" opens the Builds panel list (Saved / Presets, same component) as a picker above the table; picking adds the build (already compared ones are marked, not pickable); Esc closes it.
  - **Materials**: the materials checklist (see "Materials").
- This content can grow over time, but it should not repeat what the sidebar already shows as its main content.

### Monsters page

Header tabs "Equipment" / "Monsters" (`S` toggles; URL `?view=monsters&m=<slug>`, `?b=` kept). Same 3 columns, wider sidebar:
- Left: large monsters (icon + name, search).
- Center: field guide: render, ecology, description, traps, physiology (hitzones of the chosen state; broken variants as extra rows; weak spots >= 45 gold), ailments it inflicts.
- Right tabs (`Q` / `E`): **Monster Info** (weakness stars incl. alternate forms; break/sever/flinch thresholds and extract colour, or parts from break/carve rewards where the source has no break data), **Damage Output**, **Loot** (LR / HR / MR sub-tabs via `A` / `D`, grouped by reward condition).
- Damage Output: monster state chips (shared with the field guide), builds = current (can be switched off) + saved builds picked as chips (same selection as the comparison), sharpness override (capped at each weapon's top), motion value (melee / bow; bowguns fire ammo). Table: per part wounded / broken toggles and a weight (0-10, stepper buttons for keyboard use); one damage-per-hit column per build, best gold; weighted average + best part per build. Below the parts, "Skill conditions": every conditional skill of the shown builds (level per build column) with an on/off toggle; situational skills start off, Weakness Exploit starts on (applied per part, switching it off ignores it). Below that, "Ammo" (bowgun builds only): per build "Best · <ammo>" (default: the sustainable ammo, i.e. normal / pierce / spread / elemental, with the highest weighted average on this monster) plus a chip per other damaging ammo with its average (the best one only in the Best chip; limited ammo dashed); a pick stays across monsters, falls back to best if the weapon lacks it. Monster data (~700 kB) loads only when the page opens.

### Responsive layout

Usable from 340px. Breakpoints in `src/composables/useBreakpoint.ts` (`BREAKPOINTS`), same numbers in `App.vue` media queries:

| Width | Left (slots / monster list) | Right sidebar |
|---|---|---|
| < 768 | drawer (header burger) | drawer (header info button, gold dot while a tapped preview is pinned) |
| 768–1023 | drawer | always visible, 340px (monsters 380px) |
| 1024–1399 | 200px (monsters 180px) | 340px (monsters 400px) |
| ≥ 1400 | 220px (monsters 200px) | 400px (monsters 480px) |

- Drawers overlay the center (`ui.drawer`); opening a slot, decorations, compare, a monster or loading a build closes the left one. Backdrop / Esc / the header button close them. Closed drawers are `inert` (focus grid skips them).
- Center screens adapt with container queries on the center column (`@container center`), sidebars on their own width (`@container sidebar`: short tab labels).
- Touch has no hover: the first tap on a candidate pins the preview (diff in the sidebar, row `.is-previewing`), a second tap on the same item equips. Tapping a skill name toggles the skill infobox. Keyboard hints (`.kbd`) and the Shortcuts button are hidden on `(hover: none)`.

### Materials

- Recipes (`crafting.json`, lazy with `items.json`, ~45 kB gzip) load on first use. Armor upgrade materials (spheres) and zenny are not in the source.
- Selected Equipment cards list materials: weapons "Forge" and/or "Upgrade from <previous>", armor "Forge", charms "Forge, all levels" (whole upgrade chain summed). Kulve / Safi weapons and 5 charms have no data ("No crafting data").
- Materials sub-tab (`M`, Overview > Materials): current build or a saved build (build chips, click / arrows only: `A` / `D` switch the Overview sub-tabs), materials summed per item (weapon from scratch: its own Create recipe, else upgrades back to the nearest forgeable ancestor), rarest first, with the pieces that need them. Each line is a checkbox; checks persist in localStorage (`mhw-builder.materials`) per saved build id, or `code:<build code>` for an unsaved current build (moved to the id when it's saved; a current build equal to a saved one shares its list).
- Saving with an empty name uses `<weapon name> / <element> res` (highest elemental resistance; elements tied for the highest both named, max 2; no res part when it's <= 0; `Build N` with neither), numbered ` (2)` if taken. The name input shows it as placeholder.

### Other screens and behavior

- Decoration screen: pick a slot, filter decorations by slot size.
- Slot list: the selected slot only changes by opening it (click, Enter, `1`–`7`), never by hover/focus. Rows keep the slot pip line's height when an item has no slots (no layout shift).
- Builds panel header: "Overview" (opens the Overview screen on its last sub-tab) and "Clear". Saved rows: load, "Link" (copies `?b=<code>` of that build), save icon (overwrite with the current build), trash (delete).
- Loading a saved build asks "Load equipment?" (Yes/No dialog).

### Preset builds

- Builds panel tabs "Saved" / "Presets" (focus cells, tab remembered in localStorage `mhw-builder.builds-tab`).
- Presets live in `src/data/presets.ts` (hand-written, items by **name**; names are unique per data file), grouped Iceborne late game / Base game late game / Early & mid game. Names follow `<weapon abbr> <IB|base> <stage>[ (flavour)]`, e.g. `LS IB late game`, `DB base late game (element)`, `GS IB mid game (MR)`; `note` = armor + key skills. Base game builds use HR armor and size 1–3 jewels only.
- Rows: load (same "Load equipment?" dialog) + "Link". Compared through the Compare "+" picker (ids `preset:<slug>`, so they also show as Damage Output chips while selected). No overwrite / delete; materials: load the preset first.
- `engine/presets.test.ts` checks every preset resolves (no missing name, no deco dropped), no skill points over the cap, max 40.
- Weapon tree screen:
  - Row of the 14 weapon type icons at the top.
  - Each tree (Ore, Bone, monster trees, ...) is a horizontal band. Columns are grouped by rarity (labeled header): a rarity is as wide as the longest same-rarity run on any path (e.g. Buster Sword I -> II, both R1, need 2 columns), so a column never mixes rarities. Rows = depth-first order so siblings stack. Left/right arrows stay on the row across column gaps.
  - Nodes show element/status icons; with two (dual element, element + status) they overlap top-left / bottom-right.
  - Connector lines in one SVG layer behind the nodes, drawn from positions computed by `engine/tree-layout.ts`.
  - Hover/focus shows the stat diff; select equips.
  - Search box that jumps to and highlights a weapon.
  - "Special" tab for Kulve Taroth and Safi'jiiva weapons (later milestone).
- Controls (mouse or keyboard, defined in `src/input/keyboard.ts`, shown with `?` in the app):
  - Arrows move the cursor, Enter selects or equips, Esc goes back.
  - `1`–`7` open Weapon / Head / Chest / Arms / Waist / Legs / Charm; `8` opens decorations; `C` / `M` open the Overview on Compare / Materials; `S` switches Equipment / Monsters (equipment keys switch back).
  - `Q` / `E` switch the previous / next sidebar tab.
  - `A` / `D` switch the previous / next sub-tab of the open screen (weapon type, armor rank, equipment piece in the decoration screen, Overview sub-tab).
  - Tab moves between panels; each panel keeps its own cursor (roving tabindex). `F` focuses search; `↓` in the monster search moves to the first match (`↑` on the top row goes back to the search), the weapon search hands `↓` to the tree.
- Skill infobox: hovering any skill name (sidebar, equipment cards, picker chips, overview, comparison) shows the skill's description and every level (hovered level highlighted, secret levels marked with the secret skill and set bonuses that unlock them). Cursor is `help` over skills.
- Sharpness bars are drawn with CSS, not images.

## Icons

Code refers to icons only by ID through `src/icons.ts`; an ID without a file falls back to `ui/placeholder`, then to a CSS initials badge.

**SVG set:** [MHW_Icons_SVG](https://github.com/OthelloRhin/MHW_Icons_SVG) (MIT, commit `242f7e8`), imported once as one SVGO-optimized Vue component per icon in `src/assets/icons/<id>.vue` (committed; the one-off import script was removed, the set won't change). They are lazy-loaded through `import.meta.glob`, bundled into one `icons` chunk and rendered inline (no asset URLs). Covered:

```
weapon/<weapon-type>/<rarity 1-12>     armor/<head|chest|arms|waist|legs>/<rarity 1-12>     charm/<rarity 1-12>
deco/<skill icon color, kebab-case>/size-<1-4>    (colored by the jewel's first skill, like in-game)
```

Deco colors were matched by eye (data color -> source `Color_NN`): white 00, red 01, green 02, blue 03, gold 04, violet 05, cyan 06, beige 07, yellow 09, gray 10, dark-beige 11, dark-green 13, dark-red 14, dark-blue 15, light-beige 24, orange 25, lime 26.

**Fextralife icons** (webp, 48px, written by `pnpm renders:import`, see "Item renders"):

```
element/<fire|water|thunder|ice|dragon>   status/<poison|paralysis|sleep|blast>
stat/<attack|affinity|defense|elderseal>  slot/size-1..4
monster/<monster slug>                     (list icons from the wiki's "Large Monsters" page)
```

**Hand-written:** `ui/save`, `ui/trash` (`.vue`, stroke = currentColor).

**Not covered** (still initials): `slot/empty`, `rarity/1..12`, `skill/default` (optional `skill/<skill-id>`), `ui/placeholder`. Add by hand as `src/assets/icons/<id>.webp`. Do not create, draw or download other icons unless the owner asks.

## Item renders

`pnpm renders:import` (`scripts/renders/`) pulls the infobox picture of every weapon, armor piece and large monster from the Fextralife MHW wiki (MediaWiki API, cached in `.cache/fextralife/`, rate-limited: the wiki resets connections on bursts) and writes 160px webp files to `public/renders/` plus the id -> file map `src/data/renders.json`. Names that don't match a wiki title get spelling variants (α -> Alpha, `(MR)`, `+`), then the base item's render (same in-game model; `pnpm renders:import --offline` re-applies only this fallback to `renders.json`, no network). Armor uses the male render. Renders show in the Selected Equipment tab, each below its own card (side by side while hovering); items without one show none. Monster renders (`renders.json` key `monster`, by monster id) show in the field guide; `--monsters` refreshes only monster renders + icons. Unmatched names: `.cache/fextralife/missing.txt`. Images are Capcom's, via the wiki (fan-made, non-commercial).

## Testing

- **Vitest** (`engine/` and stores): skill totals and caps, set bonuses, secret skills, EFR/EFE against known values, tree layout, build URL encode/decode round trip, data validation (incl. monsters), hitzone damage against hand-computed values.
- **Playwright** (`tests/e2e/`): main user flows:
  - equip a weapon from the tree and see the stats update
  - equip armor and see skill totals update
  - slot a decoration (size rules enforced)
  - hover diff preview opens the comparison window in the Selected Equipment tab with correct up/down values
  - save a build, reload, load it again
  - presets tab: load a preset, compare it, keyboard, remembered tab
  - open a shared build URL and get the same build; per-row share links
  - Overview sub-tabs (A / D, C / M, Esc), compare "+" picker (presets, full at 3, Esc)
  - complete a full build using keyboard only
  - materials: card materials, checklist persisted per build, auto build name
  - monsters page: field guide, info, loot ranks, damage output toggles, deep link, keyboard only
  - bowgun ammo: sidebar ammo order + Rapid Fire arrows, best ammo by default (not repeated), picking another ammo
  - responsive: phone drawers + tap-to-preview, no page overflow at 340px, tablet sidebar, lg columns

Engine changes require unit tests. UI flow changes require updating the Playwright specs.

## Commands

Package manager: pnpm. Keep this section in sync.

- `dev`: start the Vite dev server
- `build`: production build
- `test`: Vitest
- `test:e2e`: Playwright (builds, then runs against `vite preview` on port 4199)
- `data:import`: regenerate `src/data/` from the raw source
- `renders:import`: download item + monster renders and element/status/stat/slot/monster icons from the Fextralife wiki (`--offline`: base-item fallback only; `--monsters`: monster renders + icons only)

CI (`.github/workflows/ci.yml`): PRs to `main` (no plain branch pushes) run `build` (vue-tsc + vite) and `test`, then `test:e2e`; Playwright traces are uploaded on failure.
CD (`.github/workflows/cd.yml`): a push to `main` runs CI (as a reusable workflow) and a site build in parallel, then deploys `dist/` to GitHub Pages (`https://noahbachmann.github.io/mh-builder/`) only if both pass. Repo Settings → Pages → Source must be "GitHub Actions".

## Open decisions

- **Element cap**: no trusted reference for the Iceborne rule was found, so `elementCap()` in `engine/constants.ts` returns null (uncapped) and is marked UNVERIFIED. The UI says so.
- **Order of operations**: raw = base true raw x multipliers + flat bonuses (community formula, consistent with Fextralife's NEB text). No full formula source found; confirm against a known in-game value.
- **Lance / bow**: Lance uses the sever hitzone (forum claim "better of sever / blunt" unverified); bow arrow motion values, charge levels, coatings and critical distance are not modelled. The Damage Output tab says so per weapon type.
- **Ammo hits per shot (GUESS, user decision)**: Pierce 1 / 2 / 3 = 3 / 4 / 5 hits, elemental and dragon ammo 3, Wyvern ammo primary + 1 secondary. The real count depends on monster size (pierce and Iceborne elemental ammo pass through the monster, hitting every ~0.05-0.2 s). One table in `engine/ammo.ts`.
- **Wound (tenderize)**: raw hitzone -> floor(0.75 x HZV + 25), elemental unchanged; derived from the wiki's tenderized Nergigante values (all match), not from an official formula. Which parts can be wounded isn't in the data: every part can be toggled. Weakness Exploit's wound bonus applies only to wounded parts that are weak spots (>= 45 after wounding): the skill text calls it "extra" and Fextralife says the skill only works on weak spots.
- Weapon tree bands are unlabeled (alternating shading; `TreeBand.label` holds the root weapon name) because the source has no tree names ("Ore Tree", ...).
