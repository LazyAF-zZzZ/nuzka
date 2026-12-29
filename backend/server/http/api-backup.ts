// สำรองข้อมูลและกู้คืน
//
// สามเส้นทาง: ดาวน์โหลดไฟล์สำรอง, ดูว่าไฟล์ที่จะนำเข้ามีอะไร, และกู้คืนจริง
//
// ขั้นตอน "ดู" แยกจาก "กู้คืน" ตั้งใจ ไฟล์สำรองมาจากไหนก็ได้ และการกู้คืน
// แตะข้อมูลทั้งเครื่อง คนกดต้องเห็นก่อนว่ากำลังจะรับอะไรเข้ามา ไม่ใช่รู้ทีหลัง
//
// ตัวแยกวิเคราะห์ JSON ของเส้นทางนี้แยกจากตัวกลางของแอพ
// ตัวกลางจำกัดไว้ที่ 64kb ซึ่งพอดีกับทุก API ที่มีอยู่ แต่เล็กเกินไปมากสำหรับ
// ไฟล์ที่มีรูปฝังอยู่ เราเตอร์นี้จึงต้องถูก mount ก่อนตัวกลาง (ดู server/index.ts)

import express, { Router } from 'express';
import { APP_VERSION } from '../config';
import { readBackup, summarise, MAX_FILE_BYTES } from '../domain/backup';
import { getStores } from '../store/index';
import { requireControl } from './auth';
import { notifyData } from '../services/sync';
import { backupDir, listBackups, restoreBackup, restoreFailure } from '../services/auto-backup';
import { acceptDatabaseAsItIs, listRestorePoints } from '../services/data-safety';
import { getState } from '../store/live-state';
import { designOf } from '../domain/settings';
import { restoreDesignSnapshot, takeDesignSnapshot } from '../services/design-snapshot';

export function backupRoutes(): Router {
  const router = express.Router();

  // ไฟล์นำเข้าใหญ่กว่า API อื่นมาก เพราะรูปฝังมาด้วย
  // ยังมีเพดานอยู่ ไม่ใช่ปล่อยไม่จำกัด: ทั้งไฟล์ถูก JSON.parse ทีเดียว
  // ซึ่งบล็อก event loop ที่เสิร์ฟ overlay ที่ออกอากาศอยู่ด้วย
  const bigJson = express.json({ limit: MAX_FILE_BYTES });

  router.get('/api/backup', requireControl, (_req, res) => {
    const file = getStores().backup.exportAll(APP_VERSION, designOf(getState()));
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="rov-overlay-backup-${stamp}.json"`);
    res.send(JSON.stringify(file));
  });

  // ดูก่อน ยังไม่แตะอะไร
  router.post('/api/backup/preview', requireControl, bigJson, (req, res) => {
    const result = readBackup(req.body);
    if (result.error !== undefined) {
      res.status(400).json({ error: result.error });
      return;
    }

    const { teamIds, tournamentIds } = getStores().backup.existing();
    const file = result.file;
    res.json({
      summary: summarise(file),
      // ถ้ากู้แบบรวม อันไหนจะถูกข้ามเพราะมีอยู่แล้ว
      alreadyHere: {
        teams: file.data.teams.filter((t) => teamIds.has(t.id)).length,
        tournaments: file.data.tournaments.filter((t) => tournamentIds.has(t.id)).length
      }
    });
  });

  // Automatic backups (services/auto-backup.ts): the list, newest first, and a restore
  // that only ever adds back what is missing. The file is read on the server, so a backup
  // full of logos never has to travel through the app.
  router.get('/api/backup/auto', requireControl, (_req, res) => {
    res.json({ folder: backupDir(), backups: listBackups().map(({ fingerprint: _f, shared: _s, ...rest }) => rest) });
  });

  router.post('/api/backup/auto/:name/restore', requireControl, (req, res) => {
    const result = restoreBackup(String(req.params.name));
    if ('error' in result) {
      res.status(result.status).json({ error: result.error });
      return;
    }
    res.json({ ok: true, report: result.report });
  });

  // Every point "go back to this point" can return to, newest first: the automatic backups and
  // the raw database copies (services/data-safety.ts). Going back itself is done by the desktop
  // app, which restarts this server with ROV_RESTORE_POINT=<id>: an open database can't be swapped.
  router.get('/api/backup/points', requireControl, (_req, res) => {
    res.json({ points: listRestorePoints() });
  });

  // "Keep as it is" after the start check said the data shrank (all teams deleted on purpose).
  router.post('/api/backup/accept-shrink', requireControl, (_req, res) => {
    res.json({ ok: true, db: acceptDatabaseAsItIs() });
  });

  // The Easy editor's opening snapshot (services/design-snapshot.ts): taken when it opens, put back by Start over.
  router.post('/api/design-snapshots', requireControl, (_req, res) => {
    try {
      res.json({ ok: true, id: takeDesignSnapshot() });
    } catch (error) {
      res.status(500).json({ error: `Could not keep a copy of the design: ${(error as Error).message}` });
    }
  });

  router.post('/api/design-snapshots/:id/restore', requireControl, (req, res) => {
    if (!restoreDesignSnapshot(String(req.params.id))) {
      res.status(404).json({ error: 'That copy of the design is not there any more' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/api/backup/restore', requireControl, bigJson, (req, res) => {
    // Always a merge: adds what is missing, never deletes or overwrites what is here.
    // A "mode" in the body is ignored (older pages still send mode: 'merge').
    const body = (req.body || {}) as { file?: unknown };
    const result = readBackup(body.file);
    if (result.error !== undefined) {
      res.status(400).json({ error: result.error });
      return;
    }

    let report;
    try {
      report = getStores().backup.restore(result.file);
    } catch (error) {
      res.status(500).json({ error: restoreFailure(error) });
      return;
    }

    notifyData({ topic: 'teams' });
    notifyData({ topic: 'tournaments' });
    notifyData({ topic: 'fonts' });   // ฟอนต์ที่กู้มาต้องขึ้นในรายการของหน้าดีไซน์
    res.json({ ok: true, report });
  });

  return router;
}
