// A backup Nuzka writes must be one Nuzka can open (audit 2026-12-29, finding 2).
//
// Logos and backgrounds had no total cap, so 6 big skins and 8 logos made a 67 MB file and
// restore answered 413 "Something went wrong". Now the export leaves out what no longer fits under
// MAX_FILE_BYTES and says how many, and a body over a limit gets a message in words.

import test from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rov-backup-size-'));
process.env.ROV_USER_DATA_DIR = path.join(TMP, 'data');
process.env.ROV_USER_MEDIA_DIR = path.join(TMP, 'media');
process.env.ROV_USER_SOUND_DIR = path.join(TMP, 'sounds');
process.env.CONTROL_TOKEN = '';

const { getStores } = require('../server/store/index') as typeof import('../server/store/index');
const { closeDatabase } = require('../server/store/db') as typeof import('../server/store/db');
const { createApp } = require('../server/index') as typeof import('../server/index');
const media = require('../server/domain/media') as typeof import('../server/domain/media');
const { MAX_FILE_BYTES } = require('../server/domain/backup') as typeof import('../server/domain/backup');
import { must } from './helpers';

const MB = 1024 * 1024;
const png = (bytes: number, fill: number): Buffer => {
  const b = Buffer.alloc(bytes, fill);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(b);
  return b;
};

let server: http.Server;
let base = '';

test.before(async () => {
  server = await new Promise((resolve) => { const s = createApp().listen(0, '127.0.0.1', () => resolve(s)); });
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  closeDatabase();
  fs.rmSync(TMP, { recursive: true, force: true });
});

test('a backup with big skins and logos stays under the limit, says what it left out, and restores', async () => {
  const s = getStores();
  fs.mkdirSync(media.LOGO_DIR, { recursive: true });
  fs.mkdirSync(media.SKIN_DIR, { recursive: true });
  const teams = [];
  for (let i = 0; i < 8; i++) {
    const team = must(s.teams.create({ name: `Team ${i}` }).team);
    s.teams.setLogo(team.id, { v: 1, ext: 'png' });
    fs.writeFileSync(media.teamLogoFilePath(team.id, 'png'), png(3 * MB, i + 1));
    teams.push(team);
  }
  const slots = Object.keys(media.SKIN_SLOTS).slice(0, 6) as (keyof typeof media.SKIN_SLOTS)[];
  slots.forEach((slot, i) => fs.writeFileSync(media.skinFilePath(slot, 'png'), png(7 * MB, 100 + i)));
  must(s.tournaments.create({ name: 'Big event', format: 'single_elim', bestOf: 1 }).tournament);

  const text = await (await fetch(`${base}/api/backup`)).text();
  assert.ok(Buffer.byteLength(text) <= MAX_FILE_BYTES, `${Buffer.byteLength(text)} bytes`);
  const file = JSON.parse(text);
  const logos = Object.keys(file.data.logos).length;
  const skins = Object.keys(file.data.skins).length;
  assert.strictEqual(logos + (file.data.logosLeftOut || 0), 8);
  assert.strictEqual(skins + (file.data.skinsLeftOut || 0), 6);
  assert.ok((file.data.logosLeftOut || 0) + (file.data.skinsLeftOut || 0) > 0, 'something had to be left out');
  assert.strictEqual(logos, 8, 'logos go in before backgrounds');

  const preview = await fetch(`${base}/api/backup/preview`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: text });
  assert.strictEqual(preview.status, 200);
  const summary = (await preview.json() as { summary: { logosLeftOut: number; skinsLeftOut: number } }).summary;
  assert.strictEqual(summary.logosLeftOut, file.data.logosLeftOut || 0);
  assert.strictEqual(summary.skinsLeftOut, file.data.skinsLeftOut || 0);

  // Restore onto an empty PC: the teams, their logos and the skins that fit come back.
  for (const t of s.tournaments.list()) s.tournaments.remove(t.id);
  for (const t of s.teams.list()) { media.removeTeamLogoFiles(t.id); s.teams.remove(t.id); }
  slots.forEach((slot) => media.removeSkinFiles(slot));
  const reply = await fetch(`${base}/api/backup/restore`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: `{"file":${text},"mode":"merge"}`
  });
  assert.strictEqual(reply.status, 200, await reply.clone().text());
  const report = (await reply.json() as { report: { teamsAdded: number; logosWritten: number; skinsWritten: number } }).report;
  assert.strictEqual(report.teamsAdded, 8);
  assert.strictEqual(report.logosWritten, 8);
  assert.strictEqual(report.skinsWritten, skins);
  assert.ok(fs.readFileSync(media.teamLogoFilePath(teams[3].id, 'png')).equals(png(3 * MB, 4)));
});

test('a body over the limit is refused in words, not "Something went wrong"', async () => {
  const body = `{"file":"${'a'.repeat(MAX_FILE_BYTES)}"}`;
  const reply = await fetch(`${base}/api/backup/preview`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body });
  assert.strictEqual(reply.status, 413);
  assert.deepStrictEqual(await reply.json(), { error: 'This file is too large to open.' });
});
