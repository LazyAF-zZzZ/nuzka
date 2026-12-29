// เส้นทางของหน้าเว็บ (ไม่ใช่ API)
//
// เพิ่มหน้าใหม่ที่นี่ที่เดียว เช่น หน้าทัวร์นาเมนต์ / รายชื่อทีม / สถิติ
// แล้วเพิ่มไฟล์ html ใน public/

import path from 'path';
import express, { Response, Router } from 'express';
import { PUBLIC_DIR } from '../config';

// หน้าของคนคุมงานแบบ HTML ของ v2 มีหน้าจอในแอพแทนหมดแล้ว และไฟล์ถูกลบออกจาก repo แล้ว
//
// เส้นทางเก่ายังตอบอยู่ เพราะคนที่ bookmark /control ไว้ควรได้คำอธิบาย ไม่ใช่ 404
const RETIRED = [
  '/', '/index.html', '/control', '/teams', '/teams/:id', '/analytics', '/design', '/hotkeys',
  '/tournament/:id', '/tournament/:id/bracket', '/tournament/:id/drafts'
];

const MOVED_HTML = `<!doctype html>
<html lang="th"><meta charset="utf-8">
<title>ย้ายเข้าแอพแล้ว / Now in the app</title>
<style>
body{background:#12141a;color:#e8e6e3;font-family:system-ui,"Segoe UI",sans-serif;
margin:0;height:100vh;display:grid;place-items:center;text-align:center;line-height:1.8}
p{max-width:34rem;margin:.5rem 1.5rem}b{color:#e3c07b}small{color:#8b8f98}
</style>
<div>
<p><b>หน้านี้ย้ายเข้าไปอยู่ในแอพแล้ว</b><br>เปิด Nuzka แล้วใช้เมนูด้านซ้าย</p>
<p>This screen is part of the app now. Open Nuzka and use the sidebar.</p>
<p><small>ลิงก์ overlay สำหรับ OBS ไม่เปลี่ยน / Overlay URLs for OBS are unchanged.</small></p>
</div>`;

function sendPage(res: Response, file: string): void {
  res.setHeader('Cache-Control', 'no-cache');   // เหตุผลเดียวกับ static ใน index.ts
  res.sendFile(path.join(PUBLIC_DIR, file));
}

// route -> ไฟล์ใน public/
export const PAGES: Record<string, string> = {
  '/overlay': 'overlay.html',
  '/overlay-1440': 'overlay-1440.html',
  '/result': 'result.html',
  // รายชื่อทีมสำหรับเปิดก่อนเริ่มงาน ชื่อ /overlay-teams เพราะ /teams เคยเป็นหน้าคนคุมงานของ v2
  '/overlay-teams': 'overlay-teams.html',
  // กระดานสถิติ pick/ban สำหรับขึ้นจอระหว่างพัก ชื่อขึ้นต้นด้วย overlay- ด้วยเหตุผลเดียวกัน (/analytics)
  '/overlay-analytics': 'overlay-analytics.html',
  // ตารางคะแนนของรอบแบ่งกลุ่ม
  //
  // รูปแบบพบกันหมดและแบ่งกลุ่มไม่มีสายให้ดูว่าใครไปต่อ ตารางคือตัวการแข่งขันเอง
  // ก่อนหน้านี้ไม่มีทางเอาขึ้นจอเลย คนดูจึงไม่มีทางรู้ว่าใครนำอยู่
  '/overlay-standings': 'overlay-standings.html',
  // หัวต่อหัวของสองทีมที่กำลังจะเจอกัน
  // อ่านจากดราฟต์และผู้ชนะรายเกมที่เก็บไว้อยู่แล้ว ไม่มีข้อมูลใหม่ที่ต้องกรอกเพิ่ม
  '/overlay-matchup': 'overlay-matchup.html',
  // ฮีโร่ที่สองทีมของคู่ที่ออกอากาศหยิบ/โดนแบนบ่อยสุดในรายการนี้
  // หน้าตาเหมือนกราฟิกหัวต่อหัว (ใช้แผ่นสไตล์เดียวกัน) แต่นับคนละขอบเขต
  '/overlay-team-drafts': 'overlay-team-drafts.html',
  // การ์ดของทีมเดียว: สถิติ ฮีโร่ และผู้เล่น สำหรับช่วงพักก่อนเริ่มคู่
  // ตามฝั่งของคู่ที่ออกอากาศ (?side=blue|red) หรือระบุทีมเอง (?team=)
  '/overlay-team-card': 'overlay-team-card.html',
  // ฉากเต็มจอคั่นรายการ (?scene=starting|brb|ending) กับหน้า VS ของสองทีม
  // พื้นหลังเคลื่อนไหวจาก motion-core ตั้งค่าที่ state.broadcast (ดู domain/broadcast.ts)
  '/overlay-scene': 'overlay-scene.html',
  '/overlay-vs': 'overlay-vs.html',
  // แถบชื่อผู้บรรยาย/แขก ขึ้น-ลงจากแผงควบคุม และสกอร์บอร์ดบนหัวจอ
  '/overlay-lower-third': 'overlay-lower-third.html',
  '/overlay-scoreboard': 'overlay-scoreboard.html',
  // ดราฟต์ของรอบก่อนหน้าในซีรีส์ที่กำลังคุมอยู่ พิคกับแบนอยู่ในกระดานเดียว
  //
  // เคยเป็นสองหน้าแยกกัน (/overlay-prev-picks กับ /overlay-prev-bans)
  // รวมเป็นหน้าเดียวแล้วลบสองหน้านั้นทิ้งตามที่ผู้ใช้สั่ง 2026-09-08
  '/overlay-prev': 'overlay-prev.html',
  // คู่มือผู้ใช้ ไทย/อังกฤษ อยู่ในแอพเพื่อให้เปิดอ่านได้ตอนไม่มีเน็ต
  // และตอนที่กำลังงงอยู่หน้างาน ซึ่งเป็นเวลาที่ไม่มีใครไปเปิดไฟล์ใน docs/
  '/guide': 'guide.html',
  // หน้าตรวจเสียง เปิดเป็น browser source ใน OBS ได้ ไม่ได้อยู่ในแถบเมนู
  // เพราะเป็นเครื่องมือแก้ปัญหา ไม่ใช่หน้าที่ใช้ระหว่างคุมงาน
  '/sfx-test': 'sfx-test.html'
};

export function pageRoutes(): Router {
  const router = express.Router();

  Object.entries(PAGES).forEach(([route, file]) => {
    router.get(route, (_req, res) => sendPage(res, file));
  });

  router.get(RETIRED, (_req, res) => {
    res.status(410).type('html').send(MOVED_HTML);
  });

  return router;
}
