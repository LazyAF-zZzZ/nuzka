// ประกอบทุกส่วนเข้าด้วยกันแล้วเปิดเซิร์ฟเวอร์
//
// ลำดับใน createApp สำคัญ: static ของภาพที่ผู้ใช้อัปโหลดต้องมาก่อน
// express.static(PUBLIC_DIR) ไม่งั้นภาพเดิมที่อยู่ใน asar จะบังภาพใหม่

import path from 'path';
import http from 'http';
import express, { Express, Request, Response, NextFunction } from 'express';
import { Server as SocketServer } from 'socket.io';
import cors from 'cors';

import { PORT, HOST, CONTROL_TOKEN, PUBLIC_DIR, USER_MEDIA_DIR, OLD_SOUND_DIR } from './config';
import { attachIo, getState } from './store/live-state';
import { pageRoutes } from './http/pages';
import { ensureSoundDir, rescueOldSounds, soundFilePath } from './domain/media';
import { stateRoutes } from './http/api-state';
import { appInfoRoutes } from './http/api-app-info';
import { importRoutes } from './http/api-import';
import { mediaRoutes } from './http/api-media';
import { soundRoutes } from './http/api-sounds';
import { registerSoundPage } from './services/sound-pages';
import { fontFileRoutes } from './http/api-font-files';
import { tournamentRoutes } from './http/api-tournaments';
import { teamRoutes } from './http/api-teams';
import { hotkeyRoutes } from './http/api-hotkeys';
import { backupRoutes } from './http/api-backup';
import { draftThemeRoutes } from './http/api-draft-theme';
import { supporterRoutes } from './http/api-supporter';
import { teamImportRoutes } from './http/api-team-import';
import { tournamentFileRoutes } from './http/api-tournament-file';
import { heroRoutes } from './http/api-heroes';
import { USER_HERO_DIR, USER_HERO_ICON_DIR } from './domain/heroes';
import { setupRoutes } from './http/api-setup';
import { startAutoBackups } from './services/auto-backup';
import { checkDatabaseAtStart, goBackAtStart } from './services/data-safety';
import { supporterStatus, onSupporterChange, startSupporterWatch } from './store/supporter';
import { registerHandlers } from './sockets/handlers';
import { attachDraftCapture } from './services/live-match';

type OriginCallback = (err: Error | null, allow?: boolean) => void;

export function isAllowedOrigin(origin: string | undefined, callback: OriginCallback): void {
  if (!origin) {
    callback(null, true);
    return;
  }

  try {
    const url = new URL(origin);
    const host = url.hostname;
    const allowed =
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1';

    callback(allowed ? null : new Error('Origin not allowed'), allowed);
  } catch {
    callback(new Error('Invalid origin'), false);
  }
}

export function createApp(): Express {
  const app = express();

  app.use(cors({ origin: isAllowedOrigin }));

  // ต้องมาก่อนตัวแยกวิเคราะห์ JSON กลาง
  //
  // ตัวกลางจำกัดที่ 64kb ซึ่งพอดีกับทุก API ที่มีอยู่ แต่ไฟล์สำรองมีรูปฝังมาด้วย
  // ถ้าปล่อยให้ตัวกลางเจอก่อน มันจะปฏิเสธไปตั้งแต่ต้นทางโดยที่เราเตอร์ไม่ได้เห็นเลย
  // body-parser ตัวหลังจะข้ามไปเองเมื่อ body ถูกแยกวิเคราะห์ไปแล้ว
  app.use(backupRoutes());
  // ไฟล์ธีมของแถบดราฟต์มีภาพและฟอนต์ฝังมาด้วย เหตุผลเดียวกับข้างบน
  app.use(draftThemeRoutes());
  // B3: a pasted sheet, a tournament file with logos, hero pictures. Each has its own limit.
  app.use(teamImportRoutes());
  app.use(tournamentFileRoutes());
  app.use(heroRoutes());

  app.use(express.json({ limit: '64kb' }));

  // nosniff กับภาพที่ผู้ใช้เอาเข้ามา
  //
  // ไฟล์พวกนี้มาจากการอัปโหลดและจากไฟล์สำรองที่อาจมาจากคนอื่น
  // ทั้งสองทางตรวจไบต์ต้นไฟล์แล้ว แต่ nosniff เป็นด่านที่ไม่ต้องเชื่อการตรวจนั้น:
  // ต่อให้มีอะไรหลุดเข้ามาเป็น HTML เบราว์เซอร์ก็จะไม่เดาชนิดแล้วรันมันในต้นทาง
  // เดียวกับหน้าคุมงาน ซึ่งเป็นต้นทางที่ถือโทเคนควบคุม overlay อยู่
  const noSniff = (_req: Request, res: Response, next: NextFunction): void => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    next();
  };

  // ภาพที่ผู้ใช้อัปโหลดต้องมาก่อน static ของ public
  // URL ยังเป็น /images/team-logos/... กับ /images/skins/... เหมือนเดิม
  // หน้าเว็บจึงไม่ต้องรู้ว่าไฟล์จริงย้ายออกไปนอก asar แล้ว
  app.use('/images/team-logos', noSniff, express.static(path.join(USER_MEDIA_DIR, 'team-logos')));
  app.use('/images/skins', noSniff, express.static(path.join(USER_MEDIA_DIR, 'skins')));
  app.use('/images/layout', noSniff, express.static(path.join(USER_MEDIA_DIR, 'layout-images')));
  // Heroes the operator added (domain/heroes.ts), ahead of the built-in ones under the same URLs.
  app.use('/images/heroes', noSniff, express.static(USER_HERO_DIR));
  app.use('/images/heroes-icons', noSniff, express.static(USER_HERO_ICON_DIR));
  // เสียงเอฟเฟกต์ของ overlay: เส้นทางเดียว ตัดสินทีละชื่อว่าจะส่งไฟล์ของผู้ใช้หรือของ Nuzka
  // (soundFilePath ใน domain/media.ts) express.static สองโฟลเดอร์ต่อกันทำแบบนั้นไม่ได้:
  // pick.mp3 ของแอพจะชนะ pick.wav ของผู้ใช้ เพราะ overlay ถามหา .mp3 ก่อน
  app.get('/sounds/:file', noSniff, (req, res) => {
    // โหมดของแต่ละช่อง (state.sfx.modes) ตัดสินว่าชื่อนี้ได้ไฟล์ของใคร หรือไม่มีเลย
    const file = soundFilePath(req.params.file, getState().sfx.modes);
    if (!file) {
      res.status(404).end();
      return;
    }
    // no-cache = ถามทุกครั้งแต่ใช้ ETag ได้ ไฟล์ที่ผู้ใช้เปลี่ยนจึงไม่ค้างอยู่ใน OBS
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(file, (error) => {
      if (error && !res.headersSent) res.status(404).end();
    });
  });

  // หน้า สไตล์ และสคริปต์ต้องถามหาไฟล์ใหม่ทุกครั้ง (no-cache = ใช้ได้ถ้า ETag ยังตรง)
  // OBS เปิด browser source ค้างไว้ข้ามการอัปเดตแอพ และเคยต้องให้ผู้ใช้กด refresh cache เอง
  // ภาพไม่ต้อง ภาพฮีโร่ไม่เปลี่ยน และภาพที่ผู้ใช้อัปโหลดมี ?v= ของมันเองอยู่แล้ว
  app.use(express.static(PUBLIC_DIR, {
    setHeaders(res, file) {
      if (/\.(html|css|js)$/i.test(file)) res.setHeader('Cache-Control', 'no-cache');
    }
  }));

  app.use(pageRoutes());
  app.use(appInfoRoutes());

  app.use(importRoutes());

  app.use(stateRoutes());
  app.use(mediaRoutes());
  app.use(soundRoutes());
  app.use(fontFileRoutes());
  app.use(tournamentRoutes());
  app.use(teamRoutes());
  app.use(hotkeyRoutes());
  app.use(supporterRoutes());
  app.use(setupRoutes());

  // ตัวจับ error ตัวสุดท้าย ต้องมาหลัง route ทั้งหมด และต้องรับสี่พารามิเตอร์
  // ไม่งั้น express จะนับมันเป็น middleware ธรรมดา ไม่ใช่ตัวจับ error
  //
  // ที่ต้องมี: ทุก endpoint ในแอพนี้ตอบเป็น JSON รูป { error } และฝั่งหน้าเว็บ
  // อ่านผ่าน fetchJson ซึ่งทำ response.json() แล้วหยิบ data.error มาโชว์
  // ส่วน body ที่ไม่ใช่ JSON จะถูก express.json() ปฏิเสธก่อนถึง route
  // แล้วตกไปที่ตัวจับ error ปริยายของ express ซึ่งตอบเป็น "HTML" พร้อม stack trace
  //
  // ผลสองอย่าง: หน้าเว็บได้ข้อความ "Bad Request" ลอยๆ แทนเหตุผลจริง
  // และเนื้อหาที่ตอบกลับมี path เต็มของเครื่องที่รันอยู่ ซึ่งไม่ควรออกไปทางสายไฟ
  // แม้ค่าเริ่มต้นจะผูกที่ 127.0.0.1 แต่ HOST ตั้งทับได้จาก env
  app.use((err: Error & { status?: number; statusCode?: number },
    _req: Request, res: Response, next: NextFunction): void => {
    if (res.headersSent) {
      next(err);
      return;
    }
    const status = err.status || err.statusCode || 500;
    // 413: a body past its route's limit (a backup over MAX_FILE_BYTES, a picture over its upload cap).
    res.status(status).json({
      error: status === 400 ? 'That request body could not be read'
        : status === 413 ? 'This file is too large to open.'
          : 'Something went wrong'
    });
  });

  return app;
}

export function createServer(): {
  app: Express;
  server: http.Server;
  io: SocketServer;
} {
  const app = createApp();
  const server = http.createServer(app);

  const io = new SocketServer(server, {
    cors: {
      origin: isAllowedOrigin,
      methods: ['GET', 'POST']
    }
  });

  attachIo(io);
  io.on('connection', registerHandlers);
  // หน้ากราฟิกดราฟต์รายงานตัว (S1): อยู่ใน OBS ไหม OBS โชว์อยู่ไหม เสียงโหลดได้ไหม
  io.on('connection', registerSoundPage);

  // Every overlay learns on connect whether to show the watermark, and again whenever
  // that changes: a key pasted, removed, run out or revoked (docs/PLAN.md §10).
  io.on('connection', (socket) => socket.emit('supporter', supporterStatus()));
  onSupporterChange((status) => io.emit('supporter', status));

  // ต้องเกาะก่อนรับคำสั่งแรก ไม่งั้นดราฟต์ช่วงต้นของเกมแรกจะไม่ถูกบันทึก
  // และเกมที่ดราฟต์ไปแล้วก่อนตัวบันทึกจะมี กู้คืนไม่ได้เลย
  attachDraftCapture();

  return { app, server, io };
}

export function start(
  options: { port?: number; host?: string } = {}
): { server: http.Server; io: SocketServer } {
  const port = options.port ?? PORT;
  const host = options.host ?? HOST;
  const { server, io } = createServer();

  // โฟลเดอร์เสียงต้องมีอยู่ก่อนที่ผู้ใช้จะไปหา และต้องบอกที่อยู่เต็มๆ ด้วย
  // มันอยู่คนละที่กันระหว่างรันจาก source กับรันจาก .exe ที่ติดตั้งแล้ว
  const soundDir = ensureSoundDir();
  // ไฟล์ที่ผู้ใช้ยังวางไว้ที่เก่า คัดลอกมาที่ใหม่ (domain/media.ts) ที่นี่ ไม่ใช่ใน createServer เพื่อให้เทสต์ไม่แตะโฟลเดอร์จริง
  const rescued = rescueOldSounds();

  // The revoked-keys download and the hourly expiry check. Here and not in
  // createServer, so tests never reach the network.
  startSupporterWatch();

  // Data safety (services/data-safety.ts), before the server listens so no request can open
  // the database first: go back to a restore point if the desktop app asked for one, else take
  // the raw start copy; then open eagerly and check. Here, not in createServer, so tests
  // choose their own files.
  const goBack = process.env.ROV_RESTORE_POINT ? goBackAtStart(process.env.ROV_RESTORE_POINT) : null;
  checkDatabaseAtStart({ copy: !goBack?.ok });

  // Automatic backups and WAL checkpoints (services/auto-backup.ts). Here, not in
  // createServer, so tests never write backups on their own.
  startAutoBackups();

  server.listen(port, host, () => {
    console.log('===========================================');
    console.log('Nuzka Server Running');
    console.log('===========================================');
    console.log(`Home: http://${host}:${port}`);
    console.log(`Control Panel: http://${host}:${port}/control`);
    console.log(`Overlay 1920x1080: http://${host}:${port}/overlay`);
    console.log(`Overlay 2560x1440: http://${host}:${port}/overlay-1440`);
    console.log(`Result: http://${host}:${port}/result`);
    console.log('===========================================');
    console.log('Sound effects: Nuzka\'s own play by default. Your own pick.mp3 / ban.mp3 / timer-warning.mp3 go in');
    console.log(`  ${soundDir}`);
    if (rescued.length) console.log(`  (copied from the old folder ${OLD_SOUND_DIR}: ${rescued.join(', ')})`);
    console.log(`then use  http://${host}:${port}/overlay?sfx=1  as the browser source URL`);
    console.log('===========================================');
    if (CONTROL_TOKEN) {
      console.log('Control token protection is enabled.');
    }
  });

  return { server, io };
}
