// ไฟล์ธีมของแถบดราฟต์: ส่งออกและนำเข้า (ผู้ใช้ขอ 2026-11-26) รูปแบบไฟล์อยู่ที่ domain/draft-theme.ts
//
// mount ก่อนตัวกลาง JSON 64kb เหมือน api-backup เพราะไฟล์มีภาพและฟอนต์ฝังมาด้วย
// นำเข้าแล้ว "แทน" หน้าตาของแถบดราฟต์ทั้งชุด ช่องภาพที่ไฟล์ไม่มีถูกล้าง ไม่ใช่ปล่อยของเก่าค้างไว้
// ไม่งั้นธีมที่ไม่มีภาพพื้นหลังจะได้ภาพของธีมก่อนหน้าโผล่มาด้วย

import fs from 'fs';
import path from 'path';
import express, { Router } from 'express';
import { requireControl } from './auth';
import { getState, emitState } from '../store/live-state';
import { SKIN_DIR, SKIN_SLOTS, IMAGE_EXTS, skinFilePath, removeSkinFiles } from '../domain/media';
import type { BackupImage, BackupFont } from '../domain/backup';
import {
  THEME_IMAGE_SLOTS, THEME_MAX_FILE_BYTES, buildDraftTheme, readDraftTheme, usedFontIds, effectiveDraftFonts
} from '../domain/draft-theme';
import type { ThemeImageSlot } from '../domain/draft-theme';
import { findFont, restoreFont, FONT_DIR } from '../store/font-files';
import { appVersion, takeBackup } from '../services/auto-backup';
import { notifyData } from '../services/sync';

function readSlotImage(slot: ThemeImageSlot): BackupImage | null {
  for (const ext of IMAGE_EXTS) {
    const file = path.join(SKIN_DIR, `${SKIN_SLOTS[slot]}.${ext}`);
    try {
      return { ext, bytes: fs.readFileSync(file).toString('base64') };
    } catch { /* ลองนามสกุลถัดไป */ }
  }
  return null;
}

export function draftThemeRoutes(): Router {
  const router = express.Router();

  router.get('/api/draft-theme', requireControl, (_req, res) => {
    const state = getState();
    const images: Partial<Record<ThemeImageSlot, BackupImage>> = {};
    THEME_IMAGE_SLOTS.forEach((slot) => {
      if (!state.skin.slots[slot]) return;
      const image = readSlotImage(slot);
      if (image) images[slot] = image;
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
    const file = buildDraftTheme(state, images, fontFiles, appVersion());
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="nuzka-draft-theme-${stamp}.json"`);
    res.send(JSON.stringify(file));
  });

  router.post('/api/draft-theme', requireControl, express.json({ limit: THEME_MAX_FILE_BYTES }), (req, res) => {
    const read = readDraftTheme(req.body);
    if (read.error !== undefined) {
      res.status(400).json({ error: read.error });
      return;
    }
    const { file, fonts } = read;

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

    state.theme = { ...state.theme, ...file.theme };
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

    const missing = usedFontIds(file.fonts, file.layout).filter((id) => !findFont(id)).length;
    res.json({ ok: true, images: Object.keys(file.images).length, fontsAdded, fontsMissing: missing });
  });

  return router;
}
