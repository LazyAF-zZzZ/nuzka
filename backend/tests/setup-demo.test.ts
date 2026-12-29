// วงแหวนตั้งค่าบนหน้า Home และงานตัวอย่าง (Nuzka 4, P2) ผ่าน HTTP จริง
//
// ตั้ง environment ก่อนโหลดอะไรทั้งนั้น config อ่านตอน require

import test from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rov-setup-demo-'));
const DATA = path.join(TMP, 'data');
const MEDIA = path.join(TMP, 'media');
process.env.ROV_USER_DATA_DIR = DATA;
process.env.ROV_USER_MEDIA_DIR = MEDIA;
process.env.ROV_USER_SOUND_DIR = path.join(TMP, 'sounds');
process.env.CONTROL_TOKEN = '';
fs.mkdirSync(DATA, { recursive: true });

const { createApp } = require('../server/index') as typeof import('../server/index');
const { getStores, closeStores } = require('../server/store/index') as typeof import('../server/store/index');
const { DEMO_TEAMS, DEMO_NAME } = require('../server/services/demo') as typeof import('../server/services/demo');
const auto = require('../server/services/auto-backup') as typeof import('../server/services/auto-backup');
const safety = require('../server/services/data-safety') as typeof import('../server/services/data-safety');
const { LOGO_DIR } = require('../server/domain/media') as typeof import('../server/domain/media');
import { must } from './helpers';

interface Setup {
  eventMade: boolean; teamsAdded: boolean; lookPicked: boolean; graphicsInObs: boolean | null;
  demo: { tournamentId: string; name: string; teams: number } | null;
}

let base = '';
let server: http.Server;

test.before(async () => {
  server = http.createServer(createApp());
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});

test.after(() => {
  server.close();
  closeStores();
  fs.rmSync(TMP, { recursive: true, force: true });
});

const setup = async (): Promise<Setup> => (await fetch(`${base}/api/setup`)).json() as Promise<Setup>;
const call = (method: string, url: string, body?: unknown): Promise<Response> =>
  fetch(`${base}${url}`, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body)
  });

test('a fresh machine: nothing done, OBS not checked, no demo', async () => {
  assert.deepStrictEqual(await setup(), {
    eventMade: false, teamsAdded: false, lookPicked: false, graphicsInObs: null, demo: null
  });
});

test('the steps tick from real data: an event, then two teams in it (one is not enough)', async () => {
  const s = getStores();
  const t = must(s.tournaments.create({ name: 'School Cup' }).tournament);
  assert.strictEqual((await setup()).eventMade, true);

  const a = must(s.teams.create({ name: 'Alpha' }).team);
  const b = must(s.teams.create({ name: 'Bravo' }).team);
  assert.strictEqual((await setup()).teamsAdded, false, 'teams in the list but not in the event');
  assert.strictEqual(s.tournaments.addTeam(t.id, a.id, 1).error, undefined);
  assert.strictEqual((await setup()).teamsAdded, false, 'one team is not two');
  assert.strictEqual(s.tournaments.addTeam(t.id, b.id, 2).error, undefined);
  assert.strictEqual((await setup()).teamsAdded, true);

  // Home shows the newest running event: a new empty one takes the step back until it has teams.
  await new Promise((resolve) => setTimeout(resolve, 5));
  const empty = must(s.tournaments.create({ name: 'Second Cup' }).tournament);
  assert.strictEqual((await setup()).teamsAdded, false, 'the newest event is empty');
  s.tournaments.remove(empty.id);

  // เก็บกวาดให้เทสต์ถัดไปเริ่มจากเครื่องเปล่า
  s.tournaments.remove(t.id);
  s.teams.remove(a.id);
  s.teams.remove(b.id);
});

test('look picked is a flag that stays: set by applying a look, kept after the default comes back', async () => {
  assert.strictEqual((await setup()).lookPicked, false);
  const applied = await call('POST', '/api/draft-themes/builtin/apply');
  assert.strictEqual(applied.status, 200);
  assert.strictEqual((await setup()).lookPicked, true);
  const file = JSON.parse(fs.readFileSync(path.join(DATA, 'setup.json'), 'utf8')) as { lookPicked: boolean };
  assert.strictEqual(file.lookPicked, true, 'remembered on disk, not only in memory');
});

test('Try with demo teams: one event, eight teams with logos, a finished match with two drafts', async () => {
  const made = await call('POST', '/api/demo');
  assert.strictEqual(made.status, 200);
  const status = await setup();
  const demo = must(status.demo);
  assert.strictEqual(demo.name, DEMO_NAME);
  assert.strictEqual(demo.teams, 8);
  assert.strictEqual(status.eventMade, true);
  assert.strictEqual(status.teamsAdded, true);

  const s = getStores();
  const teams = s.teams.list();
  assert.deepStrictEqual(teams.map((t) => t.name).sort(), DEMO_TEAMS.map((t) => t.name).sort());
  teams.forEach((t) => {
    assert.strictEqual(t.logo.ext, 'png', `${t.name} has a logo`);
    assert.ok(fs.existsSync(path.join(LOGO_DIR, `${t.id}.png`)), `${t.name}'s logo file is there`);
    assert.strictEqual(t.players.filter((p) => p.name).length, 5);
  });
  assert.strictEqual(s.tournaments.teamCount(demo.tournamentId), 8);

  const matches = s.matches.list(demo.tournamentId);
  const done = matches.filter((m) => m.status === 'complete');
  assert.strictEqual(done.length, 1, 'exactly one match is finished');
  const finished = must(done[0]);
  assert.strictEqual(finished.scoreA, 2);
  assert.strictEqual(finished.scoreB, 0);
  const games = s.games.forMatch(finished.id);
  assert.strictEqual(games.length, 2);
  games.forEach((g) => {
    assert.strictEqual(g.draftLocked, true, `game ${g.gameNo}'s draft is complete`);
    assert.strictEqual(g.winner, 'blue');
  });

  // ผลล่าสุดของหน้า Home อ่านจากตัวนี้
  const results = await (await fetch(`${base}/api/tournaments/${demo.tournamentId}/results`)).json() as { series: unknown[] };
  assert.strictEqual(results.series.length, 1);
});

test('a second Try with demo teams is refused, not doubled', async () => {
  const again = await call('POST', '/api/demo');
  assert.strictEqual(again.status, 409);
  assert.strictEqual(getStores().teams.count(), 8);
});

test('Remove demo removes only the demo: a real team stays, logo files go, no data-loss warning next start', async () => {
  const s = getStores();
  const real = must(s.teams.create({ name: 'Tigers' }).team);  // ชื่อเดียวกับทีมตัวอย่าง ต้องรอด
  const demoTeamIds = s.teams.list().filter((t) => t.id !== real.id).map((t) => t.id);
  assert.ok(auto.takeBackup('change').written, 'a backup holds the demo, as it would after a while');

  const res = await call('DELETE', '/api/demo');
  assert.strictEqual(res.status, 200);
  const body = await res.json() as { removed: { tournament: boolean; teams: number }; setup: Setup };
  assert.deepStrictEqual(body.removed, { tournament: true, teams: 8 });
  assert.strictEqual(body.setup.demo, null);
  assert.deepStrictEqual(s.teams.list().map((t) => t.id), [real.id]);
  demoTeamIds.forEach((id) => assert.ok(!fs.existsSync(path.join(LOGO_DIR, `${id}.png`)), 'logo file removed'));
  assert.strictEqual(s.tournaments.list().length, 0);

  // ลบทีมจริงด้วย แล้วลองงานตัวอย่างอีกรอบแล้วลบ: เครื่องกลับเป็นศูนย์ทีม
  s.teams.remove(real.id);
  assert.strictEqual((await call('POST', '/api/demo')).status, 200);
  assert.ok(auto.takeBackup('change').written);
  assert.strictEqual((await call('DELETE', '/api/demo')).status, 200);
  assert.strictEqual(s.teams.count(), 0);

  // เปิดแอพครั้งถัดไป: สำรองล่าสุดมีแปดทีม ฐานว่าง แต่ผู้ใช้กดลบเอง ไม่ใช่ข้อมูลหาย
  closeStores();
  assert.strictEqual(safety.checkDatabaseAtStart({ copy: false }).status, 'ok');
});

test('Remove demo with nothing to remove is a quiet no-op', async () => {
  const res = await call('DELETE', '/api/demo');
  assert.strictEqual(res.status, 200);
  assert.deepStrictEqual((await res.json() as { removed: unknown }).removed, { tournament: false, teams: 0 });
});
