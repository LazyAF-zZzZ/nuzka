// ไฟล์ธีมของแถบดราฟต์: ส่งออกและนำเข้า (ผู้ใช้ขอ 2026-11-26) รูปแบบไฟล์อยู่ที่ domain/draft-theme.ts
// และคลังธีม (/api/draft-themes) ที่เก็บธีมที่เคยนำเข้าหรือบันทึกไว้ให้เลือกใช้ใหม่ได้ พร้อมรายการ "แบบเดิมของ Nuzka"
//
// mount ก่อนตัวกลาง JSON 64kb เหมือน api-backup เพราะไฟล์มีภาพและฟอนต์ฝังมาด้วย
// นำเข้าแล้ว "แทน" หน้าตาของแถบดราฟต์ทั้งชุด ช่องภาพที่ไฟล์ไม่มีถูกล้าง ไม่ใช่ปล่อยของเก่าค้างไว้
// ไม่งั้นธีมที่ไม่มีภาพพื้นหลังจะได้ภาพของธีมก่อนหน้าโผล่มาด้วย

import fs from 'fs';
import path from 'path';
import express, { Router } from 'express';
import { APP_VERSION } from '../config';
import { requireControl } from './auth';
import { getState, emitState } from '../store/live-state';
import {
  SKIN_DIR, SKIN_SLOTS, IMAGE_EXTS, skinFilePath, removeSkinFiles, LAYOUT_IMAGE_DIR, layoutImagePath, removeLayoutImageFiles
} from '../domain/media';
import { LAYOUT_IMAGE_MAX } from '../domain/layout';
import type { BackupImage, BackupFont } from '../domain/backup';
import {
  THEME_IMAGE_SLOTS, THEME_MAX_FILE_BYTES, THEME_FORMAT, THEME_NAME_MAX,
  buildDraftTheme, readDraftTheme, usedFontIds, effectiveDraftFonts, storable
} from '../domain/draft-theme';
import type { ThemeImageSlot, DraftThemeFile, ThemeFont } from '../domain/draft-theme';
import { sanitizeText } from '../lib/sanitize';
import { findFont, restoreFont, FONT_DIR } from '../store/font-files';
import { listThemes, readStoredTheme, writeStoredTheme, deleteStoredTheme, isThemeId } from '../store/draft-themes';
import { takeBackup } from '../services/auto-backup';
import { BUILT_IN_LOOKS, findBuiltInLook, applyLookPart, showsLook, swatchesOf, lookOf } from '../domain/look';
import { notifyData } from '../services/sync';
import { markLookPicked } from '../store/setup';

function readSlotImage(slot: ThemeImageSlot): BackupImage | null {
  for (const ext of IMAGE_EXTS) {
    const file = path.join(SKIN_DIR, `${SKIN_SLOTS[slot]}.${ext}`);
    try {
      return { ext, bytes: fs.readFileSync(file).toString('base64') };
    } catch { /* ลองนามสกุลถัดไป */ }
  }
  return null;
}

// หน้าตาปัจจุบันของแถบดราฟต์เป็นไฟล์ธีม (ภาพและฟอนต์นำเข้าที่ใช้ฝังมาด้วย)
function currentTheme(name = ''): DraftThemeFile {
  const state = getState();
  const images: Partial<Record<ThemeImageSlot, BackupImage>> = {};
  THEME_IMAGE_SLOTS.forEach((slot) => {
    if (!state.skin.slots[slot]) return;
    const image = readSlotImage(slot);
    if (image) images[slot] = image;
  });
  const layoutImages: Record<string, BackupImage> = {};
  Object.entries(state.layout.draft || {}).forEach(([key, entry]) => {
    if (!entry.im) return;
    try {
      layoutImages[key] = { ext: entry.im.e, bytes: fs.readFileSync(layoutImagePath('draft', key, entry.im.e)).toString('base64') };
    } catch { /* ไฟล์หาย ไฟล์ธีมจึงไม่มีภาพนี้ ตอนนำเข้าชิ้นนี้ถูกตัดทิ้ง */ }
  });
  const fontFiles: BackupFont[] = [];
  usedFontIds(effectiveDraftFonts(state.fonts), state.layout.draft || {}).forEach((id) => {
    const font = findFont(id);
    if (!font) return;
    try {
      const bytes = fs.readFileSync(path.join(FONT_DIR, font.file)).toString('base64');
      fontFiles.push({ id: font.id, name: font.name, thai: font.thai, bytes });
    } catch { /* ไฟล์หายไประหว่างทาง ธีมยังใช้ได้ ตัวอักษรกลับเป็น Kanit */ }
  });
  return buildDraftTheme(state, images, layoutImages, fontFiles, APP_VERSION, name);
}

// "แทน" หน้าตาของแถบดราฟต์ทั้งชุด ใช้ทั้งนำเข้า เลือกจากคลัง และกลับไปแบบเดิมของ Nuzka
function applyTheme(file: DraftThemeFile, fonts: ThemeFont[]): { images: number; fontsAdded: number; fontsMissing: number } {
  // ก่อนแตะอะไร: สำรองข้อมูลอัตโนมัติ (ข้ามเองถ้าเครื่องยังไม่มีทีมหรือทัวร์นาเมนต์)
  takeBackup('before-restore');

  // ฟอนต์ใช้ id เดิมจากเครื่องต้นทาง ชื่อ family nzf-<id> ในธีมจึงชี้ถูกตัวโดยไม่ต้องแปลง
  // มีอยู่แล้ว (นำเข้าธีมเดิมซ้ำ) ก็ไม่เขียนซ้ำ restoreFont ไม่เขียนทับของที่มี
  let fontsAdded = 0;
  fonts.forEach((f) => { if (restoreFont(f.id, f.name, f.thai, f.ext, f.body)) fontsAdded += 1; });
  if (fontsAdded) notifyData({ topic: 'fonts' });

  const state = getState();
  fs.mkdirSync(SKIN_DIR, { recursive: true });
  THEME_IMAGE_SLOTS.forEach((slot) => {
    removeSkinFiles(slot);
    const image = file.images[slot];
    if (image) {
      fs.writeFileSync(skinFilePath(slot, image.ext), Buffer.from(image.bytes, 'base64'));
      state.skin.slots[slot] = Date.now();
    } else {
      state.skin.slots[slot] = 0;
    }
  });

  // ชิ้นภาพของธีมก่อนหน้าไม่ค้างอยู่: ลบทุกไฟล์ของหน้าดราฟต์ก่อน แล้วเขียนของธีมนี้ พร้อมเลขเวอร์ชันใหม่ให้ OBS โหลดใหม่
  for (let n = 1; n <= LAYOUT_IMAGE_MAX; n++) removeLayoutImageFiles('draft', 'image-' + n);
  fs.mkdirSync(LAYOUT_IMAGE_DIR, { recursive: true });
  const stamp = Date.now();
  Object.entries(file.layoutImages).forEach(([key, image]) => {
    const entry = file.layout[key];
    if (!entry || !entry.im) return;
    fs.writeFileSync(layoutImagePath('draft', key, image.ext), Buffer.from(image.bytes, 'base64'));
    entry.im = { ...entry.im, e: image.ext, v: stamp };
  });

  state.theme = { ...state.theme, ...file.theme };
  // a look (Nuzka 4) also carries every shared colour and each page's own; an older theme file has none
  if (file.look) applyLookPart(state, file.look);
  if (Object.keys(file.fonts).length) state.fonts.pages.draft = { ...file.fonts };
  else delete state.fonts.pages.draft;
  if (Object.keys(file.layout).length) state.layout.draft = file.layout;
  else delete state.layout.draft;
  state.skin.enabled = file.skin.enabled;
  state.skin.showPanels = file.skin.showPanels;
  if (file.texture) state.textures.draft = file.texture;
  else delete state.textures.draft;
  state.draftShowTag = file.draftShowTag;
  state.draftFx = file.draftFx;
  emitState();
  markLookPicked();

  const missing = usedFontIds(file.fonts, file.layout).filter((id) => !findFont(id)).length;
  return { images: Object.keys(file.images).length, fontsAdded, fontsMissing: missing };
}

function sendThemeFile(res: express.Response, file: unknown, name: string): void {
  // ชื่อไฟล์ดาวน์โหลดใช้แค่ตัวอักษรปลอดภัย ชื่อไทยอยู่ในไฟล์อยู่แล้ว
  const safe = name.replace(/[^A-Za-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
    || new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="nuzka-draft-theme-${safe}.json"`);
  res.send(JSON.stringify(file));
}

const NOT_FOUND = { error: 'Theme not found.' };

export function draftThemeRoutes(): Router {
  const router = express.Router();
  const big = express.json({ limit: THEME_MAX_FILE_BYTES });
  const small = express.json({ limit: '4kb' });

  router.get('/api/draft-theme', requireControl, (_req, res) => {
    sendThemeFile(res, currentTheme(), '');
  });

  // นำเข้าแล้วใช้ทันทีโดยไม่เก็บลงคลัง (ทางของ beta.1)
  router.post('/api/draft-theme', requireControl, big, (req, res) => {
    const read = readDraftTheme(req.body);
    if (read.error !== undefined) { res.status(400).json({ error: read.error }); return; }
    res.json({ ok: true, ...applyTheme(read.file, read.fonts) });
  });

  // ---- คลังธีม ----
  router.get('/api/draft-themes', requireControl, (_req, res) => {
    res.json({ themes: listThemes() });
  });

  // เก็บไฟล์ที่อัปโหลดลงคลัง ?apply=1 ใช้เลยด้วย ไฟล์เสียถูกปฏิเสธก่อนเขียนอะไรทั้งนั้น
  router.post('/api/draft-themes', requireControl, big, (req, res) => {
    const read = readDraftTheme(req.body);
    if (read.error !== undefined) { res.status(400).json({ error: read.error }); return; }
    const name = read.file.name || sanitizeText(req.query.name, THEME_NAME_MAX) || 'Theme';
    const theme = writeStoredTheme(storable({ ...read.file, name }, read.fonts));
    markLookPicked();
    const applied = req.query.apply === '1' ? applyTheme(read.file, read.fonts) : {};
    res.json({ ok: true, theme, ...applied });
  });

  // บันทึกหน้าตาปัจจุบันเป็นธีมใหม่ในคลัง
  router.post('/api/draft-themes/current', requireControl, small, (req, res) => {
    const name = sanitizeText(req.body && req.body.name, THEME_NAME_MAX) || 'Theme';
    markLookPicked();
    res.json({ ok: true, theme: writeStoredTheme(currentTheme(name)) });
  });

  // sync: เขียนหน้าตาปัจจุบันทับธีมในคลัง ชื่อเดิม
  router.put('/api/draft-themes/:id', requireControl, (req, res) => {
    const id = String(req.params.id);
    const old = readDraftTheme(readStoredTheme(id));
    if (old.error !== undefined) { res.status(404).json(NOT_FOUND); return; }
    markLookPicked();
    res.json({ ok: true, theme: writeStoredTheme(currentTheme(old.file.name), id) });
  });

  // ใช้ธีมจากคลัง 'builtin' = แบบเดิมของ Nuzka: ไฟล์เปล่าผ่าน sanitiser ได้ค่าเริ่มต้นทุกตัว
  // จึงไม่มีสำเนาค่าเริ่มต้นชุดที่สองให้ต้องตามแก้
  router.post('/api/draft-themes/:id/apply', requireControl, (req, res) => {
    const id = String(req.params.id);
    const read = readDraftTheme(id === 'builtin' ? { format: THEME_FORMAT, version: 1 } : readStoredTheme(id));
    if (read.error !== undefined) { res.status(404).json(NOT_FOUND); return; }
    res.json({ ok: true, ...applyTheme(read.file, read.fonts) });
  });

  // ---- Looks (Nuzka 4, the Overlay screen): the built-in looks plus the library, and which one is on screen ----
  // A saved look is a library theme; current is '' when the graphics show colours no look has (changed by hand).
  router.get('/api/looks', requireControl, (_req, res) => {
    const state = getState();
    const saved = listThemes();
    const builtIn = BUILT_IN_LOOKS.map((l) => ({ id: l.id, name: l.name, swatches: swatchesOf(l.look) }));
    const current = BUILT_IN_LOOKS.find((l) => showsLook(state, l.look))?.id
      ?? saved.find((t) => t.look && showsLook(state, t.look))?.id ?? '';
    res.json({ builtIn, saved: saved.map(({ look: _look, ...entry }) => entry), current, swatches: swatchesOf(lookOf(state)) });
  });

  // A built-in look: colours only, the draft bar's layout and pictures stay. Colours changed by hand (no look
  // matches them) are backed up first, so trying the built-in looks can't lose them; browsing looks doesn't.
  router.post('/api/looks/:id/apply', requireControl, (req, res) => {
    const look = findBuiltInLook(String(req.params.id));
    if (!look) { res.status(404).json(NOT_FOUND); return; }
    const state = getState();
    const known = BUILT_IN_LOOKS.some((l) => showsLook(state, l.look)) || listThemes().some((t) => t.look && showsLook(state, t.look));
    if (!known) takeBackup('before-restore');
    applyLookPart(state, look.look);
    emitState();
    res.json({ ok: true });
  });

  router.get('/api/draft-themes/:id/file', requireControl, (req, res) => {
    const raw = readStoredTheme(String(req.params.id)) as { name?: unknown } | null;
    if (!raw) { res.status(404).json(NOT_FOUND); return; }
    sendThemeFile(res, raw, typeof raw.name === 'string' ? raw.name : '');
  });

  router.delete('/api/draft-themes/:id', requireControl, (req, res) => {
    const id = String(req.params.id);
    if (!isThemeId(id) || !deleteStoredTheme(id)) { res.status(404).json(NOT_FOUND); return; }
    res.json({ ok: true });
  });

  return router;
}
