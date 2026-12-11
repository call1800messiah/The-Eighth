# Enemy library (#82)

## Why

Combat prep is slow: enemy stats are spread over rulebooks (some only scanned),
and each fight's stat sheet ends up as a table in a scene text. The combat
tracker only knows LE and INI for generic enemies. A GM-only enemy library with
per-game-system stat blocks fixes that, and lets Claude draft enemies too.

The issue text is the spec; this note records the decisions made on top of it.

## Goals / non-goals

- Goals: everything in the issue's acceptance criteria.
- Non-goals (from the issue): mechanics like shared HP pools, a cross-campaign
  bestiary, PDF import.
- Anti-goal: players learning enemy stats. RLS is the only guard, so every
  path (table, mentions, backlinks, realtime) is GM + assistant only.

## Decisions

| Question | Decision | Why |
|---|---|---|
| Where the schema lives | `rules_config.enemy_schema` (DB), as the issue says | One source for app and MCP server; moves to `game_systems` in the multi-campaign plan. **New:** the app has so far read all config from `assets/{tenant}/rules.json`; enemy schema is the first config it loads from the table. |
| Who edits the schema | Migrations only (no UI) | Rarely changes; `rules_config` has no write policies today. |
| Copying to `person_attributes` | Only `number` fields whose key is an `allowedAttributes` short code | `person_attributes` is integer `current`/`max`. In the-eighth, `ini` is INI-Basiswert (a number) and `gs` is a number, but the enemy stat block has INI as dice (`16+1W6`) and GS as text (`4/5/20`). Those go to `combat_stats`. |
| Shared code | New framework-free lib `libs/stat-blocks/` (`@the-eighth/stat-blocks`), copied into the MCP server by its sync script like `libs/fantasy-calendar/` | Same constraints as the calendar lib: relative `.js` imports, compiles under NodeNext + strict. |
| Variant depth | One level, enforced by a trigger | Issue. |
| Deleting a base with variants | FK `ON DELETE RESTRICT`; the app offers "delete variants too" or "flatten" first | The database never silently drops variants. |
| Mentions | `entity_type` gains `enemy`; `enemies.stats` is scanned as a whole (its Markdown fields are schema-defined, so no fixed paths) | Players get the stored label: the enemy row is hidden from them. |
| Drafts | `publish_draft` / `discard_draft` / `is_own_draft` learn `enemy` | Reuses the review queue. |

## Data model (migration 019)

- `rules_config.enemy_schema JSONB` (null = system has no schema yet), set for
  `the-eighth` to the DSA 4 sketch from the issue.
- `enemies`: `id`, `name`, `image`, `category`, `parent_id → enemies
  ON DELETE RESTRICT`, `stats JSONB NOT NULL DEFAULT '{}'`, `status
  entity_status`, `owner_id → users`, `created_at`, `modified_at`.
- `people.combat_stats JSONB` (null when unused).
- RLS on `enemies`: read = GM or assistant; write = GM, or the assistant on its
  own drafts (same shape as people/places/quests in 013).
- Realtime publication + `REPLICA IDENTITY FULL`; table/column comments for
  `assistant_schema()`.

## Stat block library

- Types: `EnemySchema`, `FieldDef` (`number`, `dice`, `text`, `enum`, `tags`,
  `rule_refs`, `markdown`, `group` with `repeat`).
- `parseDice()`: `W` or `d`, e.g. `16+1W6`, `2W6+6`, `1d20-2`.
- `validateStats(schema, stats, { partial })` → field-level errors
  (`attacks[1].tp: not a dice expression`). Lenient: missing optional fields
  are fine, and unknown keys are kept and reported as "other", not as errors.
  `partial` is for variant overrides (nothing is required, `null` allowed,
  group items need only `id`).
- `mergeStats(base, overrides)`: scalars replace, `null` removes, repeatable
  groups merge by `id` (`_remove: true` drops one), tags and rule refs
  replace as a whole.
- `diffStats(base, resolved)` for "differs from base" in the UI.

## Delivery (one branch, several PRs)

1. **DB + library:** migration 019, RLS tests, `libs/stat-blocks` with specs,
   MCP sync.
2. **App:** enemy list, detail, schema-generated form, variants, delete/flatten,
   no-schema message for tde5.
3. **NPC from enemy + mentions + review queue.**
4. **MCP:** schema, search/get, create enemy/variant/NPC, update_draft.

## For the multi-campaign plan

The issue asks to note these in `claude/the-eighth-multi-campaign-plan.md`,
which is not in this repository; they are kept here until it is:

- **PR 1 (`game_systems`):** move `rules_config.enemy_schema` (and the health
  thresholds) to `game_systems`. Move the tenant-specific seed from migration
  024 to the game-system seed, and scope the browser's enemy watch to both
  the GM and the selected campaign. The MCP server's `EnemyRepository.gameSystem()`
  currently reads `rules_config` for the tenant selected when the image is built.
- **PR 2 (campaigns):** `enemies` gets `campaign_id`, with the generated
  policies and leak test. Enemies stay per campaign (no shared bestiary in v1).
  Keep the base and variant locks and stat snapshot checks in `delete_enemy()`
  when scoping that operation to the selected campaign.
  Update migration 026's enemy-image policies for campaign-scoped storage.
  Today they match the bucket to a configured tenant and the path to an enemy
  in the deployment's single campaign.
- **PR 5 (MCP):** the enemy tools respect the campaign scope.

## Left to the builder

The exact visual layout of the compact stat block; naming of components.
