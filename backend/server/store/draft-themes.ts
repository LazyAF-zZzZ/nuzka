// คลังธีมแถบดราฟต์ (ผู้ใช้ขอ 2026-11-26: "build place to keep theme that uploaded once so user can pick it")
//
// หนึ่งธีมหนึ่งไฟล์ <DATA_DIR>/draft-themes/<id>.json ในรูปแบบเดียวกับไฟล์ธีมที่ส่งออก (ภาพและฟอนต์ฝังอยู่ข้างใน)
// ไฟล์จึงเอาออกไปเปิดเครื่องอื่นได้ตรงๆ ชื่อไฟล์มาจาก id ที่เซิร์ฟเวอร์สร้าง ไม่เคยมาจากชื่อที่ผู้ใช้พิมพ์
// อยู่ในโฟลเดอร์ข้อมูล ไม่ใช่ใน state.json: sanitizeState เป็น whitelist และไฟล์ธีมใหญ่หลาย MB

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { DATA_DIR } from '../config';
import type { DraftThemeFile } from '../domain/draft-theme';
import type { LookPart } from '../domain/look';
import { sanitizeLookPart, swatchesOf } from '../domain/look';

export const THEME_DIR = path.join(DATA_DIR, 'draft-themes');

// look: the file's look block (null on a theme saved before looks); swatches: what its look button shows
export interface ThemeEntry { id: string; name: string; savedAt: string; look?: LookPart | null; swatches?: string[] }

export function isThemeId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{12}$/.test(value);
}

function fileOf(id: string): string {
  return path.join(THEME_DIR, `${id}.json`);
}

// shortcut: อ่านทุกไฟล์ทั้งก้อนเพื่อเอาชื่อ ช้าถ้ามีธีมหลายสิบอันขนาดใหญ่ ถ้าถึงตอนนั้นค่อยเก็บดัชนีแยก
export function listThemes(): ThemeEntry[] {
  let names: string[] = [];
  try { names = fs.readdirSync(THEME_DIR); } catch { return []; }
  const out: ThemeEntry[] = [];
  names.forEach((name) => {
    const id = name.replace(/\.json$/, '');
    if (!isThemeId(id) || name !== `${id}.json`) return;
    try {
      const raw = JSON.parse(fs.readFileSync(fileOf(id), 'utf8')) as { name?: unknown; savedAt?: unknown; look?: unknown; theme?: unknown };
      const look = sanitizeLookPart(raw.look);
      out.push({
        id, name: typeof raw.name === 'string' ? raw.name : '', savedAt: typeof raw.savedAt === 'string' ? raw.savedAt : '',
        // a theme from before looks still shows its draft bar's two sides
        look, swatches: swatchesOf(look || sanitizeLookPart({ theme: raw.theme }))
      });
    } catch { /* ไฟล์เสีย ไม่แสดง ดีกว่าทำให้ทั้งรายการพัง */ }
  });
  return out.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function readStoredTheme(id: string): unknown {
  if (!isThemeId(id)) return null;
  try { return JSON.parse(fs.readFileSync(fileOf(id), 'utf8')); } catch { return null; }
}

// id ว่าง = ธีมใหม่ เขียนไฟล์ชั่วคราวก่อนแล้วค่อย rename ไฟล์เดิมจะไม่ครึ่งๆ กลางๆ ถ้าเขียนไม่จบ
export function writeStoredTheme(file: DraftThemeFile, id?: string): ThemeEntry {
  const useId = id && isThemeId(id) ? id : crypto.randomBytes(6).toString('hex');
  const savedAt = new Date().toISOString();
  fs.mkdirSync(THEME_DIR, { recursive: true });
  const tmp = `${fileOf(useId)}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify({ ...file, savedAt }));
  fs.renameSync(tmp, fileOf(useId));
  return { id: useId, name: file.name, savedAt };
}

// ธีมทั้งคลังสำหรับไฟล์สำรอง ไม่เกิน maxTotal ไบต์ (ข้อความ JSON) ที่เหลือนับเป็น leftOut
export function themesForBackup(maxTotal: number): { themes: Record<string, unknown>; leftOut: number } {
  const themes: Record<string, unknown> = {};
  let total = 0;
  let leftOut = 0;
  listThemes().forEach(({ id }) => {
    let text: string;
    try { text = fs.readFileSync(fileOf(id), 'utf8'); } catch { return; }
    if (total + text.length > maxTotal) { leftOut += 1; return; }
    try { themes[id] = JSON.parse(text); total += text.length; } catch { /* ไฟล์เสีย listThemes ก็ไม่แสดงอยู่แล้ว */ }
  });
  return { themes, leftOut };
}

export function hasStoredTheme(id: string): boolean {
  return isThemeId(id) && fs.existsSync(fileOf(id));
}

export function deleteStoredTheme(id: string): boolean {
  if (!isThemeId(id)) return false;
  try { fs.unlinkSync(fileOf(id)); return true; } catch { return false; }
}
