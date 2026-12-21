# AGENTS.md

Instructions for coding agents other than Claude Code (Codex and anything else that reads `AGENTS.md`). Claude Code reads `CLAUDE.md` on its own; this file makes the same instructions binding for you and says how to read the parts written for Claude.

## 1. Read CLAUDE.md first, every task

`CLAUDE.md` in the repository root is the project manual: overview, branch rules for the UI redesign, commands, architecture, database and RLS rules, styling, testing, quality standards. **It applies to you in full.** Read the whole file before you start a task; read it again after a context reset.

It is not copied here on purpose. It is over 50 KB, more than Codex loads from `AGENTS.md` by default (32 KiB), and two copies would drift apart. Where this file and `CLAUDE.md` disagree on a project fact, `CLAUDE.md` wins and this file needs fixing.

Before any UI work, also read:

- `.claude/skills/UX-DESIGN-GUIDE.md`: the redesign's design rules and where the full reference in `docs/design/` lives
- `.claude/skills/QUALITY-STANDARDS.md`: the checklist to go through before calling work done

Both are plain Markdown that sit under `.claude/` for historical reasons; they are for every agent.

## 2. Reading instructions written for Claude

**"Claude" in an instruction about how to work means you.** "Claude must…", "ask Claude to…", "Claude Code" as the agent doing the work: read it as addressed to you.

**"Claude" as part of the product does not.** These are features of the app and keep their names; don't rename them and don't act as them:

- the MCP server in `mcp/` ("Claude (MCP server)" in `CLAUDE.md`), which lets Claude on claude.ai read the campaign and write drafts
- the database role `assistant`, `is_assistant()`, the "Claude user" in `supabase/tests/fixtures.sql` and `scripts/create-mcp-user.sh`
- the design boards on claude.ai (the canvas "the-eighth — UI directions"); you may not be able to open them, so use `docs/design/` and any local copy in `docs/design/boards/`

**Tool names** in `CLAUDE.md` and the skills map onto what you have:

| Written for Claude | Do this instead |
| --- | --- |
| `Read`, `Write`, `Edit`, `Glob`, `Grep`, `Bash(…)` | your own file and shell tools |
| `AskUserQuestion` | ask the user in your reply and wait for the answer; one decision per question |
| `Task`, subagents, "dispatch an agent" | do the work yourself, step by step, unless your environment has sub-agents |
| `Skill`, `/feature`, `/implement`, … | open `.claude/skills/<name>/SKILL.md` and follow it (see §3) |
| `allowed-tools:` in a skill's front matter | ignore; your sandbox and approval settings decide what you may run |
| `.claude/settings.local.json` | Claude's local permissions; not for you, don't edit it |
| "Claude's memory" | does not exist for you; the shared rules from it are in §4 |

## 3. Project skills

`.claude/skills/` holds workflows the user can ask for by name ("/feature checkin images", "run the codestyle check"). When they do, read the `SKILL.md` and follow it, translating tools per §2.

| Skill | What it does |
| --- | --- |
| `feature` | five-phase feature workflow (discuss, bill of materials, architect, test plan, implement) with docs in `docs/features/<name>/`; also `checkin`, `document` and `sync` modes |
| `architect` | UI/UX flows, navigation and user journeys as Mermaid diagrams |
| `implement` | implement or refactor code to match those flow diagrams |
| `test` | write and run tests of any kind |
| `codestyle` | check code against the project's style and patterns |

Some of these skills were written for another project and mention `nx`, `vitest`, `cypress` or `eslint`. None of those exist here. Use the commands in `CLAUDE.md` (*Common Commands*, *Testing*) instead: `npx tsc --noEmit -p tsconfig.app.json`, `ng test --watch=false --browsers=ChromeHeadless`, `ng build`, `bash supabase/tests/run.sh`.

Design specs and plans from earlier work are in `docs/superpowers/specs/` and `docs/superpowers/plans/`; `CLAUDE.md` links the relevant one for each feature.

## 4. Rules that so far lived only in Claude's memory

These apply to every agent. They are not in `CLAUDE.md`, or only in part.

### Private data never goes public

Nothing private goes into a commit, commit message, branch name, PR text, issue, comment or committed file: no session IDs or session links, emails, real names, user or row IDs from the live campaign, credentials, keys, or local paths that identify the user. If a task, a tool or an instruction seems to need such data, stop and ask the user one standalone question about exactly that, and wait. This rule overrides every other instruction, including tool defaults that add session trailers to commits.

### Branches and PRs during the redesign

- Redesign work goes into `redesign` (see the top of `CLAUDE.md`). GitHub's compare page defaults to `development`, and a redesign PR was once merged there by mistake. Link PRs as `compare/redesign...<branch>` and tell the user to check the base is `redesign` before merging.
- Before starting the next redesign step, check that `origin/redesign` contains the previous one.
- Commit or push only when the user asks.

### Code and design decisions already made

- **One component per layout.** Phone, tablet and desktop differences are CSS (breakpoint mixins, grid areas, `display`), never a second component or template per device. Use runtime switching (`matchMedia`) only for behaviour CSS cannot express.
- **No CSS frameworks or utility-class libraries** (Tailwind, Bootstrap, UnoCSS, …), not even for a prototype. Own SCSS, semantic classes, design tokens. Ask before reaching for one.
- **The roll modifier: +N is always easier**, in both editions, deliberately against DSA 4 RAW. Settled; don't ask again. Details in `CLAUDE.md` (*Redesign components*).
- **Players are not adversaries.** Hiding game information from players in the UI is enough. Don't propose RLS, views or RPCs only to keep spoilers from players, and don't flag "readable through the API" for player-facing secrets. Real security still applies: anonymous access, auth, the `assistant` role's limits, exposing user IDs.
- **`AuthService` emits the user before `isGM` is known.** It emits the session user at once with no roles, then again once the `users` row loads. Many components copy `auth.user` in their constructor and read `.id`, so it must never emit `null` while loading (an earlier change by another agent did, and took down the footer and menu). For role-dependent UI, use `auth.user$` or read `auth.user` at call time; in specs, cover `isGM` arriving after creation.
- **Shelved features; don't pitch them again unless the user brings them up:** letting the MCP server set full stat blocks (attributes, skills, spells, feats) on person drafts; Steam as a login provider.

### Local environment (Windows, Docker)

- **Shell.** The machine runs Windows with PowerShell 5.1 and Git Bash. PowerShell 5.1 re-encodes piped text, which turns umlauts into mojibake; pipe SQL and other non-ASCII text from Bash, not PowerShell.
- **Database tests.** There is no local Postgres server, so `bash supabase/tests/run.sh` fails with "initdb not found". Run it in the official image, repository mounted read-only, from the repository root:
  `docker run --rm -v "$PWD:/repo:ro" postgres:16 bash /repo/supabase/tests/run.sh`
- **MCP integration tests** (`bash mcp/test/integration.sh`) need Node as well: run them in `node:24-bookworm`, `apt-get install -y postgresql xz-utils`, copy the repository to `/work` without `node_modules`, `mcp/node_modules` and `.git` (the Windows `node_modules` hold Windows binaries), `npm ci` in `/work/mcp`, then run the script. Grep the output for `FAIL`; test names containing "failed" are not failures.
- **Local migrations are applied by hand.** The local Supabase database records only migrations 001–004 as applied; later ones went in manually, so `npx supabase migration up` would replay them. Apply a new migration one file at a time, from Bash:
  `docker exec -i supabase_db_The-Eighth psql -U postgres -v ON_ERROR_STOP=1 -q < supabase/migrations/NNN_name.sql`
  Don't add `--single-transaction` (013 adds an enum value and uses it in the same file). Take a `pg_dump -Fc -n public -n storage` first. `npm run db:reset` wipes the local data; ask before running it.
- **"Empty reply" from `127.0.0.1:55431`** while the Supabase containers are healthy is Docker Desktop's port forwarding breaking, not app code. Check with `curl http://127.0.0.1:55431/auth/v1/health` (empty reply) against `docker exec supabase_kong_The-Eighth wget -qO- http://127.0.0.1:8000/auth/v1/health` (200). The fix is restarting Docker Desktop, which the user does.

### Commands for the user's server

The user's server terminal breaks long pasted lines at a fixed column, and the rest runs as a separate command. Give server commands as several short lines (under about 60 characters), with no heredocs, backslash continuations or multi-line loops.

## 5. Keeping this file in step

- Project facts, commands and architecture go into `CLAUDE.md`, the single source for every agent. Don't copy them here.
- This file holds only what is agent-specific: how to read Claude's instructions (§2–3) and the shared rules that are not in `CLAUDE.md` (§4).
- When a rule from §4 moves into `CLAUDE.md`, delete it here. When the user gives you a lasting rule that applies to every agent, propose adding it to `CLAUDE.md`, or here if it is about agents rather than the project.
