// "Bring my events from Nuzka 3" (services/nuzka3-import.ts).
//
// The check the plan asks for: an import from a throwaway Nuzka 3 folder ends with identical data,
// and that folder is byte for byte unchanged afterwards, with no -shm created in it. The source is
// given through ROV_NUZKA3_DIR: inside the Claude desktop app %APPDATA% is a merged sandbox copy.
//
// The Nuzka 3 folder is made by this same backend (it is the same code), then copied aside while
// the database is still open, so the copy has its rows in the WAL as a running Nuzka 3 leaves them.

import test from 'node:test';
import assert from 'node:assert';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rov-nuzka3-import-'));
const DATA = path.join(TMP, 'n4', 'data');
const MEDIA = path.join(TMP, 'n4', 'media');
const SOUNDS = path.join(TMP, 'n4', 'sounds');
const N3 = path.join(TMP, 'RovOverlayTool3');
const INSTALL = path.join(TMP, 'n3-install');
const SHIPPED = path.join(TMP, 'shipped');
process.env.ROV_USER_DATA_DIR = DATA;
process.env.ROV_USER_MEDIA_DIR = MEDIA;
process.env.ROV_USER_SOUND_DIR = SOUNDS;
process.env.ROV_SHIPPED_SOUND_DIR = SHIPPED;
process.env.ROV_NUZKA3_DIR = N3;
process.env.CONTROL_TOKEN = '';
fs.mkdirSync(SHIPPED, { recursive: true });
fs.writeFileSync(path.join(SHIPPED, 'pick.mp3'), 'nuzka pick sound');

const imp = require('../server/services/nuzka3-import') as typeof import('../server/services/nuzka3-import');
const safety = require('../server/services/data-safety') as typeof import('../server/services/data-safety');
const { getStores, closeStores } = require('../server/store/index') as typeof import('../server/store/index');
const { readV2 } = require('../server/domain/import-v2') as typeof import('../server/domain/import-v2');
const live = require('../server/store/live-state') as typeof import('../server/store/live-state');
const { createApp } = require('../server/index') as typeof import('../server/index');
import { must } from './helpers';

const DB = path.join(DATA, 'tournament.db');
const sha = (file: string): string => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');

// Every file under a folder with its bytes and modified time: "unchanged" means all of it.
function snapshot(root: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (dir: string): void => {
    for (const name of fs.readdirSync(dir)) {
      const full = path.join(dir, name);
      const stat = fs.statSync(full);
      if (stat.isDirectory()) walk(full);
      else out[path.relative(root, full)] = `${sha(full)} ${stat.mtimeMs}`;
    }
  };
  walk(root);
  return out;
}

function emptyNuzka4(): void {
  closeStores();
  fs.rmSync(path.join(TMP, 'n4'), { recursive: true, force: true });
  fs.mkdirSync(DATA, { recursive: true });
  live.setState({ ...live.getState(), theme: { ...live.getState().theme, accent: '#123456' } });
  live.flushState();
}

// The tables an import must bring over, read from a copy (readV2 never opens the folder it is given).
function tables(dataDir: string): unknown {
  const read = readV2(dataDir);
  if (read.error !== undefined) throw new Error(read.error);
  const { teams, tournaments, matches, games } = read.file.data;
  return { teams, tournaments, matches, games };
}

let n3Before: Record<string, string> = {};

test.before(() => {
  // A Nuzka 3 user's season: 6 teams, one with a logo, a drawn bracket, a design, a theme, a font,
  // a layout picture, a supporter key and its revoked list, and sounds in both of Nuzka 3's places.
  emptyNuzka4();
  const s = getStores();
  for (let i = 1; i <= 6; i++) s.teams.create({ name: `Team ${i}`, tag: `T${i}` });
  const logoTeam = s.teams.list()[0]!;
  s.teams.setLogo(logoTeam.id, { v: 3, ext: 'png' });
  fs.mkdirSync(path.join(MEDIA, 'team-logos'), { recursive: true });
  fs.writeFileSync(path.join(MEDIA, 'team-logos', `${logoTeam.id}.png`), 'logo bytes');
  const cup = must(s.tournaments.create({ name: 'Season Cup', format: 'single_elim', bestOf: 3 }).tournament);
  s.teams.list().forEach((team, i) => s.tournaments.addTeam(cup.id, team.id, i));
  must(s.matches.generate(cup.id).matches);

  live.setState({ ...live.getState(), theme: { ...live.getState().theme, accent: '#ff8800' } });
  live.flushState();
  fs.mkdirSync(path.join(DATA, 'draft-themes'), { recursive: true });
  fs.writeFileSync(path.join(DATA, 'draft-themes', 'gold.json'), '{"name":"Gold"}');
  fs.writeFileSync(path.join(DATA, 'supporter.json'), '{"key":"RVS1-not-a-real-key"}');
  fs.writeFileSync(path.join(DATA, 'revoked-keys.json'), '["abc"]');
  fs.mkdirSync(path.join(MEDIA, 'fonts'), { recursive: true });
  fs.writeFileSync(path.join(MEDIA, 'fonts', 'fabcdefghij.ttf'), Buffer.concat([Buffer.from([0, 1, 0, 0]), Buffer.from('font bytes')]));   // TTF magic
  fs.writeFileSync(path.join(MEDIA, 'fonts', 'fonts.json'), '[{"id":"fabcdefghij","file":"fabcdefghij.ttf","name":"My Font","bytes":10,"added":1,"thai":true}]');
  fs.mkdirSync(path.join(MEDIA, 'layout-images'), { recursive: true });
  fs.writeFileSync(path.join(MEDIA, 'layout-images', 'draft-image-1.png'), 'layout picture');

  // Copied while the connection is open: the rows are still in the WAL.
  fs.mkdirSync(path.join(N3, 'data'), { recursive: true });
  for (const f of ['tournament.db', 'tournament.db-wal', 'tournament.db-shm', 'state.json', 'supporter.json', 'revoked-keys.json']) {
    fs.copyFileSync(path.join(DATA, f), path.join(N3, 'data', f));
  }
  fs.cpSync(path.join(DATA, 'draft-themes'), path.join(N3, 'data', 'draft-themes'), { recursive: true });
  fs.cpSync(MEDIA, path.join(N3, 'media'), { recursive: true });
  fs.writeFileSync(path.join(N3, 'settings.json'), '{"Port":3000,"UpdateChannel":"beta","Language":"en"}');
  fs.mkdirSync(path.join(N3, 'sounds'), { recursive: true });
  fs.writeFileSync(path.join(N3, 'sounds', 'pick.mp3'), 'nuzka pick sound');   // a shipped sound: skipped
  fs.writeFileSync(path.join(N3, 'sounds', 'ban.wav'), 'my ban');
  const oldSounds = path.join(INSTALL, 'current', 'backend', 'public', 'images', 'sounds');
  fs.mkdirSync(oldSounds, { recursive: true });
  fs.writeFileSync(path.join(oldSounds, 'pick.mp3'), 'my old pick');           // the user's, before 3.4.1
  fs.writeFileSync(path.join(oldSounds, 'ban.mp3'), 'my old ban');             // ban.wav in the new folder wins
  fs.writeFileSync(path.join(oldSounds, 'timer-warning.mp3'), 'nuzka pick sound');
  assert.ok(fs.statSync(path.join(N3, 'data', 'tournament.db-wal')).size > 0, 'the rows are in the WAL');

  n3Before = { ...snapshot(N3), ...snapshot(INSTALL) };
  emptyNuzka4();
});

test.after(() => {
  closeStores();
  fs.rmSync(TMP, { recursive: true, force: true });
});

function assertSourceUnchanged(): void {
  assert.deepStrictEqual({ ...snapshot(N3), ...snapshot(INSTALL) }, n3Before, 'Nuzka 3\'s folders are byte for byte unchanged');
}

test('Nuzka 3 is found through ROV_NUZKA3_DIR', () => {
  assert.strictEqual(imp.findNuzka3(), N3);
});

test('first run: an empty Nuzka 4 is filled at the next start and matches Nuzka 3 exactly', () => {
  const prepared = imp.prepareImport(N3, INSTALL);
  if (prepared.error !== undefined) throw new Error(prepared.error);
  const { manifest } = prepared;
  assert.strictEqual(manifest.mode, 'fill');
  assert.strictEqual(manifest.summary.teams, 6);
  assert.deepStrictEqual(manifest.sounds.sort(), ['ban.wav', 'pick.mp3']);
  assertSourceUnchanged();

  // The restart: the server stops (saving state), then starts with the import as its restore point.
  live.flushState();
  closeStores();
  const outcome = safety.goBackAtStart(`import-nuzka3-${manifest.id}`);
  assert.ok(outcome.ok, outcome.error ?? '');
  assert.strictEqual(safety.checkDatabaseAtStart({ copy: false }).status, 'ok');

  assert.deepStrictEqual(tables(DATA), tables(path.join(N3, 'data')), 'teams, tournaments, matches and games match');
  for (const rel of ['data/state.json', 'data/supporter.json', 'data/revoked-keys.json', 'data/draft-themes/gold.json',
    'media/fonts/fabcdefghij.ttf', 'media/fonts/fonts.json', 'media/layout-images/draft-image-1.png']) {
    const here = path.join(TMP, 'n4', rel);
    assert.strictEqual(sha(here), sha(path.join(N3, rel)), rel);
  }
  const logo = fs.readdirSync(path.join(N3, 'media', 'team-logos'))[0]!;
  assert.strictEqual(sha(path.join(MEDIA, 'team-logos', logo)), sha(path.join(N3, 'media', 'team-logos', logo)));
  assert.strictEqual(live.getState().theme.accent, '#ff8800', 'the design in memory is Nuzka 3\'s');
  assert.ok(!fs.existsSync(path.join(DATA, 'settings.json')), 'settings.json never comes across');

  // Sounds: the user's own only, the 3.4.1 folder first, the old install folder for names it lacks.
  assert.strictEqual(fs.readFileSync(path.join(SOUNDS, 'ban.wav'), 'utf8'), 'my ban');
  assert.strictEqual(fs.readFileSync(path.join(SOUNDS, 'pick.mp3'), 'utf8'), 'my old pick');
  assert.ok(!fs.existsSync(path.join(SOUNDS, 'ban.mp3')), 'ban.wav from the new folder wins the name');
  assert.ok(!fs.existsSync(path.join(SOUNDS, 'timer-warning.mp3')), 'a shipped sound is not the user\'s');
  assertSourceUnchanged();

  assert.strictEqual(imp.lastImport()?.id, manifest.id);
  assert.ok(!safety.goBackAtStart(`import-nuzka3-${manifest.id}`).ok, 'the same import cannot run twice');
});

test('undo puts Nuzka 4 back as it was, and the start check does not call it a loss', () => {
  const last = must(imp.lastImport());
  live.flushState();
  closeStores();
  const outcome = safety.goBackAtStart(`undo-nuzka3-${last.id}`);
  assert.ok(outcome.ok, outcome.error ?? '');
  assert.notStrictEqual(safety.checkDatabaseAtStart({ copy: false }).status, 'shrunk');
  assert.strictEqual(getStores().teams.list().length, 0);
  assert.strictEqual(live.getState().theme.accent, '#123456');
  assert.ok(!fs.existsSync(path.join(DATA, 'draft-themes', 'gold.json')));
  assert.ok(!fs.existsSync(path.join(SOUNDS, 'ban.wav')));
  assert.ok(fs.existsSync(path.join(DATA, 'backups', 'nuzka3-import', last.id, 'undone', 'data', 'state.json')), 'what undo took away is kept');
  assert.ok(!safety.goBackAtStart(`undo-nuzka3-${last.id}`).ok, 'nothing left to undo');
  assertSourceUnchanged();
});

test('later runs only merge: what Nuzka 4 lacks is added, nothing is overwritten, a second run adds nothing, undo works', () => {
  emptyNuzka4();
  const s = getStores();
  const own = must(s.teams.create({ name: 'My Own Team' }).team);
  fs.mkdirSync(path.join(DATA, 'draft-themes'), { recursive: true });
  fs.writeFileSync(path.join(DATA, 'draft-themes', 'gold.json'), '{"name":"My Gold"}');
  fs.mkdirSync(SOUNDS, { recursive: true });
  fs.writeFileSync(path.join(SOUNDS, 'pick.wav'), 'nuzka 4 pick');
  const stateBefore = sha(path.join(DATA, 'state.json'));

  const prepared = imp.prepareImport(N3, INSTALL);
  if (prepared.error !== undefined) throw new Error(prepared.error);
  assert.strictEqual(prepared.manifest.mode, 'merge');
  assert.ok(!safety.goBackAtStart(`import-nuzka3-${prepared.manifest.id}`).ok, 'a merge is never a replace');
  const merged = imp.mergeImport(prepared.manifest.id);
  assert.strictEqual(merged.report?.teamsAdded, 6);

  const names = getStores().teams.list().map((t) => t.name).sort();
  assert.deepStrictEqual(names, ['My Own Team', 'Team 1', 'Team 2', 'Team 3', 'Team 4', 'Team 5', 'Team 6']);
  assert.strictEqual(getStores().tournaments.list().length, 1);
  assert.strictEqual(fs.readFileSync(path.join(DATA, 'draft-themes', 'gold.json'), 'utf8'), '{"name":"My Gold"}', 'theme kept');
  assert.strictEqual(fs.readFileSync(path.join(SOUNDS, 'pick.wav'), 'utf8'), 'nuzka 4 pick', 'own pick kept');
  assert.ok(!fs.existsSync(path.join(SOUNDS, 'pick.mp3')), 'no second pick beside it');
  assert.strictEqual(fs.readFileSync(path.join(SOUNDS, 'ban.wav'), 'utf8'), 'my ban', 'missing ban added');
  assert.strictEqual(sha(path.join(DATA, 'state.json')), stateBefore, 'the design is not touched by a merge');
  assert.ok(fs.existsSync(path.join(MEDIA, 'fonts', 'fabcdefghij.ttf')), 'missing font added');

  const again = imp.prepareImport(N3, INSTALL);
  if (again.error !== undefined) throw new Error(again.error);
  assert.strictEqual(again.alreadyHere.teams, 6);
  assert.strictEqual(imp.mergeImport(again.manifest.id).report?.teamsAdded, 0, 'a second run adds nothing');
  assertSourceUnchanged();

  // Undo the first merge: everything since it goes back, the own team stays.
  closeStores();
  live.flushState();
  const undone = safety.goBackAtStart(`undo-nuzka3-${prepared.manifest.id}`);
  assert.ok(undone.ok, undone.error ?? '');
  safety.checkDatabaseAtStart({ copy: false });
  assert.deepStrictEqual(getStores().teams.list().map((t) => t.id), [own.id]);
  assert.ok(!fs.existsSync(path.join(SOUNDS, 'ban.wav')));
  assert.ok(!fs.existsSync(path.join(MEDIA, 'fonts', 'fabcdefghij.ttf')));
  assertSourceUnchanged();
});

test('the routes: found, a folder without Nuzka 3 data refused, bad ids change nothing', async () => {
  const server = http.createServer(createApp());
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as { port: number };
  const post = (url: string, body: unknown): Promise<Response> => fetch(`http://127.0.0.1:${port}${url}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
  });
  try {
    const info = await (await fetch(`http://127.0.0.1:${port}/api/import/nuzka3`)).json() as { found: string };
    assert.strictEqual(info.found, N3);
    assert.strictEqual((await post('/api/import/nuzka3/prepare', { path: TMP })).status, 400);
    assert.strictEqual((await post('/api/import/nuzka3/prepare', { path: path.join(TMP, 'n4') })).status, 400, 'never its own folder');
    assert.strictEqual((await post('/api/import/nuzka3/merge', { id: '../../x' })).status, 400);
    const ok = await (await post('/api/import/nuzka3/prepare', {})).json() as { manifest: { mode: string } };
    assert.strictEqual(ok.manifest.mode, 'merge');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
  assertSourceUnchanged();
});

// Nuzka 3 may still be writing while the files are copied (audit 2026-12-29, left-out item d).
// The database and its WAL are read twice; a copy is kept only when both reads match.
test('the database is copied only when two reads match: a write in between means read again', () => {
  const from = path.join(TMP, 'busy-n3');
  const to = path.join(TMP, 'busy-copy');
  fs.mkdirSync(from, { recursive: true });
  fs.copyFileSync(path.join(N3, 'data', 'tournament.db'), path.join(from, 'tournament.db'));
  fs.copyFileSync(path.join(N3, 'data', 'tournament.db-wal'), path.join(from, 'tournament.db-wal'));

  let calls = 0;
  const copied = imp.copyDatabaseFiles(from, to, () => {
    if (calls++ === 0) fs.appendFileSync(path.join(from, 'tournament.db-wal'), 'a commit landing mid-copy');
  });
  assert.deepStrictEqual(copied, ['tournament.db', 'tournament.db-wal']);
  assert.strictEqual(calls, 2, 'the first pair of reads differed, so it read again');
  for (const f of copied) assert.strictEqual(sha(path.join(to, f)), sha(path.join(from, f)), `${f} matches the source as it is now`);

  // A database that never holds still is refused rather than copied torn.
  const never = path.join(TMP, 'busy-copy-2');
  assert.throws(
    () => imp.copyDatabaseFiles(from, never, () => fs.appendFileSync(path.join(from, 'tournament.db'), 'x')),
    /Nuzka 3 is still writing its database/
  );
  assert.ok(!fs.existsSync(never), 'nothing was written');

  // No WAL at all (Nuzka 3 closed cleanly): only the database.
  fs.rmSync(path.join(from, 'tournament.db-wal'));
  assert.deepStrictEqual(imp.copyDatabaseFiles(from, path.join(TMP, 'busy-copy-3'), () => {}), ['tournament.db']);
});
