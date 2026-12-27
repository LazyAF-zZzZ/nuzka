// ข้อมูลเล็กๆ ของวงแหวนตั้งค่าบนหน้า Home (Nuzka 4): "เคยเลือกหน้าตาแล้ว" กับ id ของงานตัวอย่าง
//
// เก็บเป็นไฟล์ setup.json แยก ไม่ใส่ใน state.json เพราะ sanitizeState เป็น whitelist
// และไม่เพิ่มขั้นใน migrations.ts เพราะเป็นธงของเครื่องนี้ ไม่ใช่ข้อมูลทัวร์นาเมนต์
//
// lookPicked ต้องเป็นธงที่จำไว้ ดูจากธีมปัจจุบันไม่ได้ เพราะหน้าตาเริ่มต้นมีอยู่เสมอ

import path from 'path';
import { DATA_DIR } from '../config';
import { loadJson, writeJson } from '../lib/json';

export interface DemoIds {
  tournamentId: string;
  teamIds: string[];
}

export interface SetupFile {
  lookPicked: boolean;
  // a Nuzka draft graphic has reported from inside OBS at least once (S1): the setup ring's last step stays done
  obsSeen: boolean;
  demo: DemoIds | null;
}

const setupPath = (): string => path.join(DATA_DIR, 'setup.json');

const isId = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length <= 64;

// ไฟล์มาจากดิสก์ ผู้ใช้แก้เองได้ ตรวจทุกช่องก่อนใช้
function sanitizeSetup(raw: unknown): SetupFile {
  const file = (raw && typeof raw === 'object' ? raw : {}) as { lookPicked?: unknown; obsSeen?: unknown; demo?: unknown };
  const demo = (file.demo && typeof file.demo === 'object' ? file.demo : null) as { tournamentId?: unknown; teamIds?: unknown } | null;
  return {
    lookPicked: file.lookPicked === true,
    obsSeen: file.obsSeen === true,
    demo: demo && isId(demo.tournamentId) && Array.isArray(demo.teamIds)
      ? { tournamentId: demo.tournamentId, teamIds: demo.teamIds.filter(isId) }
      : null
  };
}

export function readSetup(): SetupFile {
  return sanitizeSetup(loadJson(setupPath(), {}, { quiet: true }));
}

function save(next: SetupFile): void {
  try {
    writeJson(setupPath(), next);
  } catch (error) {
    console.warn(`Could not save setup.json: ${(error as Error).message}`);
  }
}

// เรียกจากทุกทางที่เลือกหรือบันทึกหน้าตา บางทาง (ลากสีในหน้า design) ยิงถี่ จึงจำไว้ในหน่วยความจำ
// ไม่อ่านเขียนไฟล์ซ้ำทุกครั้ง
let lookPickedKnown = false;
export function markLookPicked(): void {
  if (lookPickedKnown) return;
  const file = readSetup();
  if (!file.lookPicked) save({ ...file, lookPicked: true });
  lookPickedKnown = true;
}

let obsSeenKnown = false;
export function markObsSeen(): void {
  if (obsSeenKnown) return;
  const file = readSetup();
  if (!file.obsSeen) save({ ...file, obsSeen: true });
  obsSeenKnown = true;
}

export function setDemo(demo: DemoIds | null): void {
  save({ ...readSetup(), demo });
}
