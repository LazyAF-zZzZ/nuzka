// Send one tournament to another PC (B3; rules in store/tournament-file.ts).
//
// GET  /api/tournaments/:id/file      the tournament-only file (a backup of kind 'tournament')
// POST /api/tournament-file/preview   { file }: what it holds, and whether this PC has it already
// POST /api/tournament-file/import    { file, mode: 'add' | 'replace', targetId }
// A replace takes an automatic backup first, so it can be undone from Settings like a restore.

import express, { Router } from 'express';
import { APP_VERSION } from '../config';
import { readBackup, MAX_FILE_BYTES } from '../domain/backup';
import { getStores } from '../store/index';
import { createTournamentFileStore } from '../store/tournament-file';
import { requireControl } from './auth';
import { notifyData } from '../services/sync';
import { takeBackup, checkpoint } from '../services/auto-backup';

export function tournamentFileRoutes(): Router {
  const router = express.Router();
  const bigJson = express.json({ limit: MAX_FILE_BYTES });

  router.get('/api/tournaments/:id/file', requireControl, (req, res) => {
    const file = getStores().backup.exportTournament(req.params.id, APP_VERSION);
    if (!file) { res.status(404).json({ error: 'Tournament not found' }); return; }
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="nuzka-tournament-${new Date().toISOString().slice(0, 10)}.json"`);
    res.send(JSON.stringify(file));
  });

  router.post('/api/tournament-file/preview', requireControl, bigJson, (req, res) => {
    const read = readBackup((req.body || {}).file, 'tournament');
    if (read.error !== undefined) { res.status(400).json({ error: read.error }); return; }
    const preview = createTournamentFileStore(getStores().db).preview(read.file.data);
    if (!preview) { res.status(400).json({ error: 'That file has no tournament in it' }); return; }
    res.json({ ...preview, exportedAt: read.file.exportedAt, app: read.file.app });
  });

  router.post('/api/tournament-file/import', requireControl, bigJson, (req, res) => {
    const body = (req.body || {}) as { file?: unknown; mode?: unknown; targetId?: unknown };
    const read = readBackup(body.file, 'tournament');
    if (read.error !== undefined) { res.status(400).json({ error: read.error }); return; }
    const mode = body.mode === 'replace' ? 'replace' : body.mode === 'add' ? 'add' : null;
    if (!mode) { res.status(400).json({ error: 'Say add or replace' }); return; }
    const targetId = typeof body.targetId === 'string' ? body.targetId : undefined;

    if (mode === 'replace') takeBackup('before-restore');
    const result = createTournamentFileStore(getStores().db).importFile(read.file.data, mode, targetId);
    if (result.error !== undefined) { res.status(result.status).json({ error: result.error }); return; }
    const tournamentId = result.report.tournamentId;
    notifyData({ topic: 'teams' });
    notifyData({ topic: 'tournaments', tournamentId });
    notifyData({ topic: 'roster', tournamentId });
    notifyData({ topic: 'matches', tournamentId });
    checkpoint();
    res.json({ report: result.report });
  });

  return router;
}
