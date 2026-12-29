import test from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { Server } from 'http';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rov-looks-'));
process.env.ROV_USER_DATA_DIR = path.join(TMP, 'data');
process.env.ROV_USER_MEDIA_DIR = path.join(TMP, 'media');
process.env.ROV_USER_SOUND_DIR = path.join(TMP, 'sounds');
process.env.CONTROL_TOKEN = '';

const look = require('../server/domain/look') as typeof import('../server/domain/look');
const settings = require('../server/domain/settings') as typeof import('../server/domain/settings');
const broadcast = require('../server/domain/broadcast') as typeof import('../server/domain/broadcast');
const theme = require('../server/domain/draft-theme') as typeof import('../server/domain/draft-theme');
const { getState } = require('../server/store/live-state') as typeof import('../server/store/live-state');
const { createApp } = require('../server/index') as typeof import('../server/index');
const { closeDatabase } = require('../server/store/db') as typeof import('../server/store/db');

type Looks = { builtIn: { id: string; name: string; swatches: string[] }[]; saved: { id: string; name: string; swatches: string[] }[];
  current: string; swatches: string[] };

test('three to fifteen built-in looks, each setting every shared colour as #rrggbb', () => {
  // the app lays the tiles out in a wrapping row: fifteen (ten style looks, the user's ask of 2026-12-29) take three
  // rows of the Overlay page; more turns the picker into a wall
  assert.ok(look.BUILT_IN_LOOKS.length >= 3 && look.BUILT_IN_LOOKS.length <= 15);
  assert.strictEqual(new Set(look.BUILT_IN_LOOKS.map((l) => l.id)).size, look.BUILT_IN_LOOKS.length, 'ids are unique');
  look.BUILT_IN_LOOKS.forEach((l) => {
    settings.THEME_COLOR_KEYS.forEach((key) => assert.match(l.look.theme[key] || '', /^#[0-9a-f]{6}$/, `${l.id}.${key}`));
    assert.deepStrictEqual(look.sanitizeLookPart(l.look), l.look, `${l.id} survives its own sanitiser`);
  });
  const classic = look.findBuiltInLook('classic')!;
  settings.THEME_COLOR_KEYS.forEach((key) => assert.strictEqual(classic.look.theme[key], settings.THEME_DEFAULTS[key]));
});

test('the look block is sanitised: bad colours, unknown pages and keys are dropped, never guessed', () => {
  assert.strictEqual(look.sanitizeLookPart(undefined), null, 'no block = an older theme file');
  assert.strictEqual(look.sanitizeLookPart([1]), null);
  const part = look.sanitizeLookPart({
    theme: { blue: '#ABCDEF', red: 'red', accent: '#12345', text: '#ffffff;}', label: 3, nope: '#000000' },
    colours: { vs: { blue: '#111111', glow: '#222222' }, evil: { red: '#333333' }, scoreboard: { red: 'x' } },
    background: { style: 'waves', palette: 'nope', enabled: true, seed: 4 }
  })!;
  assert.deepStrictEqual(part.theme, { blue: '#abcdef' });
  assert.deepStrictEqual(part.colours, { vs: { blue: '#111111' } });
  assert.deepStrictEqual(part.background, { style: 'waves' }, 'only the look of the background, never whether a page shows it');
});

test('a theme file read with and without a look block', () => {
  const old = theme.readDraftTheme({ format: theme.THEME_FORMAT, version: 1 });
  assert.ok(old.error === undefined);
  assert.strictEqual(old.file.look, null, 'an older draft theme carries no look');
  const withLook = theme.readDraftTheme({ format: theme.THEME_FORMAT, version: 1, look: { theme: { accent: '#ff6b57' } } });
  assert.ok(withLook.error === undefined);
  assert.deepStrictEqual(withLook.file.look, { theme: { accent: '#ff6b57' }, colours: {}, background: {} });
});

test('every overlay style has a style sheet, and every style look names one', () => {
  const dir = path.join(__dirname, '..', '..', 'public', 'css', 'styles');
  broadcast.OVERLAY_STYLES.filter((name) => name).forEach((name) => {
    const css = fs.readFileSync(path.join(dir, `${name}.css`), 'utf8');
    // a rule without the prefix would leak into the standard look and into every other style
    css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@import[^;]*;/g, '').split('}').map((rule) => rule.split('{')[0].trim())
      .filter((sel) => sel && !sel.startsWith('@') && !/^(from|to|\d+%)$/.test(sel))
      .forEach((sel) => sel.split(/,(?![^(]*\))/).forEach((one) =>
        assert.match(one.trim(), new RegExp(`^html\\[data-style="${name}"\\]`), `${name}.css: ${one.trim()}`)));
  });
  const script = fs.readFileSync(path.join(dir, '..', '..', 'js', 'overlay-size.js'), 'utf8');
  const names = /STYLE_NAMES = \[([^\]]*)\]/.exec(script)![1].match(/'([a-z]+)'/g)!.map((q) => q.slice(1, -1));
  assert.deepStrictEqual(names, broadcast.OVERLAY_STYLES.filter((name) => name), 'the page knows the same names');
  const styled = look.BUILT_IN_LOOKS.map((l) => l.look.style).filter((name) => name);
  assert.deepStrictEqual([...styled].sort(), broadcast.OVERLAY_STYLES.filter((name) => name).sort(), 'one look per style');
});

test('the overlay style is sanitised, and a look without one leaves it alone', () => {
  assert.strictEqual(broadcast.sanitizeOverlayStyle('riso'), 'riso');
  assert.strictEqual(broadcast.sanitizeOverlayStyle('../x'), '');
  assert.strictEqual(broadcast.sanitizeBroadcast({ style: 'nope' }).style, '');
  assert.strictEqual(look.sanitizeLookPart({ style: 'hud' })!.style, 'hud');
  assert.strictEqual(look.sanitizeLookPart({ style: 'evil' })!.style, undefined, 'unknown = not named, never guessed');
  const state = { theme: { ...settings.THEME_DEFAULTS }, broadcast: broadcast.defaultBroadcast() } as Parameters<typeof look.applyLookPart>[0];
  look.applyLookPart(state, look.findBuiltInLook('lacquer')!.look);
  assert.strictEqual(state.broadcast.style, 'lacquer');
  assert.strictEqual(look.lookOf(state).style, 'lacquer', 'a saved look keeps the style');
  look.applyLookPart(state, look.sanitizeLookPart({ theme: { blue: '#101010' } })!);
  assert.strictEqual(state.broadcast.style, 'lacquer', 'an older saved look keeps the style on screen');
  look.applyLookPart(state, look.findBuiltInLook('classic')!.look);
  assert.strictEqual(state.broadcast.style, '', 'a colour-only built-in look brings back the standard style');
});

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

const looks = async (): Promise<Looks> => await (await fetch(`${base}/api/looks`)).json() as Looks;

test('API: a built-in look recolours every page and clears the pages\' own colours, leaving the draft layout', async () => {
  const state = getState();
  state.broadcast.colours = { vs: { blue: '#010203' }, 'lower-third': { accent: '#040506' } };
  state.broadcast.sceneBackgrounds = { brb: { palette: 'magma', enabled: true } };
  state.layout.draft = { tournament: { x: 12, y: -4, s: 1.2, h: false } };
  state.theme.typeTimer = 50;
  assert.strictEqual((await looks()).current, '', 'colours changed by hand match no look');

  const res = await fetch(`${base}/api/looks/neon/apply`, { method: 'POST' });
  assert.strictEqual(res.status, 200);
  const neon = look.findBuiltInLook('neon')!;
  settings.THEME_COLOR_KEYS.forEach((key) => assert.strictEqual(getState().theme[key], neon.look.theme[key]));
  assert.deepStrictEqual(getState().broadcast.colours, {}, 'every page now follows the look');
  assert.strictEqual(getState().broadcast.background.palette, 'theme');
  assert.deepStrictEqual(getState().broadcast.sceneBackgrounds, { brb: { enabled: true } }, 'a page keeps showing its background');
  assert.deepStrictEqual(getState().layout.draft, { tournament: { x: 12, y: -4, s: 1.2, h: false } }, 'layout untouched');
  assert.strictEqual(getState().theme.typeTimer, 50, 'sizes untouched');

  const list = await looks();
  assert.strictEqual(list.current, 'neon');
  assert.deepStrictEqual(list.swatches, look.swatchesOf(neon.look));
  assert.deepStrictEqual(list.builtIn.map((l) => l.id), look.BUILT_IN_LOOKS.map((l) => l.id));
  assert.strictEqual((await fetch(`${base}/api/looks/hud/apply`, { method: 'POST' })).status, 200);
  assert.strictEqual(getState().broadcast.style, 'hud');
  assert.strictEqual((await looks()).current, 'hud');
  assert.strictEqual((await fetch(`${base}/api/looks/neon/apply`, { method: 'POST' })).status, 200);
  assert.strictEqual(getState().broadcast.style, '', 'back to the standard style');
  assert.strictEqual((await fetch(`${base}/api/looks/nope/apply`, { method: 'POST' })).status, 404);
  assert.strictEqual((await fetch(`${base}/api/looks/__proto__/apply`, { method: 'POST' })).status, 404);
});

test('API: a saved look carries page colours and the draft part, and picking it puts them all back', async () => {
  await fetch(`${base}/api/looks/coral/apply`, { method: 'POST' });
  const state = getState();
  state.theme.accent = '#123456';
  state.broadcast.colours = { scoreboard: { red: '#abcdef' } };
  state.layout.draft = { title: { x: 1, y: 2, s: 1, h: true } };
  const saved = await (await fetch(`${base}/api/draft-themes/current`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Mine' })
  })).json() as { theme: { id: string } };
  const file = await (await fetch(`${base}/api/draft-themes/${saved.theme.id}/file`)).json() as { look: unknown };
  assert.deepStrictEqual(look.sanitizeLookPart(file.look)?.colours, { scoreboard: { red: '#abcdef' } }, 'the file holds page colours');

  let list = await looks();
  assert.strictEqual(list.current, saved.theme.id);
  const entry = list.saved.find((s) => s.id === saved.theme.id)!;
  assert.deepStrictEqual(entry.swatches, [getState().theme.blue, getState().theme.red, '#123456']);
  assert.strictEqual((entry as Record<string, unknown>).look, undefined, 'the list stays small');

  await fetch(`${base}/api/looks/school/apply`, { method: 'POST' });
  assert.deepStrictEqual(getState().broadcast.colours, {});
  assert.strictEqual((await looks()).current, 'school');

  await fetch(`${base}/api/draft-themes/${saved.theme.id}/apply`, { method: 'POST' });
  assert.strictEqual(getState().theme.accent, '#123456');
  assert.deepStrictEqual(getState().broadcast.colours, { scoreboard: { red: '#abcdef' } });
  assert.deepStrictEqual(getState().layout.draft, { title: { x: 1, y: 2, s: 1, h: true } });
  list = await looks();
  assert.strictEqual(list.current, saved.theme.id);
});

test('API: an older draft theme without a look changes only the draft bar', async () => {
  await fetch(`${base}/api/looks/clean/apply`, { method: 'POST' });
  getState().broadcast.colours = { vs: { text: '#0a0b0c' } };
  const res = await fetch(`${base}/api/draft-theme`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ format: theme.THEME_FORMAT, version: 1, theme: { blue: '#0f0f0f' } })
  });
  assert.strictEqual(res.status, 200);
  assert.strictEqual(getState().theme.blue, '#0f0f0f');
  assert.strictEqual(getState().theme.accent, look.findBuiltInLook('clean')!.look.theme.accent, 'accent is not a draft key');
  assert.deepStrictEqual(getState().broadcast.colours, { vs: { text: '#0a0b0c' } }, 'pages keep their own colours');
});
