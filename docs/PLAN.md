# ROV Overlay Tool v3: Plan and Decisions

This is the working design document for v3. It is written to stand alone: a fresh
session with no conversation history should be able to continue from here and
`CLAUDE.md`. The v2 design history is kept, read-only, in `docs/v2/`.

---

## 0. Where things stand

**Last updated 2026-12-29: fixes from the full audit of the same day merged into `main` (six branches: backups and data safety, live control, shell, overlays, release and install, the retired v2 pages deleted), UNRELEASED, not in the 4.0.0 release notes yet (see "Audit fixes (2026-12-29)" at the end). Before that the same day: 4.0.0-beta.3 and beta.4 released as pre-releases on `nuzka4`, beta.3 to beta.4 updated inside the app, and stable 4.0.0 stamped, not yet uploaded (see "Release Nuzka 4.0" at the end). Before that the same day: style looks: five new built-in looks (Studio Glass, Neon Arcade, Riso Zine, Lacquer & Gold, Tactical HUD) that also restyle every broadcast graphic through a style sheet per look (the draft bar, scoreboard, lower third, team list and break scenes since 2026-12-28; VS, result, standings, stats board, head to head, team picks, team card and previous picks since 2026-12-29), UNRELEASED (see "Style looks" at the end). Before that the same day: the Easy overlay editor: a graphic opened in Easy shows one panel on the right instead of the Pro tools, where a click picks one part (never drags) and the panel changes its text, colour (saying whether that changes every graphic, this graphic or this part), picture, size (S/M/L/XL) and Show; looks, colours from the team logo, drag-and-drop pictures, Undo and Start over, UNRELEASED (see "Easy overlay editor" at the end). Before that 2026-12-27: Nuzka 4's new shell: an icon rail (Home, Event, Teams, Overlay, Live, Stats; Help, Support, Settings), an On air panel, a Home of tiles, an app-wide Easy/Pro mode, the coral theme with contrast fixes, Oxanium and Kanit embedded, Hotkeys moved into Settings, UNRELEASED (see "Nuzka 4 shell" at the end). Before that the same day: one command releases either app (`scripts/release.ps1`: branch, channel, node, output folder and repo checks, a dry run, Latest kept in place), an update never asks while a draft or the overlay is on air, "What's new" once after an update, and notices that compare full SemVer with an optional `channel`, UNRELEASED (see "Release pipeline and update QoL" at the end). Before that the same day: Nuzka 4 is its own app on `main` (pack id Nuzka4, `Nuzka4.exe`, `%APPDATA%\Nuzka4`, port 3100, backend id `nuzka-4`, its own release repo, not yet created) with "Bring my events from Nuzka 3" (copy only, fill or merge, undo), UNRELEASED (see "Nuzka 4: its own app, and the Nuzka 3 import" at the end). Before that the same day: data safety, UNRELEASED and version not bumped: a raw copy of the database at every start, a copy before any migration, a database from a newer version refused, a start check reported in `/api/app-info`, "Go back to this point" (the backend is restarted onto a copy, today's files kept aside), the overlay design and layout pictures in backups, `state.json.bad`, and the Settings backup list as a timeline (see "Data safety" at the end). Before that 2026-12-26: 3.4.1 released (Latest, stable): user sounds in `%APPDATA%\RovOverlayTool3\sounds` with Nuzka's own as a per-name fallback, an every-start rescue from the old folder, an Open sounds folder button, the same three built-in sounds as before (the user's choice: they come from the game, like the hero portraits) and the Guide screen fix (see "Release 3.4.1" and "Fix planned: sounds lost on update" at the end). The 3.4.1 notice is live (`eb022b0`) and the `nuzka-3` branch is cut from `main` at `eb022b0` (local, not pushed). Before that 2026-12-07: theme import guide with pictures on the landing page (`site/theme.html`) and in the in-app guide, in-app part UNRELEASED (see "Theme import guide" at the end). Before that the same day: 3.4.0 (stable) released, everything from 3.4.0-beta.1 to beta.5 (see "3.4.0 released" at the end). Before that the same day: 3.4.0-beta.5 published as a pre-release after an audit (commit `826eb9f`); beta.4 was never uploaded and is superseded (see "3.4.0-beta.5" at the end). Before that the same day: 3.4.0-beta.4 built locally with image parts ("+ Add image") and groups in the layout editor (see "Image parts and groups" at the end). Before that: layout editor panel made easier to read (see "Layout editor panel" at the end); backups keep big skins and the theme library, Ending names a winner only when the series is won, UNRELEASED (see "Known gaps closed" at the end). Before that 2026-12-04: audit fixes to backups, drafts, notices and the key shop, app UNRELEASED, key shop deployed (see "Audit fixes" at the end). Before that 2026-11-26: draft bar theme file (export/import), bar animations, a front image layer and an on-air text-style fix, UNRELEASED (see "Draft bar theme file and bar animations" at the end). Before that 2026-10-01: break scenes, lower third, VS, scoreboard and animated backgrounds added, UNRELEASED (see "Scenes" below). Before that 2026-09-30: 3.2.2 released (see "3.2.2 released" below); 3.2.0 and 3.2.1 released the same day. The app is renamed **Nuzka** (§1). Supporter keys S1-S3 done (§10), ready to ship together once the user has seen the watermark in OBS and chosen prices. Before that, 2026-09-27: S1, S2. Before that, 2026-09-14. M1 `e826fb3`, M2 `6f736b3`, M3 `ab3bdf8`, M4 `c3ac12a`, M5 `3fcb2a9`, M6 `c615d39`, M7 `79c5f41`, M8 `7e13667`, 3.0.6 and 3.0.7 in the commits after those, the flow and UI work in `83e558c`, 3.0.8 in `182ea91`.**

| Area | State |
|---|---|
| Backend (`backend/`) | Copied from v2 at `6c69766` (v2.0.2 plus two overlay commits). Builds; **564 tests, all passing, nothing skipped** (2026-12-27). M6 added the v2 importer; M7 revived the "installer never ships uploaded images" guard; M8 added `tests/packaging.test.ts`, which keeps the bundle's page list honest in both directions. |
| Desktop app (`desktop/`) | WPF on .NET 10. Builds with no warnings. Starts or attaches to the backend, live title strip, icon rail and On air panel (Nuzka 4), OBS source list, toasts, Thai/English, back stack (Esc / mouse back), notice bell, first-run licence. |
| Native screens | **All of them**: Home, tournament detail, team registry, team profile, Control Panel, bracket, analytics, pick/ban history, Design, Hotkeys, Guide, Settings. No screen opens a web page any more, The ten HTML operator pages they replaced were stripped from the installer in M8 and deleted from the repo with their scripts, styles and shared libraries on 2026-12-29 (audit finding 16, about 8,600 lines); their routes answer 410 with a pointer to the app. The manual (`/guide`) and the sound check (`/sfx-test`) still ship: nothing replaced those, and the Guide screen has a button that opens the manual in a browser. |
| Verified how | Every native screen rendered with seeded data (--snapshot, §3) in both languages; anything in its own window cannot be (§8), which is how 3.0.0 shipped unable to open one at all. 3.0.5 has been **installed from its own Setup and watched opening a real window**, serving its overlays and answering 410 on the retired operator routes. The v2 import runs against a synthetic v2 install in the tests, with the v2 folder asserted byte-identical afterwards. The **game-over flow has been clicked through for real**: on 2026-09-14 with the GAME OVER buttons, and again on 2026-09-15 after they became **+1** on the score - `scripts/uia.ps1` pressed +1 twice and Put on air in a live window against a throwaway backend, checked there was no dialog, that the server recorded 1-0 then 2-0 with the series complete and no game 3, and that the panel read "PSG Esports win the series 2–0". The other clicking flows are still unverified (§8). |
| Updates / notifications | **Built** (§5). Velopack 1.2.0 against GitHub Releases, applied when the app closes and never on its own; a notice feed with a bell in the title bar. |

Next: whatever the people using it ask for. 3.0.5 through **3.0.9** are published. New
versions reach people on their own, but from 3.0.9 they are only *installed* when the
operator presses Update now (§5). **3.0.10** (2026-09-15): GAME OVER's two "won"
buttons and their confirmation are gone (user's request). The winner is counted
from the score: a **+1** beside each team's score ends the game for that side through the same
`POST /api/live-match/finish`, which now also returns `seriesWinner` and `score`, and the
SERIES OVER bar names the winner ("PSG Esports win the series 2–1"). Typing in the score box
still only corrects the number.

**3.0.11: teams swap sides every game** (user's request, 2026-09-15; clicked through for real),
on by default, switchable beside ROUND (`state.swapSidesEachRound`, carried over like `sfx`;
socket `setSwapSides`). Tournament games: `goLive` puts team B on blue for even game numbers
and flips the restored draft and the series score to match. **The frozen game copy is not
changed** - it still says team A = blue - so draft capture, score sync and the previous-rounds
board, which all go through `orientationOf`, credit the right team exactly as they already did
for a manual Switch Teams. Quick matches: `stepRound` swaps the two team objects on every step,
and `restoreRound` places a filed draft by team name. Tested in `tests/side-swap.test.ts`.

**Scenes: six new overlays and an animated background** (user's request 2026-10-01: "everything" from the
`stock-studio` overlay pack; **not released, version not bumped**, so it is the user's call when it ships).
New pages `/overlay-scene?scene=starting|brb|ending`, `/overlay-vs`, `/overlay-lower-third`,
`/overlay-scoreboard`, each its own OBS source (both lists, web and desktop). Their data is one new
state slice, `state.broadcast` (`domain/broadcast.ts`): `background` (style, palette, seed, quality),
`countdown` (`endsAt` in ms plus a label), `lowerThird` (visible, name, title, handle) and `text` (the
five scene headlines). It rides `CARRIED_OVER_KEYS`, so RESET MATCH and putting the next match on air leave
it alone. Socket commands: `updateBackground` (optional `scene` = starting|brb|ending|vs, `reset` clears that scene's own choice), `startCountdown` (seconds from now), `stopCountdown`,
`updateLowerThird`, `updateSceneText`; all merge a partial patch and re-sanitise the whole block. The
countdown is stored as an **end time**, not seconds left, so every open copy computes the same clock from
its own `Date.now()` and a page opened mid-countdown is right at once. Teams, scores and colours come from
the live match **by screen side** (blue left, red right, so they swap every game with the rest of Nuzka), colours
from `state.theme` (blue, red, accent, text). **The animated backgrounds are `public/js/lib/motion-core.js`,
copied unchanged from stock-studio** (six styles, twelve palettes, seamless loop, drawn on a canvas at
`quality` x 1920x1080); the `theme` palette is built from the app colours. `BACKGROUND_STYLES` and
`BACKGROUND_PALETTES` must equal its `STYLES` and `PALETTES` keys, which `tests/broadcast.test.ts` checks by
requiring the file. Oxanium and Rajdhani (OFL) are bundled and declared in `fonts.css`, listed under "Included with
Nuzka" in the style editor's font boxes; Thai still falls through to Kanit. The pages join every existing
system: layout editor scenes `scene`/`vs`/`lower-third`/`scoreboard` (`data-layout` parts, names in
`overlay-layout.js`), style-editor colours, `FONT_SCENES`. **Desktop:** a "Scenes and lower third" card on the
Control Panel (`BroadcastViewModel`, `Loc.Broadcast.cs`, `ControlState.Broadcast`). **Per-page colours (2026-10-02, 3.3.0-beta.5):** the four new pages (layout scenes `scene`, `vs`, `lower-third`, `scoreboard`; Starting soon / BRB / Ending share `scene`) no longer share the app theme's colours: `broadcast.colours[scene][blue|red|accent|text]` holds only the colours set on that page and the rest follow `state.theme`, so changing the app theme still moves a page nobody customised (`RovBroadcast.coloursFor` merges them; the same merged object feeds the `theme` background palette). Commands `updateBroadcastColour` (empty or invalid value clears) and `resetBroadcastColours`; unknown page or key is refused. In the style editor these pages have `own: true` and a per-row × and a reset button; **their Texture section is hidden** because `TEXTURE_SCENES` and the skin slots do not cover them (it used to show a section that did nothing). **Every other overlay still shares the app theme colours**: making all of them per-page was offered and not chosen. **Several lower thirds (2026-10-02, 3.3.0-beta.4):** `broadcast.lowerThirds` is a list of 1 to 4 cards (`LOWER_THIRD_MAX`), each `{visible, name, title, handle}`, replacing the single `lowerThird`; an older state file's single bar becomes card 1 (`sanitizeLowerThirds`). Commands: `updateLowerThird` (+ `index`, default 0), `addLowerThird`, `removeLowerThird` (the last card clears instead). `cardIndex` refuses `null`, `''`, `false` and non-integers instead of treating them as 0, or a stray command would edit card 1. The page builds one element per card in a column-reverse stack (card 1 at the bottom), each with its own hide timer; a hidden card is `display: none` after its fade so it takes no room. The layout editor sees the stack as `lower-third` and the cards as `card-1..4`. The Control Panel card shows one box per card with Show/Update, Hide and remove; typed text is never overwritten by a push. **Per-scene backgrounds (2026-10-02, 3.3.0-beta.3):** `broadcast.sceneBackgrounds[scene]` holds only the keys a scene sets itself; the page uses `{...background, ...override}` (`effectiveBackground` server side, `RovBroadcast.backgroundFor` in the page). Editing "all scenes" moves the shared one **and removes that key from every override**, same rule as fonts, or a scene that once had its own value would silently ignore it. The Control Panel card has an "Applies to" box. **BO and game** on the scoreboard, VS and scene tags are parsed from `[BO5]` at the end of `matchInfo.title` (the only place the best-of reaches overlay state), so a hand-typed quick match shows the game number only. Verified: 498 backend tests (was 492), `typecheck:web`,
all six pages loaded in the Browser pane against a throwaway backend and the card rendered by `--snapshot` in
both languages with a countdown running. **Not verified:** the look in OBS, and the buttons by clicking. **Left behind on
purpose:** stock-studio's offline 4K render tools (`render.js`, `batch.js`, Adobe Stock CSV) and its separate
`control.html` / `config.js` / localStorage layer, because Nuzka's Control Panel and state replace them.

**3.1.2: Settings lost two sections** (user's request, 2026-09-16): "Your
data" (the data and media folder paths with Open folder buttons) and "Bring your v2 data across"
(the v2 importer's only UI). Both were judged unnecessary. **The v2 importer's server side stays**
(`http://api-import.ts`, `domain/import-v2.ts`, `tests/import-v2.test.ts`) - only the screen is gone,
so restoring the box is a XAML + view-model change, not a rebuild. Anyone moving from v2 now saves a
backup there and restores it here, which both guides say instead of the old import steps; the guide
still lists the folder paths under "Where your files are". `Loc.M6.cs` is deleted and the
`Settings.Data*` / `Settings.OpenFolder` keys with it.

**3.1.1: team card graphic** (user's request, 2026-09-15).
`/overlay-team-card` shows one team for the break before a match: logo and name, five tiles
(series, games, on blue, on red, last five series), most picked heroes with win rates, heroes
banned against them, and each player's favourite heroes. Data is `GET /api/team-card`, which
wraps `teamStats.forTeam`, the same numbers as the team page's Statistics tab. **It follows a
side, not a team** (`?side=blue|red`, read from `state.team*.logo.src`, the registry id that
`goLive` and `loadTeamIntoSide` put there), because teams swap sides every game; the page reloads
when the id on its side changes in `stateUpdate`, never on every state push. `?team=<id>` pins a
team; `?tournament=<id>|all`, default the on-air match's tournament. A typed-in side or an unusable
`?team=` is a 404 and the page clears the old card rather than leaving it under the message. It
reuses `overlay-matchup.css` for panels, entrance and 1440p scaling, plus `overlay-team-card.css`.
Two OBS list rows (blue, red) in both lists. Tested in `tests/team-card.test.ts`.

**3.1.1 also: two overlay fixes** (user's request, 2026-09-15, found by
photographing every overlay against the 5 × 32 test data). **Head to head and Team picks & bans
coloured the teams by bracket side, not screen side:** following the match on air they took team A
as blue, so since sides swap every game (3.0.11) every even game, and any game after Switch Teams,
had the colours backwards against the main overlay. `liveTeamsOnScreen()` in `live-match.ts` returns
the on-air pair ordered by `isDisplaySwapped` (the same check draft capture uses) and both endpoints
use it; a test asserts the team card, `/api/matchup` and `/api/team-drafts` agree with
`state.teamBlue` in games 1 and 2. **Standings was unreadable for big tables:** `fitToStage` shrank
the whole board with `transform`, so width shrank too and a 32-team knockout became a narrow strip.
It now steps a `--st-font` variable down from 34px to the largest size that fits, and only then
shrinks; a lone group of more than 12 rows splits into two side-by-side tables with ranks
continuing; a format without groups is labelled "All teams", not "Group main". Checked in the
Browser pane: 32 teams at 20px in two tables, four groups of four at 31px, neither transformed.

**3.1.0: hotkeys on by default, with the score and the rounds** (user's request,
2026-09-15). Six new `GLOBAL_HOTKEY_ACTIONS`: `bluePlus` / `redPlus` (Ctrl+Alt+1 / 2), `blueMinus`
/ `redMinus` (Ctrl+Alt+Q / W), `prevRound` / `nextRound` (Ctrl+Alt+A / S): **a 2×3 block under the
left hand holding Ctrl+Alt**, blue left and red right like the screen. The first layout
(Ctrl+Alt+Shift+digits, Ctrl+Alt+PageUp / PageDown) was rejected by the user: too far apart to
press with one hand while the other stays on the mouse in OBS. The user then asked for **every**
system-wide key to follow it, so the draft keys moved too: `prevPhase` / `nextPhase` Ctrl+Alt+E / R,
`pauseResume` Ctrl+Alt+D, `toggleBanner` Ctrl+Alt+F, `undo` stays Ctrl+Alt+Z. The old H / Space /
arrows needed two hands, and Ctrl+Alt+Space was already held by another program on the user's
machine. **`globalHotkeys.layout` (now 2)** moves saved bindings still equal to the layout-1 defaults
to the new ones exactly once; keys someone chose stay, and the stamp stops a later deliberate
Ctrl+Alt+H from being moved again. Keep new defaults inside the block.
**Trap found by pressing the keys for real:** with the app in focus, a system-wide Ctrl+Alt key
also toggled the banner through the Control Panel's local "tap Alt" shortcut. `RegisterHotKey`
swallows the letter's key press but not the modifier releases, so the panel saw Alt go down and up
and counted a tap; Ctrl+Alt+F flipped the banner twice and looked dead. `ControlView` now arms a
tap only when no other modifier is held, and any ordinary key release cancels it.
The score and round keys call `finishGame`,
`undoGame` and `stepRound`, the same functions as the buttons, and **blue/red is the side on
screen when pressed**, like the buttons (so after a +1 and a side swap, the winner's -1 is the
other colour; the Hotkeys page and the guide say so). `POST /api/global-hotkeys/fire` now returns
`{ ok, changed, code?, error?, finish?, undo? }`, always 200 for a refusal. **The finish/undo
result has to reach the Control Panel**: its SERIES OVER bar and "Put on air" next match are built
from the +1 reply, so a series ended from OBS would otherwise be recorded with no bar. The
desktop host raises `AppServices.HotkeyFired`; `ControlViewModel` shows it through the same
`ShowFinished` as its button and sets `Handled`; anything unhandled (refusals, rounds) is toasted
by the host through `GameFlowText`, which both now share. `FinishGameResult` / `UndoGameResult`
gained `teamName`, read before the sides swap, because the host has no name in hand. Hotkeys
recording learned PageUp/PageDown, Home/End, Insert/Delete, F1–F24 and the numpad. System-wide
keys are now **on by default and called just "Hotkeys"** (user's request): first section of the
Hotkeys page, with the Control Panel's own keys below. Saved settings from before layout 2 are
switched on as they migrate (off was the default then, so an off from those versions says nothing);
once stamped, switching them off sticks. This reverses v2's "off until asked for" rule, and
`backend/CLAUDE.md` says so. Tested in `tests/global-hotkeys.test.ts`.

**3.0.13: full team statistics** (user's request, 2026-09-15; smoke-tested before packing). The team
page has Profile / Statistics tabs; Statistics shows series and games records with win rates,
the last five series, side records, heroes picked (games, pick rate, win rate), bans made,
bans against, record vs each opponent and each player's hero pool, all filterable to one
tournament (`GET /api/teams/:id/stats[?tournamentId=]`, `store/team-stats.ts`, same counting
rules as analytics: locked drafts only, sides from the frozen copy, win rates from decided
games). **Migration step 6** adds `games.sides_swapped` and a `game_players` table, written by
`captureDraft` with every draft, because neither the side a team actually played on screen nor
who sat in each row was recorded anywhere. **Both count only from 3.0.13 on**; earlier games
show as "side unknown" and have no player pool, never guessed. Backups carry both fields
(optional, so older backup files still restore; `BACKUP_VERSION` unchanged). Tested in
`tests/team-stats.test.ts` and `tests/backup.test.ts`. The snapshot switch `--then stats`
opens a team's Statistics tab.

**3.0.12 (2026-09-15; clicked through for real, including -1 disabled at 0):**

- **-1 beside each score** (`POST /api/live-match/undo`, `undoGame`): the exact undo of +1.
  Lowers the score through `pushOverlayScoreToMatch`, so the game's winner is cleared and a
  series that point had ended is reopened with its winner pulled back out of the next match,
  then `goLive`s that game back with its draft and sides. **Refuses unless it is the most
  recent game** (`not-last`), because undoing an older game renumbers the games and the next
  draft would overwrite a game that was played; refuses at 0 (`no-points`), and the button
  is disabled at 0 from the server's score, not the text box.
- **Fixed: a correction left stale game winners in later matches.** Reproduced first: correct a
  semifinal after the final was played, and the bracket reset the final to 0-0 while its game
  kept `winner = blue`, so hero win rates, the team view, Head to head and Pick / ban history
  all still credited the team that had been removed. `wipeResult` in `store/matches.ts` now
  clears the winners of the games of every match it resets (drafts kept, so pick/ban rates
  still count what was played), and `recordSeriesResult` announces `games` whenever the series
  winner changes so Analytics refreshes.

**Notices for 3.1.1** (2026-09-16, both expire 2026-10-16) replaced the 3.1.0 pair with the
same split: `update-3-1-1` (3.0.9–3.1.0, press Update now) and `update-3-1-1-older`
(3.0.8 and older, goes in on close).

**Notices for 3.1.0** (2026-09-15, both expire 2026-10-15) replaced the 3.0.13 pair with the
same split: `update-3-1-0` (3.0.9–3.0.13, press Update now) and `update-3-1-0-older`
(3.0.8 and older, goes in on close).

**Notices for 3.0.13** (2026-09-15, both expire 2026-10-15) replaced the 3.0.12 pair with the
same split: `update-3-0-13` (3.0.9–3.0.12, press Update now) and `update-3-0-13-older`
(3.0.8 and older, goes in on close).

**Notices for 3.0.12** (2026-09-15, both expire 2026-10-15) replaced the 3.0.11 pair with the
same split: `update-3-0-12` (3.0.9–3.0.11, press Update now) and `update-3-0-12-older`
(3.0.8 and older, goes in on close).

**Notices for 3.0.11** (2026-09-15, both expire 2026-10-15) replaced the 3.0.8 one, and are
**split by version because the install step differs**: `update-3-0-11` (3.0.9–3.0.10) says to
press Update now, since those builds never install by themselves; `update-3-0-11-older`
(3.0.8 and older) says it goes in on close, which is still true of those builds. A future
update notice needs the same split for as long as anyone may still be on 3.0.8 or older. 3.0.8 carries the flow and UI work: one-press GAME OVER with SERIES
OVER and Put on air (`POST /api/live-match/finish`), a Control Panel whose team setup and sound
fold away, and a Home that shows what is on air and what is ready to play
(`GET /api/ready-matches`). It was smoke-tested for real before packing. Its notice
(`update-3-0-8`, for 3.0.7 and older, expires 2026-10-15) replaced the 3.0.6 one in
`notices.json` on 2026-09-14.

---

## 1. Confirmed decisions

Settled with the user on 2026-09-11. Do not re-litigate.

- **v3 is a new app in its own folder** (`rov_overlay_v3`). **`../rov_pickban_overlay`
  (v2) is never modified**: no builds, no `npm start`, no edits. Read from it only.
  Running `npm start` there rebuilds its `build/` and opens its database.
- **The app is called Nuzka** (user's choice, 2026-09-28): one casual, made-up word that
  searches showed was barely used (only a GitHub username), and no "ROV" in the name, which
  is Garena's trademark; "for Arena of Valor (RoV)" goes in descriptions instead. Only what
  people *see* was renamed: window title, title bar, installer title (`--packTitle`),
  watermark, licence, messages, guide, README. **The IDs stay**: packId `RovOverlayTool3`,
  `RovOverlayTool.exe`, `%APPDATA%\RovOverlayTool3`, the `rov_overlay_v3` repo and its
  update feed, `APP_ID` `rov-overlay-v3`, so installed copies keep updating and keep their
  data. **"ROV Overlay Tool" stays wherever it names v2**, which really has that name: the
  v2 importer, "most likely ROV Overlay Tool v2" on a busy port, the guide's moving-from-v2
  section. The HTML operator pages were deleted on 2026-12-29 (audit finding 16).
- **The overlays stay HTML/CSS/JS**, served to OBS as browser sources, unchanged from v2.
- **The operator UI is native C#** (WPF). The user picked native over a React shell
  inside Electron.
- **The look: warm charcoal with a coral accent, Easy by default and Pro for operators**
  (changed for Nuzka 4, 2026-12-27; it replaces "dense, like OBS"). Easy is roomy enough for
  a first-time or young user: big tiles, big text, one picture per tile. Pro is the compact
  layout for people running a whole event. One app-wide switch, at the foot of the rail and
  in Settings. Colour rules: **coral = happening now** (it replaces gold), blue/red = game
  sides, green only on the connection light and in charts.
- **Same functionality as v2, better UI.** Nothing is dropped; every v2 page either
  gets a native screen or stays reachable as its HTML page until it does.
- **Future: real-time patches and notifications to users** (§5). Built in later
  milestones, but designed now so nothing blocks them.
- **The tournament page keeps its OBS source list** (decided 2026-09-14). v2 removed it
  from `/tournament/:id` on 2026-09-08 at the user's request, and `backend/CLAUDE.md` still
  says so; asked again for v3, the user chose to keep the per-tournament links (Standings,
  Team list, Stats board for that tournament). Do not remove it on the rulebook's word.
- **All data stays local**, as in v2. The update and notice checks only *read* public
  files; there are no accounts and no telemetry.

## 2. Architecture

```
┌──────────────────────────────┐        HTTP + Socket.IO        ┌──────────────────────────┐
│ desktop/  Nuzka4.exe         │ ─────────────────────────────▶ │ backend/  node server.js │
│ WPF, .NET 10                 │   127.0.0.1:3100               │ Express, Socket.IO       │
│ operator screens             │ ◀── stateUpdate, dataChanged ── │ node:sqlite, state.json  │
└──────────────┬───────────────┘                                └────────────┬─────────────┘
               │ starts, owns, stops (stdin pipe + job object)               │ serves
               └─────────────────────────────────────────────────────────────┤
                                                        OBS browser sources ◀┘  /overlay, /result, ...
```

**Why the Node backend stays.** The overlays speak Socket.IO, and they must not change,
so the server has to speak it too; SignalR cannot. The backend also carries all the
tournament logic, the one `sanitizeState` both sides trust, and 349 tests. Rewriting it
in C# would be months of work for no user-visible gain. The desktop app is purely a
client of the same API the HTML pages use.

**Process model** (`desktop/.../Services/BackendHost.cs`):

1. Probe `GET /api/app-info`. If a backend with this app's id (`nuzka-4`) **and** its data folder answers, attach to it (this is how
   `npm run dev` works during development). Settings shows "attached".
2. If anything else holds the port (almost always v2), **refuse** with a clear message.
   `/api/app-info` exists only in v3, which is what makes the check trustworthy.
3. Otherwise start `node server.js` with `ROV_USER_DATA_DIR`, `ROV_USER_MEDIA_DIR`,
   `PORT`, `HOST=127.0.0.1` and `ROV_EXIT_WITH_PARENT=1`, and wait for `/api/app-info`.
4. **Stopping:** close the child's stdin. `backend/server/lifecycle.ts` flushes the
   debounced `state.json` write, closes SQLite and exits (tested in
   `tests/lifecycle.test.ts`). Kill only if it has not gone after 3 s.
5. **Crash safety:** the child is in a Windows job object with `KILL_ON_JOB_CLOSE`, so
   it can never outlive the app and squat on its port.

**Where node comes from:** `backend/runtime/node.exe` if present (the packaged app),
otherwise `node` on PATH (development). Node must be 22.5+ for `node:sqlite`.

**Data:** `%APPDATA%\Nuzka4\` holds `data\` (tournament.db, state.json),
`media\` (logos, skins), `sounds\` and `settings.json` (language, port). It is separate from
Nuzka 3's `%APPDATA%\RovOverlayTool3\` (read only by the import the operator asks for), from
v2's `%APPDATA%\ROV Overlay Tool\`, and from the install folder, which the updater replaces wholesale.

**Port:** 3100 by default, so Nuzka 4 and Nuzka 3 (3000) can run at once. OBS sources need the new
addresses; the import lists them with Copy buttons.

## 3. Desktop app conventions

- **MVVM without a toolkit.** `Core/ObservableObject`, `RelayCommand`,
  `AsyncRelayCommand` (no double-fire; failures become an error toast). Kept dependency
  free so the project builds offline from the .NET SDK alone.
- **Adding a native screen:** a view model in `ViewModels/`, a `UserControl` in
  `Views/`, one `DataTemplate` line in `App.xaml`, then a `NavItem` in `ShellViewModel`
  (`NavItems` for the rail's top group, `BottomItems` for Help, Support, Settings) with an
  icon geometry from `Theme/Shell.xaml`.
- **Page view models are created once and kept** (`NavItem.Page`), so switching screens
  keeps unsaved input.
- **Live data:** `AppServices` raises `StateUpdated` (the overlay state),
  `DataChanged` (topics `teams`, `tournaments`, `roster`, `matches`, `games`, `live`)
  and `ConnectionChanged`, all on the UI thread. Screens re-read on the topics they show,
  exactly as the v2 pages did.
- **Text:** `Services/Loc.cs`. XAML `{svc:T Key}`, code `Loc.T` / `Loc.F`. Thai is the
  default. Reuse v2's Thai wording (`backend/public/js/lib/i18n.js`) when the same text
  existed there.
- **Theme:** `Theme/Theme.xaml` is the only place colours are defined (coral `AccentBrush`;
  the old `Gold*` keys are aliases of it so the re-hosted screens follow). Green appears
  only on the connection light and in charts (`Chart*Brush`).
- **Easy and Pro:** `Theme/Easy.xaml` and `Theme/Pro.xaml` hold the same keys (sizes, type
  scale, radii, rail and panel widths); `Services/UiMode.Apply` swaps one for the other.
  New-shell XAML reads them with `DynamicResource`, never `StaticResource`, or the switch
  will not reach it. Old screens are not converted yet: they look the same in both modes.
  The mode is `AppSettings.Mode`; unset, it is Pro for people who brought their events
  from Nuzka 3 and Easy for everyone else.
- **Fonts:** Oxanium (headings, figures) and Kanit (body, Thai) are embedded as resources
  (`Fonts/`, both SIL OFL 1.1, licence files shipped beside the exe). `HeadingFont` and
  `BodyFont` in `Theme.xaml`.
- **Motion is short, and there is very little of it.** Hover fades in over 90ms and out
  over 140ms; a screen fades up over 140ms as it arrives; a toast slides in from the edge
  it lives on; dialogs fade and scale from 0.97. Nuzka 4 adds hover lifts and fades on
  the Overlay studio cards and the setup checklist. That is the whole budget. This is a panel
  someone stares at for an entire event, and anything that moves while they are reading it
  is a defect. The single repeating animation is the draft clock pulsing under ten
  seconds, and that one exists to be caught by peripheral vision rather than to look nice.
  Animate `Opacity` or a transform, never the shared brushes: they are frozen resources
  and animating them throws.
- **Icons:** the rail and new shell use line-icon geometries in `Theme/Shell.xaml`
  (24-unit grid, drawn with `IconPath`). Old screens keep Segoe Fluent Icons with Segoe
  MDL2 Assets as fallback: write glyphs as `\uE80F` in C# and `&#xE80F;` in XAML, never
  as raw characters (§9).
- **Checking a screen without a person:** `Nuzka4.exe --port 3918 --page Home --lang en
  --mode easy --snapshot out.png` renders the window to a PNG and exits, against a
  throwaway backend only (CLAUDE.md). `--mode easy|pro` picks the mode for that run
  without saving it; `--page` takes the rail names (Home, Event, Teams, Overlay, Live,
  Stats, Help, Support, Settings) and the old ones (Control, Analytics, Guide, Hotkeys). The snapshot run uses its
  own single-instance name, so it works beside an open app.

## 4. Screen migration

| v2 page | v3 now | Target |
|---|---|---|
| `/` Home: tournament list, create | **Native** | done (M1) |
| `/` Home: backup and restore | **Native**, in Settings | done (M2) |
| `/tournament/:id` | **Native** (details, roster with inline team editor, add/create team, match summary, standings and playoff draw, per-tournament OBS URLs) | done (M2) |
| `/teams` | **Native** (search, create with players and logo, multi-select bulk delete, W-L and tournament counts) | done (M2) |
| `/teams/:id` | **Native** (roster and logo editor, tournaments, match history) | done (M2) |
| `/control` Control Panel | **Native** (match info, on-air switches, draft timer with the 16-phase sequence and round stepper, both sides with rosters, lanes, picks, bans, logos, registry load, sound levels, undo/switch/reset, keyboard shortcuts) | done (M3) |
| `/tournament/:id/bracket` | **Native** (bracket drawn on a canvas with connectors, draw/redraw/clear, random draw, score boxes, put a match on air) | done (M4) |
| `/analytics` | **Native** (presence/pick/ban/win/ban-priority table, tournament and team scope, hero search, the draft in progress shown apart) | done (M4) |
| `/tournament/:id/drafts` | **Native** (every recorded draft as portraits, team and hero filters) | done (M4) |
| `/design` | **Native** (theme colours and sizes, six background-image slots with upload/clear and previews, the two skin switches) | done (M5) |
| `/hotkeys` | **Native**, including system-wide hotkeys through Win32 `RegisterHotKey`; a tab of Settings since the Nuzka 4 shell | done (M5) |
| `/guide` | **Native**, rendered from `backend/docs/USER_GUIDE.md` in the app language, with a search box | done (M5) |
| OBS URL list | **Native** (title bar) | done (M1) |
| Settings | **Native** | done (M1) |

**Electron-only v2 features that need a v3 answer:**

- Global hotkeys: **done in M5** through Win32 `RegisterHotKey` in `Services/GlobalHotkeyHost.cs`.
- The first-run licence agreement dialog: M7, with the installer.
- The app menu that opened overlay windows so sound effects play: see §8.

## 5. Updates and notifications (built in M7)

**Updates: Velopack 1.2.0**, the only third-party package in the app.

- `scripts/pack.ps1` stages a self-contained `dotnet publish`, the backend with a clean
  production `npm ci`, and `node.exe` into `backend/runtime/`, then runs `vpk pack`.
  Staged bundle 255 MB; installer 124 MB, plus a portable zip and a full `.nupkg`.
- It strips `public/images/team-logos` and `skins` from the stage first. Those are
  whatever the person building happened to upload, and v2 once shipped them to everyone.
- Feed: **GitHub Releases on `LazyAF-zZzZ/rov_overlay_v3`**, public because a private
  feed would need every user to hold a token. `pack.ps1 -Publish` uploads; without that
  switch nothing reaches anyone.
- Checked on start and every six hours, downloaded in the background. The operator is
  told it is ready and **nothing is installed until they press "Update now"** (the popup,
  or the version number in the title bar). Until 3.0.8 it also went in by itself when the
  app closed; **the user asked for that to be removed on 2026-09-15**. Two switches carry
  it: `ApplyOnExit` is gone, and `VelopackApp.Build().SetAutoApplyOnStartup(false)` in
  `Program.cs`, because Velopack otherwise applies a downloaded update on the next start by
  default - removing only the on-close install would have moved it to startup.
  Copies at 3.0.8 or older still install on close, including when the release that removes
  it reaches them.
- Channels `stable` and `beta`, chosen in Settings and read fresh on every check.
- Only an installed copy can update. A portable copy, or a build from the repo, says so
  in Settings instead of pretending to check.

**Notifications: a notice feed**, with no server of ours.

- `notices.json` in the repository root, read over HTTPS on start and every six hours:
  `{ id, level: info|warning|critical, title: {th, en}, body: {th, en}, url?,
  minVersion?, maxVersion?, expires? }`.
- A bell with a count in the title bar, a panel to read them, and a toast for new ones.
  Dismissed ids are kept in `settings.json`, so a notice does not come back.
- The version filtering happens on the operator's machine, so **nothing about them is
  sent**: the app only GETs one public file. Offline, nothing is shown and nothing warns.

## 6. Layout

```
backend/            v2's server, overlays and tests, adapted for v3 (see §9 for what changed)
  server/http/api-app-info.ts   v3 identity route
  server/lifecycle.ts           stdin-driven clean shutdown
desktop/
  RovOverlay.slnx
  RovOverlay.Desktop/
    Core/           ObservableObject, commands, converters, helpers
    Services/       BackendHost, ApiClient, SocketIoClient, AppServices, Loc, Toasts, settings
    Models/         API reply records
    ViewModels/     Shell, Home, pages
    Views/          MainWindow, HomeDashboardView, OnAirPanelView, OverlayView, SettingsHostView, old screens
    Theme/          Theme.xaml (colours, shared styles), Shell.xaml (new-shell styles, icons), Easy.xaml / Pro.xaml
    Fonts/          Oxanium and Kanit (OFL), with their licence files
docs/PLAN.md        this file
docs/v2/            v2's plan, guide and notes, for reference
```

## 7. Milestones

| # | What | State |
|---|---|---|
| M1 | Copy backend; WPF shell; backend host; Socket.IO client; Home; Settings; OBS list | done, `e826fb3` |
| M2 | Native tournament detail, team registry and team profile; backup/restore in Settings | done, commit after `e826fb3` |
| M3 | Native Control Panel (draft, picks/bans, timer, scores, live match) | done, commit after `6f736b3` |
| M4 | Bracket, analytics, tournament drafts | done, commit after `ab3bdf8` |
| M5 | Design, Hotkeys with native global hotkeys, Guide | done, commit after `c3ac12a` |
| M6 | Import from v2: read its database and images, merge them in, never write to its folder | done, commit after `3fcb2a9` |
| M7 | Packaging: bundled node, Velopack installer, updates, notice feed, licence dialog | done, commit after `c615d39` |
| M8 | Release 3.0.0 | done. 3.0.0 could not open a window; **3.0.5** was the first published release and **3.0.6** the first that reached anyone by updating itself |
| S1 | Supporter key check in the backend (Ed25519, offline) + API + tests (§10) | **done 2026-09-27**, commit after `b493e35`. `domain/supporter.ts`, `store/supporter.ts`, `http/api-supporter.ts`, `tests/supporter.test.ts` (18 tests; 420 in all) |
| S2 | Watermark on every overlay via `overlay-size.js`, hidden for supporters (§10) | **done 2026-09-27**, commit after `2a1fa96`. In `overlay-size.js`, starts hidden; `data-watermark` per page (result: `bottom-left`); draft overlays: inside the banner; the app shield sits before the text as one mark (2026-09-28). Placement checked in a browser; **look in OBS not yet confirmed by the user** |
| S3 | Settings: Supporter section, expiry reminder, Garena/Tencent disclaimer (§10). S1-S3 ship **together** | **done 2026-09-28**, commit after `7bec2f0`. Settings section, reminder toast, disclaimer. Clicked through for real with `scripts/uia.ps1` (new `set-text` action) against a throwaway backend |
| S4 | Key generator on the maker's PC (secret key outside the repo); sales by hand (§10) | **tool done**; manual PromptPay dropped for the key shop (S5) |
| D13 | **Style looks**: `broadcast.style` and five built-in looks that set it; a sheet per style in `public/css/styles/` restyles every broadcast graphic ("Style looks" at the end) | **built 2026-12-28, the other eight graphics 2026-12-29, UNRELEASED**. 2 new tests and 2 extended in `tests/looks.test.ts`; every page checked in a browser against a throwaway backend; not seen in OBS yet |
| D12 | **Restyle and accessibility**: Teams, Event, Tournament, Bracket, Stats and Settings on the theme tokens in Easy and Pro (Easy gets card grids, Stats gets rings and top-hero bars), text size 100/125/150 %, Ctrl+K search in Pro, focus rings and a contrast check, guide text and screenshots of the new app, "Overlay 1080p" renamed "Draft 1080p" ("Restyle and accessibility" at the end) | **built 2026-12-28, UNRELEASED**. Contrast and Ctrl+K checks in `RovOverlay.Desktop.Checks`; snapshots of every screen in both languages and modes, and at 150 %. **The look, keyboard use in a real window and the two tester goals are not yet checked by people** |
| D11 | **Live screen and OBS**: Live's two tabs (On air with "What viewers see", Control panel with the Easy panel: hero chips, one hero box, Confirm hero, Move and tap-to-swap); obs-websocket connect with a DPAPI-stored password, Add all to OBS, replace port-3000 sources, Fix in OBS for me, OBS is muting it, scene switch at countdown 0, copy-the-links fallback ("Live screen and OBS" at the end) | **built 2026-12-28, UNRELEASED**. 1 new test in `tests/match.test.ts` (607 in all); OBS checks in `RovOverlay.Desktop.Checks` against a fake obs-websocket server; one Bo3 played through the real window on a throwaway backend. **Not yet connected to a real OBS** |
| D10 | **Sound setup**: the Sound screen (three slots, each Nuzka sound / my file / off; drop or choose a file; which graphic carries `?sfx=1`; OBS checklist; the verdict from the page), replaced files playing without an OBS refresh, the draft graphics reporting from inside OBS, the On air sound line, the Home ring's last step ("Sound setup" at the end) | **built 2026-12-28, UNRELEASED**. 12 tests in `tests/sound-setup.test.ts` (602 in all), 5 checks in `RovOverlay.Desktop.Checks` (sound address); on a throwaway backend a file dropped in a slot played in an open overlay page with no refresh, and the double-sound warning was raised only by active OBS pages; snapshots in both languages and modes. **Not yet heard in real OBS, not yet installed over an older beta** |
| D9 | **Easy overlay editor**: `&mode=easy` opens one panel (looks, text, colour with its reach, team-logo colours, drop a picture, S/M/L/XL, Show), click selects and never drags, Undo for style and pictures, Start over from a copy taken when the editor opened ("Easy overlay editor" at the end) | **built 2026-12-28, UNRELEASED**. 4 tests in `tests/design-snapshot.test.ts`; driven in a browser on all 14 graphics against a throwaway backend, screenshots in both languages. **Not yet used inside the app's window, nor by a tester** |
| D8 | **Overlay studio**: every graphic as a picture, the editor inside the app (WebView2), looks (5 built in; saved looks are the draft theme library), Pro table with addresses ("Overlay studio" at the end) | **built 2026-12-27, UNRELEASED**. 6 tests in `tests/looks.test.ts`, 8 checks in `RovOverlay.Desktop.Checks` (editor address); snapshots in both languages and modes. **Not yet checked in an installed build or in OBS** |
| D7 | **Setup ring and demo event**: the four steps on Home from `GET /api/setup`, "Try with demo teams" and "Remove demo" (`POST`/`DELETE /api/demo`) ("Setup ring and demo event" at the end) | **built 2026-12-27, UNRELEASED**. 7 tests in `tests/setup-demo.test.ts`; clicked through in a real window with `scripts/uia.ps1` against a throwaway backend; **the look is not yet judged by the user** |
| D6 | **Backend tidy**: the overlay editor split out of `overlay-layout.js` into four files, a rolling backend log, Help → Copy diagnostics with the user name and supporter key removed ("Backend tidy" at the end) | **built 2026-12-27, UNRELEASED**. 2 tests in `tests/layout.test.ts`, log and redaction checks in `RovOverlay.Desktop.Checks`; every overlay compared before and after on a throwaway backend. **Not yet looked at in OBS by the user** |
| D5 | **Data QoL**: teams from a spreadsheet, a tournament sent to another PC (add or replace), heroes you add, a game's end time and each pick's lane ("Data QoL" at the end) | **built 2026-12-27, UNRELEASED**. 11 tests in `tests/data-qol.test.ts`; real-process checks on two throwaway backends; snapshots in both languages. **An added hero in OBS is not yet seen by the user** |
| D4 | **Nuzka 4 shell**: icon rail, On air panel, Home tiles, Easy/Pro, coral theme and contrast fixes, Oxanium and Kanit, Hotkeys in Settings, `--mode` ("Nuzka 4 shell" at the end) | **built 2026-12-27, UNRELEASED**. 1 test (`/api/tournaments/:id/results`); snapshots in both languages and both modes; **the look is not yet judged by the user** |
| D3 | **Release pipeline and update QoL**: `scripts/release.ps1` for both apps, `engines` 22.13, no update question on air, What's new, full-SemVer notices with `channel` ("Release pipeline and update QoL" at the end) | **built 2026-12-27, UNRELEASED**. 5 tests in `tests/release.test.ts`, `RovOverlay.Desktop.Checks` (SemVer, 3.x parser); dry runs for both apps. **Not run for real**: no release repo yet, `nuzka-3` not pushed |
| D2 | **Nuzka 4 as its own app**: own pack id, exe, data folder, port 3100, backend id, mutexes, icon, channels and release repo; Bring my events from Nuzka 3 with undo ("Nuzka 4: its own app, and the Nuzka 3 import" at the end) | **built 2026-12-27, UNRELEASED**. 5 tests in `tests/nuzka3-import.test.ts`; a local 4.0.0-beta.1 Setup built, **not yet installed by the user**; the release repo is **not created** (waits for the user) |
| D1 | **Data safety**: start copies, copy before migrations, newer database refused, start check, Go back, design in backups, timeline ("Data safety" at the end) | **done 2026-12-27, UNRELEASED**, version not bumped. 13 tests in `tests/data-safety.test.ts`; the start question and Go back from the window are **not yet clicked through by the user** |
| S5 | **Key shop**: Stripe (PromptPay + card) behind a Cloudflare Worker in `cloud/`; the app's Support → Get a key opens it (§10) | **built and tested locally 2026-09-28** (11 tests, fake Stripe); **not deployed**: waits for the user's Stripe and Cloudflare accounts |

## 8. Open items

- **Audit fixes 2026-12-29, follow-ups** (see "Audit fixes (2026-12-29)" at the end): the overlay fixes need the user's
  check in OBS; the draft release flow (`-Publish`, `-UploadOnly`) and the Setup folder rule have only been dry-run;
  automatic backup files are no longer self-contained (pictures in `backups/shared/`); the smaller leftovers are listed
  there.

- **The second five style looks are held out of 4.0.0** (the user, 2026-12-29: "Hold them back"). Swiss Block, Ink &
  Brush, Pixel Quest, Chrome Y2K and Comic Panel were merged into main (71a8372) after the stable dry run; main now has a
  revert of that merge, and the looks stay on branch `overlay-presets` (c5cfb20). To bring them back after 4.0.0, revert
  the revert commit (a plain re-merge of the branch adds nothing, because git counts it as merged). Not yet seen in OBS;
  Pixel Quest and Comic Panel use Windows fonts as stand-ins until the user agrees to ship pixel and comic fonts.

- **App audit, waiting on the user** (2026-12-28, beta.3 feedback; see "App audit" at the end). Not changed, because each
  is a design or behaviour choice: at 1200 px Easy's
  On air tab cuts "Start draft" and "Next step"; toasts vanish without a fade and the ones below jump; the
  Tournament page's Match session card grows after the fade as its matches arrive. Also seen: the server's own words stay
  English in Thai ("Round 1", "Blue Pick 1"); the window buttons, the OBS sources button and the swap icons have no
  spoken name; Team profile cuts "WEBP" off the logo hint; Pro's Match title box runs under the SIZE group at 1400 px
  with the On air panel open.

- **Style looks draft bar fixes, still to do** (2026-12-28, branch `fix-style-looks`): only the user can judge them in
  OBS. The HUD watermark sits just right of the event name in the console's top row (the placement rule picks the
  nearest free spot); team names without a logo wrap to two lines in the 138px box in the four banner looks, as in the
  standard look; Riso's ban plates are paper on paper.

- **Style looks, still to do** (2026-12-28): only the user can judge them in OBS (the browser checks were at 1920x1080
  and 2560x1440 with demo data). The fonts are stand-ins that ship with Windows or with Nuzka (Segoe UI, Oxanium,
  Impact, Georgia, Cascadia Mono / Consolas, Kanit for Thai), not the faces in the mockups, so nothing is downloaded.
  The other eight graphics (VS, standings, stats board, head to head, team picks, team card, previous rounds and the
  result screen) were styled without mockups (none were drawn for them) and keep their layout, so the user may want
  bigger changes once they see them. Tactical HUD
  moves the picks into columns down both screen edges, so parts placed by hand in the draft layout editor may land in
  odd places under it. Long team names on Riso and Lacquer were not tried. The new Scene wording boxes were built and
  compiled but not clicked through in a real window; the page side was checked by sending the same socket event.
  On Studio's light break scene the white watermark is faint (the watermark is left as it is on purpose).

- **Nuzka 4 shell, still to do** (2026-12-27): the setup ring on Home is drawn but empty (the steps come next);
  OBS status reads "Not checked" until obs-websocket is built; old screens use the new colours but not the Easy/Pro
  sizes; "ask Easy or Pro" after bringing events from Nuzka 3 is not built (those users simply start in Pro); keyboard
  Up/Down on the rail and the real window were not clicked through; Pro's swap-sides button on the On air panel is not
  there yet. "Overlay 1080p" keeps its name until the guide and the web list change with it.

- **Nuzka 4's release repo exists** (created with the user's yes, 2026-12-28): public `LazyAF-zZzZ/nuzka4`, a README
  only, as `UpdateService.RepoUrl` names it. Uploading a beta and the update checks in both apps still wait for the
  user's yes (see "Release Nuzka 4.0" at the end). `release.ps1` refuses Nuzka 3 releases until `nuzka-3` is on origin
  (see "Release pipeline and update QoL").

- **Image parts and groups need the user's eyes in OBS** (2026-12-07). Checked in the Browser pane only. Not built
  on purpose: one picture repeated on every pick card (card frames stay in the front plate), entrance/loop effects
  on pictures (text has them), stretching a picture out of its aspect. A grouped part that changes size by itself
  (a longer team name) is not re-measured until the next edit (`shortcut:` in `measureGroups`); it only matters in a
  resized group.

- **Draft bar animations need the user's eyes in OBS** (2026-11-26). Presets were checked by computed style only.

- **Landing page so Google can find Nuzka** (2026-11-03). `site/` is a one-page Thai/English site, published by
  `.github/workflows/pages.yml` to `https://lazyaf-zzzz.github.io/nuzka/` (only `site/` is uploaded, so this plan
  never becomes a web page; the key shop stays `noindex` on purpose). Still to do by the user: add the URL in
  Google Search Console and press "Request indexing", fill the repo's About box (description, topics, website),
  and link the site from ROV Facebook groups or a YouTube video. Prices on the page are copied from the README:
  change both together.

- **Scenes need the user's eyes in OBS** (2026-10-01). The six pages render correctly in the Browser pane, but
  OBS caches CSS/JS hard and a canvas background costs real CPU in a browser source: check the cost on the
  operator's machine (the **Quality** slider is the lever) and that a scene left off-screen does not stutter when
  it is cut to. The Control Panel card has not been clicked through for real (`scripts/uia.ps1`).
- **The countdown has no sound and does not cut the scene by itself.** At zero it reads LIVE NOW and stays.
  OBS scene switching on zero (a Scene Collection hotkey or obs-websocket) is a separate feature.
- **The three scene pages share one background canvas style but each page runs its own animation clock**, so cutting
  between two of them restarts the motion. Fine for a cut; visible if two are layered.


- **The installed copy was installed from the agent session, so it lives in a sandbox.**
  Its desktop shortcut points into `Packages\Claude_*\LocalCache` and shows no icon. It
  needs uninstalling from Windows Settings and reinstalling by double-clicking the Setup
  file in Explorer, which is the only way to get real paths, working shortcuts and a
  correct icon. Check the tournaments survived afterwards; if not, the data is under
  `Packages\Claude_*\LocalCache\Roaming\RovOverlayTool3` and copies straight across.
- **3.0.5 is published.** Released 2026-09-12 as `v3.0.5` on
  `LazyAF-zZzZ/rov_overlay_v3`, public, five assets, with `releases.win.json` offering
  3.0.5 Full. That is the first thing anyone outside this machine can install.
- **An update has now gone from one version to the next on its own.** The installed 3.0.4
  found 3.0.5 in the feed, downloaded it into `packages/`, and `current/` became 3.0.5
  without anyone running Setup. What is *not* verified is the operator's view of it: the
  updated app restarts outside the agent session's sandbox, so its API stops being
  reachable from here and the window is the only thing left to read.
- **3.0.7 was published twice, replacing itself.** The first `v3.0.7` (the grey filter
  alone) was deleted with `gh release delete v3.0.7 --cleanup-tag` and packed again from
  `d1c607f`, which added the guide's v2-import section and the `candidatePaths()` fix.
  Two things this depends on: the local `releases/` 3.0.7 nupkgs must be deleted first or
  the delta is built against 3.0.7 rather than 3.0.6, and **anyone who already downloaded
  the first 3.0.7 never receives the second** — same version number, so the updater has
  nothing to offer them. One `-full.nupkg` download had already happened. Replacing a
  version in place is only safe in the first minutes after publishing, before a notice
  goes out; otherwise cut the next number.
- **3.0.7 shipped without the smoke test, because the operator's own app was running.**
  `scripts\smoke.ps1` refuses to start a second copy (the single-instance mutex would
  make it show "already open" and exit, which is not what it tests), and closing the
  user's live app to satisfy it was not something to do unasked. 3.0.7 changes only
  `overlay.css`, `overlay.js`, the guide and the version number — no C# at all — and
  3.0.6 was the build running on screen at the time. **That reasoning does not
  generalise**: any release that touches `desktop/` must wait for the app to be closed
  and be smoke-tested for real.
- **Third place exists only for single elimination.** The knockout stage drawn after a
  group stage is the same shape with the same need; `addThirdPlace()` drops straight into
  that path when someone asks for it.
- **A notice has been delivered; dismissing one has not been checked.** A test entry was
  pushed to `notices.json` on 2026-09-12 and reached the installed 3.0.4 on its next
  start: the bell showed a count of one, photographed from the running app. What is still
  untried is pressing "Got it" and confirming it stays gone after a restart, which is the
  half that writes to `settings.json`.
- **Anything in its own window cannot be checked by a render.** `--snapshot` draws the
  main window's content with `RenderTargetBitmap`, and a `Popup` or a modal `Window` is a
  separate HWND it never sees. So the notice panel, the OBS source list, the confirm box
  and the **first-run licence dialog** are verified by their markup, their strings and
  their data, never by a screenshot. The licence dialog is the first thing a new user
  meets, so look at it by hand at least once.
- **No v2 data exists on this machine to import.** `%APPDATA%\ROV Overlay Tool` does not
  exist and the database in the v2 repo has zero rows, so the importer was proved
  against a synthetic v2 install instead. Run it once against a real one.
- **Click through M2 and M3.** Create a tournament and a team, edit a roster
  inline, upload and clear a logo, remove a team, delete a tournament, save a backup and
  restore it; then run a real draft: type heroes, Enter to confirm, the timer, the
  shortcuts, swap, undo. Rendering is verified; these flows are not. **There is UI
  automation now**: `scripts/uia.ps1` presses buttons by their text, reads fields back and
  captures windows and dialogs, against a snapshot build left open with a long
  `--snapshot-delay` beside a throwaway backend. It has only been pointed at the game-over
  flow so far, and on its first run it found a real bug there (the match title field
  frozen after Put on air). The flows above are the next thing to point it at.
- **The Control Panel's shortcuts only work while the app has focus.** System-wide
  hotkeys (Win32 `RegisterHotKey`) cover the draft, and since the score-keys work also +1 / -1
  and the rounds, and since 3.1.0 they are on by default under the name "Hotkeys".
- **Sound effects still need an overlay page open to be heard on air** (§8, unchanged by
  M3). The Control Panel's TEST button plays locally only.
- **Standings ignore the "teams through" box until it is a valid 1-8**; an invalid value
  keeps the last good one. Fine, but it shows no error.
- **Sound effects.** In v2 the Electron menu opened the overlay in a window so its
  `?sfx=1` audio played. v3 has no such window. Decide in M3: an OBS browser source
  with "Control audio via OBS", or a hidden WebView2 player.
- **Code signing.** An unsigned installer gets a SmartScreen warning. Asked again before Nuzka 4.0 (2026-12-28): the
  user chose to stay unsigned for 4.0, so the landing page carries the More info → Run anyway help.
- **`CONTROL_TOKEN`** is not used by v3 (the server binds 127.0.0.1 only). Revisit if
  the server is ever exposed on the LAN.
- **Logo size hint visible again** (user noticed it was gone, 2026-09-28). v2 showed it under the
  logo buttons; the native Control screen had it only as a tooltip on the logo box. Now a muted
  line under Upload / Clear logo (`Control.LogoSize`: square, 184 × 184 px or larger), and the
  team profile's `Team.LogoHint` gives the size too. 184 is the largest any overlay draws a logo
  (the draft overlay at 1440p; the team card is ~170 at 1440p, the rest smaller).
- **Release 3.2.0, ready but not published (2026-09-28).** Version bumped in
  `backend/package.json` (+ lock) and the csproj; notes in `docs/release-notes/3.2.0.md`;
  README rewritten for the public (download, the supporter key table, Stripe, a 7-day refund
  policy, licence, disclaimer, developer notes). **The README's contact line is a placeholder**
  until the user gives an email or LINE ID. `pack.ps1 -Version 3.2.0` built it (stable channel)
  and `smoke.ps1 -FreshLicence` opened a window titled "Nuzka"; the exe says product Nuzka,
  3.2.0. **That local 3.2.0 pack is now stale** (the watermark changed after it): delete
- **User sound files are lost on every update (confirmed 2026-12-25).** `config.ts` keeps sounds in
  `public/images/sounds` and the desktop app never sets `ROV_USER_SOUND_DIR`, so an installed copy keeps them inside
  Velopack's `current` folder. Test: a throwaway Velopack 1.2.0 app (same version as Nuzka, pack id NuzkaWipeTest,
  portable copy in the scratch folder, nothing installed) shipping `backend/public/images/sounds/pick.mp3`; after
  `Update.exe apply` to the next version, a sound the user **added** was deleted and a sound the user **replaced** was
  back to the shipped file. Not tested on the real app, by design (it would update the operator's install).
  Fix: see "Fix planned: sounds lost on update" at the end of this file (3.4.1; starts with a
  warning notice, because the update that installs the fix is the one that wipes the folder). **Fixed in code
  2026-12-26, not yet released**; open until 3.4.1 is out and a sound has survived an update on a throwaway install.
- **The native Guide screen most likely shows "The guide file could not be read" in every installed copy (found
  2026-12-25, not checked on a real install).** `GuideViewModel.cs` reads `backend\docs\USER_GUIDE.md`, which
  `pack.ps1` never copied. **Fixed in code 2026-12-26** (pack.ps1 copies it, `packaging.test.ts` holds it); the user
  checks the Guide screen in the installed 3.4.1.
  The three sounds shipped up to 3.4.0 came from the game (the user, 2026-12-26). **Decided by the user 2026-12-26:
  3.4.1 keeps shipping them** (moved to `public/sounds-builtin`), on the same footing as the hero portraits Nuzka
  already ships: game assets in a free fan tool, at the same risk. Generated CC0 replacements were made and heard
  twice first; the user preferred the originals. This overrides the licence gate of step 5 below.
  `releases/RovOverlayTool3-3.2.0-*` and the 3.2.0 entries vpk wrote, then re-pack, before
  publishing. Shortcuts: Velopack updates them when `--packTitle` changes (velopack#67, fixed
  by PR #165, July 2024; our vpk is newer), so existing "ROV Overlay Tool" shortcuts should
  become "Nuzka"; confirm on the first real update. To publish: the contact, the user's OK,
  push, a heads-up in `notices.json`, then `pack.ps1 -Version 3.2.0 -Publish` with
  `GITHUB_TOKEN` from `gh auth token`.

- **Automatic backups (2026-09-28, after the user lost a whole tournament that day).**
  `server/services/auto-backup.ts`: a backup in the Save-a-backup format (logos included) in
  `<data>/backups/auto-YYYYMMDD-HHMMSS.json` (UTC) 60 s after any `notifyData` change
  (`sync.onDataChange`, new), every 15 min, on clean shutdown (`lifecycle.shutdown`), and before
  any restore. Never written when identical to the newest (sha256 fingerprint in
  `backups/index.json`, rebuilt from the files if lost) or when there are no teams and no
  tournaments, so an empty moment can never evict good backups. Newest 30 kept, plus each UTC day's
  newest for 14 days (2026-12-03). Every backup ends
  with `PRAGMA wal_checkpoint(TRUNCATE)`, so the main file is complete: the loss happened because
  the main file had not been written since 07:31 and the data lived only in the WAL. No backup
  creates a database that does not exist yet. API: `GET /api/backup/auto` (list, no
  fingerprints), `POST /api/backup/auto/:name/restore` (name must match the pattern; merge only,
  never deletes). Settings lists the newest five with Restore, and Open backups folder (since 2026-12-27 a timeline with Go back; see "Data safety" at the end). Tests:
  `tests/auto-backup.test.ts` (10). Checked end to end on a throwaway server: seeded 32 teams, a
  backup appeared a minute later with the WAL at 0 bytes, everything was deleted, no empty backup
  followed, and Restore brought back 32 teams, the tournament and 112 matches.
- **`--port <n>` for the desktop app**: attach-only (`BackendHost(port, attachOnly: true)`), never
  starts a backend and is never saved. Every test of the app goes through it now (CLAUDE.md).
- **Overlay layout editor (2026-09-28, 3.2.0-beta.17).** The user asked for every part of the
  overlay to be draggable anywhere; they chose the draft overlay first, editing in the browser,
  and groups plus single items. `state.layout[scene][part] = { x, y, s, h }`
  (`server/domain/layout.ts`, in `CARRIED_OVER_KEYS`), offsets in 1080p pixels (1440p is the
  same layout scaled 4/3, so one layout serves both). Only moved parts are stored; names are
  slugs because they go into a CSS selector. Socket `updateLayout {scene,key,value}` and
  `resetLayout {scene}` (control events). `public/js/overlay-layout.js` applies it on every
  page with `<body data-layout-scene>`, via the CSS `translate`/`scale` properties so the
  page's own transforms and animations still work (needs Chromium 104: OBS 31 or newer).
  `?edit=1` turns the page into the editor: the page fitted left of a side panel, click selects
  the smallest part (own hit test, since parts may have `pointer-events: none`), Select group /
  Alt+click for the group around it, drag, arrows (Shift 10 px), X/Y/Size fields, hide (ghosted
  while editing), per-part reset, reset all, Ctrl+Z, and a snap back to the original spot within
  6 px. Every move is sent at once (throttled to 80 ms while dragging), so OBS follows live.
  Design screen: a Layout card with the count of moved parts, **Edit layout** (opens
  `/overlay?edit=1&lang=..`, or `-1440`) and **Reset layout** with a confirm. The draft
  overlay has 36 parts: banner; blue/red bans, BAN labels, each ban; centre, tournament, score
  row, each team (logo, name), score numbers, timer, match title; blue/red picks and each pick.
- **Layout on every overlay (3.2.0-beta.18).** All ten broadcast pages now have a scene: draft
  (both sizes), result, prev, standings, matchup, team-drafts, team-card (one layout for both
  sides), teams, analytics. A test derived from `PAGES` makes every broadcast page name a
  scene and load `overlay-layout.js` last. Boards build their contents in script, so a
  container marked `data-layout-items="team"` gets its children named `team-1`, `team-2`, ...
  by position (or a list, `"blue-column red-column"`), re-done by a MutationObserver before
  paint whenever the board rebuilds. The Design card has a dropdown of the nine layouts, each
  with its count of moved parts; Reset works on the chosen one. The watermark re-picks its
  corner on a `rov-layout` event, since a move changes no content.

- **Team list grid (beta.25, user's request):** the grid comes from the per-set setting, not
  the cards in the set: up to 16 per set is 2 columns, then one column per 8 (24 = 3 x 8,
  32 = 4 x 8, up to 6), at least 4 rows (8 = 2 x 4, 16 = 2 x 8). Rows are `1fr` of the height
  left, and `sizeCards()` measures a card at `--k: 1` and scales everything in it by
  `--k = rowHeight / natural` (0.5..2.4, stepped down while any card overflows), so the grid
  ends exactly at the bottom margin. Sets now fill to the setting (40 at 16 = 16 + 16 + 8)
  instead of splitting evenly, so every set has the same grid and card size. Roster shows
  when there are 6 rows or fewer. `.dense` is gone. Re-measured after `document.fonts.ready`.
- **Team list in looping sets (3.2.0-beta.19, user's request).** `/overlay-teams` shows at most
  32 teams at a time (`?perSet=4..64`), split evenly (40 = 20 + 20, so every set has the same
  card size), each held 12 s (`?seconds=3..120`) after its last card is in, then the cards
  fade out together and the next set fades in together (the user asked for a fade, not the
  first slide version). **Entrances:** tried fading in (beta.20-23), then the user asked for the
  original one-by-one slide-in back, for the first set and every new set, with only the exit
  fading (beta.24); it loops. The subtitle ends in
  `· 1 / 2`. `?set=n` shows one set without looping, and `?edit=1` holds the first set so
  cards do not change under the mouse. Timers only, no `animationend`, for the same OBS reason
  as `settleSoon`. The heading gets `.settled` after its first entrance so a new set does not
  replay it. Layout parts `team-N` are positions within the set.
  **Teams per set in the app (beta.22):** Design > Team list has a − [n] + box (4..64) bound to
  `state.teamListPerSet` (carried over, socket `updateTeamListPerSet`, default 32). The overlay
  waits up to 1.5 s for the first state so it does not draw 32 and then re-split, and re-splits
  live when the value changes. A `?perSet=` in the URL still wins. The box is read on Enter or
  on losing focus, not per key, and the state echo does not overwrite it while it has focus.
  **List style (2026-09-29):** Design > Team list also has Sets / Scrolling radio buttons bound
  to `state.teamListStyle` and a speed box (10..200 px/s) bound to `state.teamListScrollSpeed`,
  both carried over, sockets `updateTeamListStyle` / `updateTeamListScrollSpeed`, defaults
  `sets` and 40. An unreadable style falls back to `sets`, so a state file written before this
  existed looks exactly as it did. Scrolling lays every team out in one list at the same row
  height as Sets — `teamListPerSet` becomes "how many fill one screen", so the card size does
  not change between styles — draws the list twice inside `.tl-viewport > .tl-track`, and
  translates it up by exactly one run plus the gap, so the second copy lands where the first
  began and the loop has no seam. Only the first screenful gets the one-by-one entrance; the
  rest start visible, because a card that begins at `opacity: 0` may never appear while OBS has
  the source stopped. `fitToStage()` is skipped (this list is meant to overrun the screen), and
  `?edit=1` falls back to Sets so the layout editor still drags a still grid. `?style=` and
  `?scrollSpeed=` in the URL win over the app. The speed box is greyed out under Sets rather
  than hidden.
  **Card colour (2026-09-29):** the card's left stripe and its tag chip both read
  `state.theme.teamCard`, default `#3b82f6` — the value that used to be hard-coded in
  `overlay-teams.css`, so a theme nobody has touched draws exactly the card it drew before.
  It shows as "Team card" in Design > Colours and sizes. It is a real theme colour, so it lives
  in both default files that `tests/theme-defaults.test.ts` keeps in step
  (`THEME_DEFAULTS` and `:root` in `overlay.css`; the third copy in `design.js` went with the Design page on 2026-12-29) and carries over
  with the rest of the theme, even though the draft overlay never draws with it — that test
  requires every theme key to own a `--ov-*` token, and a key wired to only one page would fail
  it. `overlay-teams.js` derives two more variables from it: `--ov-team-card-rgb` for the tag's
  `rgba()` fills and `--ov-team-card-soft`, mixed toward white in JS for the tag text, because
  `color-mix()` is too new for the CEF in older OBS builds and an unsupported function would
  drop the whole declaration.
  **Card background (2026-09-29):** `state.theme.teamCardBg`, default `#111220`, shown as
  "Team card background". One colour drives both stops of the gradient: the second is mixed
  3.2% toward white in `applyCardColour()`, which reproduces the old hard-coded
  `rgba(17,18,32,.94) -> rgba(24,25,41,.86)` to within a couple of levels per channel. **The two
  alpha values stay in the stylesheet and are deliberately not settable**, so whatever colour is
  picked, the footage behind the overlay still shows through the card; a test asserts they are
  still there. The names on the card are white and their colour is not tied to this one, so a
  light background reads at about 1.39:1 and is unreadable (measured).
  **Dark text on a light card (2026-09-29):** `state.teamListAutoText`, default **on**, the
  "Dark text on a light card" tick under the card colours; `?autoText=off` in the URL forces
  white. It compares the real contrast of dark ink and white ink against the chosen background
  and takes the better one, rather than cutting at one lightness value — yellows and limes are
  brighter than they look. On by default is safe because the default background is dark, so it
  changes nothing until someone picks a pale colour: measured 1.39:1 before, 15.53:1 after, and
  1.22:1 with the tick cleared. Everything drawn on the card hangs off one `--ov-team-card-ink-rgb`
  (names, roster, borders, the logo well, and the tag text, which mixes toward black instead of
  white), plus `--ov-team-card-captain`, because flipping only the team name would leave the
  roster unreadable beneath it. A test forbids a hard-coded white anywhere in the card blocks.
  **Where the controls live (2026-09-29):** the two card colours and this tick sit in Design >
  Team list, not in Colours and sizes, which is now the draft overlay's theme alone. They are
  still ordinary theme colours underneath — `DesignViewModel` keeps them in `TeamListColors`
  beside `Colors`, and anything that walks every colour must use `AllColors` or the new ones
  will not take a state update or a language change. The colour row template moved to
  `DesignView.xaml`'s resources as `ColourRow` so both sections draw the same control.
  **Card corner radius (2026-09-29):** `state.theme.teamCardRadius`, a theme *number* (0-40,
  default 12, 0 gives square corners), so it lives in the same three default files and follows
  the same `--ov-*` token rule as every other theme number. It is still multiplied by `--k`, or
  a table that shrank to fit would keep full-size corners on half-size cards. The slider sits in
  Design > Team list beside the card colours, which is why `DesignViewModel` also splits
  `TeamListNumbers` off `Numbers` — anything walking every number must use `AllNumbers`. The
  number row template is the shared `NumberRow` resource, the same trick as `ColourRow`.
  **Columns (2026-09-29):** `state.teamListColumns`, 0 = work it out from the team count (what
  it always did), 1-6 = fixed; `?columns=` in the URL still wins. Picking 1 gives one tall
  column. Note the interaction with the roster: player names only draw while `rows <= 6`, and in
  one column `rows` equals teams-per-set, so a single column shows rosters only at 6 or fewer per
  set. At 8 the cards are 86px tall and the names are dropped on purpose (verified 2026-09-29).

### Fonts on the broadcast graphics (2026-09-29)

`state.fonts` = `{ all: {role: family}, pages: {scene: {role: family}} }`, carried over with the
rest of the tool settings. Four roles — `heading`, `name`, `number`, `body` — chosen in Design >
Fonts, which sits above Team list because it reaches every graphic. "Applies to" picks **All
pages** or one scene; the scene keys are the `data-layout-scene` values the layout editor already
uses, so `/overlay` and `/overlay-1440` are both `draft` and are set together. A test fails if a
broadcast page has a scene the app offers no way to pick.

- **Setting a role for All pages also clears that role from every page override.** Otherwise the
  operator picks "all pages", a page they once customised does not move, and the app looks
  broken. Choosing "all" means *make them the same*, not *set a value that stays overridden*.
- **Kanit stays at the end of every stack** (`"Chosen", 'Kanit', 'Segoe UI', Arial, sans-serif`).
  The list offers fonts installed on the operator's machine, and nearly all of them are Latin
  only. Without Kanit behind them a Thai team name drops to Arial mid-broadcast, which is exactly
  what `fonts.css` warns about. With it, the browser falls back per character: Latin in the
  chosen face, Thai in Kanit. The app marks a font "(no Thai)" by opening its glyph table and
  asking for U+0E01, so the operator knows the page will show two faces before they pick.
- **Font names are sanitised on the server** (`sanitizeFontFamily`: letters, digits, spaces,
  hyphens, underscores, 64 chars). The name is written into a custom property on a live graphic,
  so a name carrying `;` or `}` could inject CSS into something on air; backups from another
  machine come through the same door. The app leaves out families the sanitiser would rewrite,
  including the `@`-prefixed vertical duplicates Windows lists, rather than offering a font that
  then arrives as something else. Verified with `Arial; } body { display: none`, which stores as
  `Arial body display none` and leaves the page rendering.
- `overlay-fonts.js` is loaded by all ten broadcast pages, like `overlay-size.js`, and sets the
  four `--ov-font-*` properties. It applies the plain Kanit chain immediately at load, before the
  socket connects, so a page that cannot reach the server still has fonts and nothing jumps face
  mid-air. Each stylesheet hands its `body` to `--ov-font-body` and tags its headings, names and
  numbers; a test fails if a broadcast stylesheet never reads the body role.

**Imported fonts (2026-09-29, 3.2.0-beta.34).** The user asked to import font files and use
them in any text role. Design > Fonts has an "Imported fonts" library (Import font…, Delete)
above the role boxes, and every role box lists Default, then imported fonts, then installed ones.
- Files live in `<media>/fonts` with server-made names `f<10 chars>.<ext>` and a `fonts.json`
  index (name, size, date, Thai), rebuilt from the files if lost (`store/font-files.ts`). The
  type comes from the first bytes (`00010000`/`true` TTF, `OTTO` OTF, `wOFF`, `wOF2`); `ttcf`
  collections are refused; 20 MB and 100 fonts at most. API: `GET /api/fonts`,
  `POST /api/fonts?name=&thai=` (raw body), `DELETE /api/fonts/:id`, and `GET /user-fonts/:id`
  serving the file by id with its font MIME type and `nosniff`.
- **No second role system:** an imported font's family is `nzf-<id>`, which passes
  `sanitizeFontFamily` unchanged, so it is stored in `state.fonts` like an installed family.
  `overlay-fonts.js` sees the `nzf-` pattern and declares an `@font-face` pointing at
  `/user-fonts/<id>` once per font; Kanit still follows it in the stack, so Thai falls back.
  When the file has loaded it fires `rov-fonts`, and the team list, stats board, previous games,
  standings and the watermark re-measure.
- Deleting a font clears it from `all` and every page override (`dropFontFamily`) and emits.
- The app reads the family and face name and whether U+0E01 exists from the file itself (WPF
  `GlyphTypeface`, TTF/OTF only); WOFF/WOFF2 keep the file name and an unknown Thai flag.
- On a single page, a blank role box says "Default" although the page follows All pages, which
  looked broken once an imported font was set for all: each role now shows "All pages: <name>"
  underneath when it inherits.
- **In backups (beta.35):** `data.fonts` = `[{id, name, thai, bytes}]` (optional, so older files still
  read; no version bump) plus `data.fontsLeftOut`. `readFont` applies the upload rules (server-made
  id, font magic bytes, 20 MB); a restore writes each under its **same id**, so a role still set to
  `nzf-<id>` finds it again, and never overwrites a font already there. Fonts in one backup are
  capped at 24 MB raw (`MAX_FONT_BYTES_IN_FILE`, ~32 MB as base64) so the file stays under the
  64 MB a restore accepts; the rest are counted in `fontsLeftOut` and the restore dialog says so.
  Import and delete call `notifyData({ topic: 'fonts' })`, so the automatic backup follows a
  minute later; restores emit it too so the Design library refreshes. Checked end to end: import,
  automatic backup (276 KB with a 202 KB font), delete, restore that backup, font back and served.

### The Design screen is organised by page (2026-09-29)

One "Design for" picker at the top drives the whole screen: the layout editor's scene, the
fonts scope, and which sections appear. There used to be two page pickers on this screen (the
layout scene and the fonts "applies to") which could point at different pages at the same time.
The selected page is remembered in `settings.json` (`DesignPage`), since an operator mostly
styles the same graphic over and over.

What each page shows, taken from what the stylesheets actually read, not from guesswork:

- **All pages (shared)** — fonts for every graphic, plus the five shared colours. No layout,
  because there is no one overlay to edit.
- **Draft overlay** — layout, fonts, shared colours (blue, red, text, label — it never uses
  accent), text sizes and logo size/inset (`--ov-type-*` and `--ov-logo-*` appear only in
  `overlay.css`), and its background image slot.
- **Team list** — layout, fonts, and every team-list setting. No shared colours: it paints
  with its own card colours only.
- **Standings** — layout, fonts, shared colours (accent, text, label — no blue or red).
- **Result** — layout, fonts, and its two background image slots. `result.css` reads no theme
  colour at all.
- **Matchup / Previous games / Team card / Team drafts** — layout, fonts, all five shared
  colours. `team-drafts` has no stylesheet of its own; it loads `overlay-matchup.css`.
- **Analytics** — layout and fonts only.

- **A shared colour is shown on every page that paints with it, and says which others it
  moves** ("Shared: changing these also changes Matchup, Previous games, …"). The list is built
  from `ColourPages` in `DesignViewModel`, which must be kept honest against the stylesheets:
  a colour that silently reaches further than the label claims is worse than no label.
  The tick beside them turns the repetition off, leaving them under All pages only. It is on by
  default and lives in `settings.json`, not in overlay state: it is how this operator likes the
  screen, not something that goes to air.
- **Background images follow `data-skin-slots`**, which only `/overlay` (+1440) and `/result`
  declare, so only those two pages offer them.
- `DesignViewModel` now keeps `Colors`/`TeamListColors` and `Numbers`/`TeamListNumbers` apart so
  each section can show its own. **Anything that walks every colour or number must use
  `AllColors` / `AllNumbers`**, or the split-off rows stop taking state updates and language
  changes. The constructor sets `_designPage` directly, which skips the setter that keeps the
  layout scene and font scope in step, so it syncs them by hand straight after `LayoutScenes`
  exists — and it has to be after, or a remembered page reads a collection that is still null.

### Design moves into the overlay editor; the Design screen is gone (2026-09-30, 3.2.2-beta.9; beta.2 to beta.8 were built but never published)

User's request: "move all design into edit layout and move the edit layout button to OBS sources, next
to each page title". The app's Design screen, its view model and its menu entry are deleted.
- **OBS sources** rows have an **Edit** button beside the name (`ObsSourceRow.EditCommand`), opening
  `<page>?edit=1&lang=..` without `sfx=1` so the editor never plays draft sounds. The name column is
  250px so "Previous picks & bans" fits with its button and the SOUND badge.
- The editor panel (overlay-layout.js, now 360px) has **Layout** and **Style** tabs; `?tab=style` opens
  on Style. `public/js/overlay-style-editor.js` (loaded by every broadcast page before
  overlay-layout.js, inert until `RovStyleEditor.mount`) builds Style from a per-page table taken from
  the old DesignPages: fonts on every page (scope This page / All pages, the four roles, import and
  delete), the colours that page reads, sizes on the draft overlay, background images (1080 and 1440
  slots, the two skin toggles) on draft and result, and the team-list settings on the team list. It
  sends the same socket events the Design screen did. **Trap:** values are captured when the control
  changes, not when its 150 ms debounce fires; a stateUpdate arriving in between wrote the old value
  back into the picker and the old colour was sent.
- **Installed fonts:** a page cannot list Windows fonts, so `Services/SystemFonts.cs` (moved out of the
  view model) PUTs `/api/system-fonts` on every socket connect; the server keeps it in memory. The
  editor reloads its font lists on window focus, in case the app connected after it opened.
- **Importing in the browser:** the server now reads the family/face name (`name` table) and whether
  U+0E01 is mapped (`cmap` formats 4 and 12) from TTF/OTF files itself (`domain/font-info.ts`), as the
  WPF app used to; WOFF/WOFF2 keep the file name. Checked against Tahoma, Leelawadee, Impact, Arial.
- **Text** (added the same day, user's request, Control keeps its boxes too): the first Style section on the
  draft overlay (tournament, title, names, scores, players), result (title, names, scores) and previous picks
  (tournament, names). Same socket events as Control, so the two never disagree; an emptied box is not sent
  and shows the live value again on blur, because the server keeps the old name for an empty one.
- **Team tag on the draft** (user's request, optional): `TeamState.tag` (TAG_MAX 6, empty allowed) comes from the
  registry in goLive and loadTeamIntoSide; `state.draftShowTag` (carried over, off by default) shows it as its own
  badge (`.team-tag`, `data-layout="blue-tag"`/`red-tag`, movable) on the bottom edge of each logo box, hidden when
  off or when the team has no tag. The user asked for it separate: a first version that replaced the name was
  rejected. Tag boxes and the switch are in both the editor Text section and the desktop Control (tag beside the
  team name, switch beside "Swap sides each game"); `updateTeamTag`/`updateDraftShowTag`, an empty tag IS sent. With a tag showing, a no-logo name is bottom-aligned (`data-tagged`)
  so the name-to-tag gap is the same on both sides; centred, a two-line name ended lower than a one-line one.
- **Smart guides** (user's request, "like OBS or Photoshop"): while dragging, a part snaps (7 screen px) its
  left/centre/right and top/middle/bottom to the same lines of the stage and of every other visible part, except
  its own children and the groups around it (a group can grow with its child, so the two would chase each other).
  Targets are collected once at pointerdown. A pink line runs part-to-part, or the full stage for a stage line.
  Ctrl while dragging turns snapping off; the "Snap to guides" box is remembered in localStorage (per viewer). The
  old snap back home within 6 px still applies when no guide is close.
- **Resize handles** (same day): four corner handles on the selection (size is one uniform `s`, so no edge
  handles). The part scales about its transform-origin (read from computed style, usually the centre), so all four
  edges move; size follows the mouse projected onto the origin-to-corner diagonal, and the edge nearest a guide
  is solved back into the exact `s` that lands it on the line. `s` is now stored to 0.001 (was 0.01): at 1% steps
  a snapped edge of a wide part missed its line by several pixels. **Trap:** `drag` must be declared before the
  self-starting `frame()` loop that reads it (TDZ).
- **Page textures** (user's request): an imported picture laid over each page's own background, under its content.
  One image per page in SKIN_SLOTS (`texture<Scene>`, file `texture-<scene>`), so upload, serving and backups come
  free; uploading one must NOT set `skin.enabled` (`isTextureSlot`). `state.textures[scene]` = opacity 0..1, scale
  10..400 % of the image's natural size (x4/3 on 1440p), fit tile|fill, blend (normal/overlay/soft-light/screen/
  multiply); carried over; `updateTexture`. overlay-size.js adds a `.nz-texture` child (absolute, z-index -1, target
  gets `isolation: isolate`) to each target in TEXTURE_TARGETS (draft .pick-section, result .team-section, team list
  .tl-card, standings .st-group, stats .an-row, H2H/team drafts .mu-score/.mu-side/.mu-meetings, team card .tc-logo/
  .tc-tile/.mu-side, prev .pv-round), re-added by a MutationObserver for cards built later. A static target is made
  relative unless one of its absolute descendants is anchored outside it. Hidden where a background image is on.
- Global editor rules (`#layout-editor label` stacks vertically, `input` is full width) are meant for
  the Layout tab's X/Y boxes; Style tick boxes override both.
- Done 2026-12-29 (audit fix): the Design.*, Fonts.*, Layout.* and TeamList.* strings were deleted from Loc.M5.cs.

### Overlay review (2026-09-30, 3.2.2-beta.1)

All nine overlays were rendered at 1920x1080 from a copy of the user's backup (headless Edge; the agent
preview pane cannot screenshot while minimised) and reviewed. The user took every item but one
(darker hero portraits turned out to be a scaled-preview artefact). What changed:
- **Draft:** a team with no logo shows its name in the 138px logo box (`data-nologo`, fitted with
  `RovFitText`); the timer digits hide once all ten picks are in and the clock is stopped (the row
  keeps its space so nothing moves); the match title "A VS B : GAME 5 [BO5]" shows as "GAME 5 · BO5";
  the tournament name is full opacity and weight 600.
- **Result:** series score beside each team and a "GAME 5 · BO5" tag on the centre line. Not a WIN
  mark: this screen is shown after the draft locks and before the game, when nobody has won yet.
  Long names wrap to two lines and shrink to fit instead of "SAIGON PHANT...".
- **Previous picks and bans:** WIN beside the team that won each game. `RoundRecord.winner`
  (relative to that row's own blue/red): tournament games take it from `games.winner` in
  `gameToRound`, flipped when the row is laid out swapped; quick matches set it in
  `finishQuickGame` on the row `stepRound` just filed. Unknown stays null and shows nothing.
- **Head to head:** win rate under each most-picked hero (`MatchupHero.wins/decided`, counted
  where `games.winner = game_slots.side`), and the previous meetings the API already returned but
  never showed (up to three). **Team picks & bans** shows the win rates its API already had. Hero
  tiles 92 -> 128px on both; the team card's seven-tile rows use 104px.
- **Team list:** the tag chip only beside a real logo (the placeholder already shows the tag).
- **Stats board:** portraits 64 -> 76px (46 -> 60 dense); the meta line says
  "presence = picked or banned".
- **Standings:** re-measures after `document.fonts.ready` (the first fit ran with the fallback font
  and 32 teams overran the bottom edge); the tie "=" is drawn in Segoe UI because heavy Kanit at
  that size merged it into a block. Stats board and previous games re-measure on fonts too.
- **Updates reach OBS without a cache refresh:** html/css/js are served `Cache-Control: no-cache`
  and `overlay-size.js` compares `/api/app-info` version on every socket (re)connect with the one
  seen at load; a different version reloads the page once (never in `?edit=1`). Checked by
  restarting a test server as another version: the open overlay reloaded itself.
- `window.RovFitText(el, min)` (overlay-size.js) shrinks text to its box. **Trap:** Kanit's
  ascenders overhang a tight line-height by a few px, so a plain `scrollHeight > clientHeight`
  check shrank every name to the minimum; it allows ~0.3em vertically. Words are not broken
  mid-word (`overflow-wrap: normal`) so a long word shrinks rather than splitting "PHANT/OM".

### Watermark in the draft banner avoids moved parts (after 3.2.2)

The banner watermark had a fixed spot (right: 336px, left of the red bans); enlarging the red bans in the
layout editor ran them into it (user's screenshot, 2026-09-30). `placeInBanner()` in overlay-size.js now keeps
that spot when it is clear and otherwise slides along the banner's top strip in 12 px steps, alternating left
and right, to the nearest spot where no drawn content (the same `drawnBoxes()` the corner picker uses) is under
it, staying inside the banner; if none is clear it takes the least covered. It re-places on rov-layout,
rov-fonts, resize, a size switch and a tournament-name change. Shipped by rebuilding **3.2.2 in place** (user's
request, same release and notes): installs already on 3.2.2 keep the earlier build, new downloads get this one.
Then published as **3.2.3** (user's request, notes just say minor fixes, no notice) so installs already on 3.2.2
get it too; the user asked for "3.2.2.1", which Velopack cannot take (SemVer: 3.2.2-1 sorts below 3.2.2, 3.2.2+1 equal).
**Trap:** `drawnBoxes()` sized "panels" against the window; in the layout editor the stage is drawn at ~0.2x, so
the whole banner counted as content and the mark always moved. It now uses the stage (body) area, skips the
mark's own containers, and the 6 px clearance is in banner pixels.

### 3.2.2 released (2026-09-30)

Everything from the 3.2.2 betas (beta.1 to beta.9, none published): the Design screen moved into each page's
overlay editor (Style tab), text editing and team tags, smart guides with move and resize snapping, page
textures, and the overlay review. Published with `pack.ps1 -Version 3.2.2 -Publish` on the win channel after
pushing; notice `update-3-2-2` targets 3.2.0 and 3.2.1. Same code the user had been running as beta.9.

### 3.2.1 released (2026-09-30)

New hero **Evita** (130 heroes). A hero exists only if `public/images/heroes/<name>.png` exists, so
placeholder cards went in first and the user replaced them with the real 240x390 portrait and 100x100
icon before release; `data/heroes.json` (the fallback list `check-heroes.js` reads) got one line.
Published with `pack.ps1 -Publish`, which now also drops the old-named Setup/Portable copies; the
release keeps the Nuzka installers, both .nupkg files, releases.win.json and RELEASES. Delta from
3.2.0 is 1 MB.
**Local `releases/` trimmed after 3.2.1** (user asked, ~7 GB freed): it now holds only
`RovOverlayTool3-3.2.1-full.nupkg` and a `releases.win.json` listing just that, which is all the next
`pack.ps1` needs to make a delta. Every released version is on GitHub; the betas were never published,
so a new beta channel starts with a full package only. `publish/` is rebuilt by every pack.

### 3.2.0 released (2026-09-30)

Published as **Nuzka 3.2.0** (tag v3.2.0, Latest) at github.com/LazyAF-zZzZ/nuzka, built once and uploaded as
tested: the user installed `Nuzka-win-Setup.exe` from Explorer and opened it before the upload. Delta from
3.1.2 is 2.1 MB. The upload used `vpk upload` + `gh release upload` directly rather than `pack.ps1 -Publish`,
which would have rebuilt. Order: push code, publish, then push the `update-3-2-0` notice (3.0.9-3.1.2,
expires 2026-10-31) so nobody was told about an update before it existed. Checked afterwards: the old
repo address returns v3.2.0 as latest with all 8 assets, and both notice URLs serve the new entry.
Support contact in the README: lazyaf1538@gmail.com.

### Name and repo (2026-09-30)

Every name people read is **Nuzka**: page titles (the OBS source list shows them), the guide, the
README and app messages. What still says ROV Overlay Tool does so on purpose: the "(formerly ROV
Overlay Tool)" line in the README and licence, and every mention of **v2**, which is a real older app
with its own folder (`%APPDATA%ROV Overlay Tool`) and port that the importer and the port-busy message
talk about. "ROV Tournament" (default tournament name) is the game, not the app.

**Unchanged on purpose** (user's choice): the exe `RovOverlayTool.exe`, the Velopack pack id
`RovOverlayTool3` (changing it cuts every installed copy off from updates) and the data folder
`%APPDATA%RovOverlayTool3`. Velopack names the installer after the pack id, so `pack.ps1` also writes
**`Nuzka-<channel>-Setup.exe`** and `-Portable.zip` copies, and `-Publish` attaches them to the release with
`gh release upload` after `vpk upload`; the original names stay for old links. The README points at
`Nuzka-win-Setup.exe`.

**Repo renamed** `rov_overlay_v3` -> **`nuzka`** (github.com/LazyAF-zZzZ/nuzka). The app's update source,
notices feed, revoked-keys list, `pack.ps1` and the README use the new name. Installed copies still
ask the old one: checked after the rename, the web and API addresses answer 301 to the new repo and
the old raw notices URL still serves, so nothing already installed is cut off. **Never create a new
repo called rov_overlay_v3**: that would break those redirects. The local folder is still
`rov_overlay_v3` (tests in import-v2 rely on that basename).

## 9. Traps already paid for

- **A score box must not send per key press** (2026-12-29, audit 1). "Select the 2, type 2" passes through an empty
  box; sent as 0 it cleared the series winner and the server wiped every later bracket match (or re-credited a game on
  the Control panel). Score boxes now commit on Enter or leaving the box (`core:Ui.CommitOnEnter`), and `Scores.Parse`
  returns null for empty or half-typed text, which is put back, never sent. With a LostFocus binding, don't raise
  PropertyChanged for a box being typed in: WPF puts the old value over the uncommitted text (`MatchCard.Apply` skips
  ScoreA/ScoreB while editing).
- **Bracket `Build()` recreates every card container** (`Sections.Clear()`), which takes focus away. A result that
  changes no layout now updates cards in place; language change and redraw still rebuild.
- **Going live on the match already on air resets it** (stops the draft clock). `GoLive.PutOnAirAsync` skips the POST
  when that match is live and unfinished and only opens Live; every "put on air" goes through it and asks before
  replacing another live match.
- **A debounced send plus a button press: the next state push wins.** After a swap focus is on a button, so
  `IsEditing` is false and the 1 s push restored the old names before the 450 ms send. Swaps call
  `PlayerSlot.SaveNow()`; `ControlView` flushes every typed field when a TextBox loses keyboard focus.
- **Rail pages are made once and kept, and the shell calls `OnClosed()` on whatever page you leave**, rail pages
  included. Never implement `IClosablePage` on a rail page or anything it holds (audit 6: Stats and Help went stale).
- **`Window.Closing` also fires during `Application.Shutdown()`, which ignores a cancel.** The on-air close question in
  `App.xaml.cs` is skipped through `_quitting` (App's `private new void Shutdown()`, `SessionEnding`) and
  `Updates.IsApplying`. A `Shutdown()` from outside `App` must set a flag the same way.
- **The setup ring's "teams" step means teams in the event Home shows**, picked the same way in `services/demo.ts`
  and `ShellPages.cs LoadAsync` (on air, else newest active, else newest). Change one, change the other.
- **A backup file's size is the sum of every part's cap.** Fonts 24 MB raw (32 MB base64), themes 16 MB and layout
  pictures 8 MB already filled most of the 64 MB restore limit before logos and backgrounds. Any new kind of bytes in
  a backup goes through `fitPictures`' budget (`store/backup.ts`), or the file can pass 64 MB again.
- **`rov-layout` is a "parts moved" signal only the watermark listens to**, gated by a signature of part boxes and
  overflow flags in `releaseClipped`. The watermark is never placed while hidden: anything that unhides it calls
  `placeWatermark()` in the same task. A board's error note is set before its signature early return, or "Could not
  load" stays on air after the data comes back.
- **Velopack 1.2.0 reads only the first 10 releases** (`per_page=10&page=1`), betas and stables together. Ten betas
  after a stable hide that stable from older stable copies. `release.ps1` refuses such a beta; delete old beta
  releases first.
- **vpk cannot finish a half-done upload** (even `--merge true` stops at the first asset the release has), so
  `-UploadOnly` deletes the draft and starts over, and only ever touches drafts. **A draft has no tag until it is
  published**, and GitHub then tags `target_commitish`: `release.ps1` pins the built commit's sha.
- **Windows PowerShell 5.1's `ConvertFrom-Json` hands a JSON array on as one object**: unroll with
  `| ForEach-Object { $_ }` before `Where-Object`.
- **The OBS source list is the desktop's `ObsSourceRow.Sources` alone** (v2's `obs-sources.js` is gone). Tests
  regex-read its `("Name", "/path", …)` tuples from `PageViewModels.cs`; changing that tuple shape breaks the tests,
  not the app. **Page tests that read by route, not file name, hide from a grep**: deleting pages needs a grep for the
  routes too.

- **Broadcast CSS class names are shared by every broadcast page** (2026-12-28). A new `.bc-footer` on the scene page
  collided with the VS graphic's own `.bc-footer`, and the "hidden unless a style shows it" rule hid VS's footer in
  the standard look. Grep `css/overlay-broadcast.css` and every `overlay-*.html` before naming a new `.bc-` class.

- **Not every broadcast page has the `--ov-*` colour variables** (2026-12-29). The info boards define `--ov-blue`,
  `--ov-red`, `--ov-accent`, but the VS page only has `--bc-blue`, `--bc-red`, `--bc-accent`, and the result page has
  neither. A style rule using `var(--ov-blue)` there is invalid, so a background goes transparent and a colour falls
  back to the inherited one, with no error. Style sheets use `--bc-*` on VS and `var(--ov-blue, <the look's colour>)`
  on the result screen.

- **`overlay-size.js` returns early on a page locked to one size** (2026-12-28). `/overlay-1440` is locked, and the
  locked branch has its own `stateUpdate` handler and a `return`, so anything added at the end of the file never runs
  there. The style hook sat below that return and the 1440p draft graphic kept the standard look. Hooks that every
  page needs go above `applySize(locked || '1080')` and into both handlers.

- **`overlay-fonts.js` always writes `--ov-font-*` inline on `<html>`** (2026-12-28), even when the operator picked
  nothing, so a style sheet cannot set those variables itself: an inline value always wins. It now also toggles
  `ov-font-<role>-set` on `<html>`, and the style sheets use their own `--st-*` font variables unless that class says a
  font was picked.

- **`games.winner` is the team's side in the frozen copy, not the colour on screen** (2026-12-27). With "swap sides
  each game" on, team A plays red in game 2, but its win is still stored as `blue` (the swap is display-only, §0
  3.0.11). So a "blue side wins N%" figure cannot be read from the database; Home shows games played instead.
  Name a series by its teams (`/api/tournaments/:id/results`), never by colour.

- **`live-state` reads `state.json` when it is first required, long before `start()`** (2026-12-27). Swapping
  `state.json` underneath it at start (the Nuzka 3 import, its undo) changes nothing in memory, and the next save
  writes the old state back. Anything that swaps it must reload it through `sanitizeState` (`reloadState` in
  `services/nuzka3-import.ts`).
- **`--ov-font-*` is always set, so it cannot tell you whether the operator picked a font** (2026-10-01).
  `overlay-fonts.js` writes the Kanit stack into all four variables on load. A page whose own default face is
  different (Oxanium here) cannot read "unset" from them. `RovBroadcast.applyFontMode` reads `state.fonts`
  itself and toggles `bc-font-heading` / `bc-font-body` on `<body>`; the CSS only reaches for `--ov-font-*` then.
- **Every broadcast page must join the layout editor, or three existing tests fail** (2026-10-01):
  `data-layout-scene` on `<body>`, a `data-layout` part, and `overlay-style-editor.js` then `overlay-layout.js` as the
  last two scripts (`layout.test.ts`). A page also needs an entry in the style editor's `PAGES` and a label in
  `overlay-layout.js`, or its editor opens with a blank title. `MAX_SCENES` in `domain/layout.ts` is 20; scenes are 13.
- **`media.test.ts` scans every `.js` for an `onerror` that sets `src`**, with a lazy regex ending at the first
  line that is only `}`. An `onerror = () => { ... };` written on one line is followed by `img.src = url`, and the
  regex swallows that line. Write the handler body on its own lines (`setLogo` in `overlay-broadcast.js`).
- **WPF: a `ComboBox` whose selection arrives through `SelectedValue` can print the class name** (2026-10-01).
  With `SelectedValue` ahead of `DisplayMemberPath` in the XAML the closed box showed
  `RovOverlay.Desktop.ViewModels.SceneChoice`. Put `DisplayMemberPath` before `SelectedValue` and give the
  item a `ToString()` that returns its label. The first snapshot caught it; no build error says so.
- **A shell heredoc that contains Thai plus apostrophes can fail with "unexpected EOF"** and write nothing; the four
  page scripts were written with the file tool instead. Check the file exists before assuming it was created.
- **A layout group cannot clip its own contents** (2026-09-29). `#grid` on the team list carries
  `data-layout-items`, and `overlay-layout.js` adds `data-layout-overflow` to a group whenever a
  part sits outside it, which has `overflow: visible !important` waiting behind it. The scrolling
  style's list is always outside by design, so the attribute stuck and every card spilled across
  the whole screen while `overflow: hidden` on `#grid` was silently overridden. The clip now sits
- **`kill $!` in Git Bash does not stop a throwaway `node server.js`** (2026-12-26). The MSYS pid is not the Windows
  one, so the backend kept answering on 3918. Find the real PID with
  `Get-NetTCPConnection -LocalPort 3918 -State Listen` (check its command line) and `Stop-Process -Id <pid>`. Never by
  image name: that would close the operator's backend too.
- **`/sounds/:file` is one route deciding per name, not `express.static`** (3.4.1). Two static folders in a row
  would let Nuzka's `pick.mp3` beat the user's `pick.wav`, because `overlay-sfx.js` asks for `.mp3` first. The losing
  extension must answer 404 (`soundFilePath` in `domain/media.ts`, `tests/sounds.test.ts`).
  on an inner `.tl-viewport`, which carries no `data-layout-*` and so the editor leaves it alone.
  **Anything that must clip inside a layout group needs its own element to clip on.**

- **The agent preview pane freezes `document.timeline` at 0**, so CSS animations never advance
  there and a scrolling graphic looks stone dead however correct it is. Do not chase it: read
  `el.getAnimations()[0]`, set its `currentTime` by hand and read the computed transform back.
  That proves the keyframes, the distance and the wrap without needing a clock (2026-09-29).

- **A running app serves the overlay files from a bundle fixed at startup** (2026-09-29), so
  editing `backend/public/js/*` changes nothing on screen until it restarts. Two rounds of
  "still overlapping" went into a watermark fix that had been correct on disk the whole time.
  To tell in one step: a brand-new file in `public/js/` comes back 404, and `touch`ing a served
  file leaves its `Last-Modified` alone. **Check a graphic change on a throwaway backend
  (`PORT=3918` with temp data dirs), never against the app the operator is running** — and note
  the installed `current/backend/public` can be an older build than the one being served, so
  comparing against it proves nothing.

- **The team list vanished a second after fading in** (beta.20 to .22, found by the user in OBS).
  `.tl-stage.fading .tl-card { opacity: 0; animation: fade-in forwards }` has the same
  specificity as the `.settled` rule that forces the end state, and comes later, so once
  `.settled` removed the animation the cards fell back to opacity 0. Now
  `.tl-stage.fading:not(.settled) .tl-card:not(.settled)`. My test checked at 150 ms and at the
  set switch, never in between: **check an animated graphic after its settle timer too.**

- **Boards that shrink to fit measure their cards**, so a card the operator dragged down read
  as overflow and shrank the whole board. `fitToStage()` in teams, analytics, prev and
  standings now runs inside `window.RovLayout.asDesigned()`, which takes the moves off for
  the synchronous measurement (transitions off) and puts them back before any paint.
- **A background tab (and possibly OBS with a hidden source) does not run transitions on
  time**, so the 400 ms "is anything outside its clipping box" re-check read stale positions.
  It also runs on `transitionend` of a part's `translate`/`scale`.

- **The draft banner clips its contents** (`overflow: hidden`, to keep its light sweep inside
  the frame), so a part dragged out of it vanished. `overlay-layout.js` sets
  `data-layout-overflow` on a clipping group only while a part is actually outside it, which
  unclips it and hides its `::before`/`::after` sweep (unclipped, it slides past the banner's
  ends). **And the slots have `transition: all`**, so every refresh slid moved parts in from
  their old places: the first layout is applied under `data-layout-settling` (transitions off),
  with a layout read forcing the style while it is set.

- **`"yyyy"` writes the Buddhist year under th-TH.** The app runs with a Thai culture, so
  `DateTime.Now.ToString("yyyy-MM-dd")` gave `2569-09-28`. Anything stored or compared uses
  `CultureInfo.InvariantCulture`; only text shown to people should follow the language (found
  in S3, 2026-09-28). The backup file name in Settings (`rov-overlay-backup-{DateTime.Now:yyyy-MM-dd}`)
  still follows the culture: not fixed, since a Thai year in a Thai user's file name is harmless.
- **Do not run anything in `../rov_pickban_overlay`.** Its `npm start` rebuilds its
  `build/` and opens its `data/tournament.db`.
- **The Browser pane's `preview_start` by name runs v2.** It reads `.claude/launch.json` from the
  workspace root (the parent folder), whose only entry starts `rov_pickban_overlay`, not from
  `rov_overlay_v3/.claude/`. On 2026-09-15 asking for a v3 preview entry started v2 on port 3000
  instead; it was stopped within a minute (v2's `build/` rebuilt from unchanged source, only
  `data/tournament.db-shm` touched, no data written). To look at an overlay, open the URL of a
  server that is already running; never start one by name here.
- **To UI Automation, a window with an Owner is not a top-level window.** The confirm
  dialog (`Owner` = the main window) is listed *underneath* the main window, not among the
  desktop's children. Searching the desktop's children for it finds nothing, which reads
  exactly like "the button never opened a dialog". Look for `ControlType.Window`
  descendants of the main window instead (`scripts/uia.ps1` does).
- **PowerShell variable names ignore case.** A function parameter named `$scope` hid the
  script's `$Scope` (the `TreeScope` type) inside that one function, so
  `$Scope::Descendants` became null there and worked everywhere else.
- **Icon glyphs as raw characters vanish or get mangled.** Perl's and sed's `\u` in a
  replacement means "uppercase the next character", which turned `\uE80F` into `E80F`.
  Write escapes by hand, or rewrite with Node.
- **WPF's implicit usings leave out `System.IO`** (it clashes with `Shapes.Path`), so
  `MemoryStream` and `File` need `using System.IO;`.
- **The TextBox template must not set scrollbar visibility** on `PART_ContentHost`, or
  no TextBox (the log box included) can ever scroll.
- **A closed ComboBox shows the selected item's `ToString()`, not its
  `DisplayMemberPath`**, with our own ComboBox template. The position picker showed
  `RovOverlay.Desktop.ViewModels.PositionChoice`. Every choice type overrides
  `ToString()` to return its label; do the same for any new one.
- **`vpk` builds its feed from whatever is sitting in `releases/`.** A rehearsal build
  left in that folder goes out with the real one, and users are offered a version nobody
  meant to ship. Clear the folder before packing a release, and accept that the first
  release therefore has no delta to build against.
- **Never run the installer from inside the agent session.** That session is sandboxed:
  writes to `%LOCALAPPDATA%` and `%APPDATA%` are redirected into
  `AppData\Local\Packages\Claude_*\LocalCache\`, so Setup records container paths in the
  shortcuts it creates. The desktop shortcut ends up with a target inside the container
  and an icon path outside it, which Explorer draws as a blank page. Worse, the session
  cannot detect any of this: reads fall through, so both paths look identical and equally
  present from in here. Build the installer here; let the user double-click it.
- **Backslashes disappear when a script is written through a shell heredoc.** The command
  text is JSON-encoded before the shell sees it, so `\\` arrives as a single `\`, and
  JavaScript then reads the `\s` and `\p` of `.\scripts\pack.ps1` as plain letters. This
  file twice ended up telling the reader to run `.scriptspack.ps1`. Write anything
  containing Windows paths with the editing tool instead, or build the character with
  `String.fromCharCode(92)` as the glyph fixer does.
- **A window shown before `Application.Run()` pumps messages is never created at all.**
  `OnStartup` is raised inside `Run()` but *before* the message loop starts. The licence
  dialog was asked for there, and being `WindowStyle=None`, `ShowInTaskbar=False` and
  `CenterOwner` with no owner yet, it never materialised: `ShowDialog()` waited for an
  answer from a window that did not exist. 3.0.0 installed, started, and sat as a healthy
  process with no window. Show the main window first and let anything modal own it.
- **A handler that sets `Handled = true` can hide the failure completely.** The startup
  exception path showed a toast, and a toast needs a window. Before the window exists,
  write the failure to `%APPDATA%\RovOverlayTool3\startup-error.log`, show a plain
  `MessageBox` (no `Loc` — it may be what broke) and stop.
- **`--snapshot` proves a screen renders, not that the app starts.** It deliberately skips
  the first-run licence, so the one path every new user takes was the one path never run
  in seven milestones of verification. `scripts/smoke.ps1` launches the built app and
  fails unless a real visible window appears; `-FreshLicence` does it as a new user.
  Run it before any release.
- **`execFileSync` blocks Node's event loop**, so a server in the same script cannot
  answer while a child process runs. A local notice feed served that way looked exactly
  like a broken notice service: the app's request went unanswered until its own 15-second
  timeout. Use `spawn` and await the exit.
- **Velopack has to run before WPF opens anything.** WPF generates its own `Main` from
  App.xaml, so ours lives in `Program.cs` and `<StartupObject>` picks it. `vpk pack`
  checks this really happened: "Verified VelopackApp.Run() in ... Program::Main".
- **A v2 database can be in WAL mode**, and its newest rows live in the `-wal` file.
  Copy the database and its `-wal`/`-shm` aside and open the copy: opening v2's own
  file would replay the log and write to the folder we promised never to touch.
- **A `Style` attribute plus a `<TextBlock.Style>` element on the same control is a
  compile error, not a merge.** Put `BasedOn` inside the inline style instead.
- **`PathFigure` / `PolyLineSegment` do not take bindings** the way a normal element
  does; the bracket connectors are `Polyline`s bound to a `PointCollection`.
- **`BackendHost.BackendDir` must be found even when the app only attaches** to a
  server someone else started, or screens that read files shipped with the backend
  (the Guide) come up empty in development.
- **Setting `DataContext` on an element that also binds through the outer one blanks the
  field silently.** `DataContext="{Binding Player}"` next to `Text="{Binding Player.Name}"`
  resolves as `Player.Player.Name`: no error, just an empty box. Set the DataContext, then
  use plain property names.
- **A second ItemsControl pulled over the first with a negative margin does not line
  up.** Picks were drawn that way at first and simply never appeared. One list whose rows
  carry everything in the row is the fix.
- **Pages opened on top (tournament, team) must unsubscribe** from
  `AppServices.DataChanged` and `Loc.Changed` in `IClosablePage.OnClosed`, or every page
  ever opened keeps reloading itself for the rest of the session.
- **Rows are updated in place by id, never rebuilt**, when a change is pushed from
  elsewhere: rebuilding would throw away an inline editor someone is typing in (the same
  rule as v2's `deferWhileEditing`).
- **`RenderTargetBitmap` renders nothing behind the content**, so the window's root
  border carries the background brush itself, or snapshots come out transparent.
- **The job object kills the backend at once if the app crashes**, before
  `lifecycle.ts` can flush. A normal close is graceful; a crash can lose the last
  150 ms of state. Accepted: the alternative is a server squatting on port 3000.
- **Backend changes from v2:** `package.json` (Electron removed, version 3.0.0-dev),
  `server.js` (lifecycle hook), `server/index.ts` (app-info route),
  `server/store/live-state.ts` (`flushState`), `tests/media.test.ts` (its installer
  guard now reads `scripts/pack.ps1` instead of electron-builder), plus
  the new files named in §6. Everything else is byte-for-byte v2.
- **The bundle's backend version must be the build's version** (found 2026-12-07). Overlays reload in OBS
  only when `/api/app-info` reports a new version after an update, and it reads `backend/package.json`. Betas
  never bumped that file, so 3.4.0-beta.1 to beta.4 all said 3.3.1 and OBS kept the old overlay code after
  every beta update. `pack.ps1` now runs `npm pkg set version=$Version` in the staged backend; the repo's
  `package.json` and the csproj `<Version>` are only what a dev run reports.
- **A click gives keyboard focus too** (found in 4.0.0-beta.2, 2026-12-28). A focus ring shown on `IsKeyboardFocused`
  alone stayed as a white edge on whatever was last clicked (the rail button of the open screen). `FocusRing` now
  also needs `Ui.KeyboardCues`, set on Tab or an arrow key and cleared by any mouse press, for every window
  (`Ui.WatchKeyboardCues` in `App.OnStartup`).
- **WPF animates at 60 fps by default** (found 2026-12-28 on a 180 Hz monitor, where every animation looked choppy).
  `App`'s static constructor raises `Timeline.DesiredFrameRate` to 240, so each monitor runs at its own rate. The
  screen fade also starts only after the new screen is built and drawn (`PageHost_TargetUpdated`); started at once,
  building a big screen ate most of its 140 ms.
- **Button corners never rounded** (found 2026-12-28). The button templates read their radius with
  `{Binding (core:Ui.CornerRadius), RelativeSource={RelativeSource TemplatedParent}}`, which never applied, so every
  button was square whatever the style said. `{TemplateBinding core:Ui.CornerRadius}` works.
- **Snapshots run one at a time.** Two `--snapshot` runs started together wait on each other's snapshot mutex and
  neither finishes; script them in a loop.
- **A storyboard paused before its first tick still draws the base value** (found 2026-12-28 in the app audit). The
  screen fade did `Begin`, `Pause`, `Seek(0)` and resumed later; until the clock's first tick the screen drew at full
  opacity, so Home and Overlay flashed in whole for one frame, went blank, then faded. Now the page is hidden with
  plain values (`Opacity = 0`, `Y = 10`) after `Remove`, and the storyboard begins later at Background priority.
- **Test windows used to share the operator's settings** (fixed 2026-12-28). A `--port` run read and wrote the real
  `%APPDATA%\Nuzka4\settings.json` and took the `Nuzka4.Desktop` mutex, so it said "already open" beside the user's
  Nuzka 4. Now it keeps settings in `%TEMP%\Nuzka4-test-<port>` (`TestRun`, `AppSettings.UseTestRoot`), takes
  `Nuzka4.Test.<port>`, never looks at Nuzka 3's folder, and WebView2 already used `%TEMP%\Nuzka4-WebView2-<port>`.
  A fresh port shows the licence once. Driving a real window: UI Automation `Select()` on a rail button does not run
  its Command (a click on the already-open section), posted `WM_LBUTTON*` messages do not click WPF buttons (posted
  `WM_MOUSEMOVE` does hover), and popups are their own windows, so capture them by their own handle.
- **A style sheet cannot simply reuse the draft bar's `::before`/`::after`** (found 2026-12-28). overlay.css sizes them
  as sweep lights with `!important` (left, width, top, height, z-index, animation), and overlay-layout.js adds
  `visibility: hidden !important` whenever a part sits outside the bar (`[data-layout-overflow]`, which a top-centre
  event name triggers). Riso's paper needs `!important` on its own geometry and `visibility: visible !important`.
  Screenshot style checks over a grey backdrop: a cream bar on a white page looks missing.
- **No-logo team names outrank style sheets** (found 2026-12-28): `.team-logo-score[data-nologo] .team-name` (0,3,0)
  beats `html[data-style="x"] .team-name` (0,2,1); a sheet must write `.team-logo-score .team-name`.

---


## 10. Supporter keys (planned 2026-09-27; S1 done the same day)

**Why.** The user wants income from the app without selling it, which the free licence
forbids for others and which would mean selling Garena/Tencent's hero art. The model is
Spectra's (Valorant): the app stays free with every feature; a paid **supporter** plan
removes a watermark from the overlays and adds perks. Supporters pay for the maker's
branding going away, never for game content. A paid "Pro" copy (`../rov_overlay_pro`) and
then a login system (Supabase, Discord/Google) were both considered the same day and
dropped: **the user chose keys only, no accounts and no server.**

**Design.**
- A key carries its own data and an **Ed25519 signature**: key id, supporter name, plan,
  expiry date, e.g. `RVS1-....`. The app holds only the **public** key, so checking is
  **offline**, with nothing of ours online. A broadcast never depends on the internet.
- The **backend** checks keys (Node's built-in `crypto`, no package): signature, then
  expiry. The key is stored in the user data folder; an API saves, reads and removes it;
  `supporter: true/false` reaches the overlays over the existing socket.
- **Watermark** lives in `public/js/overlay-size.js`, which every overlay already loads, so
  all ten get it from one place; a page may move it with a data attribute. Looks can only
- **`closeDatabase()` leaves `getStores()` holding statements bound to the closed handle** (2026-12-27). Anything
  that closes and reopens the database (going back at start, tests) must call `closeStores()` in `store/index.ts`.
  Making `getStores()` rebuild itself on a new handle looked tidier and broke `socket-guard.test.ts`, which uses
  exactly that stale handle to make a command fail.
- **Closing the last connection to a WAL database checkpoints it and deletes the `-wal`** (2026-12-27). A test of the
  2026-09-28 case (rows only in the WAL) must copy `tournament.db` and its `-wal` while the connection is still open,
  as a killed process leaves them; copying after `close()` finds the rows already in the main file.
  be confirmed by the user in OBS.
- **Settings** gets a Supporter section: key box, "Supporter: <name> until <date>",
  remove, and a button to the maker's page. A reminder 7 days before expiry; after expiry
  the watermark returns and nothing else changes.
- **Key generator** (`make-key --name "Team X" --months 12`) runs on the maker's PC. The
  **secret key never enters this repo**, which is public: it lives in the maker's profile
  folder, with a backup they keep themselves. Lose it and no new keys can be made that
  existing apps accept.
- **Sharing.** Offline keys cannot count PCs, so the "2 PCs" the user wanted is a licence
  term, not something the app enforces. What helps: the supporter's name shows in the app,
  and a **revoked-keys list** (key ids in the public repo, next to `notices.json`) is read
  when online, so a leaked key can be switched off.
- **Payment** starts as PromptPay checked by hand, key sent by the maker. Later a gateway
  (Opn/Omise or Stripe) can issue the same keys automatically; the app does not change.
- **Honest limit:** the source is public, so someone who codes can remove the watermark.
  Spectra has the same limit; supporters pay mostly to support the maker.

**Built in S1 (2026-09-27).**
- Key: `RVS1-<base64url JSON {v,id,n,p,i,e}>.<base64url Ed25519 signature>`, about 215
  characters. The signature covers the prefix too. Whitespace is stripped before checking,
  because keys arrive through LINE and email. `e` is the last valid day, **Bangkok time**
  (`expiresAt` = 23:59:59.999 +07:00).
- `domain/supporter.ts` is pure (`readKey`, `checkKey`, `signKey`) and holds the maker's
  **public** key. Tests swap it with `useVerifyKeyForTests`, **deliberately not an env var**:
  an env override would let anyone self-sign keys without touching the code.
- `store/supporter.ts` keeps `supporter.json` (the key) and `revoked-keys.json` (last
  downloaded list) in the data folder. Only a key that works today is saved; a bad or
  expired paste never replaces a good key. A download that is not a JSON array (offline,
  404, captive portal) leaves the old list in force, so going offline never un-revokes.
- API: `GET /api/supporter` (no token, never returns the key), `PUT` `{ key }` (400 with
  `code`: format / signature / expired / revoked and a readable `error`; renamed from
  `problem` in S3 so `ApiException.Code` picks it up), `DELETE`.
  Socket event **`supporter`** on connect and on every visible change; overlays use it in S2.
- `startSupporterWatch()` runs from `start()` only (tests never reach the network):
  revoked list from `REVOKED_LIST_URL` (`revoked-keys.json` at the repo root) every 6 h,
  expiry re-check every hour.
- **The maker's secret key is at `%USERPROFILE%\.rov-supporter\signing-key.pem`**, made
  with `node backend/tools/supporter-keys.js init`, which refuses to overwrite it. Keys:
  `make --name "Team X" --months 12` (or `--until YYYY-MM-DD`); `read <key>` checks one.
  The tool signs with the compiled `build/` code, so run `npm run build` first. A test
  asserts no private key ever appears in `supporter.ts`.
- `revoked-keys.json` is not on GitHub until the repo is pushed; until then every fetch
  404s, which is harmless.

**Built in S2 (2026-09-27).**
- The watermark is created and styled by `public/js/overlay-size.js`, which all ten
  broadcast graphics load after the script that declares `socket`. Styles are injected
  from there because broadcast pages share no stylesheet. Text **"Powered by Nuzka"** (user, 2026-09-28; before that "Nuzka · by LazyAF", and "ROV Overlay Tool · by
  LazyAF", 23px bold (21px in the draft banner), pure white with a dark shadow, the logo at full strength and 2.8 × the text height (64 px in corners, 59 in the banner, the height of the red ban slots) with a 0.55 em gap (was 15px at 60% in beta.1, then 19/17px at 85%; the user asked twice for bigger and brighter), `pointer-events: none`, scaled 4/3 at 1440.
- **It starts hidden** and appears only when the `supporter` event says inactive. Showing
  it first would flash it on a supporter's stream every time OBS loads a source. The flip
  side: an overlay that never reaches the server shows no watermark, which is acceptable
  because such an overlay shows nothing else either.
- Position is bottom-right unless `<body data-watermark>` says otherwise. Checked with
  `elementsFromPoint` on all ten pages at 1920x1080 (2560x1440 for `/overlay-1440`):
  bottom-right sat on red player 5's name on the draft overlay; `/result` uses `bottom-left`
  (empty lower part of the red side panel). The stage graphics all keep 62px or more of
  bottom padding, so bottom-right is clear on them.
- **Corner placement follows the data** (2026-09-28, after the user saw the mark on the last
  row of a finished 32-team standings table, whose "All teams" panel reaches the bottom edge).
  `placeWatermark()` in `overlay-size.js` tries the corners (`<body data-watermark>` first,
  else bottom-right; then bottom-left, top-right, top-left) and scores each: area of
  **content** under the mark (+8 px) x 1000, plus area of **panels** under it. Content = text
  measured by its letters (`Range.getClientRects`, because a footnote's box can span the screen
  while its words fill a third of it), IMG/SVG/CANVAS, and boxes under a quarter of the screen
  with a fill, picture or border. Panels = painted boxes from a quarter to 90% of the screen
  (the table card); bigger is the stage backdrop and ignored. First score of 0 wins, else the
  lowest. Opacity-0 elements count (entrance animations). Runs 300 ms after load, at 2.5 s,
  600 ms after any content change (MutationObserver childList/characterData; not attributes,
  so moving the mark cannot retrigger it), on resize, and when the mark is shown.
  **Test trap:** my iframe-based checks ran a cached older `overlay-size.js` and measured a
  shorter table than the real page; trust only checks on the page itself at 1920x1080.
  Verified that way on a throwaway server with a seeded 32-team single-elim (finished, "Final
  standings / All teams"), a 32-team group stage and a live match: every graphic clear; the
  32-team table forced to the bottom edge sends the mark top-right. The draft overlays keep the
  banner. Logo 2.8 x the text (64 px in corners, 59 in the banner = the ban slots' height).
- **Draft overlays: inside the banner** (user's request, 2026-09-28, replacing an
  "above the panel" spot from the same day). `/overlay` and `/overlay-1440` mark
  `.pick-section` with `data-watermark-slot`; `overlay-size.js` then puts the mark inside it
  (17px, right-aligned 336px from the right edge, `top: 41px; translateY(-50%)`: just left
  of the red ban slots, its middle on theirs). Inside the panel, the container's 4/3 scale
  carries it to 1440. **Layout pixels tied to the banner; move them if it changes.**
  `overlay.js` never rebuilds `.pick-section`, which is why appending into it is safe.
- **The logo is part of the mark** (user's request, 2026-09-28): `<img>` of
  `watermark-logo.png` then a `<span>` with the text, inside the one `.rov-watermark` flex
  row, 1.45em tall (25px in the banner, 28px in corners) at 85% like the text, with a drop
  shadow. Being a child, it hides with the mark: no second element for a key to miss. Two
  earlier tries the same day were dropped: 84px behind the tournament name, then 150px at 60%
  behind the score's VS (that one needed `z-index: -1` inside `.match-center`, a stacking
  context, to stay under the score; worth knowing if a logo ever goes back there).
- `watermark-logo.png` is the app icon's shield with the dark tile cut away (kept: pixels
  with `luminance + 200 × saturation` above ~140, i.e. the gold and silver), cropped to
  169x175. Made once from `app-icon.ico`; remake it the same way if the icon changes.
- Tests: every `/overlay*` route and `/result` (derived from `PAGES`) loads
  `overlay-size.js` after its own script; the watermark starts hidden.

**Built in S3 (2026-09-28).**
- Settings, second section (under Language): the hint, a status line with a gold star when
  active, **Remove key** (confirm first, `danger`), a paste box with a placeholder and
  **Use this key**. Errors are toasts in the app's language by `code` (`Supporter.Err.*`).
  **Become a supporter** is hidden while `SettingsViewModel.SupporterPageUrl` is empty,
  which it is until the maker has a page.
- `AppServices` listens to the `supporter` socket event (`Supporter`, `SupporterChanged`).
  Status is null until the server speaks, and the screen says "waiting" rather than "no key".
- **Reminder:** a toast, never a dialog, when an active key has 7 days or fewer left or a key
  has run out, at most once a day (`AppSettings.SupporterRemindedOn`, invariant date).
- Dates show as `2 Oct 2026` / `2 ต.ค. 2569` via `SupporterDates.Show` and `Loc.Instance.Culture`.
- Disclaimer (`Settings.Disclaimer`) under About, in the same words Spectra uses for Riot.
- Verified: snapshots of no key, 5 days left (Thai) and expired (English), with the toasts;
  then `scripts/uia.ps1 -Action set-text` (new) and clicks in a live window against a
  throwaway backend on port 3000: bad key → error toast; a key wrapped over three lines →
  accepted with the thank-you; Remove → confirm → gone. The user's real data folder was
  never written.

**3.2.0-beta.1 built locally 2026-09-28, not published** (`pack.ps1 -Version 3.2.0-beta.1 -Channel beta`,
no `-Publish`): `releases/RovOverlayTool3-beta-Setup.exe` and `-beta-Portable.zip`, notes in
`docs/release-notes/3.2.0-beta.1.md`. The portable copy passed `smoke.ps1`; the bundle holds
`supporter.js` and the watermark, and neither the key tool nor the secret key. `package.json` and
the csproj still say 3.1.2 (pack passes the version to dotnet only); bump both before a real release.
The user is trying it with a one-month test key. **3.2.0-beta.2** (same way, 2026-09-28) moves the draft overlay's watermark into the banner with the logo behind the title; not smoke-tested because the user's installed app held the single-instance lock, and only overlay files changed since beta.1 passed. **3.2.0-beta.3** (2026-09-28): the logo moves behind the score at 150px; same build, same caveat. **3.2.0-beta.4** (2026-09-28): the logo becomes a small shield inside the mark, before the text. **3.2.0-beta.5** (2026-09-28): the app is renamed Nuzka.

**Support screen, in the app (2026-09-28, user's request instead of a web page).**
- Sidebar item **Support** (heart, ``), docked just above Settings: `ShellViewModel.SupportItem`,
  `SupportViewModel` / `SupportView`, `--page Support`. Settings' "Become a supporter" button is
  now always shown and selects it (`shell.NavigateTo("Support")`); `SettingsViewModel` takes the
  shell for that. `SettingsViewModel.SupporterPageUrl` is gone.
- The key box, status line and remove button moved out of Settings into **`SupporterPanel`**
  (`ViewModels/SupportViewModels.cs`); Settings and Support each hold one and bind `Supporter.*`.
- The screen: lead line, your key, what you get, price, how to get a key (four steps and a
  **Get a key** button), questions, the Garena/Tencent line. Text in `Loc.Supporter.cs`.
- **What the maker fills in** lives in one file, `Services/SupporterOffer.cs`: `MonthlyPrice`
  (the label only), `YearlyPrice`, and **`ShopUrl`**, the deployed key shop. Empty
  `ShopUrl` leaves the button disabled, reading "Buying opens soon". Changing any of these
  needs an app update. (A PromptPay-QR-and-send-a-slip version existed for an hour on
  2026-09-28; the user found it too complicated, and its QR/contact fields and the csproj
  `Assets**` rule are gone.)
- Verified by snapshots in both languages. The Settings button was not clicked in a live
  window: the user's installed app held the single-instance lock.

**Key shop, `cloud/` (S5, built 2026-09-28; deployed the same day to `https://nuzka-keys.nuzka.workers.dev` with the Stripe *sandbox* key; `SupporterOffer.ShopUrl` points there. /buy verified to 303 to a `cs_test_` Checkout. **The user made a test purchase in beta.7 on 2026-09-28: key shown, pasted, watermark gone in OBS.** **Live since 2026-09-28**: `STRIPE_SECRET_KEY` is a *restricted* live key (`rk_live_`, Checkout Sessions: Write only, which was enough), and /buy returned a `cs_live_` Checkout. A real purchase + refund is still to be done).** User's choice after comparing
Stripe, Opn/Omise and GB Prime Pay: **Stripe** (sole proprietors allowed in Thailand;
PromptPay 1.65%, Thai cards 3.65% + ฿10; hosted Checkout, so no payment page of our own).
- A Cloudflare Worker, plain ESM and Web Crypto only (runs under `node --test` too):
  `GET /buy?lang=` creates a Checkout Session (`mode=payment`, PromptPay + card, THB
  `PRICE_SATANG`, a custom field for the name on the key, `metadata.product =
  nuzka-supporter`, `metadata.months`) and 303s to Stripe. `GET /done?session_id=` fetches
  the session **from Stripe with the secret key** and only signs when it is paid, ours, THB
  and at least the price; unpaid shows a self-refreshing waiting page; unknown ids 404.
- **No database.** Key id = first 12 hex of SHA-256(session id); issued = the Bangkok date
  it was created; expires = + `metadata.months`; Ed25519 is deterministic, so a session
  always yields the same key. Lost key: reopen `/done`. Refund: `supporter-keys.js
  shop-id cs_...` gives the id for `revoked-keys.json`.
- **The signing secret now also lives in Cloudflare** (`SIGNING_KEY_PEM` Worker secret), next
  to `STRIPE_SECRET_KEY`. cloud/README.md says what to do if either leaks.
- PromptPay cannot be a Stripe subscription, so it stays one payment per month; the app's
  7-day reminder is what brings people back. Card subscriptions are possible later.
- Tests (`cloud/test/shop.test.js`, 11) fake Stripe and check, above all, that a shop key
  passes the app's own `readKey` from `backend/build`; also same-key-on-reload, HTML in
  names, unpaid, wrong product/currency/amount, bad and unknown ids, Stripe errors kept off
  the page, the exact /buy request, Thai dates. Pages were looked at in a browser, desktop
  and phone width, and the copy button clicked.
- **Next, needs the user:** a Stripe account (test key first), a Cloudflare account,
  `wrangler login / deploy / secret put` in their own terminal (cloud/README.md), then
  `ShopUrl` in the app and a test purchase with card 4242... before the live key.

**Before S1-S3 can ship:** the user sees the watermark in OBS; the key shop is deployed and a
test purchase works; the commits are pushed, which also publishes `revoked-keys.json`.

**Price: ฿159 a month** (user, 2026-09-28), in `SupporterOffer.MonthlyPrice`; no yearly price yet, so the yearly row is hidden (`ShowYearly`). Keys for it: `make --name "..." --months 1`.

**Not decided yet:** a yearly price (Spectra: EUR 15/25/40 a month; Thai guess THB 99-199
a month or 990-1,990 a year), watermark text and corner, perks beyond the watermark, and
whether the free licence should require shared modified copies to keep the watermark
(changing it bumps `LicenceVersion`).

**New app icon (2026-09-28, user's artwork).** A white, round-headed figure in a black-and-red
ink swirl with a red crown. The source WebP already had a transparent background, so it was
only cropped square (1123 px) and resized with WPF (`HighQuality` scaling) into:
`backend/public/images/app-icon.ico` (PNG entries 16-256 px; the exe icon via the csproj and the
installer icon via pack.ps1), `backend/public/images/watermark-logo.png` (128 px, the mark in the
overlay watermark, replacing the gold shield), and `docs/brand/nuzka-logo-1024.png` /
`-512.png` (masters; 512 is small enough for Stripe's branding upload). At 16 px the artwork
turns into a red-and-black blob, so **16, 20 and 24 px use `docs/brand/nuzka-icon-small.png`**:
the cream face and the red crown cut out of the artwork (largest red shape in the crown box;
the face flood-filled from its middle with its holes filled), the crown stacked just above,
a 26 px dark outline round the face so it shows on light backgrounds, and the eyes grown
by 11 px so they survive at 16 px. 32 px and up keep the full artwork (user's request).

## Installer wizard (2026-10-05)

`Nuzka-<channel>-Setup.exe` is no longer Velopack's bare splash. `scripts/build-setup.ps1` (called by
`pack.ps1`) compiles `scripts/setup-wizard/Wizard.cs` into a small WPF wizard (Welcome, Select Destination
Location with Browse, Installing, Finish with "Launch Nuzka"), dark gradient look modelled on the user's
reference screenshot, and appends Velopack's own Setup.exe to it. The wizard extracts that and runs it with
`--silent --installto <dir>`, so Update.exe and auto-update are unchanged. Cost: +0.5 MB.
- Compiled with the .NET Framework `csc.exe` that ships with Windows (C# 5, no SDK/NuGet; no net48 reference
  assemblies on this PC). Don't use `?.`, `$""`, `=>` members in that file.
- Preview without installing: `publish\setup-wizard\NuzkaSetupWizard.exe --preview [--page N --snapshot <abs path>]`.
- **Untested end to end**: never run an installer inside the agent session. The user must install the built
  `Nuzka-win-Setup.exe` from Explorer and confirm: it installs, shortcuts appear, "Launch Nuzka" works, and
  that a silent Velopack install does not already start the app itself (then Launch would open it twice).
- Program Files is refused as a destination (per-user install, auto-update writes there).

- 2026-10-05: wizard gained a License Agreement page (LICENSE.md embedded, plain text, Next disabled until accepted). Pages now: Welcome, License, Destination, Installing, Finish.

- 2026-10-05: LICENSE (.md/.txt, root and backend/) now defines non-commercial: ads, donations, sponsors and entry fees (incl. prize pools funded by them) are allowed; charging for Nuzka itself is not.

### Text styling and your own text in the overlay editor (2026-10-05, 3.3.0-beta.10, draft overlay first)

User's request: every text part adjustable on every page, and text parts the operator can add on the edit screen.
Answers: all four groups of settings, fixed text only for added text, draft overlay first.
- **Storage:** inside the part's layout entry, `entry.tx` (`TextStyle` in `server/domain/layout.ts`: `t` wording, `f` font,
  `z` px, `w` weight, `c` colour, `a` align, `ls` letter spacing, `tt` case, `oc`/`ow` outline, `sc`/`sb`/`sx`/`sy` shadow) and
  `entry.k` for a part the operator added (`text-N`, up to 30). An entry with only `tx` or `k` is kept. Sanitised field by
  field (fonts through `sanitizeFontFamily`, text cut at 200, control characters dropped by char code). No new socket event:
  `updateLayout` carries it, so undo, reset-all and the OBS echo work as before.
- **Applied by `overlay-layout.js` on every page that loads it, editor or not:** one generated `<style>` of
  `[data-layout="k"], [data-layout="k"] * { ... !important }` rules, groups before their children so a part styled on its own
  wins; wording sets `textContent` on parts with no child elements and puts it back (MutationObserver, microtask) when the
  page rewrites it; the original is kept in `data-nz-orig` to restore. Custom parts are `.nz-custom-text` divs appended to
  `[data-layout-host], .overlay-container` (the 1920x1080 stage, so 1440p scales them), centred by `translate: calc(-50% + x)`.
- **Editor:** Layout tab, new Text section for any selected part (groups cascade to the text inside), **+ Add text** above the
  parts list, Delete on added text. Fonts list shared with the Style tab through `RovStyleEditor.fontLists()`;
  `overlay-fonts.js` now exposes `window.RovFonts` so a part's imported font gets its `@font-face`.
- **Checked in the browser** on a throwaway backend (draft and 1440): add, style, reword a label, persist, OBS view, delete +
  undo, reset all. 512 tests pass.
- **Limits, on purpose:** alignment only shows on multi-line text or boxes wider than their letters; text the page fills in
  itself (team names, timer) is reworded in Style/Control, though a style applies to it fine; font size is absolute px.
- **Next:** other pages. A page needs `data-layout-host` on its 1080p stage (only `.overlay-container` is found today) and its
  parts already have `data-layout` names; until then "+ Add text" is disabled there but styling existing parts works.

**All pages (2026-10-05, 3.3.0-beta.11):** the first beta only found `.overlay-container`. `STAGES` in `overlay-layout.js` now lists every
page's 1080p stage (`.result-container`, `.pv-stage`, `.st-stage`, `.mu-stage` incl. team drafts/team card, `.tl-stage`, `.an-stage`,
`.bc-stage` for scene/vs/lower third/scoreboard), so text styling, wording and **+ Add text** work on all thirteen overlay pages. Each
stage is 1920x1080 and (at 1440p) carries the page's own `scale(4/3)`, so added text scales with it. Checked in the browser on all
twelve non-draft pages: text lands exactly at the stage centre; style and wording applied on four of them. `tests/layout.test.ts`
now fails if a new page with a `data-layout-scene` has no stage in `STAGES` (or a `data-layout-host`). The "Next" item above is done.
Not checked: a real 1440p render of each non-draft page (the draft was).

### Animated background on every page, and an off switch (2026-10-05, 3.3.0-beta.12)

User's request: the animated background can be disabled and left transparent, and every page that lacks it gets it, except the draft
overlay and previous picks/bans.
- **Server (`domain/broadcast.ts`):** `BACKGROUND_SCENES` now also lists `result, teams, standings, matchup, team-drafts, team-card,
  analytics, lower-third, scoreboard` (page scene names; `starting|brb|ending` stay the three looks of /overlay-scene). `enabled` is
  stored only in a scene's own override (`SceneBackground`), never globally, and "All pages" patches strip it, so one page's switch never
  touches another. `effectiveBackground()` adds `enabled`, defaulting to `BACKGROUND_ON_BY_DEFAULT` (starting, brb, ending, vs: what
  already had it). **Every other page defaults to OFF**, because they have always been transparent over the scene/game; turning them on
  was a deliberate choice, and lower third and scoreboard in particular are strips over the game.
- **Pages:** `overlay-broadcast.js` `createBackground` honours `enabled === false` (stops drawing, hides the canvas, sets
  `body.nz-bg-off`, which hides `.bc-shade`); `backgroundFor` mirrors the server default. New `public/js/overlay-bg.js` (loaded, with
  motion-core and overlay-broadcast, by the nine pages without their own canvas) adds a fixed full-page `#nz-bg` canvas at z-index -1, so
  at 1440p it simply fills the 2560x1440 page. Draft and previous picks do not load it (a test says so).
- **Editor:** Style tab, new **Animated background** section on every page except those two: Show checkbox (per page; for
  /overlay-scene it follows `?scene=`), Applies to (This page / All pages), Style, Colours (palette), Quality, New pattern. The desktop
  app's own background controls (BroadcastViewModel) are untouched and do not have the off switch yet.
- Checked in the browser on a throwaway backend: standings off by default, on/off/style round-trip with the server, waves render behind
  the stage; break scene on by default, off hides canvas and shade, only that one scene changes. Tests assert the editor's style/palette
  lists equal the server's and that exactly the right pages load the script.

### Bug: colours on Standings, Head to head, Team picks and Team card did nothing (2026-10-05, 3.3.0-beta.13)

User: "team card red and blue doesn't work". Cause: the Style tab offers blue/red/accent/text/label on those four pages, but only `overlay.js`
(draft) and `overlay-prev.js` ever copied `state.theme` into the `--ov-*` custom properties; the four pages kept the `:root` defaults in their
CSS, so a colour set in the editor changed nothing (it was invisible since the Design screen moved into the editor). Fix: `overlay-fonts.js`
(loaded by every broadcast page, already listening to `stateUpdate`) applies the theme colours, including `--ov-blue-rgb`/`--ov-red-rgb`, on
the scenes in its `THEMED` list. A test in `broadcast.test.ts` derives the expected pages from the editor's page table, so a page given
theme colours there without applying them fails. Checked in the browser on all four pages: setting blue/red/accent in the editor changes the
page's variables. Not a fix for the side: `?side=blue|red` on Team card still follows the team on that side of the on-air match.

### Text effects (2026-10-05, 3.3.0-beta.14)

User asked for gradient fill, glow, entrance animation and looping effects as options on all text. Added to `TextStyle` (`g1`/`g2`/`ga` gradient,
`gc`/`gs` glow, `en`/`ed`/`edl` entrance, `lp`/`lt` loop; entrances `fade up down left right pop blur`, loops `pulse shimmer float flicker`),
sanitised in `domain/layout.ts` (a gradient needs both colours; timing is dropped without its effect).
- **Rendering (`overlay-layout.js` `textRule`):** gradient = `background-clip: text` with a transparent fill on the part itself; a shadow or glow on
  gradient text is a `drop-shadow` filter on the part (a text-shadow would show through the transparent letters), otherwise a text-shadow list (glow =
  two zero-offset layers). Shimmer is a second moving gradient layer over the colour. Entrance uses fill-mode `backwards` (so it never pins a transform
  afterwards); entrance and loop run together as a comma list. They use `transform`/`opacity`, so they compose with the layout's `translate`/`scale`.
- **Editor:** Text section gets Gradient, Glow, Entrance (+ Preview button, which replays it) and Loop. **Limits:** an effect overrides any animation the
  page already gave that part; the entrance plays on page load or Preview, not when OBS merely shows the scene (needs "Refresh browser when scene becomes
  active"); a gradient on a part that holds other elements applies to the text inside as one fill.
- Checked in the browser on a throwaway backend: all four on added text and on an existing part, clearing the gradient, reset, OBS view. Test added.

### Release 3.3.0 (2026-10-05)

Published as Latest: https://github.com/LazyAF-zZzZ/nuzka/releases/tag/v3.3.0 (commit `6d8969d`; `Nuzka-win-Setup.exe` has the new wizard, installers and
update packages attached). Rolls up betas 3.3.0-beta.1 to 3.3.0-beta.14: the six broadcast pages, per-page colours, animated background on every
page with an off switch, text styling and effects, custom text, the installer wizard and licence page, the clarified licence, and the colour fix on
Standings / Head to head / Team picks & bans / Team card. Notes in `docs/release-notes/3.3.0.md`. 518 backend tests passed; the installer was NOT run
end to end by Claude (rule: the user installs it from Explorer). **Not done:** the update notice in `notices.json` (push only after confirming the release
installs and updates cleanly).

### Operator UI polish: theme pass (2026-10-06, UNRELEASED)

`desktop/RovOverlay.Desktop/Theme/Theme.xaml` only, plus swapping four hardcoded colours in views for brushes. No behaviour change.
- **Tokens:** spacing (`Space1`-`Space5` doubles, `Pad1`-`Pad5` thicknesses) and type (`FontCaption` 11, `FontBody` 12.5, `FontHeading` 14, `FontTitle` 18). Nothing uses them yet; new and touched views should, and older views converge as they are touched.
- **Brushes:** `OnGoldBrush` (#15120B, text on gold), `GoldHoverBrush`, `RedBorderBrush` replace literals in Theme, ControlView, HeroPickerView, MainWindow, TeamsView.
- **Contrast:** `MutedColor` #7A808A -> #8A909A. The old value was 4.5:1 on Surface0 but about 3.7:1 on Surface3, under WCAG AA for 11px labels. Every muted label gets slightly lighter, which is intended.
- **Keyboard focus:** a gold ring or bar now shows on the combo box, sidebar items, segmented control, plain radios, link buttons and list rows. Buttons, text boxes and checkboxes already had it.
- **Checked:** builds clean; Home, Control and Teams rendered with `--snapshot` against a throwaway backend on port 3918 (stopped by PID). Keyboard focus visuals were NOT exercised by hand (a snapshot cannot Tab): worth one Tab-through by the user.
- **Next:** empty states, on-air accent line, density of ControlView / TeamProfileView / TournamentView.

### Operator UI polish: empty states (2026-10-06, UNRELEASED)

New `Views/Controls/EmptyStateView` (icon, title, hint, optional primary action; set `ActionText` + `ActionCommand` together or neither). Replaces the one-line muted
text on Home ("Create your first tournament", action New tournament), Teams (action New team), Draft history, Bracket and Analytics. History, Bracket and Analytics
got an `EmptyTitle` property beside the existing `EmptyText` (which is now the hint), because their empty state has two causes ("nothing yet" vs "filter matches nothing")
and the title differs. `Home.Empty` and `Teams.Empty` strings were split into `*.EmptyTitle` / `*.EmptyHint`, English and Thai; the Thai wording is Claude's, worth a read by a Thai speaker.
Not touched: the "nothing matches your search" lines on Home and Teams (no next step to offer) and Tournament's inline empty lines (small, inside forms).
Checked: builds clean; Home (EN and TH), Teams and Analytics rendered with `--snapshot` on a fresh throwaway backend. Draft history and Bracket empty states were NOT rendered (they need a tournament open).

### Operator UI polish: on-air accent line (2026-10-06, UNRELEASED)

`MainWindow.xaml`: a 2px gold line along the bottom of the title bar, bound to the same `BannerOnAir` as the ON AIR badge (the overlay is visible to viewers), fading in over 150 ms and out over 250 ms.
Not hit-testable, so window dragging is unaffected. Checked: builds clean; Control snapshot on a throwaway backend shows the line while ON AIR. The off state (Banner > Hide) and the fade were NOT exercised: a snapshot is one frame.

### Operator UI polish: Control density (2026-10-06, UNRELEASED)

Control was already folding Team setup and Sound. The bulk was the Scenes card, with lower thirds, countdown, background (target, style, palette, reroll, quality) and five wording fields all open at once.
Now: lower third and countdown stay open (used during the broadcast) with 1px dividers between them; the background and the scene wording sit under a new folded **Appearance** section
(`BroadcastViewModel.ShowAppearance` / `ToggleAppearanceCommand`, strings `Scenes.Appearance` / `Scenes.AppearanceNote`, EN and TH), closed by default and not remembered between runs, like the other folds.
The folded content moved verbatim (re-indented only); no bindings changed. Checked: builds clean; Control rendered at 1360x1700 on a throwaway backend with the section folded.
The expanded state was NOT rendered (a snapshot cannot click): open Appearance once and confirm the style, palette, quality and wording fields all show and still save.
Not done: the Draft timer card and the two side panels (already dense by design, and the live core of the screen), TeamProfileView and TournamentView.

### Operator UI polish: team Statistics layout (2026-10-06, UNRELEASED)

`TeamProfileView.xaml`, Statistics tab only. The tab was already split from Profile; the crowding was the hero tables: Picks, Bans and Banned-against sat three across, each with about 200 px of
fixed number columns, leaving the hero name about 100 px at the 1040 px minimum window width. Now two to a row: Picks | Bans, then Banned against | Players, then Opponents full width.
Card contents are unchanged; they only moved.
**Trap (cost a repair):** the first scripted edit located each card's closing tag by a substring search, which also matched deeper-indented `</Border>` lines and cut the Players and Opponents cards short,
and a regex meant for the opening tag stripped a `Grid.Column="1"` from two headers. The file had no git or backup, so the cards were rebuilt from the original text. Match closing tags on a newline-anchored,
exact-indent string, or edit by hand, and check every header's Grid.Column afterwards.
Checked: builds clean; Statistics tab rendered at 1040x1300 for a team with no games (all five cards in their empty state, headers aligned). NOT checked: the rows with real data (hero rows, opponent rows,
player chips) since the throwaway backend has no finished drafts. Open a team with history and look at them once. Profile tab unchanged and not re-rendered.

### Operator UI polish: Tournament density (2026-10-06, UNRELEASED)

`TournamentView.xaml` and `TournamentViewModel.cs`. Teams, Details and the match session were already laid out sensibly, and Teams and Details already fold. The one large always-open block that is set up once rather than used
during a match was **OBS sources for this tournament** (a row of URL boxes per source, plus a hint). It now folds like Details: `ObsOpen` / `ToggleObsCommand`, remembered between runs through
`Settings.IsOpen/SetOpen` under the key `tournament.obs`, **closed by default**. The hint text moved inside the fold. Nothing else on the screen changed.
Checked: builds clean; a tournament with two teams rendered at 1040x900 on a throwaway backend, OBS card folded. The unfolded state and the persistence were NOT exercised (a snapshot cannot click): open it once,
confirm the links show and copy, close the app, reopen, and confirm it remembers.
Edit method: exact, unique-match string replacements only, after the regex/index mishap recorded under "team Statistics layout" above.

This completes the first density pass over the three big screens (Control, TeamProfile, Tournament). Still open from the UI list: spacing/type tokens are defined but unused by the views; contrast and focus work covered only the theme.

### Operator UI polish: spacing tokens adopted, and an empty-state bug fixed (2026-10-06, UNRELEASED)

**Tokens.** Surveyed the views before touching them: about 600 `Margin`/`Padding` attributes, almost all one-sided ("0,10,0,0", "8,0,0,0"); only about 14 are uniform. XAML cannot build a `Thickness` from the `Space*`
numbers, and the spacing in use is 6/8/10/12/14 (14 alone 27 times), not the 4/8/12/16/24 scale the tokens were defined with. Chosen with the user: swap exact on-scale uniform values only, no visual change, and
rewrite the comment in Theme.xaml to say all this. Done: `Padding="24"` -> `Pad5` (5 places), `Padding="16"` -> `Pad4` (2 places) in Bracket, DraftHistory, Home, MainWindow, TeamProfile, Teams, Tournament.
`Space*`, `Pad1-3` and the `Font*` tokens remain defined and unused. Snapping the off-scale values was offered and declined: it would shift every screen 1-2 px and need a visual review of each.

**Bug fixed (mine, from the empty-state work).** On Bracket and Draft history the `EmptyStateView` was a non-last child of a `DockPanel`, so it docked to the left edge instead of centring, and its hint ran to the
content edge. Both views now put the empty state and the scroll area in one `Grid` cell. Found only because this pass rendered those two screens, which the empty-state entry above had said were unchecked.
Lesson: any `Visibility`-switched sibling inside a `DockPanel` docks left unless it is the last child; use a `Grid`.
Checked: builds clean; Home, Teams, Control, a tournament, Bracket (empty), Draft history (empty) and a team profile all rendered on a throwaway backend. NOT checked: Bracket and Draft history WITH data after the wrap
(the `ScrollViewer` is now inside a `Grid`, which should not change it; the draw could not be driven from the test script). Open a drawn bracket and a tournament with drafts once.

### Title-bar update pill says "Update" (2026-10-09, UNRELEASED)

The gold pill in the title bar that appears when a downloaded update is ready showed the version ("v3.3.1"); it now says **Update** / **อัปเดต** (`Update.Button`, `MainWindow.xaml`). The version is still in the hover tooltip
(`Updates.Status` = "Version X is ready...") and in the update dialog's title. The four strings that told the operator to press "the version number in the title bar" (`Update.Hint`, `Update.Ready`, `Update.ReadyToast`,
`Update.LaterNote`, EN and TH) now say the Update button. Checked: builds clean. NOT rendered: the pill only exists while an update is downloaded and waiting, which a test backend cannot produce; see it at the next real update.
The Thai wording is Claude's. The release notes and any published notice that say "version number in the title bar" would be stale; none were searched for.

### 3.3.1-beta.1 built locally, NOT published (2026-10-09)

`pack.ps1 -Version 3.3.1-beta.1 -Channel beta`, no `-Publish`: `releases/Nuzka-beta-Setup.exe` (125 MB) and `Nuzka-beta-Portable.zip`, plus the full and delta `.nupkg` (delta from 3.3.0-beta.14 is 1 MB).
Carries everything from the 2026-10-06 UI polish entries and the Update-button label. Notes in `docs/release-notes/3.3.1-beta.1.md` (Thai first, as the others). The csproj and package.json still say 3.3.0 (pack passes the
version to dotnet only).
Not smoke-tested and not installed by Claude (rule: the user installs from Explorer). **The Update button cannot be seen from this build alone:** the feed is GitHub Releases only (`GithubSource`, no local feed), so an installed
beta.1 shows the pill only once a newer beta is on GitHub. To see it: install beta.1, set Settings > update channel to beta, then publish a 3.3.1-beta.2 (`-Publish`, a public prerelease on the beta channel) and wait for the check or use Check now.

### 3.3.1-beta.2 PUBLISHED as a GitHub pre-release (2026-10-09), for testing the Update button

`pack.ps1 -Version 3.3.1-beta.2 -Channel beta -Publish`: https://github.com/LazyAF-zZzZ/nuzka/releases/tag/v3.3.1-beta.2, pre-release, not draft. Assets: full and delta `.nupkg`, `releases.beta.json`, `Nuzka-beta-Setup.exe`,
`Nuzka-beta-Portable.zip`. Identical to beta.1 apart from the version. **Latest on the repo is still v3.3.0**; the stable channel does not see it. Only copies with Settings > update channel = beta are offered it.
**Fix in `pack.ps1`:** the upload never passed `--pre`, so a published beta would have become the repo's Latest release and left the stable channel looking for its update files in a beta release. It now passes
`--pre true` for the beta channel. Earlier betas were never published, so this had not bitten.
**Consequence of packing beta.2 in the same `releases/` folder:** `releases/Nuzka-beta-Setup.exe` and the Portable zip are now the beta.2 build; the beta.1 installer file no longer exists locally
(its `.nupkg` does). An installed beta.1 can still update to beta.2 by the delta. Someone without beta.1 installed needs a beta.3 to see the button: install beta.2, then publish beta.3.
Notes `docs/release-notes/3.3.1-beta.2.md`. The git repo has uncommitted work, so the `v3.3.1-beta.2` tag on GitHub points at the last pushed commit, not at this build's source.

**Update button confirmed by the user (2026-10-09):** installed 3.3.1-beta.1, switched Settings > Which versions to "Test versions too", pressed Check now, and the gold **Update** pill appeared in the title bar
for 3.3.1-beta.2. First try failed only because the channel was still on "Finished versions". Not yet seen by the user: pressing the pill / the update dialog / installing it. The fold, focus-ring and empty-state work in the entries above is in the same
beta.1 build, so it can be checked in that installed copy.

### Operator UI: Valorant Tracker-inspired look, phase 1 (2026-10-09, UNRELEASED)

User asked for the look of the Tracker Network "Valorant Tracker" Overwolf app (seen through computer use) in the **operator app only**, **keeping gold as the accent** (chosen over switching to red, which would have collided
with red = red side and red = destructive). Logos, rank badges and artwork are not copied.
`Theme.xaml` only, plus one view: surfaces re-tinted from neutral grey to blue-black (Bg #080C12 up to Surface3 #1E2B3A, borders #18222E / #293647, text and muted greys blue-shifted; Muted #8793A3 is 4.6:1 on Surface3, so
the contrast fix holds); cards and buttons and inputs squared off (card radius 6 to 3, button and input 4 to 3); new `TabUnderline` RadioButton style (muted, white when active, 2px gold bar) used for the team page's Profile / Statistics.
The segmented control stays for small in-card choices. No literal colours existed in the views, so nothing else needed touching.
Checked: builds clean; Control, Teams, Home and a team's Statistics tab rendered on a throwaway backend. NOT done and NOT looked at: the other screens (Analytics, Settings, Guide, Support, Hotkeys, Bracket, dialogs), the
overlays (out of scope), and how it reads for a long session. Candidate next steps if the user likes it: big-number stat tiles on Home and Analytics, a tinted hero card on the team page, underline tabs on other pages.
Backups of the pre-change Theme.xaml and TeamProfileView.xaml are in the temp folder (`*.pre-navy.bak`, `*.pre-tabs.bak`); the repo has no commit of the earlier state.

### Operator UI: Tracker-inspired look, phase 2 (2026-10-09, UNRELEASED)

Asked to apply the same look to the other operator screens (overlays excluded). The palette and the squarer corners live in `Theme.xaml`, so they already reach every screen; this pass **checked each one** and added the one
view-level piece that fits. Rendered on a throwaway backend at 1360x900 with nothing broken: Home, Analytics, Hotkeys, Guide, Support, Settings, a tournament, its Bracket (empty) and Draft history (empty); Control, Teams and
a team's Statistics were checked in phase 1. Only the team page has page-level tabs, so it is the only place for `TabUnderline`; the Home All/Active/Finished switch and the Settings choices stay segmented (they filter
or toggle inside a page).
New `CardHero` style (Card fill with a gold tint fading out over the first ~45%), used on the two cards about what is live: Home "On air now" and the tournament's "Match session". Gold on one or two cards per page only.
NOT checked: the dialogs (confirm, update) and the Support/Settings screens scrolled below the fold; screens with real data (analytics rows, bracket cards, drafts, hotkey conflicts) since the throwaway backend has none.
The red "another program is holding this key" lines on Hotkeys in the snapshot are the user's own running Nuzka holding the keys, not a style problem. Not done from the earlier list: big-number stat tiles on Home/Analytics
(they need real data to judge).

### 3.3.1-beta.3 PUBLISHED as a GitHub pre-release (2026-10-09)

`pack.ps1 -Version 3.3.1-beta.3 -Channel beta -Publish` (user's request). Pre-release, Latest still v3.3.0. Carries the Tracker-inspired navy theme, tabs and hero cards (phase 1 and 2 entries above) on top of beta.2.
Notes: `docs/release-notes/3.3.1-beta.3.md`. Not installed or smoke-tested by Claude. As before, the GitHub tag points at the last pushed commit, not at this uncommitted source; the installers carry the right code.

### Supporter plans: 3 months ฿430 and 1 year ฿1,650 (2026-10-09, NOT deployed, NOT released)

User asked for two more prices beside ฿159 a month. Code and tests done; **the live shop has not been touched**.
**Worker (`cloud/`).** `PLANS` in `src/worker.js`: `month` 1 month ฿159, `quarter` 3 months ฿430, `year` 12 months ฿1,650. Prices come from `PRICE_SATANG`, `PRICE_QUARTER_SATANG`, `PRICE_YEAR_SATANG`
(defaults the same, `wrangler.toml` lists them); `MONTHS` and `PRODUCT_NAME` are gone. `/buy` with no or an unknown `plan` shows a chooser page (`planPage` in `src/pages.js`, Thai and English, savings and
per-month figures worked out from the live prices: ฿47 and ฿258 saved, about ฿143 and ฿138 a month); `/buy?plan=...` makes the Stripe session with `metadata.plan`. Stripe prices are inline `price_data`, so nothing to
set up in the Stripe dashboard.
**The rule that matters:** at `/done` the key's length comes from the plan's table entry, never from the `months` in the session, and `amount_total` must cover that plan's price. A session naming the year but
paying ฿159 or ฿430 gets 403. Sessions from before plans (no `metadata.plan`) are the 1-month plan, so every key already sold can still be recovered. 20 shop tests pass (9 new: chooser, each plan's amount, 3-month and
1-year keys accepted by the app's own verifier with the right expiry and last-day behaviour, underpayment refused, tampered months ignored, unknown plan refused, legacy sessions, price change by variable, bad price is an error).
**App.** `SupporterOffer`: `QuarterlyPrice` ฿430, `YearlyPrice` ฿1,650 (was empty, so the Yearly row had been hidden). Support screen shows Monthly / Quarterly / Yearly; **Get a key** no longer carries "· ฿159"
(`Support.BuyPrice` removed) and opens the shop's chooser, so the amount charged is always the shop's. Step 1 text mentions choosing a plan. README price and duration rows updated, `cloud/README.md` explains how prices work.
**Order of release matters:** deploy the worker first (`npx wrangler deploy` in `cloud/`, the maker's own terminal), then ship the app. A new app against the old worker would open a checkout that ignores the plan and sells
1 month for ฿159. The reverse (new worker, old app) is safe: old apps open `/buy` with no plan and now land on the chooser.
NOT checked: a real Stripe checkout for the new plans (test mode first, per `cloud/README.md` step 3, card 4242 4242 4242 4242, once per plan); the chooser on a phone; how PromptPay behaves for ฿1,650.

**Tags (2026-10-09).** `v3.3.1-beta.3` was moved to `5f08fc6`, the commit matching its build (built 22:12, committed 22:18, only PLAN.md edited between). `v3.3.1-beta.2` was left on `1f59418` on purpose:
it was built from an intermediate working tree (UI polish and the Update label, before the navy theme, tabs and hero cards) that was never committed, so no commit matches it and its "source code" zip is stale.
The installers and update packages on both releases carry the right code. `main` is pushed (`b9a0b93`).

### 3.3.1 built locally, NOT published, waiting on the key shop (2026-10-09)

User asked to make the latest beta a full version **including the new supporter prices**. Versions bumped to 3.3.1 (csproj, backend package.json and lock), notes `docs/release-notes/3.3.1.md` (Thai first), 518 backend tests pass,
`pack.ps1 -Version 3.3.1` built `releases/Nuzka-win-Setup.exe` (125 MB) and the full and delta `.nupkg` (delta from 3.3.0 is 1 MB). Contents = beta.3 plus the supporter plans (commit `b9a0b93`).
**Gate before publishing: the live shop must be the new worker.** Checked 2026-10-09: `GET /buy` on `nuzka-keys.nuzka.workers.dev` still redirects straight to a Stripe checkout (old worker, no chooser), so it has NOT been deployed.
(That check created one real unpaid checkout session; nothing charged, it expires in 24 hours. Do not poke `/buy` on the old worker again.) `wrangler` is not installed or logged in on this PC, so the maker deploys from `cloud/`
(`npx wrangler deploy`). After deploying, `/buy?lang=en` returns the chooser page (HTTP 200, contains `plan=quarter`) instead of a redirect; only then publish: push `main` first (GitHub makes the tag from the default branch),
then `pack.ps1 -Version 3.3.1 -Publish`, then a heads-up in `notices.json` once the release is confirmed to install and update cleanly.
Still unverified: a real Stripe checkout for each new plan (test mode, `cloud/README.md` step 3); pressing the Update pill and installing (only the pill appearing was seen); the user's own smoke of the exact Setup.exe.

### Release 3.3.1 (2026-10-09)

Published as Latest, stable channel: https://github.com/LazyAF-zZzZ/nuzka/releases/tag/v3.3.1 (commit `c0aad3f`, tag target `main`, pushed first). The exact files built and tested locally were uploaded, not rebuilt, because `pack.ps1` refuses to
repack a version that is already in `releases/`: `vpk upload github --channel win --tag v3.3.1 --publish true --pre false`, then the Nuzka-named Setup and Portable added with `gh release upload` and the pack-id-named
copies removed, as `pack.ps1 -Publish` does. Assets: full and delta `.nupkg` (delta from 3.3.0 is 1 MB), `releases.win.json`, `RELEASES`, `Nuzka-win-Setup.exe`, `Nuzka-win-Portable.zip`; sizes match the local build.
Contents: the supporter plans (1 month ฿159, 3 months ฿430, 1 year ฿1,650), the Tracker-inspired navy theme, empty states, folds, tabs and hero cards, the Update button label, focus rings. Notes `docs/release-notes/3.3.1.md`.
Before publishing: the live key shop was confirmed to be the new worker (`/buy` returns the plan chooser, HTTP 200, all three plans and the savings) after the maker deployed it. 518 backend tests and 20 shop tests passed.
**Not done:** the update notice in `notices.json` (push only after confirming 3.3.1 installs and updates cleanly from 3.3.0); the user's smoke of the exact Setup.exe; a real Stripe checkout for each new plan was asked for
but not seen by Claude; pressing the Update pill and installing has still only been seen as far as the pill appearing. The beta releases (`v3.3.1-beta.2`, `beta.3`) remain published as pre-releases on the beta channel.

**3.3.1 update notice pushed (2026-10-09, user's request).** `notices.json` gained `update-3-3-1` (Thai and English, level info, link to the release), `minVersion` 3.2.0 to `maxVersion` 3.3.0 inclusive, so it reaches
3.2.x and 3.3.0 but not 3.3.1 or its betas, and expires 2026-11-30. The text says to update "from the button in the title bar (it shows the version number)" because those apps still show the version on that button.
It was pushed before the user had confirmed 3.3.1 installs and updates cleanly from 3.3.0, at their instruction. There is still no 3.3.0 notice in the feed (it was never pushed), so people on 3.2.x get 3.3.1's text only.

**3.3.1-beta.2 release deleted (2026-10-09, user's request).** `gh release delete v3.3.1-beta.2 --cleanup-tag`: the pre-release and its tag are gone from GitHub (the tag was the one left on `1f59418`, a commit that never matched its build).
beta.3 and 3.3.1 are untouched; Latest is still v3.3.1; `releases.beta.json` on beta.3 still reads. A copy still installed on beta.2 updates to beta.3 by the delta as before. Someone going straight from beta.1 to beta.3 may now download the
full package instead of a delta chain, since the beta.2 delta file is gone. The beta.2 packages remain in the local `releases/` folder (gitignored) if it ever needs republishing.

### Draft bar theme file and bar animations (2026-11-26, UNRELEASED, version not bumped)

User's request: "make draft bar able to import and export theme with animation". Asked what "animation" covers; the user chose
**new bar animations too**, and **embedded fonts**. Prompted by a one-event theme (Mae Sai Games 2569) built from the existing
background slot; its files are outside the repo in `rov overlay project/maesai-games-2569/` (skin PNG, its HTML source, and
`maesai-draft-theme.json` exported with this feature).
- **Bar animations: `state.draftFx` `{ pick, ban, glow, sweep }`** (`DRAFT_FX_OPTIONS` / `sanitizeDraftFx` in `domain/settings.ts`,
  carried over). Pick entrance default|flip|zoom|slide|fade, ban default|drop|shake|fade, card glow off|pulse|breathe, light sweep
  off|slow|fast. `default`/`off` match no CSS, so an old state file draws what it always drew. Socket `updateDraftFx` (patch; an
  unknown value resets that key). `overlay.js` `applyDraftFx` mirrors them onto `body[data-fx-*]` and adds the `.fx-sweep` layer to
  `.pick-section` (from JS, not in both HTML files, same reason as the position icons); the CSS is the last block of `overlay.css`.
  Pick/ban variants replace `heroPickIn`/`banStampIn` on the same child elements and stay under `ANIM_CLEANUP_MS`. The glow runs on
  `.pick-slot:not(.active):not(.picking)` so the active pulse is never replaced, and an animated box-shadow beats panels-off's
  `box-shadow: none`, so it shows on a skin.
- **Theme file: `GET /api/draft-theme`** downloads `nuzka-draft-theme-<date>.json`; **`POST /api/draft-theme`** imports one (mounted
  before the 64kb JSON parser like backups, 64 MB cap). Format in `domain/draft-theme.ts` (`nuzka-draft-theme`, version 1): the draft's
  theme keys only (blue, red, text, label, type*, logo*; not teamCard*), effective draft fonts, `layout.draft` (so text styles and their
  entrance/loop effects travel), skin switches, draft texture settings, `draftShowTag`, `draftFx`, the pictures of `overlayBottom1080`,
  `overlayBottom1440`, `textureDraft` as base64, and the imported fonts it uses. **Fonts keep their id** (`restoreFont`, as backups do),
  so `nzf-<id>` in the theme points at the right font with no remapping, and importing twice adds nothing. Installed Windows fonts are
  names only; the import reports how many are missing. Import **replaces** the look: an image slot the file lacks is cleared. Any bad
  picture or font fails the whole file before anything changes. An automatic backup (`before-restore`) is taken first.
- **GIF backgrounds**: `ImageExt` gains `gif` (`SKIN_TYPES`, `SKIN_MAGIC` GIF87a/89a, exported `IMAGE_EXTS` now also used by
  `store/backup.ts`, `overlay-size.js` EXTS, the editor's file pickers). This also lets team logos be GIF through the web uploads; the
  desktop picker still offers png/jpg/webp only. `domain/backup.ts` `readImage` takes an optional size cap.
- **Style tab** (draft page only, `PAGES.draft.fx`): **Animation** (four selects) and **Theme file** (Export…, Import… with a confirm).
- Verified: 523 backend tests (was 518; `tests/draft-theme.test.ts` adds 5: the sanitiser, editor and CSS lists kept equal to the server's,
  GIF, refused files, and an export → wipe → import round trip incl. a GIF and a font), `typecheck:web`, `npm run check`. In a browser on
  a throwaway backend: the sections render, selecting presets sets `data-fx-*`, the computed animations are `fxPickFlip`, `fxGlowPulse`,
  `fxSweep 3.6s`, the active slot keeps `activePulse`; the Mae Sai theme exported, its picture deleted, re-imported and drew correctly.
  **Not seen moving**: the browser pane does not composite animations, so how they look needs the user in OBS (refresh cache first).
  The desktop app was not touched and not rebuilt.

**Front layer and an on-air text-style fix (2026-11-26, after 3.4.0-beta.1, uncommitted when written).** User asked for a full
redesign of the Mae Sai bar using the event logo and mascot, with permission to change anything.
- **New skin slots `overlayFront1080` / `overlayFront1440`** (`SKIN_SLOTS`, `SKIN_FILES` in `overlay-size.js`, editor label
  "Front layer"): a transparent picture on `.pick-front`, a new element inside the draft banner (both overlay HTML files, z 38: over
  the cards and hero art, under the light sweep). The background plate sits behind the cards, so a frame drawn there vanished as soon
  as a hero was picked; frames, corner brackets and the mascot now go in the front plate. Theme files carry it (`THEME_IMAGE_SLOTS`).
- **Bug fixed (pre-existing since 3.3.0's text styling):** `overlay-layout.js` declared `depthOf` after `if (!editing) return;`, and
  `applyText` sorts with it, so in OBS any page with **two or more text-styled parts threw a TDZ error and no text style reached air**
  (they only worked with the editor open). Moved up beside `partByKey`; a test pins the order.
- The redesign itself is outside the repo: `rov overlay project/maesai-games-2569/skin-v3.html` (both plates, canvas),
  `v3-back-1080.png`, `v3-front-1080.png`, `maesai-draft-theme-v3.json`. It hides the tournament text (the logo badge says it), shrinks
  the team boxes to 0.85 and moves them 9px outward around the mascot, styles score/timer/title/names/ban labels, and leaves the sky
  strip's right side free for the watermark (`placeInBanner` moved it centre when the match title was put there; kept clear).
- Verified: 525 backend tests, `typecheck:web`, `npm run check`; in a browser on a throwaway backend with heroes picked and banned:
  frames stay over the art, the text styles apply without `?edit=1` (glows measured), the watermark stays at banner x 1337 across a
  fresh load, and the v3 file re-imports (2 images). Not seen in OBS; 1440p plates not made.

### Draft theme library (2026-11-26)

User asked for themes to "sync or replace built-in" and a place that keeps every theme uploaded once. Style tab > Themes now lists **Nuzka built-in** (applies an empty theme file, so the sanitisers' defaults are the one source of the default look) and every stored theme with Use / Update (write the current look over it: the "sync") / Export / Delete, plus Save current look, Import (always added to the list, then asks to use it) and Export current. Stored as `<DATA_DIR>/draft-themes/<id>.json` in the export format, with a new optional `name` field (old files read as ''). Routes in `server/http/api-draft-theme.ts`, store in `server/store/draft-themes.ts`, test in `tests/draft-theme.test.ts`. Open: listing reads every file whole (fine for a handful of themes).

### Audit fixes (2026-12-03, app UNRELEASED, version not bumped; key shop deployed by the user the same day)

From a whole-repo audit of v3. Four fixes, each with a test:
- **Bug, data loss: a merge restore overwrote current images.** `store/backup.ts` `writeImages` wrote every logo and
  overlay background in the file, deleting the current ones first, even for teams the restore skipped. A logo changed
  after the backup (say .png to .jpg) was replaced by the old one, and the team's `logo_ext` then pointed at a deleted
  file: logo gone on air. Now only logos of teams the restore added are written, and a background only when this PC has
  none. Test: "merge never replaces the logo or background of what is already here".
- **Restore is merge only.** The `replace` mode wiped every table without a before-restore backup and nothing sent it
  (desktop and `home.js` both send `mode: 'merge'`, which is now ignored). Gone: `RestoreMode`, the wipe queries, the
  replace branch in `api-backup.ts`, `report.mode` (and `Mode` in the desktop's `RestoreReport`). The rollback test now
  breaks the restore with a duplicated player slot.
- **Backups: each day's newest is kept for 14 days** beside the newest 30 (`toKeep` in `services/auto-backup.ts`). A busy
  day writes one a minute, so 30 alone covered half an hour.
- **Key shop: a price rise no longer locks old buyers out of `/done`.** `buy` writes `metadata.satang` (the price charged);
  `done` checks `amount_total` against it, and sessions without it against the `PLANS` table's price (what every key so far
  was sold at), never today's variable. Test: "a price rise does not lock out people who paid the old price".
Verified: 527 backend tests, 21 shop tests, `dotnet build` clean. Not clicked through in the app.

Then the three smaller audit findings (2026-12-04, still UNRELEASED):
- **One app version.** `APP_VERSION` in `config.ts`, read once; the three copies in `api-app-info.ts`, `api-backup.ts`
  and `auto-backup.ts` (`appVersion()`, also used by `api-draft-theme.ts`) are gone. Fallback `0.0.0`, was `unknown` in
  backup labels.
- **An unchanged draft is not rewritten.** The draft timer emits every second; `games.captureDraft` used to delete and
  re-insert ~30 slot and player rows each time. It now remembers the last write (game id + fingerprint of sides, slots,
  players) and skips an identical one unless the draft has to be locked. Safe because only `captureDraft` writes those
  rows for an existing game. Test: "an unchanged draft is not written again, a changed one is".
- **Notice links must be http(s).** `NoticeItem.Url` in `Services/Notices.cs` drops anything else, so a notice can't hand
  Windows a `\\host\x.exe` to run.
Verified: 528 backend tests, `dotnet build` clean. Not clicked through in the app.

### Known gaps closed (2026-12-07, UNRELEASED, version not bumped)

User asked to fix the known gaps left in §8. Three done, each with a test:
- **Backups keep skin pictures up to 8 MB.** `readBackup` checked skins against the 4 MB logo cap, so a bigger background
  vanished from a restore without a word. `readImageMap` now takes the cap; skins use `SKIN_MAX_BYTES`.
- **The draft theme library is in backups.** `data.draftThemes` (id -> the stored theme file as-is) within
  `MAX_THEME_BYTES_IN_FILE` (16 MB of JSON; fonts take ~32 MB, so a backup stays under the 64 MB it can still read back);
  themes that don't fit count in `draftThemesLeftOut` and the restore dialog says so in both languages. Restore follows the
  merge rule: only ids this PC lacks, each re-checked with `readDraftTheme`, a damaged one skipped, never one already here
  (`report.draftThemesWritten`). `storable` moved to `domain/draft-theme.ts` so the store can use it. No `BACKUP_VERSION`
  bump: older files simply have no themes.
- **Ending's WINNER tag waits for the series to be won.** `RovBroadcast.leader(state, bestOf)` with the best-of from
  `[BOn]` in the match title: no tag until a side has `floor(bo/2)+1`. A quick match with no `[BOn]` still shows whoever leads.
Not done, a feature rather than a fix: **the countdown still has no sound at zero and does not switch the OBS scene.**
Verified: 531 backend tests, `typecheck:web`, `npm run check`, `dotnet build` clean. Not clicked through in the app; the
Ending tag not seen in OBS.

### Layout editor panel made easier to read (2026-12-07, UNRELEASED, version not bumped)

User asked for the edit page (`?edit=1`, `overlay-layout.js` + `overlay-style-editor.js`) to be easier to understand and
use, and allowed any change. Panel only; nothing about what reaches OBS changed. Panel 360 -> 400 px, base text 13 -> 14 px.
- Header: a one-line save status with a green/red dot instead of a paragraph; the long help paragraph became a folded
  "How to use and shortcuts" list. Layout/Style tabs are a full-width segmented control under it (`aria-selected` kept).
- Layout tab: nothing selected shows an empty-state card instead of disabled X/Y boxes; the selection card holds only
  X/Y/size and the part's buttons. The text styling (about 30 rows) is four folded groups (font/colour/size, outline and
  shadow, gradient and glow, animation) under a "Text style" heading with its reset button; a blue dot marks a group that
  has values set. "Snap to guides" moved to the footer beside Undo, since it is not about the selected part. The parts
  list uses eye icons with a label. Clicking a part on the picture while on the Style tab switches to the Layout tab.
  Resize handles 10 -> 12 px.
- Style tab: every section is a folded `<details>`, only the first open, so the whole list of headings fits one screen.
  Buttons no longer wrap ("Upload…" broke into two lines in the 1080p/1440p image rows).
Verified: 531 backend tests, `typecheck:web`, `npm run check`; clicked through the draft page in Thai and the VS page in
English on a throwaway backend (`--port 3918`, temp data), no console errors. Not seen inside the app's Design screen
or OBS by the user yet.

### Image parts and groups in the layout editor (2026-12-07, UNRELEASED, version not bumped)

Why: the Mae Sai Games 2569 theme draws its mascot, logo badge and gold frames into two flat 1920x430 plates
(`maesai-games-2569/skin-v3.html`), so nothing in them can be moved, hidden or fixed inside Nuzka; every fix is a
re-render by hand. Added text (2026-10-05, above) made the theme's words editable; this does the same for its pictures.

Design (follows added text; nothing new where an existing piece fits):
- **Storage:** an image part is a layout entry like `text-N`: key `image-N` (up to 20 per page), `k: true`, plus
  `im: { e, v, l }` in `server/domain/layout.ts`: `e` the file type (`IMAGE_EXTS`), `v` a version stamp for cache
  busting, `l` the layer, `back` or `front`. `sanitizeLayoutEntry` keeps `im` only with a known type and a positive
  stamp. Position, size, hide, undo, reset all and the OBS echo are the existing `updateLayout` path, unchanged.
- **Size:** the picture is drawn at its own pixel size in 1080p pixels and the existing `s` (5%-400% since this change, corner
  handles) scales it, so the aspect is always locked. A sharp 1440p picture comes from uploading it at twice the size
  and setting 50%. No separate width/height and no stretching.
- **File:** `POST /api/layout-image/:scene/:key` (raw body, `validateUpload` + magic bytes, `SKIN_MAX_BYTES` 8 MB)
  writes `<USER_MEDIA_DIR>/layout-images/<scene>-<key>.<ext>` (scene and key are layout slugs, so the name never comes
  from typed text), removes the same part's file in another type, sets the entry and emits state. Served read-only at
  `/images/layout/` with `nosniff`, like `/images/skins`. Deleting a part keeps its file so Undo still works; the next
  upload under that key overwrites it (at most 20 files per page).
- **Where it is drawn (`overlay-layout.js`, applied with or without the editor):** inside the page's art host,
  `[data-layout-art]`, else the 1080p stage (`STAGES`). On the draft pages the art host is the banner `.pick-section`
  (attribute added in both `overlay.html` and `overlay-1440.html`), the same 1920x430 box the plates fill, so an image
  moves with the banner and 1440p gets it through the stage's `scale(4/3)` exactly like the plates. Origin is the
  centre of that box, centred by `translate: calc(-50% + x)` as added text is. **Back** is the host's first child with
  no z-index: over the background plate, under the cards, bans, logos and score (all positioned later in the banner).
  **Front** is z-index 39: over the cards, hero art and the front plate (38), under the light sweep.
- **Editor:** "+ Add image" beside "+ Add text" opens a file picker, uploads, selects the new part. A selected image
  part shows Replace picture, a Layer choice (Behind the cards / Above the cards) and Delete. Parts list names them
  "Image 1", "Image 2". Thai and English strings.
- **Theme file:** `buildDraftTheme` gains `layoutImages: { [key]: BackupImage }` (read from the files of draft entries
  that have `im`); `readDraftTheme` checks each with `readImage(.., SKIN_MAX_BYTES)` and fails the whole file on a bad
  one (the existing rule); an entry whose picture is missing loses its part. `applyTheme` writes them and stamps a new
  `v`. No `THEME_VERSION` bump: an older file has no `layoutImages`, and an older Nuzka drops the unknown `im` field
  and simply shows no image. The theme library and backups store theme files as they are, so they carry images free.
  The live layout is not in backups (it never was), so nothing changes there.
- **Tests:** sanitiser (`im` kept/dropped, layer default), upload route (bad type, bad key, file written, entry set),
  theme round trip with an image part (export, wipe, import, same picture back), and a test that both draft HTML files
  mark the art host.
- **Then, as proof:** rebuild the Mae Sai theme with the mascot (`mascot.webp`) and the logo badge (`logo.webp`) as
  image parts and the plates re-rendered without them (`skin-v3.html`).

Answers (2026-12-07): card frames and woven strips **stay in the front plate** ("a picture on every pick card" is a
later feature); **20 image parts per page, 8 MB each**; and **grouping, of Nuzka's own parts too**.

Grouping design (built-in parts cannot leave their place in the page, so a group holds no elements):
- A group is a layout entry `grp-N` (up to 20 per page; `group-N` is already the standings page's own groups) with `k: true` and `gm`, the keys of its members (up to 40,
  layout slugs, no group in a group). It has its own x/y/s/h. A part belongs to one group at most.
- `overlay-layout.js` draws an invisible, click-through box for each group in the 1080p stage, the size of its members
  together. Moving, resizing or hiding that box is the ordinary single-part path (drag, corner handles, arrows, X/Y,
  H, eye, undo), so the editor needs nothing new for it. Each member is drawn with the group's change added on top of
  its own: moved by the group's x/y plus `(s-1)` times its distance from the box centre, and scaled by the group's `s`.
  Members inside another member (the banner and a logo in it) take the change once, through the outer one.
- Member positions are measured only when a member's own entry or the membership changes, with transitions off for
  that instant (the first-load trick), so the per-second state updates on air never re-measure.
- Editor: the selection card gets a "Group" box (none / Group N / + New group). Clicking a grouped part on the picture
  selects its group; the parts list still selects a single member. Leaving a group or deleting it keeps every member
  where it is on screen (the group's change is written into each member).
- Applied in OBS too (no `?edit=1` needed), like text styles. Theme files carry groups inside `layout.draft`.

**Built (2026-12-07)**, as designed above, plus:
- **Size floor 20% -> 5%** (`LAYOUT_SCALE_RANGE`, the X/Y/size box, corner handles), for every part: the Mae Sai
  mascot file is 1195x2000 and has to be drawn ~124 px wide. A test pins the new floor.
- **Reset on an added part keeps it.** It used to send "as designed", which deleted an added text outright (bug since
  3.3.0); now it keeps `k`, `tx`, `im` and `gm` and only zeroes x/y/s/h.
- The picture element marks its layer as `data-nz-layer`, not `data-layer` (that is the editor's select).
- Pictures in a theme that lose their file are dropped on import; importing any theme deletes the draft page's
  `image-N` files first, so pictures of the previous theme never linger.
- Verified: 533 backend tests (was 531: sanitiser + upload/replace/theme round trip; `supporter.test.ts` banner
  regex loosened for the new `data-layout-art` attribute), `typecheck:web`, `npm run check`. On a throwaway backend
  (`ROV_USER_*_DIR` temp folders, port 3918, stopped by PID) in the Browser pane: upload, size/X/Y, layer switch
  (front = z 39, last child; back = first child), group of a picture and the built-in `score` moved +100/-50 and
  scaled 1.5x with both members following exactly and the score's own entry untouched, click on a grouped part
  selects the group and drags it, Ungroup keeps everything in place, Undo restores the group, `/overlay` and
  `/overlay-1440` without the editor place every part identically in 1080p units, Thai strings, no console errors.
  Not seen in OBS; the file picker itself (`+ Add image`, Replace picture) was not clicked, its route was.
- **Proof, Mae Sai v5** (outside the repo, `rov overlay project/maesai-games-2569/`): `skin-v5.html` is v3's drawing
  with the mascot and the logo badge taken out of the plates; `renderV5()` writes `v5-back/front-1080/1440.png` and
  the two parts at 2x (`v5-part-mascot.png` front layer, `v5-part-badge.png` back layer, both at 50%).
  `maesai-draft-theme-v5.json` ("Mae Sai Games 2569 v5") imported on the throwaway backend puts the mascot at
  banner x 875-1047, y 0-252 and the badge at 432-782, 0-102, exactly where the plates drew them, at 1080p and 1440p.

### 3.4.0-beta.4 built locally, NOT published (2026-12-07)

User asked for a beta with image parts and groups. `pack.ps1 -Version 3.4.0-beta.4 -Channel beta`, no `-Publish`.
Notes `docs/release-notes/3.4.0-beta.4.md` cover everything since beta.3 (`6e17d3b`): audit fixes, backups with
big skins and the theme list, Ending WINNER rule, the easier editor panel, image parts and groups.
**Before building:** `layout-images` joined `$uploadDirs` in `pack.ps1` (and the guard in `media.test.ts`, and
`.gitignore`): a dev run without `ROV_USER_MEDIA_DIR` writes added pictures to `public/images/layout-images`, which
would otherwise ship to every user. 533 tests pass. Not smoke-tested (never inside the Claude app, CLAUDE.md); the
user installs the exact Setup.exe from Explorer.

### 3.4.0-beta.5 published as a pre-release (2026-12-07, `826eb9f`)

From a whole-repo audit just after beta.4 was built (533 backend tests, 21 shop tests, `typecheck:web`, `npm run
check`, `dotnet build` all clean before the fixes). beta.4 was never uploaded and is superseded: publish beta.5, not
beta.4. Three fixes:
- **OBS reloads overlays after a beta update again.** Every 3.4.0 beta shipped a backend saying 3.3.1 (checked inside
  the beta.4 nupkg), so `overlay-size.js` never saw a new version and OBS kept old overlay code. `pack.ps1` now stamps
  `$Version` into the staged backend's `package.json` (trap in §9).
- **Undo no longer brings back the wrong picture.** Delete image-1, add another picture, Undo twice: the new upload had
  reused image-1 and overwritten the file Undo was keeping, so the restored part showed the new picture (or nothing, if
  the type differed). "+ Add image" now skips any `image-N` still in the undo history (`overlay-layout.js`).
- **Undo of "+ Add image" removes the picture again.** Found while checking the fix above in the Browser pane: the
  server's `stateUpdate` echo landed before the upload's reply, so the undo step recorded the new picture as "before"
  and Undo put it back. The entry is now taken before the upload. When the undo history holds every free name, a new
  picture still gets one (20 may exist at once). Checked on a throwaway backend: add A, delete, add B (image-2), Undo x3
  removes B, brings A back with its own picture, removes A; no console errors.
Plus §0 test count and the image-part size range corrected. Notes `docs/release-notes/3.4.0-beta.5.md` cover everything
since beta.3, like beta.4's did. Not smoke-tested here (CLAUDE.md); the user installs the exact Setup.exe from Explorer.
**Published 2026-12-07** at the user's request: `v3.4.0-beta.5`, pre-release (3.3.1 stays Latest), tag on `826eb9f`,
assets `Nuzka-beta-Setup.exe`, `Nuzka-beta-Portable.zip`, the full and delta `.nupkg` and `releases.beta.json` (beta.5
entries only). The delta is from beta.4, which no one has, so beta.3 testers download the full package (~126 MB).
Checked inside the nupkg: backend `package.json` says `3.4.0-beta.5`, the undo fix is in, no uploaded pictures. The
notices.json notice `update-3-4-0-beta-5` pushed the same day (min = max = `3.4.0`: `Versions.Compare` ignores `-beta.N`, so every 3.4.0 beta sees it, beta.5 included, and its text says so; expires 2026-12-31). Still to do by the user: install the exact Setup.exe from Explorer, and confirm
an OBS overlay reloads by itself after updating from beta.3.

### 3.4.0 released (2026-12-07)

User's call, right after beta.5, before installing beta.5 from Explorer (they were told that check had not happened).
Same content as beta.5; versions bumped by hand in `backend/package.json`, `package-lock.json` and the csproj, like 3.3.1.
Notes `docs/release-notes/3.4.0.md` are written for people coming from 3.3.1 (all of beta.1 to beta.5; beta-only fixes
such as the version stamp and picture Undo are not listed, since 3.3.1 never had those bugs). Verified before building:
533 backend tests, 21 shop tests, `typecheck:web`, `npm run check`, `dotnet build -c Release` 0 warnings. Inside the
full nupkg: backend version 3.4.0, no uploaded pictures, no replaced operator pages, node.exe bundled. The delta is
from 3.3.1, so stable users download ~1 MB. Not smoke-tested here (CLAUDE.md). No notices.json entry yet: push one only
after the user confirms 3.4.0 installs and updates cleanly.
**Published 2026-12-07 13:23** as `v3.4.0`, **Latest** (not a pre-release), tag on `32094d2`. Assets: `Nuzka-win-Setup.exe`,
`Nuzka-win-Portable.zip`, full and delta `.nupkg`, `releases.win.json`, legacy `RELEASES`. `releases/latest/download/
Nuzka-win-Setup.exe` (the landing page link) answers 200. Testers on beta.5 stay there (the beta channel has nothing newer)
until they turn off "Test versions too" or a later beta ships. Still to do by the user: install the Setup.exe from Explorer
and update a 3.3.1 copy, then push the notices.json entry for 3.3.1 users.
**beta.5 notice removed (2026-12-07, after 3.4.0 shipped):** `update-3-4-0-beta-5` targeted min = max `3.4.0`, and since
`Versions.Compare` ignores `-beta.N`, stable 3.4.0 users would have been told a test build was ready. Lesson: a notice
for a beta must be taken down before the matching stable version ships, or the app must learn to compare prerelease tags.
**3.4.0 notice pushed (2026-12-07, user's request, before their Explorer install check):** `update-3-4-0`, versions
3.0.9 to 3.3.1 (every install that updates on Update now; any 3.4.0 build, beta or stable, is outside it), expires
2027-01-31.

### Theme import guide (2026-12-07, user's request: "more pic less word")

- **Landing page:** `site/theme.html`, linked from the nav and the "ปรับดีไซน์ได้" card of `site/index.html`. Four steps,
  each a Thai line, an English line and a marked screenshot (`site/shots/theme/`). Live as soon as the Pages workflow runs.
- **In-app guide:** the same four steps under §7 of `/guide` (`backend/public/guide.html`, pictures in
  `backend/public/images/guide/`, served locally, so the no-external-links test still holds) and as text in
  `backend/docs/USER_GUIDE.md` (the native Guide screen has no images). Ships with the next version.
- Screenshots came from a throwaway backend on port 3918 plus the snapshot-mode app; the crop/mark script is not kept.
  Retake them if the title bar, the OBS popup or the Style tab's Themes section changes.

### Fix planned: sounds lost on update (3.4.1; planned 2026-12-25, reviewed twice; step 1 done; steps 2 to 5 released in 3.4.1 on 2026-12-26; see "Status 2026-12-26" and "Release 3.4.1" below)

**Bug** (confirmed, see §8): user sounds live in `backend/public/images/sounds` inside Velopack's `current` folder,
because the desktop app never sets `ROV_USER_SOUND_DIR` (`backend/server/config.ts`). Every update replaces
`current`: a sound the user added is deleted, a sound the user replaced goes back to the shipped one. The README the
app writes into that folder even tells people to put their files there (`server/domain/media.ts:45`), and the guide
sends them to v2's "ROV Tool → Open Sounds Folder" menu, which v3 doesn't have (`guide.html:347,374,974,982`,
`backend/docs/USER_GUIDE.md`).

**The catch: the fix cannot rescue files already in `current`.** The update from 3.4.0 to 3.4.1 is applied by
3.4.0's code, and that update is what wipes the folder. By the time 3.4.1 starts, the files are gone (`packages\`
keeps only the shipped nupkg, and backups never held sounds). So the only protection for today's users is to warn
them before they update, and **the very next release of 3.x must contain this fix**, or the notice becomes untrue.

**Step 1: warn 3.x users now. DONE 2026-12-25** (user approved; commit `47c429b`, id `sounds-save-before-update`,
level warning, `maxVersion` 3.4.0, live on raw.githubusercontent.com the same minute). The live English text: "If you
changed or added your own pick, ban or timer-warning sound files, the next update deletes them and puts the app's own
sounds back. Before you press Update, copy your files out of this folder to somewhere safe: %LOCALAPPDATA%\…\sounds
(paste it into File Explorer's address bar). The next version adds a sounds folder that updates never touch; put
your files back there. Never changed the sounds? Nothing to do." Thai text alongside. It expires 2027-03-31; the
version filter alone would be enough, so when 3.4.1 ships, either push the expiry out or drop it. Portable copies
keep their sounds elsewhere; `/sfx-test` shows their real path.

**Step 2: user sounds in the data folder, with a way to find it (3.4.1).**
- **Folders.** Desktop: `AppSettings.SoundDir` = `%APPDATA%\RovOverlayTool3\sounds`; `BackendHost` sets
  `ROV_USER_SOUND_DIR` to it, next to `ROV_USER_DATA_DIR` and `ROV_USER_MEDIA_DIR`. The shipped sounds move **out** of
  `public/images/sounds` into their own read-only folder (`public/sounds-builtin`, `SHIPPED_SOUND_DIR`, overridable
  with `ROV_SHIPPED_SOUND_DIR` for tests), so the old folder only ever holds the user's files. `ensureSoundDir` never
  writes into the shipped folder.
- **Per-name resolution, one route.** `findSounds()` decides per sound name: the user's `pick` in any extension wins;
  only otherwise the shipped `pick`. One route `/sounds/:file` accepts only `SOUND_FILES` × `SOUND_EXTS` (never a path
  built from the request), answers from the folder `findSounds()` chose, returns 404 for the extension that lost (so
  a user's `pick.wav` beats a shipped `pick.mp3` even for today's overlay script, which asks for `.mp3` first), and
  adds `noSniff`. Two `express.static` folders in a row would not do this. `/api/sounds` URLs carry
  `?v=<mtime>-<size>`.
- **An every-start rescue** (instead of the one-time move, which could not work: there was no untouched copy to
  compare with, and the first start after an update sees only shipped files). At each start, any file in the old
  folder `public/images/sounds` (except README.txt) whose name the user folder doesn't have yet is copied into the
  user folder, logged, and shown on `/sfx-test`. With the shipped sounds moved out, everything left there is the
  user's: people who copy their files back into the old place, or run a source build, are covered. It never moves or
  deletes.
- **A way to find the folder.** An **Open sounds folder** button next to Control → SOUND EFFECTS, opening the `dir`
  that `/api/sounds` returns (the server's folder, not one the app guesses). `/api/sounds` and `/sfx-test` say for
  each sound whether it is "yours" or "Nuzka's". The README in the new folder says "Put your files here; updates
  never touch this folder"; the old folder gets no README. The release notes / What's new and a 3.4.1 notice
  (`minVersion` 3.4.1, `maxVersion` 3.99.99) name the new place and the button.
- **Wording that changes:** the README line "whatever is missing simply stays silent" and the TEST button's "No {0}
  sound file found" become untrue (Nuzka's sound now plays); silence is the volume at 0. Fix the guide's sound
  section and its "Where your files are" table (both still name v2 menus and `%APPDATA%\rov-overlay-tool` paths),
  `guide.html:614` (the `&v=2` advice), `backend/CLAUDE.md`'s two lines about the folder, the `overlay-sfx.js`
  header comment and the `config.ts` asar comment.
- **Packaging:** `pack.ps1` copies only the three shipped sound files into `sounds-builtin` and nothing from the old
  folder (today it ships whatever is in the repo's folder, local README included), with a packaging test. Root
  `CLAUDE.md`'s throwaway-backend example gains `ROV_USER_SOUND_DIR=<temp>/sounds`.

**Step 3: the Guide screen bug found in review.** The native Guide screen reads `backend\docs\USER_GUIDE.md`
(`GuideViewModel.cs:54-55`), but `pack.ps1:88` doesn't copy `backend\docs`, and the last staged package has none, so
installed users most likely see "The guide file could not be read". Add the file to the pack list with a packaging
test; the user checks the Guide screen in the installed 3.4.1.

**Step 4: tests and checks.**
- Existing tests that change: `tournament-api.test.ts:212` (`sounds` equals `{}` with an empty folder) and `:240`
  (404 for `/sounds/pick.mp3`) now get the shipped sounds unless `ROV_SHIPPED_SOUND_DIR` points at an empty folder;
  `media.test.ts:90,139` (the shipped sounds exist; `sounds` is not an upload folder) follow the move.
- New HTTP tests: the user's file beats the shipped one; only the user's `.wav` present → `/sounds/pick.mp3` is 404
  and `/sounds/pick.wav` 200; a missing user file falls back to Nuzka's; no user folder at all still plays Nuzka's;
  `/api/sounds` says where each came from; the every-start rescue copies and never overwrites; a request outside
  the fixed names is refused. (`overlay-sfx.test.ts` only matches source text, so it can't test resolution.)
- Install test of the **real 3.4.1 build** under a throwaway pack id and folder (not a dummy app, which only proves
  Velopack leaves `%APPDATA%` alone): a sound put in the user folder survives an update to a 3.4.2 test build. Never
  on the real install.
- The user installs the 3.4.1 Setup.exe from Explorer, presses Open sounds folder, drops in a sound, and hears it in
  OBS.

**Step 5: the shipped sounds' licence, a gate for the next release of either app.** (Settled 2026-12-26: they come
from the game and the user chose to keep shipping them, like the hero portraits; see §8.) `pick.mp3`, `ban.mp3` and
`timer-warning.mp3` came from v2 (commit `162219e`, 2026-09-01, "the default sounds ship with the download") with no
recorded source, and they are in the public repo and every installer. The user says where they came from. Allowed:
CC0, CC-BY (credit recorded) or made for Nuzka; most bought "royalty-free" licences forbid sharing the raw files. If
nobody knows, they count as not shareable and 3.4.1 ships replacements (royalty-free starter sounds made or bought for Nuzka).
Whether old copies in git history matter is the user's call.

**Done when:** step 1's notice is live (done); 3.4.1 is released with steps 2 to 5; a sound placed in
`%APPDATA%\RovOverlayTool3\sounds` survives the next update on the throwaway install; the Guide screen shows the
guide in an installed copy. Then a `nuzka-3` branch is cut from `main` for later 3.x fixes.

**Status 2026-12-26: steps 2 to 5 coded, tested and released in 3.4.1 (see "Release 3.4.1" below).**
- Backend: `config.ts` has `USER_SOUND_DIR` (env, else `public/images/sounds` for source runs), `SHIPPED_SOUND_DIR`
  (`public/sounds-builtin`, `ROV_SHIPPED_SOUND_DIR`) and `OLD_SOUND_DIR`; the asar code is gone. `domain/media.ts`:
  `findSounds()` per name with `source: 'user' | 'nuzka'` and `?v=<mtime>-<size>` URLs, `soundFilePath()` for the one
  `/sounds/:file` route (`index.ts`, nosniff, `Cache-Control: no-cache`), `rescueOldSounds()` run in `start()` (never in
  `createServer`, so tests never touch the repo folder), README rewritten. `/api/sounds` adds `rescued`; the startup
  banner names the rescue.
- Desktop: `AppSettings.SoundDir`, `BackendHost` sets `ROV_USER_SOUND_DIR`; **Open sounds folder** in the SOUND EFFECTS
  card header (always visible), opening `/api/sounds`'s `dir`; `Sfx.Missing` now says neither file was found.
- Built-in sounds: the same three mp3s as 3.4.0 (byte-identical), moved to `public/sounds-builtin` by the user's
  decision (§8; generated CC0 sounds were tried first and dropped). `pack.ps1` drops `public\images\sounds`
  from the stage, keeps only those three in `sounds-builtin` (throws if one is missing) and copies
  `backend\docs\USER_GUIDE.md`.
- Wording: guide.html and USER_GUIDE.md (sound section, "Where your files live" with RovOverlayTool3 paths, the `&v=2`
  advice replaced by Refresh), sfx-test shows yours / Nuzka's own and the folder, the `overlay-sfx.js` header.
  Release notes `docs/release-notes/3.4.1.md`; version 3.4.1 in package.json, package-lock.json and the csproj.
- Tests: 540 (533 + `tests/sounds.test.ts` 5 HTTP tests + 2 packaging tests); `tournament-api` and `media` tests follow
  the move. Throwaway backend on 3918 served Nuzka's `.wav` with `.mp3` 404; `--snapshot` shows the button.
- **Not done in this session:** `backend/CLAUDE.md`'s sound paragraphs and root `CLAUDE.md`'s throwaway example
  (`ROV_USER_SOUND_DIR=<temp>/sounds`): auto mode refused edits to CLAUDE.md files, waiting on the user. The 3.4.1
  notice (`minVersion` 3.4.1, `maxVersion` 3.99.99) and the step-1 notice's expiry: drafted, need the user's yes.
- **The install test as written can't be run safely by Claude:** `AppSettings.Root` is fixed to
  `%APPDATA%\RovOverlayTool3`, so even a throwaway pack id would start the real backend on the operator's data when it
  launches, and CLAUDE.md forbids starting the app without `--port` from the Claude desktop app. What is proven: the
  backend reads the user folder (tests, throwaway backend), and Velopack leaves `%APPDATA%` alone (the NuzkaWipeTest
  run, §8). What is left for the user: install 3.4.1 from Explorer, press Open sounds folder, drop a sound in, hear
  it in OBS, check the Guide screen, and after the next update check the sound is still there.

### Release 3.4.1 (2026-12-26)

Published as Latest, stable channel: https://github.com/LazyAF-zZzZ/nuzka/releases/tag/v3.4.1 (tag on `2e041d9`, `main` pushed first; commits
`168f3a9`, `bd0ec02`, `2e041d9`). The exact files the user installed and checked were uploaded, not rebuilt: `vpk upload github --channel win --tag v3.4.1
--publish true --pre false`, then `Nuzka-win-Setup.exe` and `Nuzka-win-Portable.zip` added with `gh release upload` and the pack-id-named copies
removed. Assets: full and delta `.nupkg` (delta from 3.4.0 is 1.4 MB), `releases.win.json`, `RELEASES`, the two Nuzka-named files; sizes match the
local build. The user installed this Setup from Explorer and checked it ("good to go"). 540 backend tests.
Notice `sounds-folder-3-4-1` (`minVersion` 3.4.1, `maxVersion` 3.99.99, expires 2027-06-30) pushed in `eb022b0`; the step-1 warning keeps its
`maxVersion` 3.4.0, so 3.4.1 no longer shows it. `nuzka-3` branch cut from `main` at `eb022b0` (local only, not pushed).
**Not done:** a sound surviving the *next* update (checkable only at the release after 3.4.1).

### Data safety (2026-12-27, UNRELEASED, version not bumped)

Written so a loss like 2026-09-28 (§8 "Automatic backups") always ends restorable. Backend in
`server/services/data-safety.ts` and `server/store/db-copies.ts`; desktop in `Services/DataSafety.cs`.

- **Raw copies of the database file** in `<data>/backups/db/`: `start-<UTC>.db` at every start **before anything opens
  it**, with `start-<UTC>.db-wal` when the WAL is not empty (the newest 5 kept); `migrate-<from>-<to>-<UTC>.db` by
  `VACUUM INTO` inside `openDatabase` just before migrations run (newest 5); `before-restore-<UTC>.db` = today's files
  moved aside by Go back, never pruned. Each may have a `<name>.json` with its team, tournament and match counts.
  (A JSON backup can't cover either moment: it needs an open, migrated database.)
- **A database with a higher `user_version` than this build knows is refused**: read before any PRAGMA that writes,
  so the file stays byte-identical; `getDatabase()` throws `DatabaseTooNewError`. A failed open (too new, a failed
  migration, a corrupt file) is remembered until `closeDatabase()`, so requests don't retry it and take a migrate
  copy each time.
- **Start check, eager, only when the file exists**, before the server listens (`start()` in `server/index.ts`):
  open, `PRAGMA quick_check`, then compare teams and tournaments with the newest automatic backup's counts
  (32 to 0 = `shrunk`; quick_check passes on a stale main file). `/api/app-info` gains `db` (`none | ok | corrupt |
  migrationFailed | tooNew | shrunk`), `dbMessage` and `restore` (the go-back this start ran). "Keep as it is" on a
  shrunk database posts `/api/backup/accept-shrink`, remembered against the newest backup's name so the next real
  loss still warns.
- **Go back to this point.** `GET /api/backup/points` lists automatic backups (`kind: backup`) and raw copies
  (`kind: copy`) newest first. The desktop app stops the backend (15 s to save), starts it again with
  `ROV_RESTORE_POINT=<id>` for that one start (`BackendHost.RestartAsync`), and the backend, before opening anything,
  moves today's `tournament.db` and `-wal` aside as a before-restore copy (the `-shm` is deleted: it is rebuilt from
  the WAL), then puts a raw copy in place, or for a JSON backup fills a fresh database from it. If filling fails,
  today's files are put back. Not possible when the window only attached to a server (`--port`, `npm run dev`):
  it says so.
- **Merge restore errors in words.** A bracket drawn again after the backup clashes on `idx_matches_pos`;
  `restoreBackup` and `/api/backup/restore` now return "Nothing was added: a bracket in this backup was drawn again
  here since…" (409 for automatic backups) instead of a bare 500. The merge itself is unchanged (adds only).
- **Backups carry the overlay design.** `data.state` = `designOf(getState())` (`DESIGN_KEYS` in `domain/settings.ts`:
  theme, skin, layout, overlay size, fonts, draft tag and effects, textures, broadcast, team-list settings; never the
  live match, hotkeys, sound levels or tool switches) and `data.layoutImages` (`<scene>-image-<n>` pictures the layout
  uses, up to 8 MB raw, the rest counted in `layoutImagesLeftOut`). No `BACKUP_VERSION` bump: both optional. Going back
  to a JSON backup applies the design through `sanitizeState` and replaces backgrounds and layout pictures; a merge
  restore still leaves today's design alone. A setup with no teams and no tournaments still gets no backups at all, so
  its design isn't backed up either.
- **`state.json.bad`:** a `state.json` that doesn't parse is copied there before defaults replace it
  (`loadJson(..., { keepBad: true })`, used only by live-state).
- **Settings → Automatic backups is a timeline**: the newest 8 points, "Today 14:30 · 32 teams · 1 tournaments", what
  kind of point it is, **Go back** on each and **Add missing** (the merge) on automatic backups. There is one Settings
  screen, so it shows for everyone.
- **At start**, if the check says anything but `none`/`ok`, the app asks "Go back to Today 14:30 · 32 teams?" with
  the newest point that has data (only JSON backups for `migrationFailed` and `tooNew`: a raw copy meets the same
  schema again). Not asked in `--snapshot` runs.
- **Applying an update**: `UpdateService.IsApplying`; `App.OnExit` then gives the backend 20 s instead of 3 s to stop.
  The backup before an update is the new version's start copy.
- Tests: `tests/data-safety.test.ts` (13): `state.json.bad`; no database creates nothing; start copies and pruning; a
  migration's copy holds the old data at the old version; a failed migration is reported, not retried, and a backup
  brings the data back; a newer database refused and unchanged; a corrupt file and an earlier start copy; the
  2026-09-28 stale-WAL case (32 teams back from the start copy); accept-shrink; a regenerated bracket (clear merge
  error, nothing changed, Go back restores the old bracket); a backup restores a layout, its picture and the theme;
  the two API routes; bad ids change nothing. 553 tests in all.
- Checked on a throwaway backend (3918, temp folders): a backend killed with its rows in the WAL, a start copy with
  the WAL at the next start, and a start with `ROV_RESTORE_POINT` putting it back (`restore.ok`, today's files in
  `before-restore-*`). The Settings timeline rendered with `--snapshot --port 3918` in both languages.
- **Not verified:** the start question and Go back from the window (a `--port` window can't restart a backend, and
  the real app must not be started from the Claude desktop app): the user clicks through them on an installed beta.
  The 20 s update wait against Velopack's own wait for the process is untested.

### Nuzka 4: its own app, and the Nuzka 3 import (2026-12-27, UNRELEASED)

`main` now builds **Nuzka 4**, installed next to Nuzka 3 and never touching it. Nuzka 3 is built from the
`nuzka-3` branch.

| | Nuzka 3 | Nuzka 4 |
|---|---|---|
| Pack id, exe | `RovOverlayTool3`, `RovOverlayTool.exe` | `Nuzka4`, `Nuzka4.exe` (csproj `AssemblyName`, `app.manifest`) |
| Name, window title | Nuzka | Nuzka 4 |
| Data, install | `%APPDATA%\RovOverlayTool3`, `%LOCALAPPDATA%\RovOverlayTool3` | `%APPDATA%\Nuzka4` (`AppSettings.Root`), `%LOCALAPPDATA%\Nuzka4` |
| User sounds | `%APPDATA%\RovOverlayTool3\sounds` | `%APPDATA%\Nuzka4\sounds` (same per-name fallback) |
| Port | 3000 | 3100 (`AppSettings.DefaultPort`, `PORT` in `config.ts`, the sounds README built from `PORT`, guide, skins README, `backend/.claude/launch.json`) |
| Backend id | `rov-overlay-v3` | `nuzka-4`; the app attaches only to its own id **and** its own data folder (`BackendHost.SameFolder`; `--port` skips the folder check, it attaches to throwaway folders on purpose) |
| Mutexes | `RovOverlayTool3.Desktop`, `.Snapshot` | `Nuzka4.Desktop`, `Nuzka4.Snapshot` |
| Release repo | `LazyAF-zZzZ/nuzka` | `UpdateService.RepoUrl` = `LazyAF-zZzZ/nuzka4` (created 2026-12-28; `pack.ps1` reads the name from there) |
| Channels | `win`, `beta` | `nuzka4-win`, `nuzka4-beta`; from 4.0.0 `UpdateChannel` defaults to stable and only the beta channel reads pre-releases (until then every build was a beta) |
| Output folder | `releases/` | `releases-4/` (vpk builds deltas from whatever sits in its folder) |
| Setup | `Nuzka-win-Setup.exe` | `Nuzka4-win-Setup.exe`, `Nuzka4-beta-Setup.exe`; the wizard gets pack id, exe and name from `build-setup.ps1` (an `identity` resource), defaults to `%LOCALAPPDATA%\Nuzka4` and refuses a folder holding another app's `Update.exe` |
| Icon | the shield | the same with a small coral "4" badge (`app-icon.ico`, every size) |
| WebView2 data | – | `AppSettings.WebView2Dir` = `%LOCALAPPDATA%\Nuzka4\WebView2`, for the in-app editor |

`smoke.ps1` and `uia.ps1` look for `Nuzka4.exe` and `%APPDATA%\Nuzka4` only; `-FreshLicence` no longer sets
Nuzka 3's real `settings.json` aside.

**Bring my events from Nuzka 3** (`server/services/nuzka3-import.ts`, `Services/Nuzka3Import.cs`; offered once on
the first run that finds Nuzka 3, and in Settings → Nuzka 3 with Choose folder… and Undo import):

- **Nuzka 3's folder is only read**, by plain file copies, into `<data>/backups/nuzka3-import/<id>/incoming`. SQLite
  opens only those copies. The `-shm` is not copied. `settings.json` is never read by the backend; the desktop app
  copies only the language from it (it holds Nuzka 3's port and update channel). Nuzka 3 must be closed first
  (its mutex); Nuzka 4 never closes it.
- **What comes across:** `tournament.db` + `-wal`, `state.json` (design, texts, draft settings, `globalHotkeys`),
  `draft-themes\`, `supporter.json`, `revoked-keys.json`, `media\team-logos`, `skins`, `fonts`, `layout-images`, and
  sounds: `sounds\` first, then the old install folder's sound folder (from the `RovOverlayTool3` uninstall key) for
  names the first lacks; a file byte-for-byte equal to a shipped sound is skipped.
- **Fill** (Nuzka 4 has no teams and no tournaments): the backend restarts with
  `ROV_RESTORE_POINT=import-nuzka3-<id>`, the same restart as Go back; before anything opens, today's files move to
  `<id>/before` and the copies take their place, so the data matches exactly; `state.json` is reloaded through
  `sanitizeState`. **Merge** (Nuzka 4 has events): live, after a `VACUUM INTO` copy of the database and copies of the
  folders a merge can write to; teams and tournaments through the same merge restore as the v2 import, themes and
  fonts it lacks through the backup's own writers, sound names it has no file for, and the supporter key through
  `saveSupporterKey` (revoked list first) only when it has none. The design and layout pictures are never merged.
- **Undo import:** a restart with `ROV_RESTORE_POINT=undo-nuzka3-<id>` moves the import's items to `<id>/undone` and
  puts `<id>/before` back; nothing is deleted. It accepts the lower counts so the start check doesn't call it a loss.
- Afterwards the app offers the OBS sources list with its Copy buttons (port 3100 now), and remembers
  `ImportedFromNuzka3` for the Easy/Pro question that comes with the new shell. Slot modes for sounds don't exist
  yet, so imported sounds are just files in the sounds folder.
- **Nuzka 3 open at start:** "Nuzka 3 is open. Its hotkeys will drive Nuzka 3, not this app. Please close Nuzka 3."
  with **I closed it** and **Keep both**, asked before this app registers its hotkeys.
- Tests: `tests/nuzka3-import.test.ts` (5): a Nuzka 3 folder with its rows in the WAL is found through
  `ROV_NUZKA3_DIR`; a fill matches table for table and file for file; undo; merge adds only what is missing, a second
  run adds nothing, undo of a merge; the routes; and the Nuzka 3 folder is byte for byte unchanged (hash and mtime of
  every file) after each. 558 tests in all.
- Checked on throwaway backends (port 3918, temp folders): one backend made a "Nuzka 3" folder and was killed; a
  second, empty one prepared, restarted with the import (3 teams, `db: ok`), restarted with the undo (0 teams), and the
  source's 5 files were unchanged. Settings → Nuzka 3 rendered with `--snapshot --port 3918`. A local
  `4.0.0-beta.1` Setup was packed into `releases-4/` (not uploaded).
- A grep for `3000` outside `cloud/`, `docs/` history and `docs/v2/` finds only timeouts, limits and text that names
  Nuzka 3's own port.
- **Not verified:** installing that Setup next to Nuzka 3, the first-run offer, the hotkey message and Undo import
  clicked in a real window (the user, from Explorer); Nuzka 3 still updating after a Nuzka 4 upload, and a Nuzka 4
  beta finding the next one (needs the release repo); the registry `InstallLocation` lookup on a real 3.x install.

### Release pipeline and update QoL (2026-12-27, UNRELEASED)

**`scripts/release.ps1`, one command for either app.** `-App Nuzka4` (default) builds from `main`; `-App Nuzka3
-Root <worktree>` builds from a worktree of `nuzka-3` (`git worktree add ..\nuzka3 nuzka-3`), with that branch's own
`pack.ps1`, tests and `Updates.cs`. Every check runs and every failure is listed before anything happens; `-DryRun`
stops there with the plan printed.

| Check | Refuses when |
|---|---|
| Version | not three-part SemVer, or not this app's major (4 / 3) |
| Channel | `-Channel` disagrees with the version (a beta on stable), Nuzka 3's `win`/`beta` for Nuzka 4, `nuzka4-*` for Nuzka 3 |
| Branch | the checkout is not on `main` (Nuzka 4) / `nuzka-3` (Nuzka 3) |
| Identity | the checkout's `pack.ps1` pack id, output folder (`releases-4/` / `releases/`) or channel names are the other app's; `Updates.cs` names the wrong repo (Nuzka 3 must be `LazyAF-zZzZ/nuzka`, Nuzka 4 must not be) |
| Source | csproj / `package.json` don't say the version: stamps them (`npm version`, so the lock too) and stops for a commit and push |
| Committed, pushed | tracked changes in `desktop`, `backend`, `scripts`, `LICENSE.md`, `docs/release-notes`; HEAD not on `origin/<branch>` |
| Node | the `node.exe` `pack.ps1` would bundle is older than 22.13.0 |
| Tools, repo | no `vpk`, `gh` not logged in, the release repo unreadable, `v<version>` already released |
| Output folder | a package newer than the version (a rehearsal build); the newest older one on this channel never uploaded (the delta would build on it); the version already packed (`-UploadOnly` uploads it as it is, since vpk can't pack it twice) |

Then: backend tests, the checkout's `pack.ps1`, `vpk upload github --publish false` (a DRAFT, `--pre` for a beta,
tag pinned to the built commit), the app-named Setup/Portable uploaded and the pack-id-named copies deleted, and STOP:
the user installs the Setup from Explorer. Then `release.ps1 -Version X -Publish`: the draft goes live, a beta stays
pre-release and off Latest, a stable takes Latest, and the `notices.json` entry is printed with the right
`minVersion`/`maxVersion` (and `channel` for a Nuzka 4 beta) and a real `expires` (since 2026-12-29, audit finding 10;
before that the upload published at once). It never edits `notices.json`. `pack.ps1`
lost `-Publish` (uploading is `release.ps1`'s job) and copies the version's release notes into the bundle as
`release-notes.md`. Missing release notes are a warning, not a refusal.

**Node.** `engines` is `>=22.13` (`node:sqlite` without a flag), and `server.js` exits with a clear message on an
older Node before the database can fail on its first request.

**No update question on air.** `ShellViewModel.OnAir` = no state yet, or the overlay is visible, or a draft is under
way (`draftLabel` set; it stays set after the draft until the board is reset, so the game being played counts too).
While on air a finished download only lights the title-bar pill; the question comes when all three clear. Clicking
the pill still asks at once.

**What's new.** After an update, the first time the app is off air it shows the bundled `release-notes.md` once
(`UpdateDialog` with one button), then records `AppSettings.LastRunVersion`. A first install, or a build from the
repo (no file), records the version silently. Updates from builds without `LastRunVersion` (4.0.0-beta.1) show
nothing the first time. Pictures in the notes are not drawn yet: text only.

**Notices.** `Versions` (now `Services/Versions.cs`) compares full SemVer: `4.0.0-beta.2 < 4.0.0-beta.10 < 4.0.0-rc.1
< 4.0.0`, so a notice can reach one beta. `NoticeDto.Channel` (`stable`/`beta`, matched against
`AppSettings.UpdateChannel`) narrows a notice inside Nuzka 4. 3.x builds drop everything after `-` and have no
`Channel`, so **every notice needs `maxVersion` 3.99.99 or lower (Nuzka 3) or `minVersion` 4.0.0-beta.1 or higher
(Nuzka 4)**; `tests/release.test.ts` holds `notices.json` to that, and `desktop/RovOverlay.Desktop.Checks` (a console
project, `dotnet run --project RovOverlay.Desktop.Checks`) checks the SemVer order and reads the live
`notices.json` plus a sample Nuzka 4 beta notice through a frozen copy of the 3.x parser (identical from 3.0.10 to
3.4.1): 3.x parses it and hides the Nuzka 4 ones.

**Checked:** 563 backend tests; `dotnet build` clean (0 warnings); the checks project passes and fails when a notice
reaches both apps; dry runs for Nuzka 4 from `main` and Nuzka 3 from a throwaway `nuzka-3` worktree each show
branch, pack id, output folder, channel and repo, and refuse `-Channel win` for Nuzka 4, `nuzka4-beta` for Nuzka 3, a
beta on the stable channel, the wrong app for the checkout, 2-part and wrong-major versions.

**Not verified:** a real release (the release repo doesn't exist and `nuzka-3` isn't on origin), so the upload,
the app-named assets, the Latest re-mark and the beta-to-beta update are untested; What's new and the on-air hold
in a real window (they need an installed copy updating to a newer one); `pack.ps1` was not run after its edit.
`releases-4/` still holds the unpublished local 4.0.0-beta.1: move it aside before the first real release, or upload
it with `-UploadOnly`. A Nuzka 3 worktree starts with an empty `releases/`: copy this checkout's `releases/` into it
for a delta, or the first 3.x release from it is a full download.

### Nuzka 4 shell (2026-12-27, UNRELEASED)

The new frame around the existing screens. Old screens are re-hosted as they are; Live is today's Control
page, unchanged, so "Confirm hero before pick" and every Control shortcut behave exactly as before.

**Rail.** Home, Event, Teams, Overlay, Live, Stats, then Help, Support, Settings at the foot, with the Easy/Pro
switch under them. Event is the old tournament list, Overlay lists every OBS graphic with Copy, Open and Edit
(the same list as the title bar's OBS button), Stats is the old analytics, Help the guide. Hotkeys left the rail:
Settings has General and Hotkeys tabs. `NavigateTo` still accepts the old names (control, analytics, guide,
hotkeys, design, tournaments) and maps them to the new places.

**On air panel** (right side; folds to a strip on Live, where the Control page needs the width): what is on air now,
the next ready match with Put on air (asks first while a series is still being played), the matches coming up
(3 in Easy, 5 in Pro), and in Pro the main hotkeys and the server port and last backup. OBS status says "Not
checked" until obs-websocket is built.

**Home** reads the event on air, else the newest active one, else the newest: games played as a donut and bar,
the setup ring (four steps, empty for now), the overlay graphics, teams and players, the last finished series and
games played against the most the event can have. Pro shows the same as four figures, a results table and the
graphics. Finished series come from the new `GET /api/tournaments/:id/results` (latest played first, no draft
needed; `store/standings.ts`), tested in `tests/finish-game.test.ts`.

**Theme.** Warm charcoal surfaces, coral accent (`#FF6B57`, dark text on it), blue `#4F8DF5` and red `#E5486B`
sides; inputs and checkboxes get a stronger border, focus is a 2 px ring with a gap, disabled is 40% opacity, and
the danger button is a solid fill with white text, all for contrast. Shared button corners vary through
`Core/Ui.CornerRadius`. Charts draw with `Core/RingChart` (donut, segmented ring, half gauge).

**Checked:** 564 backend tests; `dotnet build` clean (0 warnings); snapshots of Home in English and Thai, Easy and
Pro, plus Live, Settings → Hotkeys, Overlay, Support, Teams, Stats and Help, all against a throwaway backend on
port 3918.

**Not verified:** the look (the user's call); the real window, so the rail's keyboard order, Enter in Home's search
and the mode switch while a screen is open were not clicked through; the Kanit Light weight is what WPF picked from
the embedded files, not checked against the design.

### Data QoL (2026-12-27, UNRELEASED)

Four things organisers asked for, each with its rules in the backend and a small window in the app.

**Teams from a spreadsheet** (Teams → Import from sheet; `domain/team-import.ts`, `http/api-team-import.ts`).
Paste rows from Excel or Google Sheets, or open a CSV: team, tag, then up to five players. A first row of known
headings (Team, Tag, Player, or the Thai words) is read as a header and may put the columns in any order; an empty
heading next to "Players" is a player column. Tab-separated pastes, commas and semicolons all work, and quoted
cells keep commas, quotes and line breaks. A file's encoding is detected: UTF-8 with or without BOM, UTF-16, and
anything that is not valid UTF-8 is read as cp874 (Excel's CSV on Thai Windows). `POST /api/team-import/preview`
returns the plan: every team that will be saved and every note, by sheet row: name cut to 24, tag cut to 6, a player
name cut to 24, players past the fifth left out, a row with no name, a name already higher up in the sheet, a name
already in the registry (compared without case). `POST /api/team-import` saves exactly that plan, recomputed from
the same body, so pasting the same sheet twice adds nothing the second time. Rows past 500 are reported, not read.

**A tournament sent to another PC** (a tournament's Send to another PC; Event → Import tournament;
`store/tournament-file.ts`, `http/api-tournament-file.ts`). The file is a backup of kind `tournament`
(`exportTournament` in `store/backup.ts`): the tournament, its roster and anyone in its matches, their logos, its
matches and games with drafts. No backgrounds, fonts, themes or design. `readBackup(raw, 'tournament')` reads it with
every hostile-file rule of a backup, and a full restore turns it away (and the reverse). Importing **updates**, unlike
a restore: a team is found by id, else by name without case, and takes the file's name, tag and roster; only a team
found neither way is added. "Add as new" keeps the file's tournament id when this PC does not have it, so the next
send of the same tournament is recognised (`sameId` in the preview) and offered as "Replace". Replace takes an
automatic backup first, then swaps in the file's name, roster, matches and games; it refuses while one of that
tournament's matches is on air. Match and game ids are always new, so a re-send never clashes with what is here.
Logos are written after the database commits.

**Heroes you add** (Settings → Heroes; `domain/heroes.ts`, `http/api-heroes.ts`). A name and one picture; the app
makes the 240x390 picture and the 100x100 icon (its top square) and sends both as PNG. They live in the media folder
(`user-heroes`, `user-heroes-icons`), which updates never replace, and are served under the same `/images/heroes` and
`/images/heroes-icons` URLs ahead of the built-in ones, so the overlay and every screen need no change. The name is
lowercase a-z, digits and single spaces, up to 24 (it becomes a file name, a URL and raw text in `game_slots`), and is
refused when a built-in hero has it, compared without case. The hero set is rebuilt after an add or a remove, so
`sanitizeState` keeps the new hero's picks with no restart, and `dataChanged` topic `heroes` tells the Control page
to read the list again. Removing a hero deletes its pictures; games that used it keep its name.

**A game's end time and each pick's lane** (migration 7). `games.ended_at` is set when the winner is recorded and
cleared when the result is undone. `game_slots.lane` is the row's position when the pick was made ('' for bans and
rows without one). Game 1 is created when the pairing is known, maybe days before it is played, so its `started_at`
now moves to the first hero drafted, only while the game has no draft. Games from before keep NULL and '' and show as
not recorded. Both travel in backups and tournament files (optional fields, so older files still read). The
migration runs after B1's `VACUUM INTO` copy (`migrate-6-7-*`), checked in the test.

**Checked:** 575 backend tests, of which 11 new in `tests/data-qol.test.ts` (the one failure in a worktree is
`import-v2.test.ts` checking the folder is named `rov_overlay_v3`); `dotnet build` clean (0 warnings). On two
throwaway backends (ports 3921 and 3922): 32 teams pasted with a Thai name cut, a tag cut, two reserves left out, a
duplicate and a nameless row reported, then imported, then 0 the second time; a cp874 CSV read as Thai; a tournament
sent from one to the other, edited (renamed, a team renamed with a new roster, a result), sent again and replaced:
one tournament, eight teams, the same bracket and scores; a hero added, served, and picked on the overlay state.
Snapshots in English and Thai: Teams, Event, a tournament, Settings, and the three windows (`--dialog sheet|hero|
tournament` with `--snapshot`).

**Not verified:** an added hero drawn in OBS (the user's check); the windows clicked through in the real app (paste
with Ctrl+V, Open a CSV file, Choose picture, Save and Open dialogs); a picture whose subject is not centred (the
icon is the top square of the tall picture). Hero pictures are not in backups or tournament files yet: on a new PC,
add the hero again (games keep its name). Stats does not show minutes per game or picks by lane yet: the data is
recorded from now on, the charts come with the Stats screen.

### Backend tidy (2026-12-27, UNRELEASED)

A tidy, not a rewrite: nothing viewers see changes.

**The overlay editor is in its own files.** `overlay-layout.js` keeps what runs on air (layout, groups, text styles,
added text and pictures, `STAGES`, `depthOf`) and the start-up. The editor that `?edit=1` opens moved out, code
unchanged, into four files every broadcast page loads just before `overlay-layout.js`:

| File | Holds |
|---|---|
| `overlay-layout-panel.js` | strings (English and Thai), part names, the editor CSS and side panel, status line, fit to window, text controls, `refreshPanel`, tabs, the panel's clicks and inputs |
| `overlay-layout-history.js` | `send`, `change`, Undo, text edits, add/delete text, pictures, groups |
| `overlay-layout-guides.js` | smart guides and snapping for move and resize |
| `overlay-layout-selection.js` | selecting, hover and selection boxes, drag, corner resize, the keyboard |

Each file only registers itself (`window.RovLayout.editor.<name> = function (L) {...}`); nothing in it runs when the
page loads. After `if (!editing) return;`, `overlay-layout.js` builds one shared context `L` and runs them in the
order panel, history, guides, selection. `L` carries the on-air helpers, the editor's state (`selected`, `drag`,
`undoStack`) and what each file adds for the others; `layout` and `dragKey` are reassigned in the main file, so `L`
reaches them through a getter and setter. Inside the moved code the only edits are `layout`, `selected`, `drag`
and `dragKey` written as `L.layout` and so on, and `?tab=style` now opens from the start-up. A file calls a
function from a file that runs after it through a one-line forwarder (`const select = (...a) => L.select(...a)`).
Types: `RovLayoutEditorContext` in `types/web.d.ts`. `window.RovLayout` is now merged into rather than replaced,
since the editor files create it first; a page that bails out (no scene, no socket) deletes it again, so the
boards never call a missing `asDesigned`. Tests: the four files load in order between the style editor and
`overlay-layout.js` on every broadcast page, and each file does nothing at load but register.

**Rolling log.** Every line the backend prints (plus the app's own "starting" and "server exited" lines, now with
the Nuzka and Windows versions) goes to `%APPDATA%\Nuzka4\logs\backend.log` as well as the 400-line ring Settings
shows. Past 256 KB the file becomes `backend.1.log` and a new one starts, so at most about 512 KB is kept. Writing
is best effort and never throws. A copy started with `--port` writes no log (`Services/DiagnosticsText.cs`,
`RollingLog`; `BackendHost.LogFile`).

**Copy diagnostics** (Help, next to Open in browser): copies the app, Windows and .NET versions, the language, the
server's port, pid and folders, the newest 400 log lines (the file when there is one, else the ring) and the end of
`startup-error.log`. Before it reaches the clipboard, `DiagnosticsText.Redact` replaces the user's profile folder
and any other `X:\Users\<name>` with `%USERPROFILE%`, the bare Windows user name (3 letters or more) with `<user>`,
and anything from `RVS1-` to the end of its line with `RVS1-(removed)`, so no supporter key or part of one is
copied. Nothing is sent anywhere. A clipboard copy rather than a zip, because a support message is usually pasted
into a chat.

**Checked:** 566 backend tests, 565 passing; the one failure, `import-v2.test.ts` "the v2-beside-v3 candidate", fails
in any checkout not named `rov_overlay_v3` (a worktree), unrelated to this change. `typecheck:web` clean (26 pages),
`npm run check` clean, `dotnet build` 0 warnings, `RovOverlay.Desktop.Checks` passes (9 redaction and 5 log checks
added). All 14 overlay pages, on air and with `?edit=1`, compared before and after the split on a throwaway backend
(port 3918) seeded with moved, hidden, restyled, reworded and grouped parts and an added text: the same parts in
the same places, the same injected styles, the same editor panel, the watermark showing on every page, no console
errors. The editor was driven through select, arrow nudges, H, Ctrl+Z, drag, corner resize, add, word and delete
a text, new group and Undo, the Style tab, the X box, Reset and Esc on the draft overlay and the team list, with
the same results before and after.

**Not verified:** OBS itself (the user's call); the Copy diagnostics button in the real window (built, and its text
assembly is covered by the checks, but not clicked); picture upload in the editor (not driven in the comparison).

### Setup ring and demo event (2026-12-27, UNRELEASED)

**The ring.** Home's setup ring shows four steps in order: event made, teams added, look picked, graphics in OBS.
`GET /api/setup` (`server/http/api-setup.ts`, `server/services/demo.ts`) decides each one; the app only counts
them and names the first one left ("Next: pick a look"), which is also a link to the screen that does it (New
event, Teams, Overlay). Easy shows the ring, the next step and the four steps as a list (the ring's text
alternative); Pro shows the ring, the next step and the demo link in its figure row.

- **Event made:** any tournament exists. **Teams added:** two or more teams in the registry.
- **Look picked:** a stored flag, because a default look always exists and the current theme cannot tell. It
  lives in `setup.json` in the data folder (`server/store/setup.ts`), not in `state.json` (a whitelist) and not in
  the database (it is this machine's flag, not tournament data). Set by applying a look (import, theme library,
  Nuzka's own), saving one to the library, syncing one, or changing a theme colour.
- **Graphics in OBS:** `null` from the server and "not checked" on screen until the graphics report from inside
  OBS. It never counts as done, so the ring stops at 3 of 4 for now and does not yet disappear when complete.
- Home is kept while other screens are open, so it reads `/api/setup` again whenever it is shown.

**Demo event.** "Try with demo teams" (offered while there is no event and no demo) calls `POST /api/demo`: a
"Demo Cup" (single elimination, Bo3), eight teams with logos and five players each, the bracket drawn, and the
first match finished 2-0 with two complete drafts, so Results, Stats and the On air panel all have something in
them. The logos are app files in `backend/public/images/demo/` (shipped, unlike uploaded logos). What is demo is
remembered by id in `setup.json`, never by name: team names may repeat, and a real "Tigers" must survive.
A second `POST` while a demo exists is a 409. "Remove demo" asks first, then `DELETE /api/demo` removes exactly
the remembered tournament and teams (logo files first, as a single team delete does), clears the on-air pointer
if the demo was on air, and forgets the ids. Anything already deleted by hand counts as gone, not as an error.

**Removing the demo must not look like data loss.** If the demo was the only data, removing it leaves zero teams
while the newest automatic backup still holds eight, and the start check (Data safety) would warn that the data
shrank. So when the delete leaves no teams and no tournaments, the route accepts the database as it is against the
newest backup; a later real loss still warns. A test proves the warning appears without this.

**`scripts/uia.ps1`:** found no window, because it looked for a main window titled exactly "Nuzka" and Nuzka 4's
is "Nuzka 4". It now matches by prefix, tells dialogs apart by window handle, and selects radio buttons (the rail)
as well as pressing buttons.

**Checked:** 571 backend tests, 570 pass in this worktree; the one failure expects the repo folder to be named
`rov_overlay_v3` and passes in the main checkout. `dotnet build` clean (0 warnings). In a real window
(`--snapshot` with a 60-second delay, which skips the first-run licence and writes no settings) against a
throwaway backend on port 3919, `uia.ps1` pressed Try with demo teams (server: demo with 8 teams), Remove demo and
its confirm (server: no demo, 0 teams), and Next: make your event (the Event screen opened with the new-event form);
then, with a look applied while Overlay was open, going back to Home showed 3 of 4. Snapshots of Home in English and
Thai, Easy and Pro.

**Not verified:** the look (the user's call); the accent-soft "next" segment is close to the track colour, as the
design asks; a plain `--port` window was not used, because its licence question would write the real settings file.

### Overlay studio (2026-12-27, UNRELEASED)

The Overlay screen is now where the graphics are looked at, coloured and edited.

**Pictures.** Every OBS graphic is shown as a picture of what it looks like now. One hidden WebView2 window,
off-screen and owned by the main window, loads each page without its sounds (`OverlayUrls.WithoutSound` drops every
`sfx` key) and takes a picture with `CapturePreviewAsync` (`Services/OverlayWeb.cs`, `PreviewCapture`). Pictures are
taken only while the screen is shown, one graphic at a time, and again 1.2 s after any design change (theme, page
colours, backgrounds, layout, fonts, skin, sizes). Graphics that need a 1440p page are taken at 2560x1440. Easy shows
cards three to a row; Pro shows a table with a thumbnail, the OBS address (read only, not focusable, so the screen does
not open scrolled to it), Copy address, Open and Edit. **Refresh pictures** takes them all again.

**Editor inside the app.** A click opens the graphic's editor on top of the Overlay screen (`OverlayEditorView`), with
"All graphics" to go back, the Easy/Pro switch and Open in browser. The address is the graphic's own with `sfx`
removed and `edit=1&lang=..&mode=..` added (`OverlayUrls.Editor`, checked in `RovOverlay.Desktop.Checks`). The On air
panel folds to its strip there, as on Live. Without the WebView2 runtime the editor opens in the browser instead and
the screen says so.

**WebView2.** `Microsoft.Web.WebView2` 1.0.4443.33 is the app's first NuGet package. One shared environment, with its
user data in `AppSettings.WebView2Dir` (outside `current`, so updates do not wipe it) and audio muted; runs with
`--port` use `%TEMP%\Nuzka4-WebView2-<port>` instead so tests never write next to the real app. Snapshot runs now
take a mutex per port (`Nuzka4.Snapshot.<port>`) so test runs on different ports do not block each other.

**Looks.** A look is the colour side of the design: the seven shared colours, every page's own colours
(`broadcast.colours`) and the background style and palette. It is stored as an optional `look` block inside the
draft theme file (`nuzka-draft-theme` v1), so a saved look is just a draft theme: the existing library, backups,
export, import and restore all carry it, and older Nuzka ignores the block. `domain/look.ts` sanitises it (bad hex,
unknown pages and keys dropped; only style and palette kept from the background). Built in: Nuzka Coral, Neon, School
colours, Clean white, Nuzka classic (the old defaults). Built-in looks change colours only and leave every layout and
size alone; they clear page colours and set every page's background to follow the theme, keeping each page's own
on/off switch. A backup is taken first only when the current colours match no known look.

- `GET /api/looks`: built-in looks and saved ones with three swatches each, and which one is current.
- `POST /api/looks/:id/apply`: apply a built-in look (404 for anything else).
- Saved looks use the existing `/api/draft-themes` routes; applying one now also applies its `look` block.
- The screen: Save this look, Import a look, Export (Pro), delete a saved look (Pro, asks first).

**Checked:** 570 backend tests (6 new in `tests/looks.test.ts`; the one failure, `import-v2` "points outside the v3
folder", happens only in a worktree whose folder is not named `rov_overlay_v3`); `dotnet build` clean (0 warnings);
snapshots of the Overlay screen in English and Thai, Easy and Pro, and after picking Neon, against a throwaway backend
on port 3920. The pictures show the watermark for a non-supporter.

**Not verified:** the editor inside the app in a real window (a snapshot cannot draw WebView2), WebView2 in an
installed build, picking a look in OBS, hover motion, and Kanit in the new strings.

**Open:**
- **Result** and **Stats board** do not follow theme colours (`result.css` has fixed colours, `result.js` never reads
  the theme; `overlay-analytics` is not in the themed list of `overlay-fonts.js`), so a look does not change them.
- The installer does not yet ask for the WebView2 runtime (`vpk pack --framework webview2`); Windows 11 has it, and
  without it the editor falls back to the browser and the pictures stay empty.
- The Pro overlay editor still has its own theme library (`overlay-style-editor.js`); it saves to the same files.
- Graphic names come from the OBS source list and are English in Thai too.

### Easy overlay editor (2026-12-28, UNRELEASED)

A graphic opened with `&mode=easy` (the app's Easy mode; `OverlayUrls.Editor` already passes it) gets a simpler
editor. A link without `mode` still opens Pro, so old bookmarks and Open in browser behave as before.

**What Easy shows.** The Pro panel, the corner handles and the arrow-key nudges are hidden; one panel sits on the right
(`public/js/overlay-layout-easy.js`, registered as `RovLayout.editor.easy` like the four other editor files, and loaded
by all 14 graphics). Until the first click a hint says "Click anything on the picture to change it". A click selects
the part under the pointer and never drags or resizes it (`overlay-layout-selection.js` returns right after
`partAt` in Easy). The panel then shows only what that part has:

- **Pick a look**: the built-in looks (ten since "Style looks") and saved ones (`/api/looks`), the current one marked.
- **Text**: team name and tag, tournament and match title go through the same socket events as the Control Panel;
  added text writes its own text.
- **Colour**: eight swatches, a picker and "Use colours from the team logo" (up to six colours read from the logo in
  a 48px canvas, anti-aliased edges ignored). A line says how far the change reaches, from the page's colour list in
  `overlay-style-editor.js` (`RovStyleEditor.pages`): a blue or red part on a page that reads the side colours
  changes `theme.blue` / `theme.red` ("changes every graphic"); the timer, VS mark and similar parts change
  `theme.accent`; a page with its own colour set changes `broadcast.colours[page]` ("this graphic only"); anything
  else writes the part's own colour `tx.c` ("this part only").
- **Picture**: drop a file anywhere on the graphic or press Choose picture. On a team logo or team name it becomes that
  team's logo (`POST /api/team-logo/:team`); on a picture part it replaces that picture; elsewhere it adds a picture
  part where it was dropped. A box shows where it will land while dragging.
- **Size** S/M/L/XL (0.8, 1, 1.25, 1.5) sets only that part's scale; **Show** hides or shows it; **Reset this part**.

**Undo** covers text, colours, sizes, Show, looks, team logos and pictures (a replaced picture or logo is put back
from its old bytes; this also gives Pro picture replace an undo). **Start over** goes back to how the design was
when the editor was opened.

**Start over is built on the design backups.** `services/design-snapshot.ts` saves `designOf(state)` plus every layout
picture under `backups/design/editor-<time>-<hex>/`, keeping the newest 10. `POST /api/design-snapshots` takes one
(the editor does so on open and before a look), `POST /api/design-snapshots/:id/restore` puts it back through
`applyDesign` from `data-safety.ts`, so `sanitizeState` stays the only gate; ids are checked against a fixed pattern
and anything else is 404. The live match (team names, score, draft) is not part of the design and is left alone;
logo and name changes made in the editor are undone too, from the page's own undo list. The opening copy's id is kept
in `sessionStorage`, so switching language or Easy/Pro (which reloads the page) still starts over from the same point.

**Checked:** 4 new tests in `tests/design-snapshot.test.ts` (Start over restores colours, layout, added text and
picture bytes and leaves the match alone; bad ids refused; a tampered copy still cleaned by `sanitizeState`; only 10
kept). `npm run typecheck:web` clean; `dotnet build` 0 warnings; `RovOverlay.Desktop.Checks` pass. Driven in a
browser against a throwaway backend on port 3918 with the demo event: every task below done, every undo checked,
Start over checked, all 14 graphics open in Easy with no console errors, Pro and the on-air graphic unchanged, the
watermark still drawn. Screenshots in English and Thai.

**Not verified:** the Easy panel inside the app's WebView2 window, dragging a real file from Explorer (only a
browser-made file drop), and a tester doing the task below.

**Tester task.** The tester is someone who has never used Nuzka and did not build it. Start: Nuzka 4 open in
Easy mode, the demo event on (Home → Try with demo teams), a school logo PNG on the Desktop, Overlay → Draft 1080p
opened in the editor. Say only the three tasks, one at a time, give no hints, and time each from the moment it is
said:

1. "Make the blue team's colour green."
2. "Put the school logo on the blue team." (the PNG on the Desktop)
3. "Hide the timer."

Done when, in order: the blue side of the graphic is green; the school logo shows where the blue team's logo was;
the timer is gone from the graphic. Write down each time and where the tester hesitated. The editor passes when each
task takes under 2 minutes.

**Open:**
- Undo and Start over live in the editor's own panel, not in the app's toolbar above it.
- After a page reload, Start over restores the design but can no longer undo logo and team-name changes made before
  the reload (the undo list lives in the page).
- The draft timer's yellow is fixed in its CSS, so its Colour sets the text colour only; the border stays yellow.
- Style-tab changes in Pro still have no undo.

## Sound setup (2026-12-28)

Sound used to mean: find a hidden folder, name files exactly, add `?sfx=1` by hand to one OBS source, bump `&v=` after
changing a file, and guess why it is silent. Now it is one **Sound** screen, opened from the Overlay screen (Sound button)
and from Live (the sound card's "Sound setup" button). Built on branch `s1-sound-setup`.

**Backend**
- `state.sfx` keeps the three levels and gains optional `modes` (`pick`/`ban`/`timer` → `nuzka`, `file` or `off`) and
  `graphic` (`overlay` or `overlay-1440`), both through `sanitizeSfx`. A slot nobody has set has no stored mode: it plays
  the user's file if there is one, else Nuzka's (`effectiveMode` in `domain/media.ts`), so files brought from Nuzka 3 or
  rescued from the old folder keep playing. `/sounds/:file` and `/api/sounds` follow the modes.
- `http/api-sounds.ts`: `GET /api/sounds` (what plays, each slot's mode and file, the folder, the graphic),
  `GET /api/sounds/status`, `POST /api/sounds/settings` (`{modes?, graphic?}`), `POST /api/sounds/reload`,
  `POST /api/sounds/test` (`{name}`), `POST /api/sounds/:slot` (raw file) and `DELETE /api/sounds/:slot`. All writes take
  `requireControl`. An upload is typed by its bytes (MP3: `ID3` or frame sync; WAV: `RIFF…WAVE`), at most 4 MB, written
  to a temp file and renamed into place with retries on EPERM/EBUSY/EACCES, then the other extension is deleted. Files go
  to `USER_SOUND_DIR` (the data folder in an install), never the install folder.
- After every upload, Remove, mode change or Reload the server broadcasts `soundsChanged`; `overlay.js` calls
  `RovSfx.reload()`, which reads `/api/sounds` again and decodes the new files (their urls carry `?v=<mtime>-<size>`).
  `&v=` in old links is ignored.
- Every draft graphic (`/overlay`, `/overlay-1440`) reports itself on connect and on every change with `sfx:report`
  (`?sfx=1` or not, inside OBS from `window.obsstudio`, `active` from `obsSourceActiveChanged`, audio state, each slot's
  decode result). `services/sound-pages.ts` keeps one report per socket and drops it on disconnect;
  `domain/sound-status.ts` turns them into `none`/`on`/`double` and the verdict (`no-page`, `cant-play`, `no-file`,
  `waiting-click`, `working`). Only sound pages inside OBS that OBS is showing count: browser tabs and pages in a hidden
  scene are listed, never warned about. Changes are pushed to the data room as `sfxStatus`.
- `GET /api/setup`'s `graphicsInObs` is true once any draft graphic has reported from inside OBS (remembered as
  `obsSeen` in `setup.json`), else null ("Not checked").
- The browser-tab chip says "Click once to turn on sound · คลิกหนึ่งครั้งเพื่อเปิดเสียง" (both languages on the page,
  since overlay pages never load `i18n.js`); still never shown inside OBS.

**Desktop**
- `ViewModels/SoundViewModel.cs`, `Views/SoundView.xaml`, `Services/Loc.Sound.cs`, `Models/SoundModels.cs`. Easy: a card
  per slot (mode, the file or a drop zone, ▶ here, volume, Test on stream, Remove), which graphic, the OBS checklist.
  Pro: a slot table, the `?sfx=1` address with Copy, Open sounds folder, Reload, and the per-slot sound check.
  "Use Nuzka sounds" sets empty "my file" slots to Nuzka sound and copies nothing. Test on stream asks first while a
  match is on air (banner up or a draft running) and says so when no OBS graphic has sound.
- The OBS addresses put `?sfx=1` only on the chosen graphic (`OverlayUrls.WithSound`; the shell passes
  `state.sfx.graphic` to every row). Embedded views keep stripping it (`OverlayUrls.WithoutSound`, P3).
- The On air panel's OBS line reads the reports: "Sound: on (Overlay 1080p)", "Two graphics have sound", "Graphic in
  OBS · no sound", "No graphic has sound yet", or "Not checked" before any report. The Home ring re-reads `/api/setup`
  when a graphic first reports from inside OBS. `--open sound` opens the screen for snapshots.

**Shared files changed (watch for merge conflicts):** `backend/public/js/overlay.js` (three socket lines at the top),
`overlay-sfx.js`, `types/web.d.ts`, `server/index.ts`, `server/http/api-media.ts` (`/api/sounds` moved out),
`server/store/live-state.ts` (`broadcast`), `server/store/setup.ts`, `server/services/demo.ts`,
`server/domain/settings.ts`, `server/domain/media.ts`, `server/domain/match.ts` (type name);
desktop `App.xaml`, `AppServices.cs`, `ShellViewModel.cs`, `ShellPages.cs`, `PageViewModels.cs`, `OverlayStudio.cs`,
`OverlayView.xaml`, `ControlViewModel.cs`, `ControlView.xaml` (comment), `Loc.cs`, `Loc.Control.cs`,
`OverlayUrls.cs`, `RovOverlay.Desktop.Checks/Program.cs`; `backend/CLAUDE.md`.

**Checked:** 602 backend tests, 601 pass (12 new in `tests/sound-setup.test.ts`; the one failure is the worktree-only
`import-v2` folder-name test); `dotnet build` clean (0 warnings); `RovOverlay.Desktop.Checks` passes. On a throwaway
backend (port 3919), in a browser: an open `/overlay?sfx=1` page played Nuzka's pick (3348 ms) on Test on stream; after
uploading a 500 ms WAV to Pick the same page, never reloaded, played 500 ms. Two `?sfx=1` browser tabs gave no warning;
one simulated active OBS page gave "on", a hidden one was not counted, a second active one gave "double", closing it
went back to "on". Snapshots of the Sound screen in English and Thai, Easy and Pro.

**Not verified (only the user can):** hearing it in real OBS (including whether obs-browser fires
`obsSourceActiveChanged` for a source that starts in a hidden scene: until it does, a page counts as showing), and
installing the next beta over an older one with the sound still there. Drag and drop onto the screen was not tried by
hand (the code path is the same upload as Choose file).

**Starter sounds (decided by the user, 2026-12-28):** Nuzka 4 keeps today's three game sounds in
`public/sounds-builtin` as its "Nuzka sound", the same choice as Nuzka 3 (they come from the game, like the hero
portraits). No CC0/CC-BY set and no licence file for now.

**Open:**
- The checklist has no pictures yet, and its ticks are not saved; with OBS connected, "Fix in OBS for me" sets the same settings (P5).
- Only the two draft graphics report; other graphics in OBS do not count for the Home ring.
- The Help guide text still describes the sounds folder and `?sfx=1` by hand (guide text is P6).
- The graphic is called "Overlay 1080p" / "Overlay 1440p" as in the OBS list; the rename to "Draft 1080p" is not done.

## Live screen and OBS (2026-12-28)

Live is now two tabs: **On air** (what is live, the score, the draft clock, break screens, the OBS card, and on the right
"What viewers see") and **Control panel** (the draft). Pro keeps its old control panel on the second tab; Easy gets a new
one. The app can drive OBS itself through obs-websocket (built into OBS 28+), and everything still works by copying links
when OBS is not connected. Built on branch `p5-live-obs`.

**Backend**
- `swapPicks(team, a, b)` in `domain/match.ts` swaps two picks together with their `picksPending` flags. The `swapPicks`
  socket handler used to swap the heroes only, so a confirmed hero moved onto a pending slot lost its lock (and the other
  way round). Test in `tests/match.test.ts`.

**Desktop**
- `Views/ControlView.xaml` holds the tabs; `Views/LiveOnAirView.xaml`, `Views/EasyControlView.xaml`,
  `Views/LivePreviewView.xaml` (WebView2 of the draft graphic without `?sfx=1`, zoomed to fit), `ViewModels/LiveViewModel.cs`
  (a partial of `ControlViewModel`), `Services/Loc.Live.cs`. `--open control` opens the Control panel tab.
- Easy Control panel: per player a chip with the hero ("· Not confirmed" while pending, "Picking…" on the active slot),
  one hero box in the middle for the active slot, **Confirm hero** while it is pending. Enter in the hero box puts the
  highlighted hero in, a second Enter confirms it (Pro's hero boxes too). In a two-pick turn ("Pick 1+2") the box
  moves on to the empty pick while the first waits, and Easy's Confirm (or Enter twice) locks every waiting pick of the
  turn at once (`ConfirmTurn`; fixed 2026-12-28 after beta.2, when the box stayed on the first pick until it was confirmed). Tap a chip, then another chip on the same side,
  to swap picks; Move does the same for players; a hint bar says what is armed and has Cancel. "Start the match again"
  is the existing reset. The shell's On air panel is hidden on the On air tab (the tab shows the same things), so the
  tab has its own Put on air beside the next match.
- **Lane per player row** (fixed 2026-12-28 after beta.2: neither mode could change a lane during the draft). Easy's
  rows have a lane box under the player's name ("Position" until one is chosen; under, so a narrow side keeps the name); Pro's lane box, before only
  under Team setup (which folds itself when the draft starts), now shows in the draft rows too. Both emit
  `updatePlayerPosition` (live board only, the registry is untouched) and are spoken as "Position of <name>"
  (`Control.PositionOf`). The lane stays with the row: Move and tap-to-swap swap names or picks, not lanes, so the
  overlays' per-row lane icon and the lane stored with each pick (Data QoL) follow the row.
- `HeroSlot.Apply` now replaces the box's text when a pick arrives while the box is focused but untouched. Before, a pick
  that arrived while the operator's focus sat in an empty hero box was wiped when focus left the box (Confirm hero
  cleared the pick).
- `Services/ObsClient.cs` (no WPF, linked into the checks): obs-websocket v5 client (Hello/Identify with the
  SHA-256 challenge, requests, events) and `ObsActions`: Add all (creates a "Nuzka" scene, one browser source per graphic
  named "Nuzka · …", only the draft graphic visible, existing sources updated rather than duplicated), the port-3000
  sources (Nuzka 3) moved to this app's port, Fix in OBS (exactly one source keeps `?sfx=1` with "Control audio via OBS"
  on and "Shutdown source when not visible" off; the others lose `?sfx=1`), muted check and Unmute, scene list/switch,
  show/hide a source in the program scene.
- `Services/ObsService.cs`: the app's connection. Host/port in settings; the password stored with DPAPI (CurrentUser,
  `ObsPasswordProtected`), never in plain text. Connects by itself at start when it was connected last time, and retries
  every 5 s after OBS closes. **`--port` runs never connect by themselves.** At countdown 0 it switches to the scene
  chosen on the On air tab (only if connected, not already there, and the countdown was seen running).
- On air tab: break screens and viewer switches (scoreboard, name bar, VS, standings, result) show/hide the source in
  OBS's program scene; without OBS they are disabled with a line saying to do it in OBS by hand. Pro also gets OBS scene
  buttons. The Sound screen shows "Fix in OBS for me" when connected and "OBS is muting it" with Unmute.
  The On air panel's dot turns green and says "OBS connected".

**Shared files changed (watch for merge conflicts):** `backend/server/domain/match.ts`, `server/sockets/handlers.ts`,
`tests/match.test.ts`; desktop `ControlView.xaml`, `ControlViewModel.cs`, `ControlParts.cs`, `HeroPickerView.xaml.cs`,
`ShellViewModel.cs`, `ShellPages.cs`, `PageViewModels.cs`, `SoundViewModel.cs`, `SoundView.xaml`, `OnAirPanelView.xaml`,
`AppServices.cs`, `AppSettings.cs`, `Loc.cs`, `Theme/Shell.xaml` (`ShellSwitch`), `Theme/Easy.xaml` and `Theme/Pro.xaml`
(`LiveTabsMargin`, `BelowTabsPadding`), `RovOverlay.Desktop.Checks/Program.cs` and its csproj.

**Checked:** 607 backend tests, 606 pass (the failure is the worktree-only `import-v2` folder-name test);
`npm run typecheck:web` clean; `dotnet build` 0 warnings; `RovOverlay.Desktop.Checks` passes, including a fake
obs-websocket server (`FakeObs.cs`): wrong or missing password, nothing listening, Add all twice (no duplicates),
port-3000 replace, Fix in OBS, mute/unmute, scene switch, show source, a refused request. On a throwaway backend (port
3920) one Bo3 was played through the real window: picks pending then confirmed with Confirm hero, a tap-swap that kept
each hero's lock, Move armed and cancelled, +1 Won three times to 2–1, the series-over card, and the next match put on
air from the On air tab after a restart.

**Not verified (only the user can):** connecting to a real OBS; Add all creating the scene and sources; replacing real
port-3000 sources; Fix in OBS and Unmute on a real source; the scene cut at countdown 0; the live preview (snapshots
cannot draw WebView2); the look of both tabs in Easy/Pro and English/Thai on a real screen.

**Open:**
- The series-over card exists only in the window that finished the game; after a restart the next match is put on air
  from "Coming up" instead.
- The live preview is a WebView2, which always draws on top of WPF: a toast over it is hidden behind it.
- The name bar switch is OBS-only (the name bar has no on/off of its own in the state).

## Restyle and accessibility (2026-12-28)

The screens that still had the old look (Teams, Event, Tournament, Bracket, Stats, Settings, Team profile, Hotkeys, Help,
Support) now use the same sizes, corners and colours as the shell, read from `Theme/Easy.xaml` and `Theme/Pro.xaml`. Built
on branch `p6-restyle-a11y`.

**Desktop**
- Literal font sizes and page margins replaced by the theme keys (`FontCaption` … `FontFigure`, `PagePadding`,
  `CardPadding`, `ButtonHeightSmall`, `FieldHeight`, radii). The window's font is now `BodyFont` at `FontBody`; the title bar
  and status bar keep fixed sizes.
- Easy: Teams and the Event list are grids of cards (`TileButton` in `Theme/Shell.xaml`, a whole card that is one button);
  Pro keeps the tables. Select-all on Teams is Pro only. Settings in Easy hides the update channel, the Server section and
  the log.
- Stats: two rings (games with a winner, heroes used) and two bar cards (top 5 picked and banned) above the table; each
  ring has a spoken name for screen readers.
- One filled coral button per screen: Save a backup on Settings, New team on Teams, New tournament on Event; the others
  became outline buttons. Play buttons on Tournament and Bracket are outlined icon buttons with a spoken name.
- Text size 100/125/150 % in Settings (`AppSettings.TextSize`, `--text-size` for snapshots). `UiMode.Apply` multiplies every
  `Font*` key, `BadgeFont`, `RailLabelSize` and `RailWidth`; the rail scrolls when it no longer fits.
- Ctrl+K in Pro (`ViewModels/SearchViewModel.cs`, `Services/SearchMatch.cs`): one box over the window that finds screens,
  teams and tournaments; names that start with the typed text come first. Enter opens, Esc closes, arrows move.
- Focus: every control shows a 2 px ring in the text colour outside a 2 px gap in the window colour (buttons, segments,
  tabs, links, check boxes, radio buttons, sliders, list rows); text boxes and lists get a 2 px border.
- Bug fixed: button corners were always square (see §9).
- Hints that still named the old screens now say Live, Control panel and Overlay (`Services/Loc.Restyle.cs`, merged last).

**Names:** the OBS source and the web list say **Draft 1080p** / **Draft 1440p** instead of "Overlay 1080p/1440p"
(`obs-sources.js`, `i18n.js`, `PageViewModels.cs`, `Loc.Sound.cs`, the fake OBS in the checks). Add all matches sources
by name, so a "Nuzka · Overlay 1080p" source would get a second copy; none exists outside test machines because Add all
has not been released.

**Guide and site:** `backend/docs/USER_GUIDE.md`, `backend/public/guide.html` and `site/theme.html` describe the new rail
and screens, the Sound screen and Fix in OBS instead of copying files into the sounds folder and typing `?sfx=1` by hand,
text size and Ctrl+K. New pictures from a throwaway backend with demo teams: `site/shots/app-control.jpg`,
`app-bracket.jpg`, `app-stats.jpg`, and the theme steps in `site/shots/theme/` and `backend/public/images/guide/` (the file
dialog step lost its picture).

**The site part is held (the user, 2026-12-28).** Anything under `site/` that reaches `main` goes live on the landing
page at once (`.github/workflows/pages.yml`), and the new `site/theme.html` and screenshots describe only Nuzka 4, so
Nuzka 3 users would lose their import steps. The merge keeps `site/` as it was; the new site pages and pictures stay on
branch `p6-restyle-a11y` (commit `a027cdd`) and go out with the Nuzka 4 release. The guide inside the app is updated.

**Checked:** `RovOverlay.Desktop.Checks` now parses `Theme/Theme.xaml` and fails if any text pair on any surface is under
4.5:1, or an input edge, chart colour or green dot is under 3:1 (WCAG AA), and checks the Ctrl+K ranking. Snapshots of
every screen in English and Thai, Easy and Pro, plus 150 %.

**Not verified (only people can):**
- The look, judged by the user from the snapshots.
- Tester goals: a new tester finds the overlay editor in under 30 s and a backup in under 60 s. Needs real people.
- Ctrl+K and Tab order with a keyboard in the real window (snapshots cannot press keys).
- The guide inside the app and on the site; Draft 1080p sources in a real OBS.

**Open:** none from this list; the Tournament coral buttons were settled in "Release Nuzka 4.0" below.

## Release Nuzka 4.0 (2026-12-28, in progress)

Built on branch `p7-release`.

**Leftovers from the restyle, done first**
- Live → Control panel: the three show/hide buttons (Appearance, Scene wording, Sound) now have a spoken name, the
  section's title, as the Tournament ones already did.
- Tournament: one coral button at a time. While the Details form or the Add a team form is open, Open bracket turns into an
  outline button (`TournamentViewModel.FormOpen`, style `StepDownPrimary`); Draw playoff is always an outline button; in
  Add a team only Create and add is coral. Both forms open at once still shows two (Save and Create and add).
- Picking **Nuzka classic** sets the colours only, by design (`domain/look.ts`: a look is about colour). A Nuzka 3 draft
  theme also moves the draft bar's parts and changes its fonts, and those stay. The guide (`USER_GUIDE.md`, `guide.html`)
  now says so and points at **Reset this part** in the Draft graphic's editor.

**Decisions (the user, 2026-12-28)**
- Code signing: stay unsigned for 4.0 (options put to the user: Azure Trusted Signing about US$10 a month, a bought
  certificate about US$200–400 a year, SignPath's free open-source signing). Revisit after 4.0.
- The release repo: created by Claude with the user's yes, public `LazyAF-zZzZ/nuzka4`, a README only.

**Beta:** version stamped `4.0.0-beta.2` (csproj, `package.json`, lock) with `docs/release-notes/4.0.0-beta.2.md`.
Not `beta.1`: a local 4.0.0-beta.1 from N1 was packed but never uploaded, and someone who installed it would never be
offered a rebuilt beta.1. That old package must leave `releases-4\` before the run (release.ps1 refuses a never-uploaded
package there, since the delta would be built on it). release.ps1 runs only on `main`, so this branch is merged and
pushed first.

**4.0.0-beta.2 released (2026-12-28, the user's yes):** `release.ps1 -App Nuzka4 -Version 4.0.0-beta.2` from `main`
`ac0264f`, a pre-release on `LazyAF-zZzZ/nuzka4` (https://github.com/LazyAF-zZzZ/nuzka4/releases/tag/v4.0.0-beta.2)
with `Nuzka4-beta-Setup.exe`, the portable zip, the full package and `releases.nuzka4-beta.json`; a full package only,
no delta. Nuzka 3's Latest on `LazyAF-zZzZ/nuzka` is still v3.4.1. The old N1 beta.1 files were moved to
`..\releases-4-n1-beta1-old` (outside the repo). **Waiting on the user:** the install from Explorer next to Nuzka 3.

**4.0.0-beta.3 released (2026-12-28, the user's yes):** from `main` `01eaea3`, a pre-release on `nuzka4`
(https://github.com/LazyAF-zZzZ/nuzka4/releases/tag/v4.0.0-beta.3), 609 tests passing first. It carries the beta.2
feedback fixes (focus ring only from the keyboard, animations at the monitor's rate, both heroes of a two-pick turn in
Easy, a lane box on every Control panel player row) and the five style looks. A delta from beta.2 (about 1.2 MB) plus
the full package. **Waiting on the user:** beta.2 offering beta.3 inside the app (the first Nuzka 4 to Nuzka 4 update).

**4.0.0-beta.4 released (2026-12-29, the user's yes):** from `main` `ab1bcf5`, a pre-release on `nuzka4`
(https://github.com/LazyAF-zZzZ/nuzka4/releases/tag/v4.0.0-beta.4), 609 tests passing first. Notes in
`docs/release-notes/4.0.0-beta.4.md`: the app audit fixes, the On air panel lying over Live, and the style looks on the
draft bar, break scenes and the other eight graphics. A delta from beta.3 (about 1.2 MB) plus the full package.
**The user confirmed (2026-12-29):** beta.3 offered beta.4 inside the app and updated cleanly, the first Nuzka 4 to Nuzka 4
update.

**Stable 4.0.0 prepared (2026-12-28, after the user's install OK; restamped from beta.4 on 2026-12-29):** `UpdateChannel` defaults to `stable` and
`GithubSource` reads pre-releases only on the beta channel (the two N1 `shortcut:` lines are gone). Stamped `4.0.0`,
notes in `docs/release-notes/4.0.0.md`. **Trap:** a beta build saved `"beta"` in settings.json, and that stays, so a
beta.2 install reads only `nuzka4-beta` and never sees 4.0.0 there; Easy mode hides the channel box. Such testers run the
4.0.0 Setup over it (data stays in `%APPDATA%\Nuzka4`) or untick **Test versions too** in Settings (Pro); the notes say
so. Only the user had the betas (no notice was posted for any). On 2026-12-29 `main` was stamped `4.0.0` again after
beta.4, and the notes gained the style looks, two picks in one turn, the lane box and the beta.3/beta.4 fixes; the trap
holds for every beta (beta.2 to beta.4). Uploaded only on the user's yes; the landing page (`p7-site`) merges right after.

### Style looks (2026-12-28, in 4.0.0-beta.3 and beta.4)

The user asked for five preset styles for every overlay, "totally different layout or component" allowed, mockups
first. The mockups were a private canvas; the user then said "Build all five".

- **Data**: `broadcast.style` is `'' | studio | arcade | riso | lacquer | hud` (`OVERLAY_STYLES`,
  `sanitizeOverlayStyle` in `domain/broadcast.ts`); '' is the standard look. A look (`domain/look.ts`) carries an
  optional `style`. A saved look written by an older build has none and leaves the style on screen; every built-in look
  names one, so picking one of the first five colour looks brings back the standard style. `lookOf` saves the style
  with the look, and `showsLook` counts it only when the look names one.
- **Five new built-in looks** after the first five: Studio Glass (`studio`, waves background), Neon Arcade (`arcade`,
  synthgrid), Riso Zine (`riso`, bokeh), Lacquer & Gold (`lacquer`, aurora), Tactical HUD (`hud`, hexpulse). Their
  text and label colours stay light, because the pages without a style sheet draw text on dark panels. App names in
  English and Thai in `Loc.Studio.cs` (`Look.<id>`); the looks row wraps, so ten tiles fit.
- **Pages**: `overlay-size.js` (loaded by every overlay) sets `<html data-style="name">` and links
  `/css/styles/<name>.css`; the link's load fires `rov-fonts` so pages fit their text again. Every rule in a sheet starts
  with `html[data-style="name"]` (a test checks each selector), so a graphic a sheet does not mention keeps its shapes.
  `styles/base.css` (imported by each) removes the standard light sweeps and glows and maps the scene pages' fonts.
- **What each sheet styles**: the draft bar (1080p and 1440p, which is the same layout scaled), scoreboard, lower third,
  team list and break scenes. Tactical HUD is the one new layout: the picks become two columns down the screen edges
  and the event name, bans, team plates, score and timer sit in one console at the top centre (860 wide, from y 24);
  off air the console and columns fade out instead of sliding down.
- **Fonts**: a font the operator picks still wins (`ov-font-<role>-set`, `bc-font-*`), see §9.
- **Break scenes follow each look's mockup** (the user, the same day: the first build only recoloured the standard
  centred layout). Studio: title and clock on the left, an up-next card and a later-today list on the right, a white
  footer bar. Neon Arcade: glowing title over a neon floor and ring, the clock in a lime hexagon, the teams as glowing
  rings, a lime strip with the footer and later today. Riso Zine: huge type, a taped line, a stamped clock beside
  today's list, the teams as tilted photos on a pink dot circle. Lacquer & Gold: a gold double frame, the clock in a
  medallion, the teams on one line. Tactical HUD: a radar backdrop, a start-up log, a big T-minus clock, the next match
  and the queue in the bottom corners. Each style draws its backdrop on `.bc-shade` and hides the scene's animated
  background, so the background's off switch still clears the page.
- **New scene words** (the user chose typed fields, since Nuzka keeps no match times or social links):
  `broadcast.text.startingSubtitle`, `later1`..`later3` ("16:30 Korat Kings vs Phuket Waves"; a leading time is split
  off so a style can put it on either side) and `footer`, edited in the Control screen's Scene wording. Empty
  Starting soon words use the style's own pair (for example Studio: เริ่มเร็วๆ นี้ / Starting soon); the standard look
  shows none of the extras and is unchanged. The up-next block reads the live match's teams (logo, else tag).
- Tests: `tests/broadcast.test.ts` (the new scene words are capped and typed); `tests/looks.test.ts` (built-in look count now 3 to 10, every style has a sheet with only prefixed selectors
  and the page knows the same names, sanitising, older saved looks, the API switching styles).
- **The other eight graphics** (2026-12-29; the user: some overlays had no version in the new looks): VS, result,
  standings, stats board, head to head, team picks and bans, team card and previous picks. No mockups were drawn for
  these, so each sheet carries its style over and leaves positions and sizes alone (the layout editor's moves still
  land): Studio white cards with a coloured top edge, Neon black scanline panels cut on the slant with neon edges and
  lime numbers, Riso dotted paper cards at slight angles with Impact headings (the result's hero cards as polaroids),
  Lacquer red-black panels in a double gold hairline with Georgia headings, HUD console panels with corner brackets and
  `//` headings. VS uses each look's break-scene backdrop (`base.css` drops the scene-only start-up log and marks
  there) with its own logo frame and VS mark. Checked in a browser at 1920x1080 against a throwaway backend with a
  played demo match on air; the standard look checked unchanged.
- **Draft bar fixes after beta.3** (2026-12-28, branch `fix-style-looks`): the user's screenshots showed Neon Arcade and
  Tactical HUD draft bars broken. Fixed in every look, checked at 1920x1080 and 2560x1440 against the mockups:
  - All but HUD: the event name moves to a plate at the top centre of the screen, as in the mockups (`base.css`), and
    fades out off air. Before, it sat on top of the bar and clipped into the team plates.
  - Team names without a logo were unreadable (white on the light Studio and Riso bars) or cut off (Lacquer): the
    standard rule `.team-logo-score[data-nologo] .team-name` outranked the sheets' selectors. They are fitted again
    when a style sheet or font arrives (`overlay.js`, on `rov-fonts`), because they were fitted in the old font.
  - Neon Arcade, Lacquer and Studio: the bar background now covers the whole bar (it started below the bans); Neon's
    lane icons and player names no longer overlap the hero art.
  - Riso: the paper and torn edge were drawn on the bar's `::before`/`::after`, which overlay.css sizes with
    `!important` and overlay-layout.js hides when a part sits outside the bar; the sheet now overrides both (§9).
  - Studio and Riso: the watermark is dark ink on the light bar (same place and size), the empty-slot fade and the
    white lane icons are toned for a light bar.
  - Tactical HUD: rebuilt to the mockup's top console; before, it was off centre (the sheet moved `left` while the
    centre block kept its `translateX(-50%)`) and the columns ran off screen.
  - The ~900px preview in the app is a scaled copy; its white strip at the right is the preview frame, not the bar.

## App audit (2026-12-28, in 4.0.0-beta.4)

The user, testing 4.0.0-beta.3: "there are still some animation bugs and flow problems; check every page and button".
Every rail page was opened in real windows (Easy and Pro, Thai and English, demo event and an empty first run, a draft
running), driven with UI Automation against throwaway backends on ports 3920 and 3921. Branch `app-audit`.

**Fixed**
- Screen fade: the new screen flashed in at full brightness for one frame, went blank, then faded (Home, Overlay); see
  §9. Frame captures after the fix start hidden every time.
- The last ten seconds of a draft turned red and pulsed only on Pro's Control panel. Easy's Control panel and the On air
  tab now do the same (`ShellTimer` in `Theme/Shell.xaml`).
- OBS sources list (title bar): in Easy its 17 graphics were taller than the screen, so the last one and both tips under
  it were cut off. It scrolls now (520 px).
- OBS password box on Live: Windows drew it white. It has the field style now (`Theme.xaml`).
- After switching language, the Control panel kept the old words in the hero box ("Ban 2"), the pick chips ("Not yet",
  "Picking…") and Easy's Move button name. They follow the language now (`HeroSlot.Label`, `RefreshText`).
- Dialogs used Segoe UI while the window uses Kanit; they use the window's font now. A dialog opened from the keyboard
  shows the focus ring on its default button (it starts with its owner's `KeyboardCues`).
- Test windows get their own settings folder and mutex (§9), so a real window can run beside the user's Nuzka 4.
- On Live (and the editor) the opened On air panel now lies over the page, with a shadow, and the strip stays under it
  (`ShellViewModel.OnAirFloats`; the user's choice). Pushed aside, Easy's Control panel squeezed its player rows to
  nothing (names and lane boxes gone, Change over the score) in a window under about 1600 px. The panel covers the
  page's right edge until folded with its arrow.
- Easy had no way to start the Starting soon countdown (found 2026-12-29 by the user, before stable 4.0.0): it lived only
  in Pro's Control panel (Scenes card), yet the On air tab offered "When the countdown reaches 0, switch OBS to". The
  On air tab now has a countdown row under Break screens in both modes: minutes, label, Start, Stop and the time left.
  It binds the same `BroadcastViewModel` as the Scenes card, so nothing new reaches the backend. Checked in snapshots
  (Easy, Thai and English, 1920 and 1280 wide, idle and running); not clicked in a real window.

**Checked and fine:** the fade on Back (Esc) and on sub-pages, button hover in and out (90/140 ms), the on-air line
fading in and out, toasts sliding in, the dialog pop-in, Easy/Pro switching on an open sub-page, the Thai pass, the empty
first run (licence, server-down screen, Retry, every empty state).

**Not verified:** a real mouse (hover after a dialog closes, the mouse's back button, Ctrl+K and Tab order need a
person at the keyboard); smoothness at 180 Hz (captures are about 25 ms apart). The open questions are in §8.

### Audit fixes (2026-12-29, merged into main, UNRELEASED)

A full audit the same day (report kept outside the repo, in the coordinating session's notes folder as
`AUDIT-2026-12-29.md`) found 20 problems and 5 smaller ones. The user said "Fix all"; six side sessions fixed them on
their own branches, which were merged into `main` together (merge commits `09ffb89` to `6828ba0`). The merged tree was
tested as one: `npm test` 611 of 612 (the 1 failure is the import-v2 folder-name test, which only fails outside a folder
named `rov_overlay_v3`), `typecheck:web` clean, desktop build 0 warnings, Checks pass. They are not in the 4.0.0 release
notes (`docs/release-notes/4.0.0.md`) yet.

- **Backups and data safety** (`fix-backups`, findings 2, 3, 9, (d)). A saved backup always fits under the 64 MB restore
  limit: `fitPictures` in `store/backup.ts` leaves out logos, then backgrounds, past the room fonts, themes and layout
  pictures leave, counts them (`logosLeftOut`, `skinsLeftOut`, no `BACKUP_VERSION` bump) and the restore preview says so;
  a 413 now reads "This file is too large to open.". `takeBackup('before-delete')` runs first in DELETE tournament,
  DELETE tournament team, draw/redraw bracket, playoffs, clear bracket, DELETE team and bulk-delete (skipped when nothing
  changed since the newest backup). Automatic backups keep each picture, font and theme once in `backups/shared/<sha256>`
  and reference it; shared files no kept backup names are pruned; `readAutoBackupFile` puts the bytes back for restore
  and Go back; Save a backup still writes one self-contained file. The Nuzka 3 import copies `tournament.db` and `-wal`
  only when two reads 150 ms apart match (5 tries, then "close Nuzka 3"). Tests: `backup-size`, `auto-backup-shared`,
  one more in `nuzka3-import`.
- **Live control** (`fix-live-control`, findings 1, 5, 8, 17, (a)). Score boxes on the bracket and the Control panel send
  on Enter or leaving the box, never an empty box (`Services/Scores.cs`); the bracket updates cards in place so focus
  stays. Every "put on air" (bracket, Home, Event, On air panel) goes through `Services/GoLive.cs`, which asks before
  replacing another live match and only opens Live for the match already on air. Swaps send both names at once and typed
  fields send when the box loses focus. A send while the socket is down shows "Not connected" (`Control.NotConnected`)
  instead of "Saved". An empty Enter in Easy sends nothing. Proven in a test window driven by UI Automation (a retyped
  round-1 score no longer wipes round 2).
- **Shell** (`fix-shell`, findings 6, 7, 18, (b), (c)). Stats, Help and the Hotkeys tab no longer implement
  `IClosablePage`, so they keep updating and follow the language after you come back. ✕ and Alt+F4 ask "You are on air"
  while broadcasting (not when the app quits itself, an update applies, or Windows logs off). The setup ring's teams step
  counts teams in the event Home shows and opens it. `Common.Remove` added; 121 unused keys per language deleted
  (`Loc.M5.cs` now holds only Hotkeys and Guide).
- **Overlays** (`fix-overlays`, findings 11-14). A missing skin file is looked up once per version (was 4 failed requests
  per slot per tick); `rov-layout` fires only when a part box or overflow flag changed; the watermark is not placed while
  hidden; the draft overlay and result screen write texts only on change; standings and stats skip unchanged `?refresh=`
  data; the lower third's swap is no longer cut short by the clock. Measured over 10 s of draft clock: `/overlay` style
  reads 3460 → 280, failed skin requests 80 → 0; boards with `?refresh=5` 3 redraws → 0. Test: `overlay-churn`.
- **Release and install** (`fix-release`, findings 4, 10, 15, 19, 20, (e)). Releases upload as drafts and go live with
  `-Publish` after the user's install check (see "Release pipeline and update QoL"). The Setup wizard installs into
  `<chosen>\Nuzka4` when the chosen folder has files and is not our install, or is a drive root, and never passes a
  trailing `\` (self-check `scripts/setup-wizard/check-dir.ps1`, 9 cases). A fresh install of a beta build defaults to the
  beta channel (`Versions.DefaultChannel`; a saved value still wins). Untracked files fail the "committed" check;
  `pack.ps1` strips `user-heroes` and `user-heroes-icons`; `-UploadOnly` re-uploads a half-made draft; a beta that would
  push the newest stable out of Velopack's 10-release page is refused; `release.test.ts` type-checks every
  `notices.json` field (a bad `expires` fails).
- **Retired v2 pages deleted** (`fix-lean-v2-pages`, finding 16). The 10 HTML operator pages and the 18 scripts and styles
  only they used are gone (9,169 lines removed). `pages.ts` answers 410 with the "now in the app" page for every retired
  route (`/index.html` included, which used to redirect). Tests that only checked those pages were dropped; the OBS source
  list checks now read the desktop's `ObsSourceRow.Sources`.

**To check by hand:**
- OBS (refresh the cache on each source first): the draft banner watermark still sits left of the red bans and moves
  when a part is dragged over it; the full-screen watermark still picks a free corner on `/result`, standings and stats; a
  side with no logo still shows its team name fitted in the logo box, also after a rename mid-draft; the lower third
  slides fully out and back in when its text changes during a draft; a standings or stats board with `?refresh=30` stays
  still when nothing changed and redraws after a result.
- Next release: run without `-Publish`, confirm GitHub shows a Draft, install the printed Setup from Explorer, then
  `-Publish`; check the tag lands on the built commit. `-UploadOnly` has only been dry-run.
- Setup wizard, on a test account (it installs the same pack id): pick a folder with a file in it; the progress page must
  say `<folder>\Nuzka4`, and the file must survive an uninstall.
- A fresh beta install (no `%APPDATA%\Nuzka4\settings.json`) shows "Test versions too" ticked in Settings (Pro).
- Not tested live: the Enter key in score boxes, Easy's empty Enter, the Home and Event go-live buttons (same helper as
  the bracket), applying a real update and a Windows logoff with the close question in place.

**Open, smaller (not done):**
- An automatic backup file copied out of `backups/` on its own is no longer complete (its pictures stay in
  `backups/shared/`); restoring it brings the data back without logos, backgrounds, fonts or themes. Save a backup is the
  way to move PCs; a "Save a copy" on the timeline would close this. Older builds reading the new automatic backups (a
  downgrade) restore them without pictures too.
- Fonts past 24 MB and themes past 16 MB are still left out of automatic backups, although only the 64 MB file needs
  those caps.
- `SocketIoClient.EmitAsync` can still throw silently if the socket dies between the check and the send; Hotkeys and
  Sound still send without the offline toast; Broadcast scene fields are not flushed on leaving the box.
- `releaseClipped` still reads part boxes twice per update (about 150 cheap reads per tick on `/overlay`): left on purpose.
- Velopack reads 10 releases per check: before a long beta run on top of a stable, delete old betas (or subclass
  `GithubSource` with `per_page=100`).
- `guide.html`'s top nav still links the retired routes (they answer 410); `lib/i18n.js` carries strings only the deleted
  pages used; comments in `css/overlay.css`, `js/overlay.js`, `js/lib/overlay-common.js`, `css/theme.css` still name
  `control.js` or `team-ui.js`.
- `AppSettings.cs` holds a few Thai comments stored as mojibake (double-encoded UTF-8); harmless.
