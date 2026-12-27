// Draft bar theme file (2026-11-26, user's request: "make draft bar able to import and export theme
// with animation").
//
// One JSON file carries everything that makes the draft bar look the way it does: the colours and
// sizes it reads, its fonts, its layout (positions, text styles and their entrance/loop animations),
// the background image and texture with their bytes (an animated GIF/WebP travels as is), the skin
// switches, the team-tag switch and the bar animations in draftFx. Imported fonts it uses travel
// inside too. Installed Windows fonts cannot, so those stay names and fall back to Kanit if missing.
//
// Everything read from a file goes through the same sanitisers as state and uploads: a theme comes
// from another PC, so it is as untrusted as a backup.

import type { Theme, FontChoices, DraftFx, TextureSettings } from './settings';
import {
  sanitizeTheme, sanitizeFontFamily, sanitizeDraftFx, sanitizeTextureSettings, FONT_ROLES
} from './settings';
import type { Fonts } from './settings';
import type { SceneLayout } from './layout';
import { sanitizeSceneLayout, isLayoutImageKey } from './layout';
import type { BackupImage, BackupFont } from './backup';
import { readImage, MAX_FONT_BYTES_IN_FILE } from './backup';
import { SKIN_MAX_BYTES } from './media';
import { sanitizeText } from '../lib/sanitize';
import type { Broadcast } from './broadcast';
import type { LookPart } from './look';
import { sanitizeLookPart, lookOf } from './look';
import type { FontExt } from './font-files';
import { FONT_MAX_BYTES, fontExtOf, importedIdOf, isFontId } from './font-files';

export const THEME_FORMAT = 'nuzka-draft-theme';
export const THEME_VERSION = 1;
export const THEME_MAX_FILE_BYTES = 64 * 1024 * 1024;
export const THEME_NAME_MAX = 60;

// The draft page reads only these image slots (data-skin-slots: the plate behind the cards, the one in
// front of them, and its texture).
export const THEME_IMAGE_SLOTS = ['overlayBottom1080', 'overlayBottom1440', 'overlayFront1080', 'overlayFront1440', 'textureDraft'] as const;
export type ThemeImageSlot = typeof THEME_IMAGE_SLOTS[number];

// Theme keys the draft overlay paints with (see the style editor's PAGES.draft). Shared colours also
// move the other pages that read them; teamCard* belong to the team list and stay out.
export const DRAFT_THEME_KEYS = [
  'blue', 'red', 'text', 'label',
  'typeCaption', 'typePlayer', 'typeTournament', 'typeTitle', 'typeScore', 'typeTimer', 'logoSize', 'logoInset'
] as const;
type DraftThemeKey = typeof DRAFT_THEME_KEYS[number];

export interface DraftThemeFile {
  format: typeof THEME_FORMAT;
  version: number;
  // ชื่อที่แสดงในคลังธีม (เพิ่ม 2026-11-26) ไฟล์เก่าไม่มี อ่านแล้วได้ '' ไม่ต้องขึ้นเวอร์ชัน
  name: string;
  app: string;
  exportedAt: string;
  theme: Pick<Theme, DraftThemeKey>;
  fonts: Partial<FontChoices>;
  layout: SceneLayout;
  skin: { enabled: boolean; showPanels: boolean };
  texture: TextureSettings | null;
  draftShowTag: boolean;
  draftFx: DraftFx;
  images: Partial<Record<ThemeImageSlot, BackupImage>>;
  // image parts of layout.draft (2026-12-07), by part key; older files have none
  layoutImages: Record<string, BackupImage>;
  fontFiles: BackupFont[];
  // Nuzka 4: the rest of the look (every shared colour, each page's own colours, the background). Optional and
  // ignored by older Nuzka, so the version stays 1; null on a file made before looks (domain/look.ts).
  look: LookPart | null;
}

export interface ThemeFont { id: string; name: string; thai: boolean | null; ext: FontExt; body: Buffer }
export type ReadTheme = { file: DraftThemeFile; fonts: ThemeFont[]; error?: undefined } | { error: string };

// What the draft actually draws with: its own page choices over the all-pages ones, blanks dropped.
export function effectiveDraftFonts(fonts: Fonts): Partial<FontChoices> {
  const out: Partial<FontChoices> = {};
  FONT_ROLES.forEach((role) => {
    const family = (fonts.pages.draft && fonts.pages.draft[role]) || fonts.all[role];
    if (family) out[role] = family;
  });
  return out;
}

// Imported-font ids the theme refers to, from the role fonts and from any text part's own font.
export function usedFontIds(fonts: Partial<FontChoices>, layout: SceneLayout): string[] {
  const ids = new Set<string>();
  const add = (family: unknown) => { const id = importedIdOf(family); if (id) ids.add(id); };
  Object.values(fonts).forEach(add);
  Object.values(layout).forEach((entry) => add(entry.tx && entry.tx.f));
  return [...ids];
}

function pickTheme(theme: unknown): Pick<Theme, DraftThemeKey> {
  const full = sanitizeTheme(theme);
  const out = {} as Record<DraftThemeKey, string | number>;
  DRAFT_THEME_KEYS.forEach((key) => { out[key] = full[key]; });
  return out as Pick<Theme, DraftThemeKey>;
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function readDraftTheme(raw: unknown): ReadTheme {
  const source = asRecord(raw);
  if (source.format !== THEME_FORMAT) return { error: 'This is not a Nuzka draft theme file.' };
  const version = Number(source.version);
  if (!Number.isInteger(version) || version < 1) return { error: 'This theme file is damaged.' };
  if (version > THEME_VERSION) return { error: 'This theme was made by a newer Nuzka. Update Nuzka first.' };

  const fonts: Partial<FontChoices> = {};
  const rawFonts = asRecord(source.fonts);
  FONT_ROLES.forEach((role) => {
    const family = sanitizeFontFamily(rawFonts[role]);
    if (family) fonts[role] = family;
  });

  const images: Partial<Record<ThemeImageSlot, BackupImage>> = {};
  const rawImages = asRecord(source.images);
  for (const slot of THEME_IMAGE_SLOTS) {
    if (rawImages[slot] === undefined || rawImages[slot] === null) continue;
    const image = readImage(rawImages[slot], SKIN_MAX_BYTES);
    // One bad picture fails the whole file: a half-applied theme looks broken on air.
    if (!image) return { error: `The ${slot} picture in this theme is damaged or not a supported image.` };
    images[slot] = image;
  }

  const layout = sanitizeSceneLayout(source.layout);
  const layoutImages: Record<string, BackupImage> = {};
  const rawLayoutImages = asRecord(source.layoutImages);
  for (const key of Object.keys(layout)) {
    const entry = layout[key]!;
    if (!entry.im) continue;
    const raw = isLayoutImageKey(key) ? rawLayoutImages[key] : undefined;
    // a part whose picture did not come with the file is dropped rather than left pointing at nothing
    if (raw === undefined || raw === null) { delete layout[key]; continue; }
    const image = readImage(raw, SKIN_MAX_BYTES);
    if (!image) return { error: `The picture of ${key} in this theme is damaged or not a supported image.` };
    layoutImages[key] = image;
    entry.im = { ...entry.im, e: image.ext };
  }

  const fontFiles: ThemeFont[] = [];
  let fontTotal = 0;
  const rawFontFiles = Array.isArray(source.fontFiles) ? source.fontFiles : [];
  for (const item of rawFontFiles.slice(0, 20)) {
    const f = asRecord(item);
    if (!isFontId(f.id) || typeof f.bytes !== 'string') return { error: 'A font in this theme is damaged.' };
    if (f.bytes.length > Math.ceil(FONT_MAX_BYTES * 4 / 3) + 4) return { error: 'A font in this theme is too large.' };
    const body = Buffer.from(f.bytes, 'base64');
    const ext = fontExtOf(body);
    if (!ext || body.length > FONT_MAX_BYTES) return { error: 'A font in this theme is damaged.' };
    fontTotal += body.length;
    if (fontTotal > MAX_FONT_BYTES_IN_FILE) return { error: 'The fonts in this theme are too large.' };
    fontFiles.push({ id: f.id, name: typeof f.name === 'string' ? f.name : f.id, thai: typeof f.thai === 'boolean' ? f.thai : null, ext, body });
  }

  const skin = asRecord(source.skin);
  const file: DraftThemeFile = {
    format: THEME_FORMAT,
    version,
    name: sanitizeText(source.name, THEME_NAME_MAX),
    app: typeof source.app === 'string' ? source.app.slice(0, 32) : '',
    exportedAt: typeof source.exportedAt === 'string' ? source.exportedAt.slice(0, 40) : '',
    theme: pickTheme(source.theme),
    fonts,
    layout,
    skin: { enabled: skin.enabled === true, showPanels: skin.showPanels !== false },
    texture: source.texture && typeof source.texture === 'object' ? sanitizeTextureSettings(source.texture) : null,
    draftShowTag: source.draftShowTag === true,
    draftFx: sanitizeDraftFx(source.draftFx),
    images,
    layoutImages,
    fontFiles: fontFiles.map((f) => ({ id: f.id, name: f.name, thai: f.thai, bytes: '' })),
    look: sanitizeLookPart(source.look)
  };
  return { file, fonts: fontFiles };
}

// readDraftTheme แยกไบต์ฟอนต์ออกมา ประกอบกลับเข้าไปก่อนเก็บลงคลัง ไฟล์ในคลังจึงเอาไปเปิดเครื่องอื่นได้ตรงๆ
// ใช้ทั้งตอนนำเข้าธีมและตอนกู้คลังธีมจากไฟล์สำรอง
export function storable(file: DraftThemeFile, fonts: ThemeFont[]): DraftThemeFile {
  return { ...file, fontFiles: fonts.map((f) => ({ id: f.id, name: f.name, thai: f.thai, bytes: f.body.toString('base64') })) };
}

export function buildDraftTheme(
  state: { theme: Theme; fonts: Fonts; layout: Record<string, SceneLayout>; skin: { enabled: boolean; showPanels: boolean };
    textures: Partial<Record<string, TextureSettings>>; draftShowTag: boolean; draftFx: DraftFx; broadcast: Broadcast },
  images: Partial<Record<ThemeImageSlot, BackupImage>>,
  layoutImages: Record<string, BackupImage>,
  fontFiles: BackupFont[],
  app: string,
  name = '',
  now = new Date()
): DraftThemeFile {
  return {
    format: THEME_FORMAT,
    version: THEME_VERSION,
    name,
    app,
    exportedAt: now.toISOString(),
    theme: pickTheme(state.theme),
    fonts: effectiveDraftFonts(state.fonts),
    layout: state.layout.draft || {},
    skin: { enabled: state.skin.enabled, showPanels: state.skin.showPanels },
    texture: state.textures.draft || null,
    draftShowTag: state.draftShowTag,
    draftFx: state.draftFx,
    images,
    layoutImages,
    fontFiles,
    look: lookOf(state)
  };
}
