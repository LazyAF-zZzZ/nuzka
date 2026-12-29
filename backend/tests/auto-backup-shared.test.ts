// Automatic backups keep each picture once (audit 2026-12-29, finding 9), and a delete or a new
// bracket takes a restore point first (finding 3).

import test from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rov-auto-backup-shared-'));
process.env.ROV_USER_DATA_DIR = path.join(TMP, 'data');
process.env.ROV_USER_MEDIA_DIR = path.join(TMP, 'media');
process.env.ROV_USER_SOUND_DIR = path.join(TMP, 'sounds');
process.env.CONTROL_TOKEN = '';

const auto = require('../server/services/auto-backup') as typeof import('../server/services/auto-backup');
const { getStores } = require('../server/store/index') as typeof import('../server/store/index');
const { closeDatabase } = require('../server/store/db') as typeof import('../server/store/db');
const { createApp } = require('../server/index') as typeof import('../server/index');
const media = require('../server/domain/media') as typeof import('../server/domain/media');
const { readBackup } = require('../server/domain/backup') as typeof import('../server/domain/backup');
import { must } from './helpers';

const png = (bytes: number, fill: number): Buffer => {
  const b = Buffer.alloc(bytes, fill);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b);
  return b;
};
const sharedDir = (): string => path.join(auto.backupDir(), 'shared');
const sharedFiles = (): string[] => (fs.existsSync(sharedDir()) ? fs.readdirSync(sharedDir()).sort() : []);
const T0 = Date.parse('2026-01-01T12:00:00Z');   // before the real clock: the routes' backups are the newest
const at = (minutes: number): number => T0 + minutes * 60 * 1000;
const SKIN = Object.keys(media.SKIN_SLOTS)[0] as keyof typeof media.SKIN_SLOTS;

let logoTeam = '';

test.after(() => {
  closeDatabase();
  fs.rmSync(TMP, { recursive: true, force: true });
});

test('pictures are stored once beside the backups, and each backup file only names them', () => {
  const s = getStores();
  const team = must(s.teams.create({ name: 'Logo Team' }).team);
  logoTeam = team.id;
  fs.mkdirSync(media.LOGO_DIR, { recursive: true });
  fs.mkdirSync(media.SKIN_DIR, { recursive: true });
  s.teams.setLogo(team.id, { v: 1, ext: 'png' });
  fs.writeFileSync(media.teamLogoFilePath(team.id, 'png'), png(200_000, 1));
  fs.writeFileSync(media.skinFilePath(SKIN, 'png'), png(300_000, 2));

  const a = auto.takeBackup('change', at(0));
  s.teams.create({ name: 'Second' });
  const b = auto.takeBackup('change', at(1));
  assert.ok(a.written && b.written);
  assert.strictEqual(sharedFiles().length, 2, 'one logo and one skin, kept once for both backups');
  for (const entry of [a.entry, b.entry]) {
    assert.ok(entry.bytes < 20_000, `${entry.name} is ${entry.bytes} bytes: no picture inside`);
    const raw = JSON.parse(fs.readFileSync(path.join(auto.backupDir(), entry.name), 'utf8'));
    assert.match(raw.data.logos[team.id].shared, /^[0-9a-f]{64}$/);
    assert.strictEqual(raw.data.logos[team.id].bytes, undefined);
  }
  assert.deepStrictEqual(auto.takeBackup('interval', at(2)), { written: false, skipped: 'unchanged' });
});

test('restore from the list brings the pictures back byte for byte', () => {
  const s = getStores();
  for (const t of s.teams.list()) { media.removeTeamLogoFiles(t.id); s.teams.remove(t.id); }
  media.removeSkinFiles(SKIN);

  const result = auto.restoreBackup(auto.listBackups()[0].name);
  assert.ok(!('error' in result), JSON.stringify(result));
  assert.strictEqual(result.report.logosWritten, 1);
  assert.strictEqual(result.report.skinsWritten, 1);
  assert.ok(fs.readFileSync(media.teamLogoFilePath(logoTeam, 'png')).equals(png(200_000, 1)));
  assert.ok(fs.readFileSync(media.skinFilePath(SKIN, 'png')).equals(png(300_000, 2)));

  // Go back to this point reads the file the same way.
  const read = readBackup(auto.readAutoBackupFile(auto.listBackups()[0].name));
  assert.ok(read.error === undefined && read.file.data.logos[logoTeam] && read.file.data.skins[SKIN]);
});

test('a missing shared picture drops only that picture, not the restore', () => {
  const name = auto.listBackups()[0].name;
  const raw = JSON.parse(fs.readFileSync(path.join(auto.backupDir(), name), 'utf8'));
  const hash = raw.data.skins[SKIN].shared as string;
  const keep = fs.readFileSync(path.join(sharedDir(), hash));
  fs.rmSync(path.join(sharedDir(), hash));
  const read = readBackup(auto.readAutoBackupFile(name));
  assert.ok(read.error === undefined);
  assert.strictEqual(read.file.data.skins[SKIN], undefined);
  assert.ok(read.file.data.logos[logoTeam]);
  fs.writeFileSync(path.join(sharedDir(), hash), keep);
});

test('a picture no kept backup names any more is deleted', () => {
  const s = getStores();
  const oldSkin = sharedFiles();
  fs.writeFileSync(media.skinFilePath(SKIN, 'png'), png(300_000, 3));
  for (let i = 0; i < auto.KEEP + 1; i++) {
    s.teams.create({ name: `Busy ${i}` });
    assert.ok(auto.takeBackup('change', at(10 + i)).written);
  }
  const now = sharedFiles();
  assert.strictEqual(now.length, 2, 'the logo and the new skin');
  assert.strictEqual(now.filter((h) => oldSkin.includes(h)).length, 1, 'the logo stayed, the old skin went');
  // Every kept backup still restores with its pictures.
  for (const entry of auto.listBackups()) {
    const read = readBackup(auto.readAutoBackupFile(entry.name));
    assert.ok(read.error === undefined && read.file.data.skins[SKIN], entry.name);
  }
});

test('Save a backup is still one file with every picture in it', () => {
  const file = getStores().backup.exportAll('test');
  assert.ok(file.data.logos[logoTeam].bytes.length > 0);
  assert.ok(file.data.skins[SKIN].bytes.length > 0);
});

// Each destructive route, called right after a change no backup has yet: the newest backup must
// hold that change, i.e. the data from just before the route ran.
test('deletes and new brackets take a restore point holding the data from just before', async () => {
  const server: http.Server = await new Promise((resolve) => { const sv = createApp().listen(0, '127.0.0.1', () => resolve(sv)); });
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const call = (method: string, url: string, body?: unknown) => fetch(`${base}${url}`, {
    method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body)
  });
  try {
    const s = getStores();
    const ids = [0, 1, 2, 3, 4, 5].map((i) => must(s.teams.create({ name: `Seed ${i}` }).team).id);
    const t = must(s.tournaments.create({ name: 'Cup', format: 'single_elim', bestOf: 1 }).tournament);
    const g = must(s.tournaments.create({ name: 'Groups', format: 'group_stage', bestOf: 1 }).tournament);
    ids.forEach((id) => { s.tournaments.addTeam(t.id, id); s.tournaments.addTeam(g.id, id); });

    let n = 0;
    const steps: [string, string, unknown?][] = [
      ['POST', `/api/tournaments/${t.id}/matches`, {}],
      ['DELETE', `/api/tournaments/${t.id}/matches`],
      ['POST', `/api/tournaments/${g.id}/playoffs`, { perGroup: 1 }],
      ['DELETE', `/api/tournaments/${t.id}/teams/${ids[5]}`],
      ['DELETE', `/api/teams/${ids[4]}`],
      ['POST', '/api/teams/bulk-delete', { ids: [ids[3], ids[2]] }],
      ['DELETE', `/api/tournaments/${t.id}`]
    ];
    for (const [method, url, body] of steps) {
      const marker = `Before ${++n}`;
      s.teams.update(ids[0], { name: marker });
      const before = auto.listBackups()[0].name;
      const reply = await call(method, url, body);
      assert.ok(reply.status < 500, `${method} ${url}: ${reply.status}`);
      const newest = auto.listBackups()[0];
      assert.notStrictEqual(newest.name, before, `${method} ${url} took a backup`);
      assert.strictEqual(newest.reason, 'before-delete');
      const read = readBackup(auto.readAutoBackupFile(newest.name));
      assert.ok(read.error === undefined);
      assert.ok(read.file.data.teams.some((team) => team.name === marker), `${method} ${url}: the backup has the change from just before`);
    }
    // The last one: the deleted tournament is in the backup taken just before.
    const read = readBackup(auto.readAutoBackupFile(auto.listBackups()[0].name));
    assert.ok(read.error === undefined && read.file.data.tournaments.some((x) => x.id === t.id));
    assert.ok(!s.tournaments.get(t.id), 'and it is gone here');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
