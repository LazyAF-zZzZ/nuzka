// หน้ากราฟิกดราฟต์ (overlay, overlay-1440) รายงานตัวทาง socket ทุกครั้งที่ต่อติดและทุกครั้งที่อะไรเปลี่ยน (S1)
// ไฟล์นี้แปลงรายงานเป็นคำตอบเดียวให้แอพ: เสียงเปิดอยู่ไหม ซ้ำสองไหม และเสียงใช้ได้จริงไหม
//
// นับเฉพาะหน้าใน OBS ที่ OBS กำลังโชว์อยู่ (active) หน้าที่ค้างอยู่ใน scene ที่ไม่ได้ออกอากาศไม่นับ
// สอง source คนละ scene จึงไม่ขึ้น "เล่นซ้ำสองครั้ง" และแท็บเบราว์เซอร์ไม่เคยทำให้ขึ้นเตือน
// (คนคุมงานเปิดแท็บดูเองบ่อย คนดูไม่ได้ยินเสียงจากแท็บนั้น)

import type { SfxKey } from './settings';
import { SFX_KEYS } from './settings';

// ผลการโหลดเสียงแต่ละช่องตามที่หน้านั้นเห็นเอง: ok = decode ได้, error = เล่นไฟล์นี้ไม่ได้,
// none = ไม่มีไฟล์, off = ช่องนี้ปิดไว้
export type Decoded = 'ok' | 'error' | 'none' | 'off';
const DECODED: readonly Decoded[] = ['ok', 'error', 'none', 'off'];
const AUDIO = ['running', 'suspended', 'closed', 'none'] as const;
const PAGES = ['/overlay', '/overlay-1440'] as const;

export interface PageReport {
  page: typeof PAGES[number];
  sfx: boolean;
  inObs: boolean;
  active: boolean;
  audio: typeof AUDIO[number];
  decoded: Partial<Record<SfxKey, Decoded>>;
}

// รายงานมาจากหน้าเว็บที่ใครก็เปิดได้ ไม่มีโทเคน จึงรับเฉพาะค่าในตาราง
export function sanitizeReport(raw: unknown): PageReport {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const given = (r.decoded && typeof r.decoded === 'object' ? r.decoded : {}) as Record<string, unknown>;
  const decoded: Partial<Record<SfxKey, Decoded>> = {};
  SFX_KEYS.forEach((key) => {
    if (DECODED.includes(given[key] as Decoded)) decoded[key] = given[key] as Decoded;
  });
  return {
    page: PAGES.includes(r.page as typeof PAGES[number]) ? r.page as typeof PAGES[number] : '/overlay',
    sfx: r.sfx === true,
    inObs: r.inObs === true,
    // ไม่บอกมา = ถือว่าโชว์อยู่ obs-browser ส่ง obsSourceActiveChanged มาตอนเปลี่ยนเท่านั้น
    active: r.active !== false,
    audio: AUDIO.includes(r.audio as typeof AUDIO[number]) ? r.audio as typeof AUDIO[number] : 'none',
    decoded
  };
}

// คำตัดสินบนการ์ด Sound มาจากรายงานของหน้าเอง ไม่ใช่จากการเดาของแอพ:
// no-page = ไม่มีหน้าที่มีเสียงเปิดอยู่, cant-play = มีไฟล์ที่หน้านั้นเล่นไม่ได้, no-file = ช่องที่เปิดไว้ไม่มีไฟล์,
// waiting-click = แท็บเบราว์เซอร์ที่ยังไม่มีใครคลิก (ใน OBS ไม่มีวันเป็น), working = ใช้ได้
export type Verdict = 'no-page' | 'cant-play' | 'no-file' | 'waiting-click' | 'working';

export interface SoundStatus {
  // none = ไม่มีกราฟิกใน OBS ที่มีเสียง, on = หนึ่งอัน, double = สองอันขึ้นไป (ทุกเสียงจะดังสองครั้ง)
  state: 'none' | 'on' | 'double';
  // หน้าที่มีเสียงและ OBS โชว์อยู่ (ตัวที่นับ)
  obsPages: string[];
  // แท็บเบราว์เซอร์ที่มีเสียง: บอกให้รู้ ไม่เคยขึ้นเตือน
  browserTabs: number;
  // หน้าที่มีเสียงใน OBS แต่อยู่ใน scene ที่ไม่ได้โชว์
  inactive: number;
  // กราฟิกดราฟต์สักอันเปิดอยู่ใน OBS ตอนนี้ (มีเสียงหรือไม่ก็ได้) ใช้กับขั้น "กราฟิกอยู่ใน OBS" ของวงแหวนหน้า Home
  graphicsInObs: boolean;
  verdict: Verdict;
  decoded: Partial<Record<SfxKey, Decoded>>;
}

export function summarize(reports: PageReport[]): SoundStatus {
  const sound = reports.filter((r) => r.sfx);
  const obs = sound.filter((r) => r.inObs && r.active);
  const tabs = sound.filter((r) => !r.inObs);
  // หน้าที่ใช้ตัดสิน: หน้าใน OBS ที่โชว์อยู่ก่อน ไม่มีค่อยดูแท็บเบราว์เซอร์ (เผื่อกำลังลองในเบราว์เซอร์)
  const judge = obs[0] ?? tabs[0];
  let verdict: Verdict = 'no-page';
  if (judge) {
    const values = Object.values(judge.decoded);
    if (values.includes('error')) verdict = 'cant-play';
    else if (values.includes('none')) verdict = 'no-file';
    else if (!judge.inObs && judge.audio === 'suspended') verdict = 'waiting-click';
    else verdict = 'working';
  }
  return {
    state: obs.length === 0 ? 'none' : obs.length === 1 ? 'on' : 'double',
    obsPages: obs.map((r) => r.page),
    browserTabs: tabs.length,
    inactive: sound.filter((r) => r.inObs && !r.active).length,
    graphicsInObs: reports.some((r) => r.inObs),
    verdict,
    decoded: judge ? judge.decoded : {}
  };
}
