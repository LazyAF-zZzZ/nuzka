// Data safety (B1): every way a tournament has been, or could be, lost ends restorable.
//
// The cases the phase must cover: a migration, a corrupt database, a stale WAL like
// 2026-09-28, a regenerated bracket, and a backup that brings a layout and its pictures back.
// Each case starts from an empty data folder; the database is closed between "starts".
//
// Environment first, before anything loads config. state.json is written broken on purpose
// before live-state loads it, to check it is kept as state.json.bad.

import test from 'node:test';
import assert from 'node:assert';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';
import { DatabaseSync } from 'node:sqlite';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rov-data-safety-'));
const DATA = path.join(TMP, 'data');
const MEDIA = path.join(TMP, 'media');
process.env.ROV_USER_DATA_DIR = DATA;
process.env.ROV_USER_MEDIA_DIR = MEDIA;
process.env.ROV_USER_SOUND_DIR = path.join(TMP, 'sounds');
process.env.CONTROL_TOKEN = '';
fs.mkdirSync(DATA, { recursive: true });
fs.writeFileSync(path.join(DATA, 'state.json'), '{"theme": {"accent": "#ff0000"', 'utf8');

const safety = require('../server/services/data-safety') as typeof import('../server/services/data-safety');
const auto = require('../server/services/auto-backup') as typeof import('../server/services/auto-backup');
const { getStores, closeStores } = require('../server/store/index') as typeof import('../server/store/index');
const { getDatabase } = require('../server/store/db') as typeof import('../server/store/db');
const { MIGRATIONS } = require('../server/store/migrations') as typeof import('../server/store/migrations');
const { listCopies, copyDir } = require('../server/store/db-copies') as typeof import('../server/store/db-copies');
const live = require('../server/store/live-state') as typeof import('../server/store/live-state');
const { createApp } = require('../server/index') as typeof import('../server/index');
import { must } from './helpers';

const DB = path.join(DATA, 'tournament.db');
const T0 = Date.parse('2026-09-28T07:00:00Z');
const at = (minutes: number): number => T0 + minutes * 60 * 1000;

function fresh(): void {
  closeStores();
  for (const f of [DB, `${DB}-wal`, `${DB}-shm`]) fs.rmSync(f, { force: true });
  fs.rmSync(path.join(DATA, 'backups'), { recursive: true, force: true });
  fs.rmSync(MEDIA, { recursive: true, force: true });
}

function addTeams(n: number): void {
  const s = getStores();
  for (let i = 1; i <= n; i++) s.teams.create({ name: `Team ${i}` });
}

const teamCount = (): number => getStores().teams.list().length;
const sha = (file: string): string => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

test.after(() => {
  closeStores();
  fs.rmSync(TMP, { recursive: true, force: true });
});

test('a state.json that does not parse is kept as state.json.bad before defaults replace it', () => {
  assert.strictEqual(fs.readFileSync(path.join(DATA, 'state.json.bad'), 'utf8'), '{"theme": {"accent": "#ff0000"');
  assert.ok(live.getState().theme, 'the app still starts, on defaults');
});

test('no database: the start check creates nothing and says none', () => {
  fresh();
  assert.strictEqual(safety.checkDatabaseAtStart().status, 'none');
  assert.ok(!fs.existsSync(DB));
  assert.ok(!fs.existsSync(copyDir(DB)));
});

test('every start takes a raw copy before opening; the newest five are kept', () => {
  fresh();
  addTeams(3);
  closeStores();
  for (let i = 0; i < 7; i++) {
    assert.strictEqual(safety.checkDatabaseAtStart({ now: at(i) }).status, 'ok');
    closeStores();
  }
  const starts = listCopies(DB).filter((c) => c.reason === 'start');
  assert.strictEqual(starts.length, 5);
  assert.strictEqual(starts[0]!.teams, 3, 'counts are written once the database opened');
});

test('a migration: the version about to migrate takes a VACUUM INTO copy first, and the old data is in it', () => {
  fresh();
  // A database as an older Nuzka left it: migrations 1 to 5, one team.
  const old = new DatabaseSync(DB);
  old.exec('PRAGMA journal_mode = WAL');
  MIGRATIONS.slice(0, 5).forEach((sql) => old.exec(sql));
  old.exec('PRAGMA user_version = 5');
  old.exec("INSERT INTO teams (id, name, tag, logo_v, logo_ext, created_at, updated_at) VALUES ('t-old', 'Old Guard', '', 0, '', 1, 1)");
  old.close();

  assert.strictEqual(safety.checkDatabaseAtStart({ now: at(10) }).status, 'ok');
  assert.strictEqual(teamCount(), 1);
  const copy = must(listCopies(DB).find((c) => c.reason === 'migrate'));
  // To whatever this build knows (6 when written; B3 added 7).
  assert.ok(copy.name.startsWith(`migrate-5-${MIGRATIONS.length}-`), copy.name);
  assert.strictEqual(copy.teams, 1);

  const inCopy = new DatabaseSync(path.join(copyDir(DB), copy.name));
  assert.strictEqual((inCopy.prepare('PRAGMA user_version').get() as { user_version: number }).user_version, 5);
  assert.strictEqual((inCopy.prepare('SELECT name FROM teams').get() as { name: string }).name, 'Old Guard');
  inCopy.close();
});

test('a failed migration is reported, is not retried on every request, and an automatic backup brings the data back', () => {
  fresh();
  addTeams(4);
  const backup = auto.takeBackup('change', at(20));
  assert.ok(backup.written);
  // Migration 6 runs again over a database that already has its column: it fails.
  getDatabase().exec('PRAGMA user_version = 5');
  closeStores();

  const checked = safety.checkDatabaseAtStart({ now: at(21) });
  assert.strictEqual(checked.status, 'migrationFailed', checked.message);
  assert.throws(() => getStores());
  assert.throws(() => getStores());
  assert.strictEqual(listCopies(DB).filter((c) => c.reason === 'migrate').length, 1, 'one copy, not one per request');

  const went = safety.goBackAtStart(backup.written ? backup.entry.name : '', at(22));
  assert.ok(went.ok, String(went.error));
  assert.strictEqual(safety.checkDatabaseAtStart({ copy: false }).status, 'ok');
  assert.strictEqual(teamCount(), 4);
  assert.ok(listCopies(DB).some((c) => c.name === went.aside && c.reason === 'before-restore'), 'the broken file is kept aside');
  // Its rows still read, so the list can say what it holds.
  assert.strictEqual(listCopies(DB).find((c) => c.name === went.aside)?.teams, 4);
});

test('a database from a newer Nuzka is refused and left byte for byte as it was', () => {
  fresh();
  addTeams(2);
  getDatabase().exec(`PRAGMA user_version = ${MIGRATIONS.length + 3}`);
  getDatabase().exec('PRAGMA wal_checkpoint(TRUNCATE)');
  closeStores();
  const before = sha(DB);

  const checked = safety.checkDatabaseAtStart({ now: at(30) });
  assert.strictEqual(checked.status, 'tooNew');
  assert.match(checked.message, /newer version of Nuzka/);
  assert.throws(() => getStores(), /newer version/);
  assert.strictEqual(sha(DB), before);
});

test('a corrupt database: the check says so, and the copy from an earlier start brings it back', () => {
  fresh();
  addTeams(5);
  closeStores();
  assert.strictEqual(safety.checkDatabaseAtStart({ now: at(40) }).status, 'ok');
  closeStores();
  const good = must(listCopies(DB)[0]);

  const bytes = fs.readFileSync(DB);
  bytes.fill(0x41, 0, 100);   // the header is gone
  fs.writeFileSync(DB, bytes);
  fs.rmSync(`${DB}-wal`, { force: true });
  assert.strictEqual(safety.checkDatabaseAtStart({ now: at(41) }).status, 'corrupt');

  const went = safety.goBackAtStart(good.name, at(42));
  assert.ok(went.ok, String(went.error));
  assert.strictEqual(safety.checkDatabaseAtStart({ copy: false }).status, 'ok');
  assert.strictEqual(teamCount(), 5);
});

test('2026-09-28: a stale main file whose data lived only in the WAL; the start copy keeps both, and going back restores 32 teams', () => {
  fresh();
  addTeams(32);
  // The process is killed while it holds the database: the main file lags, the WAL has the rows.
  const crash = path.join(TMP, 'crash');
  fs.mkdirSync(crash, { recursive: true });
  fs.copyFileSync(DB, path.join(crash, 'tournament.db'));
  fs.copyFileSync(`${DB}-wal`, path.join(crash, 'tournament.db-wal'));
  assert.ok(fs.statSync(path.join(crash, 'tournament.db-wal')).size > 0, 'the rows are in the WAL');
  closeStores();
  fs.rmSync(path.join(DATA, 'backups'), { recursive: true, force: true });
  for (const f of [DB, `${DB}-wal`, `${DB}-shm`]) fs.rmSync(f, { force: true });
  fs.copyFileSync(path.join(crash, 'tournament.db'), DB);
  fs.copyFileSync(path.join(crash, 'tournament.db-wal'), `${DB}-wal`);

  // Start 1: copy taken before the open, the WAL with it.
  assert.strictEqual(safety.checkDatabaseAtStart({ now: at(50) }).status, 'ok');
  assert.strictEqual(teamCount(), 32);
  assert.ok(auto.takeBackup('change', at(51)).written);
  const startCopy = must(listCopies(DB).find((c) => c.reason === 'start'));
  assert.ok(fs.existsSync(path.join(copyDir(DB), `${startCopy.name}-wal`)), 'the WAL was copied too');
  closeStores();

  // The loss: the stale main file comes back without its WAL.
  for (const f of [DB, `${DB}-wal`, `${DB}-shm`]) fs.rmSync(f, { force: true });
  fs.copyFileSync(path.join(crash, 'tournament.db'), DB);
  const checked = safety.checkDatabaseAtStart({ now: at(52) });
  assert.strictEqual(checked.status, 'shrunk', 'quick_check passes on it; the count comparison does not');
  assert.strictEqual(teamCount(), 0);

  const point = must(safety.listRestorePoints().find((p) => p.id === startCopy.name));
  assert.strictEqual(point.teams, 32);
  const went = safety.goBackAtStart(point.id, at(53));
  assert.ok(went.ok, String(went.error));
  assert.strictEqual(safety.checkDatabaseAtStart({ copy: false }).status, 'ok');
  assert.strictEqual(teamCount(), 32);
});

test('a shrunk database the operator keeps on purpose stops warning, until the next real loss', () => {
  fresh();
  addTeams(3);
  assert.ok(auto.takeBackup('change', at(60)).written);
  for (const t of getStores().teams.list()) getStores().teams.remove(t.id);
  closeStores();
  assert.strictEqual(safety.checkDatabaseAtStart({ now: at(61) }).status, 'shrunk');
  assert.strictEqual(safety.acceptDatabaseAsItIs().status, 'ok');
  closeStores();
  assert.strictEqual(safety.checkDatabaseAtStart({ now: at(62) }).status, 'ok');

  addTeams(2);
  assert.ok(auto.takeBackup('change', at(63)).written);
  for (const t of getStores().teams.list()) getStores().teams.remove(t.id);
  closeStores();
  assert.strictEqual(safety.checkDatabaseAtStart({ now: at(64) }).status, 'shrunk');
});

test('a regenerated bracket: the merge says why it cannot add, changes nothing, and going back restores the old bracket', () => {
  fresh();
  const s = getStores();
  const tournament = must(s.tournaments.create({ name: 'Cup', format: 'single_elim', bestOf: 3 }).tournament);
  addTeams(4);
  s.teams.list().forEach((team, i) => s.tournaments.addTeam(tournament.id, team.id, i));
  const drawn = must(s.matches.generate(tournament.id).matches).map((m) => m.id).sort();
  const backup = auto.takeBackup('change', at(70));
  assert.ok(backup.written);
  const name = backup.written ? backup.entry.name : '';

  s.matches.clear(tournament.id);
  const redrawn = must(s.matches.generate(tournament.id).matches).map((m) => m.id).sort();
  assert.notDeepStrictEqual(redrawn, drawn);
  // The tournament is already here, so the merge adds the backup's old matches into it, and they
  // clash with the redrawn ones in the same positions.
  const result = auto.restoreBackup(name);
  assert.ok('error' in result, 'the merge cannot add them');
  assert.strictEqual(result.status, 409);
  assert.match(result.error, /drawn again/);
  assert.deepStrictEqual(getStores().matches.list(tournament.id).map((m) => m.id).sort(), redrawn, 'nothing changed');

  const went = safety.goBackAtStart(name, at(71));
  assert.ok(went.ok, String(went.error));
  assert.deepStrictEqual(getStores().matches.list(tournament.id).map((m) => m.id).sort(), drawn);
});

test('a backup carries the overlay design and its layout pictures, and going back puts both back', () => {
  fresh();
  addTeams(2);
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('a picture')]);
  const dir = path.join(MEDIA, 'layout-images');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'draft-image-1.png'), png);
  const state = live.getState();
  state.layout = { draft: { 'image-1': { x: 40, y: 20, s: 1, h: false, k: true, im: { e: 'png', v: 7, l: 'front' } } } };
  state.theme = { ...state.theme, accent: '#12ab34' };

  const backup = auto.takeBackup('change', at(80));
  assert.ok(backup.written);
  const name = backup.written ? backup.entry.name : '';
  const file = JSON.parse(fs.readFileSync(path.join(DATA, 'backups', name), 'utf8')) as {
    data: { state: Record<string, unknown>; layoutImages: Record<string, unknown> };
  };
  assert.ok(file.data.layoutImages['draft-image-1'], 'the picture is in the backup');
  assert.strictEqual(file.data.state.hotkeys, undefined, 'never the hotkeys');
  assert.strictEqual(file.data.state.teamBlue, undefined, 'never the live match');

  // The design is lost.
  live.getState().layout = {};
  live.getState().theme = { ...live.getState().theme, accent: '#000000' };
  fs.rmSync(dir, { recursive: true, force: true });

  const went = safety.goBackAtStart(name, at(81));
  assert.ok(went.ok, String(went.error));
  const after = live.getState();
  assert.deepStrictEqual(after.layout.draft?.['image-1']?.im, { e: 'png', v: 7, l: 'front' });
  assert.strictEqual(after.theme.accent, '#12ab34');
  assert.deepStrictEqual(fs.readFileSync(path.join(dir, 'draft-image-1.png')), png);
});

test('/api/app-info reports the start check and /api/backup/points lists every restore point', async () => {
  fresh();
  addTeams(1);
  assert.ok(auto.takeBackup('change', at(90)).written);
  closeStores();
  safety.checkDatabaseAtStart({ now: at(91) });

  const server = http.createServer(createApp());
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const port = (server.address() as { port: number }).port;
  try {
    const info = await (await fetch(`http://127.0.0.1:${port}/api/app-info`)).json() as Record<string, unknown>;
    assert.strictEqual(info.db, 'ok');
    assert.strictEqual(info.dbMessage, '');
    const points = await (await fetch(`http://127.0.0.1:${port}/api/backup/points`)).json() as { points: Array<Record<string, unknown>> };
    assert.deepStrictEqual(points.points.map((p) => p.kind).sort(), ['backup', 'copy']);
    assert.ok(points.points.every((p) => p.teams === 1));
  } finally {
    server.close();
  }
});

test('going back to something that is not a restore point changes nothing', () => {
  fresh();
  addTeams(2);
  closeStores();
  for (const id of ['../tournament.db', 'auto-20260928-070000.json', 'start-20260928-070000.db']) {
    assert.strictEqual(safety.goBackAtStart(id, at(95)).ok, false);
  }
  assert.strictEqual(teamCount(), 2);
});
