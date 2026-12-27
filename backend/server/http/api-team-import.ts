// Teams from a spreadsheet (B3; rules in domain/team-import.ts).
//
// Two calls with the same body: preview says what would be saved and what would be cut or
// dropped; import saves exactly that plan, recomputed from the same text. The body is the
// pasted text, or a CSV file's bytes in base64 (the server detects the encoding).

import express, { Router } from 'express';
import { decodeSheet, parseSheet, planImport } from '../domain/team-import';
import type { ImportPlan, SheetEncoding } from '../domain/team-import';
import { getStores } from '../store/index';
import { requireControl } from './auth';
import { notifyData } from '../services/sync';

// A CSV of a few hundred teams is tens of KB; base64 adds a third.
const MAX_SHEET_BYTES = 1024 * 1024;

type Read = { plan: ImportPlan; encoding: SheetEncoding | 'pasted' } | { error: string };

function readBody(body: unknown): Read {
  const source = (body && typeof body === 'object' ? body : {}) as { text?: unknown; file?: unknown };
  let text: string;
  let encoding: SheetEncoding | 'pasted' = 'pasted';
  if (typeof source.file === 'string' && source.file !== '') {
    const bytes = Buffer.from(source.file, 'base64');
    if (bytes.length === 0) return { error: 'That file is empty' };
    const decoded = decodeSheet(bytes);
    text = decoded.text;
    encoding = decoded.encoding;
  } else if (typeof source.text === 'string') {
    text = source.text;
  } else {
    return { error: 'Paste the teams or choose a file' };
  }
  const rows = parseSheet(text);
  if (rows.length === 0) return { error: 'No teams found in that sheet' };
  return { plan: planImport(rows, getStores().teams.list().map((t) => t.name)), encoding };
}

export function teamImportRoutes(): Router {
  const router = express.Router();
  const sheetJson = express.json({ limit: Math.ceil(MAX_SHEET_BYTES * 4 / 3) + 1024 });

  router.post('/api/team-import/preview', requireControl, sheetJson, (req, res) => {
    const read = readBody(req.body);
    if ('error' in read) { res.status(400).json({ error: read.error }); return; }
    res.json({ encoding: read.encoding, ...read.plan });
  });

  router.post('/api/team-import', requireControl, sheetJson, (req, res) => {
    const read = readBody(req.body);
    if ('error' in read) { res.status(400).json({ error: read.error }); return; }
    const { teams } = getStores();
    const added: string[] = [];
    const failed: { row: number; team: string; error: string }[] = [];
    read.plan.teams.forEach((t) => {
      const result = teams.create({ name: t.name, tag: t.tag, players: t.players });
      if (result.team) added.push(result.team.id);
      else failed.push({ row: t.row, team: t.name, error: result.error });
    });
    if (added.length > 0) notifyData({ topic: 'teams' });
    res.json({ added: added.length, ids: added, failed, notes: read.plan.notes });
  });

  return router;
}
