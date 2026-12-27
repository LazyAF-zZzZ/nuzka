// รายชื่อฮีโร่ และตัวตรวจว่าชื่อที่ส่งมามีอยู่จริงไหม
//
// ชื่อฮีโร่ = ชื่อไฟล์ภาพใน public/images/heroes (เช่น 'airi')
// โฟลเดอร์ภาพคือแหล่งความจริง ถ้ามีภาพอยู่ให้ใช้ตามภาพ
// heroes.json เป็นแค่ตัวสำรองตอนยังไม่มีโฟลเดอร์ภาพ
//
// ข้อควรระวังสำหรับของที่จะทำต่อ (สถิติ pick/ban):
// ชื่อฮีโร่ผูกกับชื่อไฟล์ ถ้าเปลี่ยนชื่อไฟล์ sanitizeHero จะมองว่าไม่รู้จัก
// บันทึกเกมย้อนหลังที่อ้างชื่อเดิมจึงห้ามเอามากรองผ่าน sanitizeHero ซ้ำ
// ให้เก็บเป็นข้อความดิบไว้ ไม่งั้นสถิติของเก่าจะหายไปเงียบๆ

import fs from 'fs';
import path from 'path';
import { HERO_IMAGE_DIR, APP_DATA_DIR, USER_MEDIA_DIR } from '../config';
import { loadJson } from '../lib/json';
import { SKIN_MAGIC } from './media';

// Heroes the operator added (B3), so a new Garena hero needs no Nuzka release. They live in
// the media folder, which updates never replace; index.ts serves them under the same
// /images/heroes and /images/heroes-icons URLs as the built-in ones, so nothing that draws a
// hero needs to know where it came from. Both pictures are .png: every hero URL says .png.
export const USER_HERO_DIR = path.join(USER_MEDIA_DIR, 'user-heroes');
export const USER_HERO_ICON_DIR = path.join(USER_MEDIA_DIR, 'user-heroes-icons');

export interface HeroesData {
  heroes: string[];
}

const IMAGE_EXT = /\.(png|jpg|jpeg|webp)$/i;

export function listImageFiles(dir: string): string[] {
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => entry.name)
      .filter((name) => IMAGE_EXT.test(name))
      .sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}

export function normalizeHeroesData(data: unknown): HeroesData {
  const imageHeroes = listImageFiles(HERO_IMAGE_DIR)
    .map((name) => name.replace(IMAGE_EXT, ''));
  const fromFile = (data as { heroes?: unknown })?.heroes;
  const source: unknown[] = imageHeroes.length > 0
    ? imageHeroes
    : (Array.isArray(fromFile) ? fromFile : []);
  const heroes = source
    .filter((hero): hero is string => typeof hero === 'string' && hero.trim() !== '')
    .map((hero) => hero.trim())
    .concat(userHeroNames());
  return {
    heroes: Array.from(new Set(heroes)).sort((a, b) => a.localeCompare(b))
  };
}

// A user hero counts only when both of its pictures are there.
export function userHeroNames(): string[] {
  const icons = new Set(listImageFiles(USER_HERO_ICON_DIR));
  return listImageFiles(USER_HERO_DIR)
    .filter((file) => file.endsWith('.png') && icons.has(file))
    .map((file) => file.slice(0, -4));
}

// Mutated in place by refreshHeroes(), never replaced: api-state and sanitizeHero hold these.
export const heroesData: HeroesData = { heroes: [] };
const heroes = new Set<string>();
export const heroSet: ReadonlySet<string> = heroes;

// The hero set is built at start and again after a hero is added or removed. Until it is,
// sanitizeState drops picks of a hero it does not know.
export function refreshHeroes(): void {
  const next = normalizeHeroesData(loadJson(path.join(APP_DATA_DIR, 'heroes.json'), { heroes: [] }));
  heroesData.heroes = next.heroes;
  heroes.clear();
  next.heroes.forEach((hero) => heroes.add(hero));
}
refreshHeroes();

export function sanitizeHero(value: unknown): string | null {
  if (value === null || value === '') return null;
  if (typeof value !== 'string') return null;
  return heroSet.has(value) ? value : null;
}

// A hero name becomes a file name, a URL and raw text in game_slots for ever, so it is
// strict: lowercase a-z, digits and single spaces, like the built-in names ("bolt baron").
export function cleanHeroName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.trim().toLowerCase().replace(/\s+/g, ' ');
  return /^[a-z0-9]([a-z0-9 ]{0,22}[a-z0-9])?$/.test(name) ? name : null;
}

export const HERO_PICTURE_MAX_BYTES = 2 * 1024 * 1024;
export const HERO_ICON_MAX_BYTES = 512 * 1024;

export type AddHeroResult = { name: string; error?: undefined } | { error: string; name?: undefined };

// full: the tall picture the overlay shows (built-ins are 240x390); icon: the square face
// (100x100). The app makes both from the operator's one picture and sends them as PNG.
// Adding a user hero's name again replaces its pictures.
export function addUserHero(rawName: unknown, full: Buffer, icon: Buffer): AddHeroResult {
  const name = cleanHeroName(rawName);
  if (!name) return { error: 'Use letters a-z, numbers and spaces for the hero name (up to 24)' };
  // Checked against the built-in pictures, not the merged set, without case: a later official
  // hero of the same name must not split the stats into two heroes.
  const builtIn = listImageFiles(HERO_IMAGE_DIR).map((f) => f.replace(IMAGE_EXT, '').toLowerCase());
  if (builtIn.includes(name)) return { error: 'Nuzka already has that hero' };
  if (full.length === 0 || full.length > HERO_PICTURE_MAX_BYTES || !SKIN_MAGIC.png(full)) return { error: 'The hero picture must be a PNG under 2 MB' };
  if (icon.length === 0 || icon.length > HERO_ICON_MAX_BYTES || !SKIN_MAGIC.png(icon)) return { error: 'The hero icon must be a PNG under 512 KB' };

  fs.mkdirSync(USER_HERO_DIR, { recursive: true });
  fs.mkdirSync(USER_HERO_ICON_DIR, { recursive: true });
  // Icon first: the hero counts once its full picture is there too (userHeroNames).
  fs.writeFileSync(path.join(USER_HERO_ICON_DIR, `${name}.png`), icon);
  fs.writeFileSync(path.join(USER_HERO_DIR, `${name}.png`), full);
  refreshHeroes();
  return { name };
}

// Games that used the hero keep its name (game_slots is raw text); only the pictures go.
export function removeUserHero(rawName: unknown): boolean {
  const name = cleanHeroName(rawName);
  if (!name || !userHeroNames().includes(name)) return false;
  fs.rmSync(path.join(USER_HERO_DIR, `${name}.png`), { force: true });
  fs.rmSync(path.join(USER_HERO_ICON_DIR, `${name}.png`), { force: true });
  refreshHeroes();
  return true;
}
