// ภาพที่ผู้ใช้อัปโหลด: ตารางช่อง, ที่อยู่ไฟล์, และการตรวจชนิดไฟล์
//
// กฎเหล็กของไฟล์นี้: ชื่อไฟล์ต้องมาจากตารางที่กำหนดไว้ในโค้ดเท่านั้น
// ห้ามเอาข้อความจากผู้ใช้มาต่อเป็น path ไม่ว่ากรณีใด
//
// ตอนทำโลโก้ทีมสำหรับทัวร์นาเมนต์ (128 ทีม) จะใช้ตารางตายตัวไม่ได้แล้ว
// ให้ตั้งชื่อไฟล์จาก id ที่ "ฝั่งเซิร์ฟเวอร์เป็นคนสร้าง" แล้วตรวจด้วย
// isSafeMediaId ก่อนใช้เสมอ ห้ามใช้ชื่อทีมที่ผู้ใช้พิมพ์มาเป็นชื่อไฟล์
//
// SkinSlot / LogoSlot เป็นชนิดที่คำนวณจากตารางข้างล่าง ไม่ได้พิมพ์ซ้ำ
// เพิ่มช่องใหม่ในตารางแล้วชนิดขยายตามเอง ลืมแก้ที่อื่นไม่ได้

import fs from 'fs';
import path from 'path';
import { PORT, USER_MEDIA_DIR, USER_SOUND_DIR, SHIPPED_SOUND_DIR, OLD_SOUND_DIR } from '../config';
import type { SfxKey, SfxMode } from './settings';

// ชื่อไฟล์เสียงที่ overlay มองหา ตายตัวสามชื่อ ตรงกับตารางใน public/js/overlay-sfx.js
// ผู้ใช้เอาไฟล์มาวางเอง ไม่มีหน้าอัปโหลด จึงต้องมีที่เดียวที่บอกว่าชื่ออะไรบ้าง
export const SOUND_FILES = ['pick', 'ban', 'timer-warning'] as const;

// สร้างโฟลเดอร์ให้ตั้งแต่เปิดแอพ ไม่ใช่รอให้ผู้ใช้สร้างเอง
//
// โฟลเดอร์นี้อยู่คนละที่กันระหว่างรันจาก source กับรันจากตัวติดตั้ง
// ถ้าไม่สร้างให้ ผู้ใช้ต้องเดาเองว่าต้องไปสร้างที่ไหน ซึ่งเดาผิดแน่นอน
// ใบ README ข้างในบอกชื่อไฟล์ที่ต้องใช้ เขียนทับทุกครั้งที่เปิดแอพไม่ได้
// เพราะผู้ใช้อาจแก้ไว้ จึงเขียนเฉพาะตอนที่ยังไม่มี
// เขียนลงโฟลเดอร์ของผู้ใช้เท่านั้น ไม่เคยเขียนลง SHIPPED_SOUND_DIR
export function ensureSoundDir(): string {
  try {
    fs.mkdirSync(USER_SOUND_DIR, { recursive: true });

    const readme = path.join(USER_SOUND_DIR, 'README.txt');
    if (!fs.existsSync(readme)) {
      fs.writeFileSync(readme, SOUND_README, 'utf8');
    }
  } catch (error) {
    // สร้างไม่ได้ก็ไม่เป็นไร เสียงของ Nuzka ยังเล่นได้ ส่วนที่เหลือของแอพต้องเปิดได้ตามปกติ
  }
  return USER_SOUND_DIR;
}

const SOUND_README = [
  'Overlay sound effects',
  '=====================',
  '',
  'Easiest: in Nuzka open Overlay -> Sound and drop a file on a slot. Files',
  'you put here by hand work too (press Reload there); updates never touch',
  'this folder.',
  '',
  'Use exactly these names:',
  '',
  '    pick.mp3            when a hero is picked',
  '    ban.mp3             when a hero is banned',
  '    timer-warning.mp3   every second through the last 10 (10, 9, ... 1)',
  '',
  '.wav works too (pick.wav, ban.wav, timer-warning.wav).',
  'You do not need all three: any sound you do not put here plays Nuzka\'s own.',
  'To silence one, set it to Off in Overlay -> Sound.',
  'Delete your file to go back to Nuzka\'s sound.',
  '',
  'The app puts ?sfx=1 on the ONE graphic you pick in Overlay -> Sound. Added',
  'by hand it looks like this:',
  '',
  `    http://127.0.0.1:${PORT}/overlay?sfx=1`,
  '',
  'In OBS: source Properties -> tick "Control audio via OBS" so viewers hear it,',
  'and leave "Shutdown source when not visible" unticked. The overlay has to stay',
  'running for sound to play, and OBS only mixes audio from sources in the scene',
  'you are broadcasting - so the overlay must be in that scene, not just in another.',
  '',
  'Testing in a normal browser instead of OBS? Chrome will not let any page make',
  'sound until you click on it once, so the overlay shows a "Click to enable',
  'sound" button. Click anywhere on the page and it works from then on.',
  'That button never appears inside OBS, which does not have that restriction.',
  '',
  'If you get no sound, open the sound check page - it tells you which of the',
  'three possible causes it is, and whether each sound is yours or Nuzka\'s:',
  '',
  `    http://127.0.0.1:${PORT}/sfx-test`,
  '',
  'Open that same page as a browser source INSIDE OBS to test what OBS itself',
  'can do. It prints the verdict on screen, because OBS has no console.',
  ''
].join('\r\n');

// นามสกุลที่ overlay เล่นได้ เรียงตามลำดับที่จะเลือกใช้ถ้ามีทั้งคู่
// ตรงกับ EXTS ใน public/js/overlay-sfx.js
const SOUND_EXTS = ['mp3', 'wav'] as const;

// ชื่อใน state.sfx / หน้า Control -> ชื่อไฟล์
const SOUND_KEYS = [['pick', 'pick'], ['ban', 'ban'], ['timer', 'timer-warning']] as const;

export interface FoundSound {
  file: string;
  url: string;
  bytes: number;
  // 'user' = ไฟล์ของผู้ใช้, 'nuzka' = เสียงที่ติดมากับแอพ
  source: 'user' | 'nuzka';
}

interface ResolvedSound {
  dir: string;
  file: string;
  stat: fs.Stats;
  source: FoundSound['source'];
}

export type SoundModes = Partial<Record<SfxKey, SfxMode>>;

function soundKeyOf(name: string): SfxKey | null {
  const hit = SOUND_KEYS.find(([, file]) => file === name);
  return hit ? hit[0] : null;
}

// ไฟล์ของผู้ใช้ชื่อนี้ (นามสกุลไหนก็ได้) หรือ null
function userSoundFile(name: string): string | null {
  for (const ext of SOUND_EXTS) {
    try {
      if (fs.statSync(path.join(USER_SOUND_DIR, `${name}.${ext}`)).isFile()) return `${name}.${ext}`;
    } catch (error) {
      // ไม่มีนามสกุลนี้
    }
  }
  return null;
}

// โหมดที่ใช้จริงของช่องนี้ ช่องที่ไม่เคยเลือกโหมด: มีไฟล์ของผู้ใช้ = 'file' ไม่มี = 'nuzka'
// (กฎเดียวกับ 3.4.1 ไฟล์ที่ย้ายมาจาก Nuzka 3 จึงดังต่อโดยไม่ต้องตั้งอะไร)
export function effectiveMode(key: SfxKey, modes: SoundModes = {}): SfxMode {
  const name = SOUND_KEYS.find(([k]) => k === key)![1];
  return modes[key] ?? (userSoundFile(name) ? 'file' : 'nuzka');
}

// เลือกทีละชื่อตามโหมด: 'file' = ไฟล์ของผู้ใช้เท่านั้น, 'nuzka' = ของ Nuzka เท่านั้น, 'off' = ไม่มี
// pick.wav ของผู้ใช้จึงชนะ pick.mp3 ของแอพ ต่อให้ overlay ถามหา .mp3 ก่อนก็ตาม
function resolveSound(name: string, modes: SoundModes = {}): ResolvedSound | null {
  const key = soundKeyOf(name);
  const mode = key ? effectiveMode(key, modes) : 'file';
  if (mode === 'off') return null;
  const dirs = mode === 'file' ? [[USER_SOUND_DIR, 'user']] as const : [[SHIPPED_SOUND_DIR, 'nuzka']] as const;
  for (const [dir, source] of dirs) {
    for (const ext of SOUND_EXTS) {
      const file = `${name}.${ext}`;
      try {
        const stat = fs.statSync(path.join(dir, file));
        if (stat.isFile()) return { dir, file, stat, source };
      } catch (error) {
        // ไม่มีไฟล์นามสกุลนี้ ลองอันถัดไป
      }
    }
  }
  return null;
}

// ไฟล์เสียงที่จะเล่นตอนนี้ อ่านจากดิสก์ทุกครั้ง ไม่แคช
// ผู้ใช้เอาไฟล์มาวางระหว่างที่แอพเปิดอยู่ได้ตลอด ไม่ต้องปิดเปิดใหม่
// ?v= เปลี่ยนเมื่อไฟล์เปลี่ยน OBS กับ WebView จำไฟล์เก่าไว้แน่นมาก
export function findSounds(modes: SoundModes = {}): Record<string, FoundSound> {
  const found: Record<string, FoundSound> = {};
  SOUND_KEYS.forEach(([key, name]) => {
    const hit = resolveSound(name, modes);
    if (!hit) return;
    found[key] = {
      file: hit.file,
      url: `/sounds/${hit.file}?v=${Math.round(hit.stat.mtimeMs)}-${hit.stat.size}`,
      bytes: hit.stat.size,
      source: hit.source
    };
  });
  return found;
}

// path ของไฟล์ที่ /sounds/:file ควรส่ง หรือ null = 404
//
// รับเฉพาะชื่อในตาราง SOUND_FILES × SOUND_EXTS เทียบทั้งชื่อ ไม่เคยสร้าง path จากข้อความที่ส่งมา
// นามสกุลที่แพ้ได้ 404: overlay จะลองนามสกุลถัดไปเอง และได้ไฟล์เดียวกับที่ findSounds เลือก
export function soundFilePath(requested: string, modes: SoundModes = {}): string | null {
  for (const name of SOUND_FILES) {
    for (const ext of SOUND_EXTS) {
      if (requested !== `${name}.${ext}`) continue;
      const hit = resolveSound(name, modes);
      return hit && hit.file === requested ? path.join(hit.dir, hit.file) : null;
    }
  }
  return null;
}

// สถานะของแต่ละช่องสำหรับการ์ด Sound: โหมดที่ใช้จริง ไฟล์ของผู้ใช้ที่มีอยู่ และมีเสียงของ Nuzka ไหม
export interface SoundSlot {
  mode: SfxMode;
  userFile: string | null;
  nuzka: boolean;
}

export function soundSlots(modes: SoundModes = {}): Record<SfxKey, SoundSlot> {
  const slots = {} as Record<SfxKey, SoundSlot>;
  SOUND_KEYS.forEach(([key, name]) => {
    slots[key] = {
      mode: effectiveMode(key, modes),
      userFile: userSoundFile(name),
      nuzka: SOUND_EXTS.some((ext) => fs.existsSync(path.join(SHIPPED_SOUND_DIR, `${name}.${ext}`)))
    };
  });
  return slots;
}

// ทุกหน้า OBS decode ไฟล์ทั้งไฟล์เข้าหน่วยความจำ ไฟล์ใหญ่จึงกินแรมทุกหน้า 4 MB พอสำหรับเสียงสั้นๆ
export const SOUND_MAX_BYTES = 4 * 1024 * 1024;

// ชนิดไฟล์ดูจาก magic bytes เท่านั้น ไม่เชื่อชื่อไฟล์หรือ content-type
// MP3: แท็ก ID3 หรือ frame sync (11 บิตแรกเป็น 1) / WAV: RIFF....WAVE
export function soundExtOf(body: Buffer): 'mp3' | 'wav' | null {
  if (body.length >= 12 && body.toString('latin1', 0, 4) === 'RIFF' && body.toString('latin1', 8, 12) === 'WAVE') return 'wav';
  if (body.length >= 3 && body.toString('latin1', 0, 3) === 'ID3') return 'mp3';
  if (body.length >= 2 && body[0] === 0xff && (body[1]! & 0xe0) === 0xe0) return 'mp3';
  return null;
}

export function soundFileName(key: SfxKey): string {
  return SOUND_KEYS.find(([k]) => k === key)![1];
}

// แอนตี้ไวรัสชอบล็อกไฟล์ที่เพิ่งเขียนอยู่ครู่หนึ่ง rename/unlink จึงได้ EPERM/EBUSY ลองใหม่สักพัก
async function withRetry(run: () => void): Promise<void> {
  for (let attempt = 0; ; attempt++) {
    try {
      run();
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'ENOENT') return;
      if (attempt >= 9 || (code !== 'EPERM' && code !== 'EBUSY' && code !== 'EACCES')) throw error;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
}

// เขียนลงไฟล์ชั่วคราวในโฟลเดอร์เดียวกันแล้ว rename เข้าที่ OBS ที่อ่านอยู่จึงไม่เคยเห็นไฟล์ครึ่งไฟล์
// แล้วลบนามสกุลอีกแบบ ไม่งั้น pick.wav ใหม่จะแพ้ pick.mp3 เก่า (overlay ถามหา .mp3 ก่อน)
export async function saveUserSound(key: SfxKey, ext: 'mp3' | 'wav', body: Buffer): Promise<string> {
  const name = soundFileName(key);
  ensureSoundDir();
  const target = path.join(USER_SOUND_DIR, `${name}.${ext}`);
  const temp = path.join(USER_SOUND_DIR, `.${name}.${process.pid}.${Date.now()}.tmp`);
  fs.writeFileSync(temp, body);
  try {
    await withRetry(() => fs.renameSync(temp, target));
  } catch (error) {
    try { fs.unlinkSync(temp); } catch { /* ค้างไว้ก็ไม่มีใครอ่าน */ }
    throw error;
  }
  for (const other of SOUND_EXTS) {
    if (other !== ext) await withRetry(() => fs.unlinkSync(path.join(USER_SOUND_DIR, `${name}.${other}`)));
  }
  return `${name}.${ext}`;
}

// ลบไฟล์ของผู้ใช้ทุกนามสกุลของช่องนี้ ไม่เคยแตะเสียงของ Nuzka
export async function removeUserSound(key: SfxKey): Promise<void> {
  const name = soundFileName(key);
  for (const ext of SOUND_EXTS) await withRetry(() => fs.unlinkSync(path.join(USER_SOUND_DIR, `${name}.${ext}`)));
}

let rescuedSounds: string[] = [];

// ไฟล์ที่ rescueOldSounds คัดลอกมาตอนเปิดแอพครั้งนี้ หน้า /sfx-test โชว์ให้เห็น
export function lastRescuedSounds(): string[] {
  return rescuedSounds;
}

// คัดลอกไฟล์จากที่เก่า (public/images/sounds) ไปโฟลเดอร์ผู้ใช้ ทุกครั้งที่เปิดแอพ
//
// ทำทุกครั้ง ไม่ใช่ย้ายครั้งเดียว: คนที่เอาไฟล์กลับไปวางที่เดิมตามความเคยชิน หรือรันจาก source
// ก็ยังได้เสียงของตัวเอง เสียงของแอพย้ายไป sounds-builtin แล้ว ทุกอย่างที่เหลือที่นี่จึงเป็นของผู้ใช้
// คัดลอกเฉพาะชื่อที่โฟลเดอร์ผู้ใช้ยังไม่มี ไม่เขียนทับ ไม่ย้าย ไม่ลบ อะไรผิดพลาดก็ข้ามไฟล์นั้นไป
export function rescueOldSounds(from: string = OLD_SOUND_DIR, to: string = USER_SOUND_DIR): string[] {
  const copied: string[] = [];
  if (path.resolve(from).toLowerCase() !== path.resolve(to).toLowerCase()) {
    let names: string[] = [];
    try {
      names = fs.readdirSync(from);
    } catch (error) {
      // ไม่มีที่เก่า = ไม่มีอะไรต้องกู้
    }
    for (const name of names) {
      if (name.toLowerCase() === 'readme.txt') continue;
      try {
        if (!fs.statSync(path.join(from, name)).isFile()) continue;
        fs.mkdirSync(to, { recursive: true });
        fs.copyFileSync(path.join(from, name), path.join(to, name), fs.constants.COPYFILE_EXCL);
        copied.push(name);
      } catch (error) {
        // มีไฟล์ชื่อนี้อยู่แล้ว (EEXIST) หรืออ่านไม่ได้ ข้ามไป
      }
    }
  }
  rescuedSounds = copied;
  return copied;
}

// ภาพพื้นหลังที่ผู้ใช้ออกแบบเอง แยกเป็นส่วนบน/ส่วนล่าง และแยกตามขนาดจอ
// overlay: บน = แถบ ban/score/timer, ล่าง = การ์ด pick
// result:  บน = ฝั่งน้ำเงิน, ล่าง = ฝั่งแดง
//
// แยก 1080p กับ 1440p คนละไฟล์ เพราะขนาดที่วาดจริงไม่เท่ากัน
// ถ้าใช้ไฟล์เดียวกัน ภาพ 1080p จะถูกขยายขึ้นไปใช้กับ 1440p แล้วเบลอ
export const SKIN_SLOTS = {
  overlayTop1080: 'overlay-top-1080',
  overlayTop1440: 'overlay-top-1440',
  overlayBottom1080: 'overlay-bottom-1080',
  overlayBottom1440: 'overlay-bottom-1440',
  // a transparent plate drawn OVER the draft cards (2026-11-26): frames that stay visible on top of hero art
  overlayFront1080: 'overlay-front-1080',
  overlayFront1440: 'overlay-front-1440',
  resultTop1080: 'result-top-1080',
  resultTop1440: 'result-top-1440',
  resultBottom1080: 'result-bottom-1080',
  resultBottom1440: 'result-bottom-1440',
  // พื้นผิว (texture) ทับพื้นเดิมของแต่ละหน้า ผู้ใช้ขอ 2026-09-30 หน้าละหนึ่งภาพ ใช้ทั้ง 1080 และ 1440
  // อยู่ในตารางเดียวกับ skin จึงได้การอัปโหลด การเสิร์ฟ /images/skins และการสำรองข้อมูลไปด้วยเลย
  // ต่างจาก skin ตรงที่ไม่ได้แทนพื้นเดิม แต่ปูทับบางๆ ค่าความจาง/ขนาด/โหมดผสมอยู่ใน state.textures
  textureDraft: 'texture-draft',
  textureResult: 'texture-result',
  textureTeams: 'texture-teams',
  textureStandings: 'texture-standings',
  textureAnalytics: 'texture-analytics',
  textureMatchup: 'texture-matchup',
  textureTeamDrafts: 'texture-team-drafts',
  textureTeamCard: 'texture-team-card',
  texturePrev: 'texture-prev'
} as const;

// ช่องพื้นผิว อัปโหลดแล้วต้องไม่ไปเปิด skin.enabled (สวิตช์นั้นคือ "ใช้ภาพพื้นหลังแทนพื้นเดิม")
export function isTextureSlot(slot: string): boolean {
  return slot.startsWith('texture');
}

// โลโก้ทีม แยกจาก skin เพราะผูกกับทีม ไม่ได้ผูกกับขนาดจอ
// ชื่อไฟล์มาจากตารางนี้เท่านั้น ไม่เอาค่าจากผู้ใช้มาต่อ path
export const LOGO_SLOTS = { teamBlue: 'blue-team', teamRed: 'red-team' } as const;

export type SkinSlot = keyof typeof SKIN_SLOTS;
export type LogoSlot = keyof typeof LOGO_SLOTS;
export type ImageExt = 'png' | 'jpg' | 'webp' | 'gif';

export interface Logo {
  v: number;
  ext: ImageExt | '';
  // ชื่อไฟล์ (ไม่รวมนามสกุล) ที่เก็บภาพนี้ไว้
  //
  // เดิมไม่มีฟิลด์นี้ ผู้เล่นหน้า overlay จึงเดาชื่อไฟล์จาก "ฝั่ง" แทน
  // (ฝั่งน้ำเงิน = blue-team เสมอ) ซึ่งพังสองแบบ:
  //   1. สลับฝั่ง แล้วข้อมูลใน state สลับ แต่ไฟล์ไม่สลับ ภาพจึงไม่เปลี่ยน
  //   2. เอาแมตช์ของทัวร์นาเมนต์ขึ้นจอ state ได้ v/ext ของทีมในทะเบียนมา
  //      แต่ overlay ยังไปเปิด blue-team.<ext> ซึ่งเป็นภาพของใครก็ไม่รู้ที่ค้างอยู่
  //
  // มีค่าได้สองแบบ: ชื่อช่องของแมตช์ ('blue-team' / 'red-team')
  // หรือ id ของทีมในทะเบียน ทั้งสองแบบเป็นชื่อไฟล์ที่เซิร์ฟเวอร์ออกให้เอง
  // ไม่ใช่ข้อความที่ผู้ใช้พิมพ์ และถูกตรวจด้วย isLogoSource ก่อนใช้เสมอ
  src?: string;
}

export interface Skin {
  enabled: boolean;
  showPanels: boolean;
  slots: Record<SkinSlot, number>;
}

export const SKIN_DIR = path.join(USER_MEDIA_DIR, 'skins');
export const LOGO_DIR = path.join(USER_MEDIA_DIR, 'team-logos');

// image parts of the layout editor (2026-12-07): <scene>-<key>.<ext>, both checked as layout slugs by the caller
export const LAYOUT_IMAGE_DIR = path.join(USER_MEDIA_DIR, 'layout-images');

export function layoutImagePath(scene: string, key: string, ext: ImageExt): string {
  const name = `${scene}-${key}`;
  if (!isSafeMediaId(name)) throw new Error(`Unsafe layout image name: ${name}`);
  return path.join(LAYOUT_IMAGE_DIR, `${name}.${ext}`);
}

export function removeLayoutImageFiles(scene: string, key: string): void {
  IMAGE_EXTS.forEach((ext) => {
    try { fs.unlinkSync(layoutImagePath(scene, key, ext)); } catch { /* ไม่มีไฟล์ก็ข้ามไป */ }
  });
}

export const SKIN_MAX_BYTES = 8 * 1024 * 1024;
export const LOGO_MAX_BYTES = 4 * 1024 * 1024;
export const SKIN_TYPES: Record<string, ImageExt> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  // animated backgrounds (2026-11-26, user's request); WebP could already animate
  'image/gif': 'gif'
};

export const IMAGE_EXTS: ImageExt[] = ['png', 'jpg', 'webp', 'gif'];

// ตรวจสามชั้น: ชื่อ slot ต้องอยู่ในตารางที่กำหนด, content-type ต้องเป็นภาพ
// ที่รองรับ และ magic bytes ต้องตรงกับชนิดที่บอกมาจริงๆ
export const SKIN_MAGIC: Record<ImageExt, (b: Buffer) => boolean> = {
  png: (b) => b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47,
  jpg: (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  webp: (b) => b.length > 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP',
  gif: (b) => b.length > 6 && (b.toString('ascii', 0, 6) === 'GIF87a' || b.toString('ascii', 0, 6) === 'GIF89a')
};

// ชื่ออุปกรณ์ที่ Windows จองไว้ ห้ามเป็นชื่อไฟล์
//
// แอพนี้ลงบน Windows และ Windows ตีความชื่อพวกนี้เป็นอุปกรณ์ ไม่ใช่ไฟล์
// รวมถึงตอนมีนามสกุลต่อท้ายด้วย: "aux.png" ก็ยังหมายถึงอุปกรณ์ AUX
// การเขียนลงไปจะล้มเหลวหรือค้าง ไม่ใช่ได้ไฟล์ภาพ
//
// วันนี้ยังไปไม่ถึงจุดนั้น: id ถูกสร้างจากเซิร์ฟเวอร์ (newId) และเส้นทางอัปโหลด
// โลโก้เช็คก่อนว่ามีทีมนั้นอยู่จริง ใครก็ตั้ง id เป็น "aux" ไม่ได้
// กันไว้ด้วยเหตุผลเดียวกับที่ newId เรียก isSafeMediaId ซ้ำอีกที:
// ถ้าวันหลังมีคนเปิดให้ตั้ง id เองแล้วลืมนึกถึงเรื่องนี้ ด่านนี้จะยังอยู่
const WINDOWS_DEVICE_NAMES = new Set([
  'con', 'prn', 'aux', 'nul',
  'com1', 'com2', 'com3', 'com4', 'com5', 'com6', 'com7', 'com8', 'com9',
  'lpt1', 'lpt2', 'lpt3', 'lpt4', 'lpt5', 'lpt6', 'lpt7', 'lpt8', 'lpt9'
]);

// id ที่เอาไปเป็นชื่อไฟล์ได้ ไว้ใช้ตอนโลโก้ต่อทีมในโหมดทัวร์นาเมนต์
// ยอมเฉพาะ a-z 0-9 และ - เท่านั้น ไม่มีจุด ไม่มี slash จึงออกนอกโฟลเดอร์ไม่ได้
export function isSafeMediaId(value: unknown): value is string {
  return typeof value === 'string'
    && /^[a-z0-9][a-z0-9-]{0,63}$/.test(value)
    && !WINDOWS_DEVICE_NAMES.has(value);
}

export function isSkinSlot(value: unknown): value is SkinSlot {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(SKIN_SLOTS, value);
}

export function isLogoSlot(value: unknown): value is LogoSlot {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(LOGO_SLOTS, value);
}

export function skinFilePath(slot: SkinSlot, ext: ImageExt): string {
  return path.join(SKIN_DIR, `${SKIN_SLOTS[slot]}.${ext}`);
}

export function logoFilePath(team: LogoSlot, ext: ImageExt): string {
  return path.join(LOGO_DIR, `${LOGO_SLOTS[team]}.${ext}`);
}

export function removeSkinFiles(slot: SkinSlot): void {
  IMAGE_EXTS.forEach((ext) => {
    try { fs.unlinkSync(skinFilePath(slot, ext)); } catch { /* ไม่มีไฟล์ก็ข้ามไป */ }
  });
}

export function removeLogoFiles(team: LogoSlot): void {
  IMAGE_EXTS.forEach((ext) => {
    try { fs.unlinkSync(logoFilePath(team, ext)); } catch { /* ไม่มีไฟล์ก็ข้ามไป */ }
  });
}

// โลโก้ของทีมในทะเบียน (คนละชุดกับช่องน้ำเงิน/แดงของแมตช์ที่ออกอากาศ)
//
// อยู่โฟลเดอร์เดียวกันได้ เพราะชื่อไฟล์คนละรูปแบบกันโดยสิ้นเชิง:
// ช่องของแมตช์ = 'blue-team' / 'red-team' ส่วนทีมในทะเบียน = 't' + เลขฐานสิบหก
// แต่ก็ยังกันไว้อีกชั้นด้วย isTeamLogoId เผื่อวันหลังมีคนแก้รูปแบบ id
const RESERVED_LOGO_NAMES = new Set<string>(Object.values(LOGO_SLOTS));

export function isTeamLogoId(value: unknown): value is string {
  return isSafeMediaId(value) && !RESERVED_LOGO_NAMES.has(value);
}

// src ที่รับได้: ชื่อช่องของแมตช์ หรือ id ทีมที่ปลอดภัยพอจะเป็นชื่อไฟล์
export function isLogoSource(value: unknown): value is string {
  return typeof value === 'string'
    && (RESERVED_LOGO_NAMES.has(value) || isSafeMediaId(value));
}

export function teamLogoFilePath(teamId: string, ext: ImageExt): string {
  if (!isTeamLogoId(teamId)) throw new Error(`Unsafe team logo id: ${teamId}`);
  return path.join(LOGO_DIR, `${teamId}.${ext}`);
}

export function removeTeamLogoFiles(teamId: string): void {
  if (!isTeamLogoId(teamId)) return;
  IMAGE_EXTS.forEach((ext) => {
    try { fs.unlinkSync(teamLogoFilePath(teamId, ext)); } catch { /* ไม่มีไฟล์ก็ข้ามไป */ }
  });
}

// นามสกุลต้องเป็นค่าที่รู้จักเท่านั้น เพราะถูกเอาไปต่อเป็นชื่อไฟล์
export function sanitizeLogo(value: unknown): Logo {
  const source = (value && typeof value === 'object' ? value : {}) as {
    v?: unknown; ext?: unknown; src?: unknown;
  };
  const v = Number(source.v);
  const ext = IMAGE_EXTS.includes(source.ext as ImageExt) ? (source.ext as ImageExt) : '';

  // ไม่มี src ก็ปล่อยว่างไว้ได้ ฝั่งหน้าเว็บจะถอยไปใช้ชื่อตามฝั่งเหมือนเดิม
  // state.json ของเวอร์ชันก่อนหน้าจึงยังใช้งานได้โดยไม่ต้องแปลงอะไร
  const logo: Logo = { v: 0, ext: '' };
  if (isLogoSource(source.src)) logo.src = source.src;

  // ยังไม่มีภาพ แต่ src ต้องรอด
  //
  // src บอกว่า "ช่องนี้เป็นของทีมไหน" ซึ่งเป็นคนละเรื่องกับ "มีภาพหรือยัง"
  // เดิมคืน { v: 0, ext: '' } ทิ้ง src ไปด้วย ทีมที่ยังไม่มีโลโก้ตอนเอาขึ้นจอ
  // จึงไม่เหลืออะไรบอกว่าฝั่งนั้นคือทีมไหน แล้วการอัปโหลดโลโก้ทีหลัง
  // หาไม่เจอว่าต้องไปรีเฟรชฝั่งไหน (ดู refreshLiveTeamLogo)
  // หน้าเว็บไม่กระทบ ทุกที่เช็ค v กับ ext ก่อนจะแตะ src อยู่แล้ว
  if (!Number.isFinite(v) || v <= 0 || !ext) return logo;

  logo.v = Math.trunc(v);
  logo.ext = ext;
  return logo;
}

export function sanitizeSkin(value: unknown): Skin {
  const source = (value && typeof value === 'object' ? value : {}) as {
    slots?: unknown; enabled?: unknown; showPanels?: unknown;
  };
  const slotsIn = (source.slots && typeof source.slots === 'object' ? source.slots : {}) as Record<string, unknown>;
  const slots = {} as Record<SkinSlot, number>;
  (Object.keys(SKIN_SLOTS) as SkinSlot[]).forEach((key) => {
    const n = Number(slotsIn[key]);
    slots[key] = Number.isFinite(n) && n > 0 ? Math.trunc(n) : 0;
  });
  return {
    enabled: source.enabled === true,
    showPanels: source.showPanels !== false,
    slots
  };
}
