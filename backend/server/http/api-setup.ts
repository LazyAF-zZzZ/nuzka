// วงแหวนตั้งค่าบนหน้า Home และงานตัวอย่าง (Nuzka 4)
//
//   GET    /api/setup   สี่ขั้นของวงแหวน และงานตัวอย่างที่ยังอยู่ (services/demo.ts)
//   POST   /api/demo    สร้างงานตัวอย่าง มีอยู่แล้ว = 409
//   DELETE /api/demo    ลบงานตัวอย่าง เฉพาะของที่จดไว้ว่าเป็นตัวอย่าง

import { Router } from 'express';
import { requireControl } from './auth';
import { getStores } from '../store/index';
import { setupStatus, createDemo, removeDemo } from '../services/demo';
import { clearLive, describeLive } from '../services/live-match';
import { acceptDatabaseAsItIs } from '../services/data-safety';
import { notifyData } from '../services/sync';

function notifyAll(tournamentId: string): void {
  notifyData({ topic: 'teams' });
  notifyData({ topic: 'tournaments', tournamentId });
  notifyData({ topic: 'roster', tournamentId });
  notifyData({ topic: 'matches', tournamentId });
  notifyData({ topic: 'games', tournamentId });
}

export function setupRoutes(): Router {
  const router = Router();

  router.get('/api/setup', (_req, res) => {
    res.json(setupStatus(getStores()));
  });

  router.post('/api/demo', requireControl, (_req, res) => {
    const stores = getStores();
    if (setupStatus(stores).demo) {
      res.status(409).json({ error: 'The demo is already loaded.' });
      return;
    }
    const result = createDemo(stores);
    if (result.error !== undefined) {
      res.status(500).json({ error: result.error });
      return;
    }
    notifyAll(result.demo.tournamentId);
    res.json({ ok: true, setup: setupStatus(stores) });
  });

  router.delete('/api/demo', requireControl, (_req, res) => {
    const stores = getStores();
    const demo = setupStatus(stores).demo;
    const wasLive = demo !== null && describeLive().tournamentId === demo.tournamentId;
    const removed = removeDemo(stores);
    if (wasLive) clearLive();

    // งานตัวอย่างคือของชิ้นเดียวในเครื่อง ลบแล้วเหลือศูนย์ทีม การตรวจตอนเปิดแอพ (B1) จะเห็นว่า
    // "สำรองล่าสุดมีทีม แต่ฐานว่าง" แล้วเตือนว่าข้อมูลหาย ทั้งที่ผู้ใช้กดลบเอง
    // จึงจำไว้ว่ายอมรับแล้ว เทียบกับสำรองล่าสุด ความสูญหายจริงครั้งถัดไปยังเตือนเหมือนเดิม
    if (stores.teams.count() === 0 && stores.tournaments.list().length === 0) acceptDatabaseAsItIs();

    if (demo) notifyAll(demo.tournamentId);
    res.json({ ok: true, removed, setup: setupStatus(stores) });
  });

  return router;
}
