// เสียงของผู้ใช้กับเสียงของ Nuzka: เลือกทีละชื่อ ผ่านเส้นทางเดียว (3.4.1)
//
// ผู้ใช้เคยเสียไฟล์เสียงทุกครั้งที่อัปเดต เพราะไฟล์อยู่ในโฟลเดอร์ของตัวแอพ
// (docs/PLAN.md "Fix planned: sounds lost on update") ตอนนี้ไฟล์ของผู้ใช้อยู่ในโฟลเดอร์ข้อมูล
// และเสียงของแอพอยู่แยก เทสต์นี้กันไม่ให้ไฟล์ของผู้ใช้แพ้เสียงของแอพ และไม่ให้หลุดไปเสิร์ฟไฟล์อื่น
// (overlay-sfx.test.ts ตรวจแค่ข้อความในซอร์ส ทดสอบการเลือกไฟล์จริงไม่ได้)

import test from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rov-sounds-test-'));
const USER = path.join(TMP, 'sounds');
const SHIPPED = path.join(TMP, 'sounds-builtin');
process.env.ROV_USER_DATA_DIR = path.join(TMP, 'data');
process.env.ROV_USER_MEDIA_DIR = path.join(TMP, 'media');
process.env.ROV_USER_SOUND_DIR = USER;
process.env.ROV_SHIPPED_SOUND_DIR = SHIPPED;
process.env.CONTROL_TOKEN = '';

// เสียงของแอพปลอม ไฟล์ละเนื้อหาไม่ซ้ำ จะได้รู้ว่าเสิร์ฟไฟล์ไหนมา
fs.mkdirSync(SHIPPED, { recursive: true });
for (const name of ['pick', 'ban', 'timer-warning']) {
  fs.writeFileSync(path.join(SHIPPED, `${name}.mp3`), `nuzka-${name}`);
}

// ต้อง import หลังตั้ง env เท่านั้น
const { createApp } = require('../server/index') as typeof import('../server/index');
const { closeDatabase } = require('../server/store/db') as typeof import('../server/store/db');
const { rescueOldSounds } = require('../server/domain/media') as typeof import('../server/domain/media');

const app = createApp();
let server: http.Server;
let base = '';

interface Reply { status: number; headers: http.IncomingHttpHeaders; body: Buffer }

function get(url: string): Promise<Reply> {
  return new Promise((resolve, reject) => {
    http.get(`${base}${url}`, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode || 0, headers: res.headers, body: Buffer.concat(chunks) }));
    }).on('error', reject);
  });
}

test.before(async () => {
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
      resolve();
    });
  });
});

test.after(() => {
  server?.close();
  closeDatabase();
  try {
    fs.rmSync(TMP, { recursive: true, force: true });
  } catch {
    /* โฟลเดอร์ชั่วคราวค้างไว้ ระบบจะเก็บเอง */
  }
});

test('with no user folder at all, Nuzka\'s own sounds still play', async () => {
  assert.ok(!fs.existsSync(USER), 'the user folder does not exist yet');
  const pick = await get('/sounds/pick.mp3');
  assert.strictEqual(pick.status, 200);
  assert.strictEqual(pick.body.toString(), 'nuzka-pick');
  assert.strictEqual(pick.headers['x-content-type-options'], 'nosniff');
});

test('the user\'s file beats Nuzka\'s, per name, whatever the extension', async () => {
  fs.mkdirSync(USER, { recursive: true });
  fs.writeFileSync(path.join(USER, 'pick.mp3'), 'user-pick');
  fs.writeFileSync(path.join(USER, 'ban.wav'), 'user-ban');

  assert.strictEqual((await get('/sounds/pick.mp3')).body.toString(), 'user-pick');

  // overlay-sfx.js asks for .mp3 first: Nuzka's ban.mp3 must not win over the user's ban.wav
  assert.strictEqual((await get('/sounds/ban.mp3')).status, 404);
  const ban = await get('/sounds/ban.wav');
  assert.strictEqual(ban.status, 200);
  assert.strictEqual(ban.body.toString(), 'user-ban');

  // no user timer-warning: Nuzka's plays
  assert.strictEqual((await get('/sounds/timer-warning.mp3')).body.toString(), 'nuzka-timer-warning');
});

test('/api/sounds says which sound is whose, with a cache-busting url', async () => {
  const report = JSON.parse((await get('/api/sounds')).body.toString());
  assert.strictEqual(report.dir, USER);
  assert.strictEqual(report.sounds.pick.source, 'user');
  assert.strictEqual(report.sounds.ban.source, 'user');
  assert.strictEqual(report.sounds.ban.file, 'ban.wav');
  assert.strictEqual(report.sounds.timer.source, 'nuzka');
  assert.match(report.sounds.pick.url, /^\/sounds\/pick\.mp3\?v=\d+-9$/);
  assert.deepStrictEqual(report.rescued, [], 'createApp never runs the rescue; start() does');
  assert.ok(fs.existsSync(path.join(USER, 'README.txt')), 'the user folder gets its README');
  assert.ok(!fs.existsSync(path.join(SHIPPED, 'README.txt')), 'nothing is ever written into Nuzka\'s folder');

  // the url it hands out actually serves that file
  assert.strictEqual((await get(report.sounds.ban.url)).body.toString(), 'user-ban');
});

test('a request outside the fixed names is refused', async () => {
  fs.writeFileSync(path.join(TMP, 'secret.mp3'), 'secret');
  for (const url of ['/sounds/README.txt', '/sounds/other.mp3', '/sounds/pick.ogg',
    '/sounds/..%2Fsecret.mp3', '/sounds/..%5Csecret.mp3', '/sounds/PICK.MP3']) {
    assert.strictEqual((await get(url)).status, 404, url);
  }
});

test('the every-start rescue copies what the user folder lacks and never overwrites', () => {
  const from = path.join(TMP, 'old');
  const to = path.join(TMP, 'rescued');
  fs.mkdirSync(from, { recursive: true });
  fs.mkdirSync(to, { recursive: true });
  fs.writeFileSync(path.join(from, 'pick.mp3'), 'old-pick');
  fs.writeFileSync(path.join(from, 'ban.wav'), 'old-ban');
  fs.writeFileSync(path.join(from, 'README.txt'), 'old readme');
  fs.writeFileSync(path.join(to, 'ban.wav'), 'new-ban');

  assert.deepStrictEqual(rescueOldSounds(from, to), ['pick.mp3']);
  assert.strictEqual(fs.readFileSync(path.join(to, 'pick.mp3'), 'utf8'), 'old-pick');
  assert.strictEqual(fs.readFileSync(path.join(to, 'ban.wav'), 'utf8'), 'new-ban', 'never overwrites');
  assert.ok(!fs.existsSync(path.join(to, 'README.txt')), 'the old README stays behind');
  assert.ok(fs.existsSync(path.join(from, 'pick.mp3')), 'never moves or deletes');

  // the next start finds nothing new to copy
  assert.deepStrictEqual(rescueOldSounds(from, to), []);
  // a source run, where both are the same folder, copies nothing onto itself
  assert.deepStrictEqual(rescueOldSounds(to, to), []);
  // no old folder at all is fine
  assert.deepStrictEqual(rescueOldSounds(path.join(TMP, 'missing'), to), []);
});
