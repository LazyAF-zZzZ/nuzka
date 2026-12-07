import test from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { Server } from 'http';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rov-draft-theme-'));
process.env.ROV_USER_DATA_DIR = path.join(TMP, 'data');
process.env.ROV_USER_MEDIA_DIR = path.join(TMP, 'media');
process.env.ROV_USER_SOUND_DIR = path.join(TMP, 'sounds');
process.env.CONTROL_TOKEN = '';

const settings = require('../server/domain/settings') as typeof import('../server/domain/settings');
const media = require('../server/domain/media') as typeof import('../server/domain/media');
const theme = require('../server/domain/draft-theme') as typeof import('../server/domain/draft-theme');
const { getState } = require('../server/store/live-state') as typeof import('../server/store/live-state');
const { createApp } = require('../server/index') as typeof import('../server/index');
const { closeDatabase } = require('../server/store/db') as typeof import('../server/store/db');

const PUBLIC = path.join(__dirname, '..', '..', 'public');
const GIF = Buffer.concat([Buffer.from('GIF89a', 'latin1'), Buffer.alloc(40, 1)]);
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40, 2)]);
const FONT = Buffer.concat([Buffer.from('OTTO', 'latin1'), Buffer.alloc(60, 7)]);

test('draftFx keeps known presets, and anything else falls back to the old look', () => {
  assert.deepStrictEqual(settings.sanitizeDraftFx(undefined), settings.DRAFT_FX_DEFAULT);
  assert.deepStrictEqual(
    settings.sanitizeDraftFx({ pick: 'flip', ban: 'nope', glow: 'breathe', sweep: 3, extra: 'x' }),
    { pick: 'flip', ban: 'default', glow: 'breathe', sweep: 'off' }
  );
  assert.ok((settings.CARRIED_OVER_KEYS as readonly string[]).includes('draftFx'), 'survives RESET MATCH and going live');
});

test('the style editor and overlay.css offer exactly the server\'s presets', () => {
  const editor = fs.readFileSync(path.join(PUBLIC, 'js', 'overlay-style-editor.js'), 'utf8');
  const css = fs.readFileSync(path.join(PUBLIC, 'css', 'overlay.css'), 'utf8');
  (Object.entries(settings.DRAFT_FX_OPTIONS) as [string, readonly string[]][]).forEach(([key, options]) => {
    const list = `${key}: [${options.map((o) => `'${o}'`).join(', ')}]`;
    assert.ok(editor.includes(list), `editor lists ${list}`);
    options.slice(1).forEach((o) => {
      assert.ok(css.includes(`body[data-fx-${key}="${o}"]`), `overlay.css styles ${key}=${o}`);
    });
  });
});

test('GIF is a background image now, checked by its first bytes', () => {
  assert.strictEqual(media.SKIN_TYPES['image/gif'], 'gif');
  assert.strictEqual(media.SKIN_MAGIC.gif(GIF), true);
  assert.strictEqual(media.SKIN_MAGIC.gif(PNG), false);
  const size = fs.readFileSync(path.join(PUBLIC, 'js', 'overlay-size.js'), 'utf8');
  assert.ok(size.includes("['png', 'jpg', 'webp', 'gif']"), 'the overlay looks for .gif too');
});

test('reading a theme refuses foreign, newer and damaged files', () => {
  assert.ok(theme.readDraftTheme({ format: 'nope', version: 1 }).error);
  assert.match(theme.readDraftTheme({ format: theme.THEME_FORMAT, version: 99 }).error || '', /newer/);
  const badImage = { format: theme.THEME_FORMAT, version: 1, images: { overlayBottom1080: { ext: 'png', bytes: GIF.toString('base64') } } };
  assert.ok(theme.readDraftTheme(badImage).error, 'bytes must match the extension');
  const badFont = { format: theme.THEME_FORMAT, version: 1, fontFiles: [{ id: '../x', bytes: FONT.toString('base64') }] };
  assert.ok(theme.readDraftTheme(badFont).error);
});

test('every server skin slot has a file name in overlay-size.js, and the draft pages declare the front layer', () => {
  const size = fs.readFileSync(path.join(PUBLIC, 'js', 'overlay-size.js'), 'utf8');
  (Object.entries(media.SKIN_SLOTS) as [string, string][]).forEach(([slot, file]) => {
    assert.ok(size.includes(`${slot}: '${file}'`), `overlay-size.js maps ${slot}`);
  });
  ['overlay.html', 'overlay-1440.html'].forEach((page) => {
    const html = fs.readFileSync(path.join(PUBLIC, page), 'utf8');
    assert.ok(html.includes('overlayFront:.pick-front'), `${page} declares the front slot`);
    assert.ok(html.includes('class="pick-front"'), `${page} has the front element`);
  });
  assert.ok((theme.THEME_IMAGE_SLOTS as readonly string[]).includes('overlayFront1080'), 'the front plate travels in a theme');
});

test('overlay-layout.js declares depthOf before the OBS early return, so text styles reach air', () => {
  // Declared after `if (!editing) return;`, two styled parts threw a TDZ error in OBS (found 2026-11-26).
  const js = fs.readFileSync(path.join(PUBLIC, 'js', 'overlay-layout.js'), 'utf8');
  const decl = js.indexOf('const depthOf');
  assert.ok(decl > -1 && decl < js.indexOf('if (!editing) return;'));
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

test('API: export, wipe the look, import puts every piece back', async () => {
  const gifUp = await fetch(`${base}/api/skin/overlayBottom1080`, { method: 'POST', headers: { 'content-type': 'image/gif' }, body: GIF });
  assert.strictEqual(gifUp.status, 200, 'GIF upload accepted');
  const font = (await (await fetch(`${base}/api/fonts?name=Wao`, { method: 'POST', body: FONT })).json() as { font: { id: string; family: string } }).font;

  const state = getState();
  state.theme.blue = '#3d7bff';
  state.theme.typeTournament = 22;
  state.fonts.pages.draft = { heading: font.family };
  state.layout.draft = { tournament: { x: 12, y: -4, s: 1.2, h: false, tx: { en: 'pop', ed: 600, lp: 'pulse', lt: 2 } } };
  state.skin.showPanels = false;
  state.draftShowTag = true;
  state.draftFx = { pick: 'flip', ban: 'shake', glow: 'pulse', sweep: 'slow' };

  const res = await fetch(`${base}/api/draft-theme`);
  assert.strictEqual(res.status, 200);
  assert.match(res.headers.get('content-disposition') || '', /nuzka-draft-theme-.*\.json/);
  const file = await res.json() as import('../server/domain/draft-theme').DraftThemeFile;
  assert.strictEqual(file.format, theme.THEME_FORMAT);
  assert.strictEqual(file.images.overlayBottom1080?.ext, 'gif');
  assert.deepStrictEqual(file.fontFiles.map((f) => f.id), [font.id]);
  assert.strictEqual((file.theme as Record<string, unknown>).teamCard, undefined, 'team-list colours stay out');

  // Wipe: other look, font deleted, picture gone, and a picture the theme does not have
  state.theme.blue = '#000000';
  state.layout = {};
  state.draftFx = settings.sanitizeDraftFx({});
  state.skin.showPanels = true;
  await fetch(`${base}/api/fonts/${font.id}`, { method: 'DELETE' });
  await fetch(`${base}/api/skin/overlayBottom1080`, { method: 'DELETE' });
  await fetch(`${base}/api/skin/overlayBottom1440`, { method: 'POST', headers: { 'content-type': 'image/png' }, body: PNG });

  const before = JSON.stringify(getState());
  const bad = await fetch(`${base}/api/draft-theme`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...file, images: { overlayBottom1080: { ext: 'png', bytes: 'AAAA' } } })
  });
  assert.strictEqual(bad.status, 400);
  assert.strictEqual(JSON.stringify(getState()), before, 'a refused file changes nothing');

  const put = await fetch(`${base}/api/draft-theme`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(file)
  });
  assert.strictEqual(put.status, 200);
  const out = await put.json() as { fontsAdded: number; fontsMissing: number };
  assert.strictEqual(out.fontsAdded, 1);
  assert.strictEqual(out.fontsMissing, 0);

  const now = getState();
  assert.strictEqual(now.theme.blue, '#3d7bff');
  assert.strictEqual(now.theme.typeTournament, 22);
  assert.deepStrictEqual(now.fonts.pages.draft, { heading: font.family }, 'same family, so it points at the restored font');
  assert.deepStrictEqual(now.layout.draft?.tournament?.tx, { en: 'pop', ed: 600, lp: 'pulse', lt: 2 }, 'text animations travel');
  assert.deepStrictEqual(now.draftFx, { pick: 'flip', ban: 'shake', glow: 'pulse', sweep: 'slow' });
  assert.strictEqual(now.skin.showPanels, false);
  assert.strictEqual(now.draftShowTag, true);
  assert.ok(now.skin.slots.overlayBottom1080 > 0);
  assert.strictEqual(now.skin.slots.overlayBottom1440, 0, 'a picture the theme lacks is cleared, not left behind');

  const served = await fetch(`${base}/images/skins/overlay-bottom-1080.gif`);
  assert.strictEqual(served.status, 200);
  assert.ok(Buffer.from(await served.arrayBuffer()).equals(GIF), 'animated picture comes back byte for byte');
  assert.strictEqual((await fetch(`${base}/user-fonts/${font.id}`)).status, 200);

  const again = await fetch(`${base}/api/draft-theme`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(file)
  });
  assert.strictEqual((await again.json() as { fontsAdded: number }).fontsAdded, 0, 'importing twice does not duplicate the font');
});

test('image and group parts: kept only on added parts, with a known file type and member keys', () => {
  const layout = require('../server/domain/layout') as typeof import('../server/domain/layout');
  const img = layout.sanitizeLayoutEntry({ x: 3, y: 0, s: 1, h: false, k: true, im: { e: 'webp', v: 5, l: 'front' } });
  assert.deepStrictEqual(img?.im, { e: 'webp', v: 5, l: 'front' });
  assert.strictEqual(layout.sanitizeLayoutEntry({ x: 3, y: 0, s: 1, h: false, im: { e: 'webp', v: 5 } })?.im, undefined, 'a page part is never a picture');
  assert.strictEqual(layout.sanitizeLayoutEntry({ k: true, im: { e: 'exe', v: 5 } })?.im, undefined);
  assert.strictEqual(layout.sanitizeLayoutEntry({ k: true, im: { e: 'png', v: 5 } })?.im?.l, 'back');
  const grp = layout.sanitizeLayoutEntry({ k: true, gm: ['banner', 'banner', 'grp-2', 'image-1', 'Bad Key'] });
  assert.deepStrictEqual(grp?.gm, ['banner', 'image-1'], 'no duplicates, no group in a group, slugs only');
  assert.ok(layout.isLayoutImageKey('image-20') && !layout.isLayoutImageKey('image-21') && !layout.isLayoutImageKey('image-0'));
  ['overlay.html', 'overlay-1440.html'].forEach((page) => {
    const html = fs.readFileSync(path.join(PUBLIC, page), 'utf8');
    assert.ok(/class="pick-section"[^>]*data-layout-art/.test(html), `${page}: pictures sit in the banner, so 1080p and 1440p match`);
  });
});

test('API: an image part uploads, travels in a theme file, and comes back after a wipe', async () => {
  const up = (key: string, type: string, body: Buffer, q = '') =>
    fetch(`${base}/api/layout-image/draft/${key}${q}`, { method: 'POST', headers: { 'content-type': type }, body });
  assert.strictEqual((await up('banner', 'image/png', PNG)).status, 400, 'only image-N names');
  assert.strictEqual((await up('image-1', 'image/png', GIF)).status, 400, 'bytes must match the type');
  const ok = await up('image-1', 'image/png', PNG, '?layer=back');
  assert.strictEqual(ok.status, 200);
  const state = getState();
  state.layout.draft = { ...state.layout.draft, 'grp-1': { x: 5, y: 0, s: 1, h: false, k: true, gm: ['image-1', 'score'] } };
  state.layout.draft['image-1'] = { ...state.layout.draft['image-1']!, x: 40 };
  assert.deepStrictEqual({ ...state.layout.draft['image-1']!.im, v: 1 }, { e: 'png', v: 1, l: 'back' });
  const served = await fetch(`${base}/images/layout/draft-image-1.png`);
  assert.strictEqual(served.headers.get('x-content-type-options'), 'nosniff');
  assert.ok(Buffer.from(await served.arrayBuffer()).equals(PNG));

  // replacing keeps where it is and its layer
  await up('image-1', 'image/gif', GIF);
  const replaced = getState().layout.draft!['image-1']!;
  assert.strictEqual(replaced.x, 40);
  assert.strictEqual(replaced.im!.e, 'gif');
  assert.strictEqual(replaced.im!.l, 'back');
  assert.strictEqual((await fetch(`${base}/images/layout/draft-image-1.png`)).status, 404, 'the old type is removed');

  const file = await (await fetch(`${base}/api/draft-theme`)).json() as import('../server/domain/draft-theme').DraftThemeFile;
  assert.strictEqual(file.layoutImages['image-1']?.ext, 'gif');
  assert.deepStrictEqual(file.layout['grp-1']?.gm, ['image-1', 'score'], 'groups travel inside the layout');

  getState().layout = {};
  fs.rmSync(media.LAYOUT_IMAGE_DIR, { recursive: true, force: true });
  const put = await fetch(`${base}/api/draft-theme`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(file) });
  assert.strictEqual(put.status, 200);
  const back = getState().layout.draft!['image-1']!;
  assert.strictEqual(back.x, 40);
  assert.ok(back.im!.v > replaced.im!.v, 'a new stamp, so OBS loads the picture again');
  assert.ok(Buffer.from(await (await fetch(`${base}/images/layout/draft-image-1.gif`)).arrayBuffer()).equals(GIF));

  // a part whose picture is missing from the file is dropped, not left pointing at nothing
  const read = theme.readDraftTheme({ ...file, layoutImages: {} });
  assert.ok(read.error === undefined && read.file.layout['image-1'] === undefined);
  getState().layout = {};
});

test('API: theme library keeps imports, switches between them, syncs, and Built-in restores the default look', async () => {
  const state = getState();
  const json = { 'content-type': 'application/json' };
  type Entry = { id: string; name: string };

  // A look to keep: an imported file without a name takes the file name
  state.theme.blue = '#112233';
  state.draftFx = { pick: 'zoom', ban: 'drop', glow: 'off', sweep: 'slow' };
  const file = await (await fetch(`${base}/api/draft-theme`)).json() as Record<string, unknown>;
  delete file.name;
  const bad = await fetch(`${base}/api/draft-themes`, { method: 'POST', headers: json, body: JSON.stringify({ format: 'nope' }) });
  assert.strictEqual(bad.status, 400);
  const added = await (await fetch(`${base}/api/draft-themes?name=Mae%20Sai`, { method: 'POST', headers: json, body: JSON.stringify(file) })).json() as { theme: Entry };
  assert.strictEqual(added.theme.name, 'Mae Sai');

  // Built-in puts back every default the draft bar reads
  const builtin = await fetch(`${base}/api/draft-themes/builtin/apply`, { method: 'POST' });
  assert.strictEqual(builtin.status, 200);
  assert.strictEqual(getState().theme.blue, settings.THEME_DEFAULTS.blue);
  assert.deepStrictEqual(getState().draftFx, settings.DRAFT_FX_DEFAULT);
  assert.strictEqual(getState().layout.draft, undefined);

  // Picking the stored theme brings it back
  await fetch(`${base}/api/draft-themes/${added.theme.id}/apply`, { method: 'POST' });
  assert.strictEqual(getState().theme.blue, '#112233');

  // Sync: edit, update the stored copy, wander off, come back to the edit
  getState().theme.blue = '#445566';
  assert.strictEqual((await fetch(`${base}/api/draft-themes/${added.theme.id}`, { method: 'PUT' })).status, 200);
  await fetch(`${base}/api/draft-themes/builtin/apply`, { method: 'POST' });
  await fetch(`${base}/api/draft-themes/${added.theme.id}/apply`, { method: 'POST' });
  assert.strictEqual(getState().theme.blue, '#445566');

  // Save current as a second theme, list newest first, download, delete
  const saved = await (await fetch(`${base}/api/draft-themes/current`, { method: 'POST', headers: json, body: JSON.stringify({ name: 'Second' }) })).json() as { theme: Entry };
  const list = await (await fetch(`${base}/api/draft-themes`)).json() as { themes: Entry[] };
  assert.deepStrictEqual(list.themes.map((t) => t.name).sort(), ['Mae Sai', 'Second']);
  const dl = await fetch(`${base}/api/draft-themes/${saved.theme.id}/file`);
  assert.strictEqual(((await dl.json()) as { name: string }).name, 'Second', 'a downloaded theme carries its name');
  assert.strictEqual((await fetch(`${base}/api/draft-themes/${saved.theme.id}`, { method: 'DELETE' })).status, 200);
  assert.strictEqual((await fetch(`${base}/api/draft-themes/${saved.theme.id}/apply`, { method: 'POST' })).status, 404);
  assert.strictEqual((await fetch(`${base}/api/draft-themes/..%2Fstate/apply`, { method: 'POST' })).status, 404, 'ids never reach the file system');
});

test('API: a backup carries the theme library; restore adds missing themes only and skips damaged ones', async () => {
  const json = { 'content-type': 'application/json' };
  type Entry = { id: string; name: string };
  const kept = await (await fetch(`${base}/api/draft-themes/current`, { method: 'POST', headers: json, body: JSON.stringify({ name: 'Kept' }) })).json() as { theme: Entry };
  const lost = await (await fetch(`${base}/api/draft-themes/current`, { method: 'POST', headers: json, body: JSON.stringify({ name: 'Lost' }) })).json() as { theme: Entry };

  const saved = await (await fetch(`${base}/api/backup`)).json() as { data: { draftThemes: Record<string, unknown>; draftThemesLeftOut: number } };
  assert.ok(saved.data.draftThemes[kept.theme.id] && saved.data.draftThemes[lost.theme.id]);
  assert.strictEqual(saved.data.draftThemesLeftOut, 0);
  const preview = await (await fetch(`${base}/api/backup/preview`, { method: 'POST', headers: json, body: JSON.stringify(saved) })).json() as { summary: { draftThemes: number } };
  assert.ok(preview.summary.draftThemes >= 2);

  // "Kept" is renamed here after the backup: restore must not put the old copy back over it
  getState().theme.blue = '#778899';
  await fetch(`${base}/api/draft-themes/${kept.theme.id}`, { method: 'PUT' });
  await fetch(`${base}/api/draft-themes/${lost.theme.id}`, { method: 'DELETE' });
  saved.data.draftThemes['abcdefabcdef'] = { format: 'nope' };
  saved.data.draftThemes['../state'] = saved.data.draftThemes[lost.theme.id];

  const restore = async () => (await (await fetch(`${base}/api/backup/restore`, {
    method: 'POST', headers: json, body: JSON.stringify({ file: saved, mode: 'merge' })
  })).json() as { report: { draftThemesWritten: number } }).report;
  assert.strictEqual((await restore()).draftThemesWritten, 1, 'only the deleted theme comes back');
  const list = await (await fetch(`${base}/api/draft-themes`)).json() as { themes: Entry[] };
  assert.ok(list.themes.some((t) => t.id === lost.theme.id && t.name === 'Lost'));
  assert.ok(!list.themes.some((t) => t.id === 'abcdefabcdef'), 'a damaged theme is skipped');
  const keptFile = await (await fetch(`${base}/api/draft-themes/${kept.theme.id}/file`)).json() as { theme: { blue: string } };
  assert.strictEqual(keptFile.theme.blue, '#778899', 'a theme already here is not overwritten');
  assert.strictEqual((await restore()).draftThemesWritten, 0);
});
