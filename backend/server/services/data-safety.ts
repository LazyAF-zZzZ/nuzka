// Data safety at start (B1, docs/PLAN.md "Data safety").
//
// Written so a loss like 2026-09-28 is always restorable: that day the main database file
// was valid but stale, its data lived only in the WAL, and the WAL was lost. A quick_check
// passes on such a file, so the start check also compares the row counts with the newest
// automatic backup: 32 teams becoming 0 is a problem even when SQLite is happy.
//
// Order in start(): goBackAtStart (only when the desktop app asked, through
// ROV_RESTORE_POINT), then checkDatabaseAtStart, before the server listens, so nothing
// else in this process holds the files yet.

import fs from 'fs';
import path from 'path';
import { TOURNAMENT_DB_PATH } from '../config';
import { DatabaseTooNewError, getDatabase } from '../store/db';
import { COPY_NAME, countRows, listCopies, moveAside, putCopyInPlace, rawCopy, writeCounts } from '../store/db-copies';
import { closeStores, getStores } from '../store/index';
import { flushState, getState, setState } from '../store/live-state';
import { readBackup } from '../domain/backup';
import { sanitizeState } from '../domain/match';
import { DESIGN_KEYS } from '../domain/settings';
import { backupDir, isAutoBackupName, listBackups } from './auto-backup';
import { loadJson, writeJson } from '../lib/json';
import { IMPORT_POINT, UNDO_POINT, applyAtStart } from './nuzka3-import';

export type DbStatus = 'none' | 'ok' | 'corrupt' | 'migrationFailed' | 'tooNew' | 'shrunk';

export interface DbHealth {
  status: DbStatus;
  message: string;
}

export interface GoBackOutcome {
  id: string;
  ok: boolean;
  error?: string;
  aside?: string | null;   // where today's files went
}

let health: DbHealth = { status: 'none', message: '' };
let lastGoBack: GoBackOutcome | null = null;

export const dbHealth = (): DbHealth => health;
export const goBackOutcome = (): GoBackOutcome | null => lastGoBack;

const acceptedPath = (): string => path.join(backupDir(), 'accepted-shrink.json');

function set(status: DbStatus, message = ''): DbHealth {
  health = { status, message };
  if (status !== 'ok' && status !== 'none') console.warn(`Tournament database: ${status}${message ? ` (${message})` : ''}`);
  return health;
}

export function checkDatabaseAtStart(options: { copy?: boolean; now?: number } = {}): DbHealth {
  // Someone who only uses the overlays has no database, and the check must not create one.
  if (!fs.existsSync(TOURNAMENT_DB_PATH)) return set('none');

  let copy: string | null = null;
  if (options.copy !== false) {
    try {
      copy = rawCopy(TOURNAMENT_DB_PATH, options.now);
    } catch (error) {
      console.warn(`Start copy of the database failed: ${(error as Error).message}`);
    }
  }

  let db;
  try {
    db = getDatabase();
  } catch (error) {
    const message = (error as Error).message;
    if (error instanceof DatabaseTooNewError) return set('tooNew', message);
    return set(/^Migration \d+ failed/.test(message) ? 'migrationFailed' : 'corrupt', message);
  }

  try {
    const rows = db.prepare('PRAGMA quick_check').all() as Array<Record<string, unknown>>;
    const first = rows[0] ? Object.values(rows[0])[0] : null;
    if (rows.length !== 1 || first !== 'ok') return set('corrupt', String(first ?? 'quick_check returned nothing'));
  } catch (error) {
    return set('corrupt', (error as Error).message);
  }

  const counts = countRows(db);
  if (copy && counts) writeCounts(copy, counts);

  const newest = listBackups()[0];
  const accepted = loadJson(acceptedPath(), {}, { quiet: true }) as { name?: unknown };
  if (newest && counts && accepted.name !== newest.name
    && ((newest.teams > 0 && counts.teams === 0) || (newest.tournaments > 0 && counts.tournaments === 0))) {
    return set('shrunk',
      `The newest backup (${newest.name}) had ${newest.teams} teams and ${newest.tournaments} tournaments; the database has ${counts.teams} and ${counts.tournaments}.`);
  }
  return set('ok');
}

// The operator looked at a shrunk database and chose to keep it (all teams deleted on purpose).
// Remembered against the newest backup, so the next real loss still warns.
export function acceptDatabaseAsItIs(): DbHealth {
  const newest = listBackups()[0];
  if (newest) writeJson(acceptedPath(), { name: newest.name });
  return health.status === 'shrunk' ? set('ok') : health;
}

export interface RestorePoint {
  id: string;
  kind: 'backup' | 'copy';   // an automatic JSON backup, or a raw copy of the database file
  reason: string;
  at: number;
  teams: number | null;
  tournaments: number | null;
  matches: number | null;
}

export function listRestorePoints(): RestorePoint[] {
  const copies: RestorePoint[] = listCopies(TOURNAMENT_DB_PATH).map((c) => ({
    id: c.name, kind: 'copy', reason: c.reason, at: c.at,
    teams: c.teams ?? null, tournaments: c.tournaments ?? null, matches: c.matches ?? null
  }));
  const backups: RestorePoint[] = listBackups().map((b) => ({
    id: b.name, kind: 'backup', reason: b.reason, at: b.at,
    teams: b.teams, tournaments: b.tournaments, matches: b.matches
  }));
  return [...copies, ...backups].sort((a, b) => b.at - a.at);
}

// Puts the backup's overlay design back, through sanitizeState like every other way in.
export function applyDesign(design: unknown): void {
  if (!design || typeof design !== 'object') return;
  const source = design as Record<string, unknown>;
  const merged = { ...getState() } as unknown as Record<string, unknown>;
  DESIGN_KEYS.forEach((key) => { if (source[key] !== undefined) merged[key] = source[key]; });
  setState(sanitizeState(merged));
  flushState();
}

// "Go back to this point": today's database is moved aside (never deleted, and itself a
// restore point), then the chosen copy is put in place, or for an automatic backup a fresh
// database is filled from it. Only at start, with the database closed.
export function goBackAtStart(id: string, now = Date.now()): GoBackOutcome {
  lastGoBack = runGoBack(id, now);
  if (lastGoBack.ok) console.log(`Went back to ${id}; today's files are in ${lastGoBack.aside && /[\\/]/.test(lastGoBack.aside) ? lastGoBack.aside : `backups/db/${lastGoBack.aside ?? '(none)'}`}`);
  else console.warn(`Could not go back to ${id}: ${lastGoBack.error}`);
  return lastGoBack;
}

function runGoBack(id: string, now: number): GoBackOutcome {
  closeStores();
  // The Nuzka 3 import (services/nuzka3-import.ts) and its undo use the same restart.
  if (IMPORT_POINT.test(id) || UNDO_POINT.test(id)) {
    try {
      const aside = applyAtStart(id);
      // An undo lowers the counts on purpose: the start check must not call that a loss.
      if (UNDO_POINT.test(id)) acceptDatabaseAsItIs();
      return { id, ok: true, aside };
    } catch (error) {
      return { id, ok: false, error: (error as Error).message };
    }
  }
  if (COPY_NAME.test(id)) {
    try {
      return { id, ok: true, aside: putCopyInPlace(TOURNAMENT_DB_PATH, id, now) };
    } catch (error) {
      return { id, ok: false, error: (error as Error).message };
    }
  }
  if (!isAutoBackupName(id)) return { id, ok: false, error: 'That is not a restore point' };

  // Read and check the whole backup before touching today's files.
  let read;
  try {
    read = readBackup(JSON.parse(fs.readFileSync(path.join(backupDir(), id), 'utf8')));
  } catch {
    return { id, ok: false, error: 'That backup is not there any more, or cannot be read' };
  }
  if (read.error !== undefined) return { id, ok: false, error: read.error };

  const aside = moveAside(TOURNAMENT_DB_PATH, now);
  try {
    getStores().backup.restore(read.file, { replaceDesign: true });
    applyDesign(read.file.data.state);
    return { id, ok: true, aside };
  } catch (error) {
    // Put today's files back rather than leave a half-filled database in their place.
    closeStores();
    for (const f of [TOURNAMENT_DB_PATH, `${TOURNAMENT_DB_PATH}-wal`, `${TOURNAMENT_DB_PATH}-shm`]) {
      try { fs.rmSync(f, { force: true }); } catch { /* best effort */ }
    }
    if (aside) {
      try { putCopyInPlace(TOURNAMENT_DB_PATH, aside, now); } catch { /* still in backups/db */ }
    }
    return { id, ok: false, error: `${(error as Error).message}. Today's data was put back; it is also kept in backups/db/${aside}.`, aside };
  }
}
