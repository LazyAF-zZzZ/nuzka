// The Easy editor's opening snapshot (services/design-snapshot.ts): Start over and the undo of picking a look.
import test from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { Server } from 'http';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rov-design-snap-'));
process.env.ROV_USER_DATA_DIR = path.join(TMP, 'data');
process.env.ROV_USER_MEDIA_DIR = path.join(TMP, 'media');
process.env.ROV_USER_SOUND_DIR = path.join(TMP, 'sounds');
process.env.CONTROL_TOKEN = '';

const { getState } = require('../server/store/live-state') as typeof import('../server/store/live-state');
const { createApp } = require('../server/index') as typeof import('../server/index');
const { closeDatabase } = require('../server/store/db') as typeof import('../server/store/db');
const snap = require('../server/services/design-snapshot') as typeof import('../server/services/design-snapshot');

const IMAGES = path.join(TMP, 'media', 'layout-images');
const SNAPS = path.join(TMP, 'data', 'backups', 'design');
const png = (fill: number) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(32, fill)]);

let server: Server;
let base = '';
test.before(async () => {
  await new Promise<void>((resolve) => {
    server = createApp().listen(0, '127.0.0.1', () => {
      base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
      resolve();
    });
  });
});
test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  closeDatabase();
  fs.rmSync(TMP, { recursive: true, force: true });
});

const post = (url: string, body?: Buffer) => fetch(base + url, {
  method: 'POST', ...(body ? { headers: { 'content-type': 'image/png' }, body } : {})
});

test('Start over puts back colours, layout, added text and the picture bytes, and leaves the live match alone', async () => {
  const up = await post('/api/layout-image/draft/image-1?layer=front', png(1));
  assert.strictEqual(up.status, 200);
  const state = getState();
  state.theme.blue = '#112233';
  state.layout.draft = { ...state.layout.draft, timer: { x: 10, y: 0, s: 1, h: false }, 'text-1': { x: 0, y: 0, s: 1, h: false, k: true, tx: { t: 'Hello' } } };
  const before = JSON.parse(JSON.stringify({ theme: state.theme, layout: state.layout }));

  const res = await post('/api/design-snapshots');
  assert.strictEqual(res.status, 200);
  const { id } = await res.json() as { id: string };
  assert.ok(snap.isSnapshotId(id));

  // what an Easy session does: a side colour, a hidden timer, a deleted text, a replaced picture, a new team name
  const now = getState();
  now.theme.blue = '#ff0000';
  now.layout.draft = { timer: { x: 0, y: 0, s: 1, h: true } };
  now.teamBlue.name = 'Tigers';
  assert.strictEqual((await post('/api/layout-image/draft/image-1', png(2))).status, 200);
  assert.ok(fs.readFileSync(path.join(IMAGES, 'draft-image-1.png')).equals(png(2)));

  assert.strictEqual((await post(`/api/design-snapshots/${id}/restore`)).status, 200);
  const after = getState();
  assert.strictEqual(after.theme.blue, '#112233');
  assert.deepStrictEqual(after.layout, before.layout, 'every part back, the added text and picture included');
  assert.ok(fs.readFileSync(path.join(IMAGES, 'draft-image-1.png')).equals(png(1)), 'the picture file is the opening one');
  assert.strictEqual(after.teamBlue.name, 'Tigers', 'the live match is not part of the design');
});

test('a snapshot that is not there, or a name that is not one, is refused', async () => {
  for (const id of ['nope', 'editor-1', '..%2Fstate', 'editor-1234567890123-zzzzzz', 'editor-1234567890123-abcdef']) {
    assert.strictEqual((await post(`/api/design-snapshots/${id}/restore`)).status, 404, id);
  }
  assert.strictEqual(snap.restoreDesignSnapshot('../../state'), false);
});

test('a tampered snapshot still goes through sanitizeState', async () => {
  const id = snap.takeDesignSnapshot();
  const file = path.join(SNAPS, id, 'design.json');
  const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
  saved.design.theme.red = 'red;}body{display:none';
  saved.design.layout = { draft: { timer: { x: 99999, y: 0, s: 50, h: 'yes', evil: 1 } } };
  saved.design.teamBlue = { name: 'Injected' };
  fs.writeFileSync(file, JSON.stringify(saved));
  const name = getState().teamBlue.name;
  assert.ok(snap.restoreDesignSnapshot(id));
  const state = getState();
  assert.match(state.theme.red, /^#[0-9a-f]{6}$/i, 'a bad colour never reaches the page');
  const timer = state.layout.draft!.timer as unknown as Record<string, unknown>;
  assert.strictEqual(timer.evil, undefined);
  assert.ok(Math.abs(timer.x as number) < 99999 && (timer.s as number) < 50, 'clamped by the layout sanitiser');
  assert.strictEqual(state.teamBlue.name, name, 'only design keys are read from a snapshot');
});

test('only the newest ten snapshots are kept', () => {
  for (let i = 0; i < 12; i++) snap.takeDesignSnapshot(1700000000000 + i);
  const left = fs.readdirSync(SNAPS).filter((n) => snap.isSnapshotId(n));
  assert.strictEqual(left.length, 10);
});
