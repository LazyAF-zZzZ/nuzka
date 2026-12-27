// Who is answering on this port.
//
// The v3 desktop app starts this server itself, but the port can already be taken,
// most likely by ROV Overlay Tool v2, which answers every other /api route exactly
// like this server does. Without an identity check the desktop app would happily
// attach to v2 and start editing v2's data. This route exists only in v3, so a reply
// from it is the proof the desktop app needs before it trusts the port.

import express, { Router } from 'express';
import { APP_VERSION, DATA_DIR, USER_MEDIA_DIR } from '../config';
import { dbHealth, goBackOutcome } from '../services/data-safety';

// Nuzka 3 answers 'rov-overlay-v3'. Different ids keep each desktop app off the other's server.
export const APP_ID = 'nuzka-4';

export function appInfoRoutes(): Router {
  const router = express.Router();

  router.get('/api/app-info', (_req, res) => {
    res.json({
      app: APP_ID,
      version: APP_VERSION,
      dataDir: DATA_DIR,
      mediaDir: USER_MEDIA_DIR,
      pid: process.pid,
      // The start check (B1): none | ok | corrupt | migrationFailed | tooNew | shrunk. The desktop
      // app offers to go back to a restore point for anything but none and ok.
      db: dbHealth().status,
      dbMessage: dbHealth().message,
      // The go-back this start ran, if the desktop app asked for one.
      restore: goBackOutcome()
    });
  });

  return router;
}
