// หน้ากราฟิกดราฟต์ที่ต่ออยู่ตอนนี้ และรายงานล่าสุดของแต่ละหน้า (S1)
//
// รับด้วย socket.on ธรรมดา ไม่ผ่าน controlEvent: หน้า overlay ไม่มีโทเคน (เหมือน data:join)
// และรายงานไม่ได้แก้ state อะไร ค่าทุกตัวผ่าน sanitizeReport ก่อนเก็บ
// หน้ารายงานใหม่ทุกครั้งที่ต่อติด (รวมต่อใหม่) และหายไปจากรายการเมื่อหลุด ไม่มีอะไรค้าง

import type { Socket } from 'socket.io';
import { sanitizeReport, summarize } from '../domain/sound-status';
import type { PageReport, SoundStatus } from '../domain/sound-status';
import { emitToRoom } from '../store/live-state';
import { markObsSeen } from '../store/setup';
import { DATA_ROOM } from './sync';

const reports = new Map<string, PageReport>();

export function soundStatus(): SoundStatus {
  return summarize([...reports.values()]);
}

function changed(): void {
  const status = soundStatus();
  if (status.graphicsInObs) markObsSeen();
  // แอพอยู่ในห้อง data อยู่แล้ว แผง On air กับการ์ด Sound ตามได้ทันทีโดยไม่ต้องถามซ้ำ
  emitToRoom(DATA_ROOM, 'sfxStatus', status);
}

export function registerSoundPage(socket: Socket): void {
  socket.on('sfx:report', (raw: unknown) => {
    reports.set(socket.id, sanitizeReport(raw));
    changed();
  });
  socket.on('disconnect', () => {
    if (reports.delete(socket.id)) changed();
  });
}

// "Test on stream": ส่ง sfx:test ไปทุกหน้าที่มีเสียง ตอบกลับว่ามีหน้าใน OBS ที่โชว์อยู่กี่หน้า
// ห้องชื่อ socket.id มีอยู่แล้วทุก socket จึงส่งถึงหน้าเดียวได้
export function sendSoundTest(name: string): { obs: number; tabs: number } {
  let obs = 0;
  let tabs = 0;
  for (const [id, report] of reports) {
    if (!report.sfx) continue;
    emitToRoom(id, 'sfx:test', { name });
    if (report.inObs && report.active) obs += 1;
    else if (!report.inObs) tabs += 1;
  }
  return { obs, tabs };
}
