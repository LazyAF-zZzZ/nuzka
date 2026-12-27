// Data QoL (B3): teams from a spreadsheet, the tournament-only file, user heroes, and the
// Stats migration (a game's end time, the lane of each pick).
//
// Environment first, before anything loads config: every write goes to a temp folder.

import test from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import type { AddressInfo } from 'net';
import { DatabaseSync } from 'node:sqlite';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rov-data-qol-'));
const DATA = path.join(TMP, 'data');
const MEDIA = path.join(TMP, 'media');
process.env.ROV_USER_DATA_DIR = DATA;
process.env.ROV_USER_MEDIA_DIR = MEDIA;
process.env.ROV_USER_SOUND_DIR = path.join(TMP, 'sounds');
process.env.CONTROL_TOKEN = '';

const { decodeSheet, parseSheet, planImport } = require('../server/domain/team-import') as typeof import('../server/domain/team-import');
const heroes = require('../server/domain/heroes') as typeof import('../server/domain/heroes');
const { openDatabase } = require('../server/store/db') as typeof import('../server/store/db');
const { MIGRATIONS } = require('../server/store/migrations') as typeof import('../server/store/migrations');
const { listCopies } = require('../server/store/db-copies') as typeof import('../server/store/db-copies');
const { createTeamStore } = require('../server/store/teams') as typeof import('../server/store/teams');
const { createTournamentStore } = require('../server/store/tournaments') as typeof import('../server/store/tournaments');
const { createGameStore } = require('../server/store/games') as typeof import('../server/store/games');
const { createMatchStore } = require('../server/store/matches') as typeof import('../server/store/matches');
const { createBackupStore } = require('../server/store/backup') as typeof import('../server/store/backup');
const { createTournamentFileStore } = require('../server/store/tournament-file') as typeof import('../server/store/tournament-file');
const { readBackup } = require('../server/domain/backup') as typeof import('../server/domain/backup');
const { defaultState, sanitizeState } = require('../server/domain/match') as typeof import('../server/domain/match');
const { teamLogoFilePath, LOGO_DIR } = require('../server/domain/media') as typeof import('../server/domain/media');
const { getStores, closeStores } = require('../server/store/index') as typeof import('../server/store/index');
const { createApp } = require('../server/index') as typeof import('../server/index');
import { must } from './helpers';

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 3)]);

test.after(() => {
  closeStores();
  fs.rmSync(TMP, { recursive: true, force: true });
});

function build(dbPath = ':memory:') {
  const db = openDatabase(dbPath);
  const teams = createTeamStore(db);
  const tournaments = createTournamentStore(db, teams);
  const games = createGameStore(db);
  const matches = createMatchStore(db, tournaments, games);
  return { db, teams, tournaments, games, matches, backup: createBackupStore(db), file: createTournamentFileStore(db) };
}

async function withServer<T>(run: (base: string) => Promise<T>): Promise<T> {
  const server = http.createServer(createApp());
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    return await run(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

// ---- Teams from a spreadsheet ---------------------------------------------------------

// 32 teams as pasted from Google Sheets (tab-separated, header row), with every kind of
// trouble an organiser's sheet really has.
function sheetOf32(): string {
  const lines = ['Team\tTag\tPlayer 1\tPlayer 2\tPlayer 3\tPlayer 4\tPlayer 5'];
  for (let i = 1; i <= 32; i++) {
    let name = `Team ${i}`;
    let tag = `T${i}`;
    const players = [1, 2, 3, 4, 5].map((p) => `P${i}-${p}`);
    if (i === 3) name = 'ทีมเสือดำแห่งภาคตะวันออกเฉียงเหนือ';         // 33 characters: cut to 24
    if (i === 4) tag = 'TOOLONGTAG';                                  // cut to 6
    if (i === 5) players.push('Sub One', 'Sub Two');                  // 7 players: 2 dropped
    if (i === 6) players[2] = 'A player whose name is far too long';  // cut to 24
    lines.push([name, tag, ...players].join('\t'));
  }
  lines.splice(10, 0, '\tNOTAG\tnobody');                 // a row with no team name
  lines.push('team 7\tDUP\tx');                             // the same name again, other case
  lines.push('Already Here\tAH\ty');                        // a team the registry already has
  lines.push('\t\t\t');                                     // blank: not a row at all
  return lines.join('\r\n');
}

test('32 teams pasted from a sheet: the plan shows every cut and drop before anything is saved', () => {
  const plan = planImport(parseSheet(sheetOf32()), ['Already here']);
  assert.strictEqual(plan.hasHeader, true);
  assert.strictEqual(plan.teams.length, 32, 'all 32 teams, nothing else');
  assert.strictEqual(plan.rows, 35, '32 teams + no-name + duplicate + already here');

  const byKind = (kind: string) => plan.notes.filter((n) => n.kind === kind);
  const nameCut = must(byKind('nameCut')[0]);
  assert.strictEqual(nameCut.to, 'ทีมเสือดำแห่งภาคตะวันออกเฉียงเหนือ'.slice(0, 24));
  assert.strictEqual(nameCut.row, 4, 'the sheet\'s own row number (header is row 1)');
  assert.deepStrictEqual(byKind('tagCut').map((n) => [n.team, n.to]), [['Team 4', 'TOOLON']]);
  assert.deepStrictEqual(byKind('playersDropped').map((n) => [n.team, n.dropped]), [['Team 5', ['Sub One', 'Sub Two']]]);
  assert.deepStrictEqual(byKind('playerCut').map((n) => n.to), ['A player whose name is f']);
  assert.strictEqual(byKind('noName').length, 1);
  assert.deepStrictEqual(byKind('duplicate').map((n) => n.team), ['team 7']);
  assert.deepStrictEqual(byKind('exists').map((n) => n.team), ['Already Here']);
  assert.strictEqual(plan.notes.length, 7, 'and nothing else is reported');

  const t5 = must(plan.teams.find((t) => t.name === 'Team 5'));
  assert.deepStrictEqual(t5.players.map((p) => p.name), ['P5-1', 'P5-2', 'P5-3', 'P5-4', 'P5-5']);
});

test('a sheet without a header is team, tag, players; quoted cells keep commas and newlines', () => {
  const rows = parseSheet('"Alpha, Inc",AL,"Ann ""Ace""",Bob\n"Beta\nTwo";BE');
  assert.deepStrictEqual(rows[0], ['Alpha, Inc', 'AL', 'Ann "Ace"', 'Bob']);
  const plan = planImport(parseSheet('Alpha,AL,Ann,Bob\nBeta,BE'), []);
  assert.strictEqual(plan.hasHeader, false);
  assert.deepStrictEqual(plan.teams.map((t) => [t.name, t.tag, t.players.length]), [['Alpha', 'AL', 2], ['Beta', 'BE', 0]]);
  // A European Excel CSV separates with semicolons.
  assert.deepStrictEqual(parseSheet('Alpha;AL;Ann\n'), [['Alpha', 'AL', 'Ann']]);
  // Headers can come in any order, in Thai, and "Players" may head only the first of five.
  const thai = planImport(parseSheet('แท็ก\tชื่อทีม\tผู้เล่น\t\t\nBK\tบางกอก\tก\tข\tค'), []);
  assert.deepStrictEqual(thai.teams.map((t) => [t.name, t.tag, t.players.map((p) => p.name)]), [['บางกอก', 'BK', ['ก', 'ข', 'ค']]]);
});

test('a CSV file\'s encoding is detected: UTF-8 with or without BOM, UTF-16, and Thai Excel\'s cp874', () => {
  const cp874 = Buffer.from([0xb7, 0xd5, 0xc1, 0x2c, 0x41]);   // "ทีม,A" in cp874
  assert.deepStrictEqual(decodeSheet(cp874), { text: 'ทีม,A', encoding: 'cp874' });
  assert.deepStrictEqual(decodeSheet(Buffer.from('ทีม,A', 'utf8')), { text: 'ทีม,A', encoding: 'utf-8' });
  assert.deepStrictEqual(decodeSheet(Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('ทีม,A', 'utf8')])), { text: 'ทีม,A', encoding: 'utf-8' });
  assert.deepStrictEqual(decodeSheet(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('ทีม,A', 'utf16le')])), { text: 'ทีม,A', encoding: 'utf-16le' });
});

test('the import API saves exactly the previewed plan, and pasting it again adds nothing', async () => {
  getStores().teams.create({ name: 'Already here' });
  const before = getStores().teams.list().length;
  await withServer(async (base) => {
    const post = async (url: string, body: unknown) => {
      const res = await fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      return { status: res.status, json: await res.json() as Record<string, unknown> };
    };
    const preview = await post('/api/team-import/preview', { text: sheetOf32() });
    assert.strictEqual(preview.status, 200);
    assert.strictEqual((preview.json.teams as unknown[]).length, 32);
    assert.strictEqual(preview.json.encoding, 'pasted');

    const done = await post('/api/team-import', { text: sheetOf32() });
    assert.strictEqual(done.json.added, 32);
    assert.strictEqual(getStores().teams.list().length, before + 32);
    const t3 = must(getStores().teams.list().find((t) => t.name.startsWith('ทีมเสือดำ')));
    assert.strictEqual(t3.name.length, 24);
    assert.deepStrictEqual(t3.players.map((p) => p.name), ['P3-1', 'P3-2', 'P3-3', 'P3-4', 'P3-5']);

    const again = await post('/api/team-import', { text: sheetOf32() });
    assert.strictEqual(again.json.added, 0, 'every name is in the registry now');
    assert.strictEqual(getStores().teams.list().length, before + 32);

    const file = await post('/api/team-import/preview', { file: Buffer.from([0xb7, 0xd5, 0xc1, 0x2c, 0x41]).toString('base64') });
    assert.strictEqual(file.json.encoding, 'cp874');
    assert.deepStrictEqual((file.json.teams as { name: string }[]).map((t) => t.name), ['ทีม']);

    assert.strictEqual((await post('/api/team-import/preview', { text: '\n\n' })).status, 400);
  });
});

// ---- The tournament-only file ---------------------------------------------------------

function heroState(blue: string[], red: string[], positions: string[] = [], names = ['Alpha', 'Beta']) {
  return {
    ...defaultState,
    teamBlue: { ...defaultState.teamBlue, name: must(names[0]), picks: blue, positions: positions as never },
    teamRed: { ...defaultState.teamRed, name: must(names[1]), picks: red }
  };
}

// The organiser's PC: four teams, a drawn bracket, one game played.
function organiser() {
  const pc = build();
  const t = must(pc.tournaments.create({ name: 'Spring Cup', format: 'single_elim', bestOf: 3 }).tournament);
  const ids = ['Alpha', 'Beta', 'Gamma', 'Delta'].map((name, i) => {
    const team = must(pc.teams.create({ name, tag: name.slice(0, 2), players: [{ name: `${name} One` }] }).team);
    pc.tournaments.addTeam(t.id, team.id, i);
    return team.id;
  });
  must(pc.matches.generate(t.id).matches);
  fs.mkdirSync(LOGO_DIR, { recursive: true });
  fs.writeFileSync(teamLogoFilePath(must(ids[0]), 'png'), PNG);
  pc.teams.setLogo(must(ids[0]), { v: 1, ext: 'png' });
  return { pc, t, ids };
}

// What travels: the JSON text, read back the way the import route reads it.
const send = (file: unknown) => {
  const read = readBackup(JSON.parse(JSON.stringify(file)), 'tournament');
  assert.strictEqual(read.error, undefined, read.error ?? '');
  return must(read.file).data;
};

test('a tournament sent, edited and sent again ends updated on the other PC, not doubled', () => {
  const { pc: a, t } = organiser();
  const b = build();
  b.teams.create({ name: 'Somebody Else' });

  const first = must(a.backup.exportTournament(t.id, 'test'));
  assert.strictEqual(first.kind, 'tournament');
  assert.strictEqual(first.data.tournaments.length, 1);
  assert.deepStrictEqual(first.data.skins, {});
  assert.strictEqual(Object.keys(first.data.logos).length, 1, 'the team logo travels');

  const preview1 = must(b.file.preview(send(first)));
  assert.deepStrictEqual([preview1.name, preview1.teams, preview1.teamsHere, preview1.sameId], ['Spring Cup', 4, 0, null]);
  const added = must(b.file.importFile(send(first), 'add').report);
  assert.strictEqual(added.tournamentId, t.id, 'a tournament new to this PC keeps its id');
  assert.deepStrictEqual([added.teamsAdded, added.teamsUpdated, added.logosWritten], [4, 0, 1]);
  assert.strictEqual(b.matches.list(t.id).length, a.matches.list(t.id).length);

  // Back on the organiser's PC: renamed, a roster change, and the first semi played 2-1.
  a.tournaments.update(t.id, { name: 'Spring Cup Final Edition', format: 'single_elim', bestOf: 3 });
  const alpha = must(a.teams.list().find((x) => x.name === 'Alpha'));
  a.teams.update(alpha.id, { name: 'Alpha Wolves', tag: 'AW', players: [{ name: 'New Captain' }] });
  const semi = must(a.matches.list(t.id).find((m) => m.round === 1 && !m.isBye));
  must(a.matches.setResult(semi.id, 2, 1).match);
  const game = must(a.games.forMatch(semi.id)[0]);
  a.games.captureDraft(game.id, heroState(heroes.heroesData.heroes.slice(0, 5), heroes.heroesData.heroes.slice(5, 10), [], [game.blueName, game.redName]));
  assert.strictEqual(must(a.games.get(game.id)).slots.length, 10, 'the organiser recorded a draft');

  const second = must(a.backup.exportTournament(t.id, 'test'));
  const preview2 = must(b.file.preview(send(second)));
  assert.deepStrictEqual(preview2.sameId, { id: t.id, name: 'Spring Cup' }, 'this PC has it: offer replace');
  assert.strictEqual(preview2.teamsHere, 4);

  const replaced = must(b.file.importFile(send(second), 'replace', t.id).report);
  assert.deepStrictEqual([replaced.teamsAdded, replaced.teamsUpdated], [0, 4]);

  assert.strictEqual(must(b.tournaments.get(t.id)).name, 'Spring Cup Final Edition');
  assert.strictEqual(b.tournaments.list().length, 1, 'replaced, not added');
  assert.strictEqual(b.teams.list().length, 5, 'four teams updated, Somebody Else untouched');
  const bAlpha = must(b.teams.get(alpha.id));
  assert.deepStrictEqual([bAlpha.name, bAlpha.tag, must(bAlpha.players[0]).name], ['Alpha Wolves', 'AW', 'New Captain']);
  const bSemi = must(b.matches.list(t.id).find((m) => m.round === semi.round && m.slot === semi.slot && m.bracket === semi.bracket));
  assert.deepStrictEqual([bSemi.scoreA, bSemi.scoreB, bSemi.status], [2, 1, 'complete']);
  assert.strictEqual(b.matches.list(t.id).length, a.matches.list(t.id).length, 'no doubled bracket');
  const bGame = must(b.games.forMatch(bSemi.id)[0]);
  assert.strictEqual(bGame.slots.filter((s) => s.kind === 'pick').length, 10, 'the draft came along');
  assert.strictEqual(b.db.prepare('SELECT COUNT(*) AS n FROM games').get()!.n, a.db.prepare('SELECT COUNT(*) AS n FROM games').get()!.n);

  // "Add as new" of a tournament this PC already has makes a second one with a new id.
  const copy = must(b.file.importFile(send(second), 'add').report);
  assert.notStrictEqual(copy.tournamentId, t.id);
  assert.strictEqual(b.tournaments.list().length, 2);
  assert.strictEqual(b.teams.list().length, 5, 'teams are shared, still not doubled');
});

test('a team typed by hand on the other PC is matched by name; replace refuses while a match is on air', () => {
  const { pc: a, t } = organiser();
  const b = build();
  const typed = must(b.teams.create({ name: 'GAMMA' }).team);
  const report = must(b.file.importFile(send(must(a.backup.exportTournament(t.id, 'test'))), 'add').report);
  assert.deepStrictEqual([report.teamsAdded, report.teamsUpdated], [3, 1]);
  assert.strictEqual(must(b.teams.get(typed.id)).name, 'Gamma', 'the typed team took the file\'s copy');
  assert.ok(b.tournaments.teams(t.id).some((x) => x.id === typed.id));

  const m = must(b.matches.list(t.id).find((x) => x.teamAId && x.teamBId));
  b.db.prepare('INSERT INTO live_match (id, match_id, game_id, since) VALUES (1, ?, NULL, 0)').run(m.id);
  const refused = b.file.importFile(send(must(a.backup.exportTournament(t.id, 'test'))), 'replace', t.id);
  assert.strictEqual(refused.status, 409);
  assert.strictEqual(b.matches.list(t.id).length, a.matches.list(t.id).length, 'nothing changed');
});

test('a tournament file is not a backup, and a backup is not a tournament file', () => {
  const { pc: a, t } = organiser();
  assert.match(must(readBackup(JSON.parse(JSON.stringify(a.backup.exportTournament(t.id, 'x')))).error), /full backups/);
  assert.match(must(readBackup(JSON.parse(JSON.stringify(a.backup.exportAll('x'))), 'tournament').error), /not a Nuzka tournament file/);
});

test('the tournament file routes: download, preview, add, replace (with a backup first)', async () => {
  const s = getStores();
  const t = must(s.tournaments.create({ name: 'Route Cup', format: 'single_elim', bestOf: 1 }).tournament);
  ['R1', 'R2'].forEach((name, i) => s.tournaments.addTeam(t.id, must(s.teams.create({ name }).team).id, i));
  must(s.matches.generate(t.id).matches);
  await withServer(async (base) => {
    const res = await fetch(`${base}/api/tournaments/${t.id}/file`);
    assert.strictEqual(res.status, 200);
    const file = await res.json();
    const post = async (url: string, body: unknown) => {
      const r = await fetch(base + url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      return { status: r.status, json: await r.json() as Record<string, unknown> };
    };
    const preview = await post('/api/tournament-file/preview', { file });
    assert.deepStrictEqual(preview.json.sameId, { id: t.id, name: 'Route Cup' });
    assert.strictEqual((await post('/api/tournament-file/import', { file, mode: 'sideways' })).status, 400);
    const before = fs.existsSync(path.join(DATA, 'backups')) ? fs.readdirSync(path.join(DATA, 'backups')).length : 0;
    const done = await post('/api/tournament-file/import', { file, mode: 'replace', targetId: t.id });
    assert.strictEqual(done.status, 200, JSON.stringify(done.json));
    assert.ok(fs.readdirSync(path.join(DATA, 'backups')).length > before, 'a backup was taken before replacing');
    assert.strictEqual((await fetch(`${base}/api/tournaments/nope/file`)).status, 404);
  });
});

// ---- User heroes ----------------------------------------------------------------------

test('an added hero joins the list, is kept on the board, and is served under the hero URLs', async () => {
  const name = 'zz new hero';
  assert.strictEqual(heroes.sanitizeHero(name), null, 'unknown before');
  const added = heroes.addUserHero('  ZZ  New Hero ', PNG, PNG);
  assert.deepStrictEqual(added, { name });
  assert.ok(heroes.heroesData.heroes.includes(name));
  assert.strictEqual(heroes.sanitizeHero(name), name);
  const state = sanitizeState({ ...defaultState, teamBlue: { ...defaultState.teamBlue, picks: [name] } });
  assert.strictEqual(state.teamBlue.picks[0], name, 'sanitizeState no longer drops the pick');
  assert.deepStrictEqual(heroes.userHeroNames(), [name]);

  await withServer(async (base) => {
    const full = await fetch(`${base}/images/heroes/${encodeURIComponent(name)}.png`);
    assert.strictEqual(full.status, 200);
    assert.deepStrictEqual(Buffer.from(await full.arrayBuffer()), PNG);
    assert.strictEqual((await fetch(`${base}/images/heroes-icons/${encodeURIComponent(name)}.png`)).status, 200);
    assert.strictEqual((await fetch(`${base}/images/heroes/airi.png`)).status, 200, 'built-ins still served');
    const list = await (await fetch(`${base}/api/heroes`)).json() as { heroes: string[] };
    assert.ok(list.heroes.includes(name), '/api/heroes lists it with no restart');
    const user = await (await fetch(`${base}/api/user-heroes`)).json() as { heroes: string[] };
    assert.deepStrictEqual(user.heroes, [name]);

    const post = (body: unknown) => fetch(`${base}/api/user-heroes`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const b64 = PNG.toString('base64');
    assert.strictEqual((await post({ name: 'Airi', full: b64, icon: b64 })).status, 400, 'a built-in hero, any case');
    assert.strictEqual((await post({ name: '../evil', full: b64, icon: b64 })).status, 400, 'a name that is not a plain word');
    assert.strictEqual((await post({ name: 'fake', full: Buffer.from('<html>').toString('base64'), icon: b64 })).status, 400, 'not a PNG');
    assert.strictEqual((await post({ name: 'second one', full: b64, icon: b64 })).status, 200);
    assert.strictEqual((await fetch(`${base}/api/user-heroes/second%20one`, { method: 'DELETE' })).status, 200);
    assert.strictEqual((await fetch(`${base}/api/user-heroes/airi`, { method: 'DELETE' })).status, 404, 'built-ins cannot be removed');
  });

  assert.ok(heroes.removeUserHero(name));
  assert.strictEqual(heroes.sanitizeHero(name), null);
  assert.ok(!fs.existsSync(path.join(heroes.USER_HERO_DIR, `${name}.png`)));
});

test('hero names are strict: a-z, digits and single spaces, up to 24', () => {
  assert.strictEqual(heroes.cleanHeroName('Bolt  Baron'), 'bolt baron');
  for (const bad of ['', ' ', 'a/b', 'a.b', 'ทีม', 'x'.repeat(25), 'a\\b', 'con.png']) {
    assert.strictEqual(heroes.cleanHeroName(bad), null, bad);
  }
});

// ---- The Stats migration --------------------------------------------------------------

test('migration 7 runs after a VACUUM INTO copy, keeps old games, and new games record end time and lanes', () => {
  const dir = path.join(TMP, 'migrate');
  fs.mkdirSync(dir, { recursive: true });
  const dbPath = path.join(dir, 'tournament.db');

  // A database as Nuzka left it at schema 6, with one game played.
  const old = new DatabaseSync(dbPath);
  MIGRATIONS.slice(0, 6).forEach((sql) => old.exec(sql));
  old.exec('PRAGMA user_version = 6');
  old.exec(`INSERT INTO tournaments (id, name, created_at, updated_at) VALUES ('g1', 'Old Cup', 1, 1);
    INSERT INTO matches (id, tournament_id, round, slot, created_at) VALUES ('m1', 'g1', 1, 0, 1);
    INSERT INTO games (id, match_id, game_no, draft_locked, winner, started_at, updated_at) VALUES ('x1', 'm1', 1, 1, 'blue', 100, 200);
    INSERT INTO game_slots (game_id, side, kind, idx, hero) VALUES ('x1', 'blue', 'pick', 0, 'airi');`);
  old.close();

  const s = build(dbPath);
  assert.strictEqual((s.db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version, MIGRATIONS.length);
  const copy = must(listCopies(dbPath).find((c) => c.name.startsWith('migrate-6-7-')), 'the before-migrate copy');
  const copied = new DatabaseSync(path.join(dir, 'backups', 'db', copy.name), { readOnly: true });
  assert.strictEqual((copied.prepare('PRAGMA user_version').get() as { user_version: number }).user_version, 6);
  copied.close();

  const oldGame = must(s.games.get('x1'));
  assert.deepStrictEqual([oldGame.endedAt, oldGame.startedAt, must(oldGame.slots[0]).lane ?? ''], [null, 100, ''], 'old games: not recorded, nothing invented');

  // A new game: frozen at the draw, drafted with lanes later, then won.
  const m = must(s.matches.get('m1'));
  const fresh = s.games.ensure(m.id, 2, { blueTeamId: null, redTeamId: null, blueName: 'Alpha', redName: 'Beta' });
  s.db.prepare('UPDATE games SET started_at = 5 WHERE id = ?').run(fresh.id);  // created days ago
  const [h0, h1, h2] = heroes.heroesData.heroes;
  s.games.captureDraft(fresh.id, heroState([must(h0), must(h1)], [must(h2)], ['jungle', 'carry']));
  const drafted = must(s.games.get(fresh.id));
  assert.ok(drafted.startedAt > 5, 'the start moves to the first hero drafted');
  assert.deepStrictEqual(drafted.slots.filter((x) => x.kind === 'pick').map((x) => [x.side, x.idx, x.lane ?? '']),
    [['blue', 0, 'jungle'], ['blue', 1, 'carry'], ['red', 0, '']]);
  assert.strictEqual(drafted.endedAt, null);

  const won = must(s.games.setWinner(fresh.id, 'red'));
  assert.ok(won.endedAt !== null && won.endedAt >= drafted.startedAt);
  assert.strictEqual(must(s.games.setWinner(fresh.id, null)).endedAt, null, 'undoing the result clears the end');
  s.games.setWinner(fresh.id, 'red');

  // A later draft change (a lane fixed) keeps the start.
  const start = must(s.games.get(fresh.id)).startedAt;
  s.games.captureDraft(fresh.id, heroState([must(h0), must(h1)], [must(h2)], ['midlane', 'carry']));
  assert.strictEqual(must(s.games.get(fresh.id)).startedAt, start);

  // Both survive a backup and a restore into an empty PC.
  const file = readBackup(JSON.parse(JSON.stringify(s.backup.exportAll('x'))));
  const empty = build();
  empty.backup.restore(must(file.file));
  const back = must(empty.games.get(fresh.id));
  assert.strictEqual(back.endedAt, must(s.games.get(fresh.id)).endedAt);
  assert.strictEqual(must(back.slots.find((x) => x.side === 'blue' && x.idx === 0)).lane, 'midlane');
  s.db.close();
});
