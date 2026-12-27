// การ์ด Sound (S1): โหมดของช่อง, อัปโหลด, soundsChanged, และการนับหน้าที่มีเสียง
//
// นับผิดทางไหนก็เสียหาย: นับแท็บเบราว์เซอร์หรือหน้าใน scene ที่ไม่ได้ออกอากาศ = เตือน "ดังสองครั้ง" ทั้งที่ไม่จริง
// ไม่นับหน้าที่ OBS โชว์อยู่ = บอกว่า "ยังไม่มีกราฟิกที่มีเสียง" ทั้งที่คนดูได้ยินอยู่

import test from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import http from 'http';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rov-sound-setup-test-'));
const USER = path.join(TMP, 'sounds');
const SHIPPED = path.join(TMP, 'sounds-builtin');
process.env.ROV_USER_DATA_DIR = path.join(TMP, 'data');
process.env.ROV_USER_MEDIA_DIR = path.join(TMP, 'media');
process.env.ROV_USER_SOUND_DIR = USER;
process.env.ROV_SHIPPED_SOUND_DIR = SHIPPED;
process.env.CONTROL_TOKEN = '';

fs.mkdirSync(SHIPPED, { recursive: true });
for (const name of ['pick', 'ban', 'timer-warning']) fs.writeFileSync(path.join(SHIPPED, `${name}.mp3`), `nuzka-${name}`);

const { createServer } = require('../server/index') as typeof import('../server/index');
const { closeDatabase } = require('../server/store/db') as typeof import('../server/store/db');
const { sanitizeSfx } = require('../server/domain/settings') as typeof import('../server/domain/settings');
const { soundExtOf, SOUND_MAX_BYTES } = require('../server/domain/media') as typeof import('../server/domain/media');
const { summarize, sanitizeReport } = require('../server/domain/sound-status') as typeof import('../server/domain/sound-status');
const { io: connect } = require('socket.io-client');

let server: http.Server;
let base = '';
const clients: any[] = [];

test.before(async () => {
  server = createServer().server;
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
      resolve();
    });
  });
});

test.after(() => {
  clients.forEach((socket) => socket.close());
  server.close();
  closeDatabase();
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* ระบบเก็บเอง */ }
});

interface Reply { status: number; body: Buffer; json: any }

function request(method: string, url: string, body?: Buffer | object, type = 'application/octet-stream'): Promise<Reply> {
  return new Promise((resolve, reject) => {
    const data = body === undefined ? undefined : Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body));
    const req = http.request(`${base}${url}`, {
      method,
      headers: data ? { 'content-type': Buffer.isBuffer(body) ? type : 'application/json', 'content-length': data.length } : {}
    }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (c: Buffer) => chunks.push(c));
      res.on('end', () => {
        const all = Buffer.concat(chunks);
        let json: any = null;
        try { json = JSON.parse(all.toString()); } catch { /* ไม่ใช่ JSON */ }
        resolve({ status: res.statusCode || 0, body: all, json });
      });
    });
    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

function newClient(): Promise<any> {
  return new Promise((resolve) => {
    const socket = connect(base, { transports: ['websocket'], forceNew: true });
    clients.push(socket);
    socket.on('connect', () => resolve(socket));
  });
}

function nextEvent(socket: any, event: string): Promise<any> {
  return new Promise((resolve) => socket.once(event, resolve));
}

const MP3 = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(64, 1)]);
const MP3_SYNC = Buffer.concat([Buffer.from([0xff, 0xfb]), Buffer.alloc(64, 2)]);
const WAV = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVE'), Buffer.alloc(64, 3)]);

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

test('sanitizeSfx keeps valid slot modes and the sound graphic, and drops anything else', () => {
  assert.deepStrictEqual(sanitizeSfx({ pick: 0.5, modes: { pick: 'off', ban: 'file', timer: 'loud' }, graphic: 'overlay-1440' }),
    { pick: 0.5, ban: 1, timer: 1, modes: { pick: 'off', ban: 'file' }, graphic: 'overlay-1440' });
  // nothing chosen: no modes key at all, so an unset slot still follows the 3.4.1 rule (your file, else Nuzka's)
  assert.deepStrictEqual(sanitizeSfx({ modes: { pick: 'x' }, graphic: 'result' }), { pick: 1, ban: 1, timer: 1 });
  assert.deepStrictEqual(sanitizeSfx({ modes: 'off' }), { pick: 1, ban: 1, timer: 1 });
});

test('the file type comes from its bytes: ID3 or frame sync is MP3, RIFF…WAVE is WAV', () => {
  assert.strictEqual(soundExtOf(MP3), 'mp3');
  assert.strictEqual(soundExtOf(MP3_SYNC), 'mp3');
  assert.strictEqual(soundExtOf(WAV), 'wav');
  assert.strictEqual(soundExtOf(Buffer.from('RIFF0000AVI LIST')), null);
  assert.strictEqual(soundExtOf(Buffer.from('<html>pick.mp3</html>')), null);
  assert.strictEqual(soundExtOf(Buffer.from([0x89, 0x50, 0x4e, 0x47])), null);
});

test('only active OBS sound pages count; browser tabs and pages in a hidden scene never raise the warning', () => {
  const page = (over: object) => sanitizeReport({ page: '/overlay', sfx: true, inObs: true, active: true, audio: 'running', ...over });

  const one = summarize([page({})]);
  assert.strictEqual(one.state, 'on');
  assert.deepStrictEqual(one.obsPages, ['/overlay']);

  assert.strictEqual(summarize([page({}), page({ page: '/overlay-1440' })]).state, 'double');

  const withTab = summarize([page({}), page({ inObs: false })]);
  assert.strictEqual(withTab.state, 'on', 'a browser tab is listed, not counted');
  assert.strictEqual(withTab.browserTabs, 1);

  const hidden = summarize([page({}), page({ active: false })]);
  assert.strictEqual(hidden.state, 'on', 'a page in a scene that is not live is not counted');
  assert.strictEqual(hidden.inactive, 1);

  assert.strictEqual(summarize([page({ inObs: false }), page({ inObs: false })]).state, 'none');

  const silentInObs = summarize([page({ sfx: false })]);
  assert.strictEqual(silentInObs.state, 'none', 'a graphic without ?sfx=1 has no sound');
  assert.strictEqual(silentInObs.graphicsInObs, true, 'but it is a graphic in OBS for the setup ring');
  assert.strictEqual(summarize([page({ inObs: false })]).graphicsInObs, false);
});

test('the sound check verdict comes from the page\'s own report', () => {
  const page = (over: object) => sanitizeReport({ sfx: true, inObs: true, active: true, audio: 'running', ...over });
  assert.strictEqual(summarize([]).verdict, 'no-page');
  assert.strictEqual(summarize([page({ decoded: { pick: 'ok', ban: 'ok', timer: 'off' } })]).verdict, 'working');
  assert.strictEqual(summarize([page({ decoded: { pick: 'error', ban: 'ok' } })]).verdict, 'cant-play');
  assert.strictEqual(summarize([page({ decoded: { pick: 'ok', ban: 'none' } })]).verdict, 'no-file');
  assert.strictEqual(summarize([page({ inObs: false, audio: 'suspended', decoded: { pick: 'ok' } })]).verdict, 'waiting-click');
  assert.strictEqual(summarize([page({ audio: 'suspended', decoded: { pick: 'ok' } })]).verdict, 'working', 'OBS never waits for a click');
  // junk from a page anyone can open is cut down to known values
  assert.deepStrictEqual(sanitizeReport({ page: '/etc', decoded: { pick: 'yes', x: 'ok' }, audio: 'loud' }),
    { page: '/overlay', sfx: false, inObs: false, active: true, audio: 'none', decoded: {} });
});

test('an upload lands in the user folder, switches the slot to my file and tells every page to reload', async () => {
  const page = await newClient();
  const changed = nextEvent(page, 'soundsChanged');

  const reply = await request('POST', '/api/sounds/pick', MP3);
  assert.strictEqual(reply.status, 200, reply.body.toString());
  await changed;
  assert.deepStrictEqual(fs.readFileSync(path.join(USER, 'pick.mp3')), MP3);
  assert.strictEqual(reply.json.slots.pick.mode, 'file');
  assert.strictEqual(reply.json.slots.pick.userFile, 'pick.mp3');
  assert.strictEqual(reply.json.sounds.pick.source, 'user');
  assert.ok(!fs.readdirSync(USER).some((f) => f.endsWith('.tmp')), 'no temp file left behind');
  assert.ok(!fs.existsSync(path.join(SHIPPED, 'pick.mp3.tmp')));

  // the url it hands out is the user's file
  assert.deepStrictEqual((await request('GET', reply.json.sounds.pick.url)).body, MP3);
});

test('a new WAV removes the old MP3, so it can never lose to it', async () => {
  const reply = await request('POST', '/api/sounds/pick', WAV, 'audio/wav');
  assert.strictEqual(reply.status, 200);
  assert.ok(!fs.existsSync(path.join(USER, 'pick.mp3')));
  assert.strictEqual(reply.json.sounds.pick.file, 'pick.wav');
  assert.strictEqual((await request('GET', '/sounds/pick.mp3')).status, 404);
  assert.deepStrictEqual((await request('GET', '/sounds/pick.wav')).body, WAV);
});

test('uploads that are not sound, too big or for an unknown slot are refused and change nothing', async () => {
  assert.strictEqual((await request('POST', '/api/sounds/pick', Buffer.from('<script>'), 'audio/mpeg')).status, 415);
  assert.strictEqual((await request('POST', '/api/sounds/pick', Buffer.alloc(0))).status, 400);
  assert.strictEqual((await request('POST', '/api/sounds/timer-warning', MP3)).status, 400);
  assert.strictEqual((await request('POST', '/api/sounds/..%2Fpick', MP3)).status, 400);
  const big = Buffer.concat([Buffer.from('ID3'), Buffer.alloc(SOUND_MAX_BYTES)]);
  assert.strictEqual((await request('POST', '/api/sounds/ban', big)).status, 413);
  assert.ok(!fs.existsSync(path.join(USER, 'ban.mp3')));
  assert.deepStrictEqual((await request('GET', '/sounds/pick.wav')).body, WAV, 'the good file is still there');
});

test('modes decide what plays: Nuzka sound ignores the user file, off plays nothing', async () => {
  let reply = await request('POST', '/api/sounds/settings', { modes: { pick: 'nuzka' } });
  assert.strictEqual(reply.json.slots.pick.mode, 'nuzka');
  assert.strictEqual(reply.json.slots.pick.userFile, 'pick.wav', 'the file is kept');
  assert.strictEqual(reply.json.sounds.pick.source, 'nuzka');
  assert.strictEqual((await request('GET', '/sounds/pick.mp3')).body.toString(), 'nuzka-pick');
  assert.strictEqual((await request('GET', '/sounds/pick.wav')).status, 404);

  reply = await request('POST', '/api/sounds/settings', { modes: { ban: 'off' }, graphic: 'overlay-1440' });
  assert.strictEqual(reply.json.sounds.ban, undefined);
  assert.strictEqual(reply.json.slots.ban.mode, 'off');
  assert.strictEqual(reply.json.graphic, 'overlay-1440');
  assert.strictEqual((await request('GET', '/sounds/ban.mp3')).status, 404);

  reply = await request('POST', '/api/sounds/settings', { modes: { ban: 'nonsense' }, graphic: 'result' });
  assert.strictEqual(reply.json.slots.ban.mode, 'off', 'a bad value leaves the old one');
  assert.strictEqual(reply.json.graphic, 'overlay-1440');
});

test('Remove deletes only the user file and puts the slot back on Nuzka sound', async () => {
  await request('POST', '/api/sounds/settings', { modes: { pick: 'file' } });
  const reply = await request('DELETE', '/api/sounds/pick');
  assert.strictEqual(reply.status, 200);
  assert.ok(!fs.existsSync(path.join(USER, 'pick.wav')));
  assert.ok(fs.existsSync(path.join(SHIPPED, 'pick.mp3')), 'Nuzka\'s sound is never touched');
  assert.strictEqual(reply.json.slots.pick.mode, 'nuzka');
  assert.strictEqual(reply.json.sounds.pick.source, 'nuzka');
});

test('sockets: two active OBS sound pages warn, a tab and a hidden page do not, and a closed page drops out', async () => {
  const app = await newClient();
  app.emit('data:join');
  await wait(50);

  const a = await newClient();
  const b = await newClient();
  const tab = await newClient();
  const hidden = await newClient();
  const report = { page: '/overlay', sfx: true, inObs: true, active: true, audio: 'running', decoded: { pick: 'ok' } };

  a.emit('sfx:report', report);
  tab.emit('sfx:report', { ...report, inObs: false, audio: 'suspended' });
  hidden.emit('sfx:report', { ...report, active: false });
  await wait(100);
  let status = (await request('GET', '/api/sounds/status')).json;
  assert.strictEqual(status.state, 'on');
  assert.strictEqual(status.browserTabs, 1);
  assert.strictEqual(status.inactive, 1);

  const pushed = nextEvent(app, 'sfxStatus');
  b.emit('sfx:report', { ...report, page: '/overlay-1440' });
  assert.strictEqual((await pushed).state, 'double', 'the app hears it without asking');

  // Test on stream reaches sound pages only, and says how many OBS pages are showing
  const silent = await newClient();
  silent.emit('sfx:report', { ...report, sfx: false });
  await wait(50);
  let silentHeard = false;
  silent.on('sfx:test', () => { silentHeard = true; });
  const heard = nextEvent(a, 'sfx:test');
  const sent = (await request('POST', '/api/sounds/test', { name: 'ban' })).json;
  assert.deepStrictEqual(await heard, { name: 'ban' });
  assert.deepStrictEqual(sent, { obs: 2, tabs: 1 });
  await wait(50);
  assert.strictEqual(silentHeard, false);
  assert.strictEqual((await request('POST', '/api/sounds/test', { name: 'boom' })).status, 400);

  b.close();
  await wait(100);
  status = (await request('GET', '/api/sounds/status')).json;
  assert.strictEqual(status.state, 'on');
});

test('a graphic reporting from inside OBS ticks the setup ring\'s last step, and it stays ticked', async () => {
  const setup = (await request('GET', '/api/setup')).json;
  assert.strictEqual(setup.graphicsInObs, true);
  clients.forEach((socket) => socket.close());
  await wait(100);
  assert.strictEqual((await request('GET', '/api/sounds/status')).json.graphicsInObs, false);
  assert.strictEqual((await request('GET', '/api/setup')).json.graphicsInObs, true, 'remembered in setup.json');
});

test('the overlay reloads on soundsChanged, reports itself, and its chip is bilingual', () => {
  const root = path.join(__dirname, '..', '..', 'public', 'js');
  const overlay = fs.readFileSync(path.join(root, 'overlay.js'), 'utf8');
  const sfx = fs.readFileSync(path.join(root, 'overlay-sfx.js'), 'utf8');
  assert.match(overlay, /socket\.on\('soundsChanged', \(\) => RovSfx\.reload\(\)\)/);
  assert.match(overlay, /RovSfx\.connect\(socket\)/);
  assert.match(overlay, /socket\.on\('sfx:test'/);
  assert.match(sfx, /fetch\('\/api\/sounds'/);
  assert.match(sfx, /Click once to turn on sound/);
  assert.match(sfx, /คลิกหนึ่งครั้งเพื่อเปิดเสียง/);
  assert.match(sfx, /if \(inOBS \|\| badge/, 'the chip never shows inside OBS');
  assert.match(sfx, /obsSourceActiveChanged/);
});
