// Automatic backups.
//
// Written after 2026-09-28, when a user's whole tournament (32 teams, a finished bracket)
// vanished and nothing on the PC held a copy: the database had not been checkpointed since
// the morning, so everything lived in the WAL, and the WAL was lost. Two defences:
//
//  1. A backup file, in the same format as Settings → Save a backup (logos included), in
//     <data>/backups/, a minute after any change to teams or tournaments, every 15 minutes
//     as a safety net, on a clean shutdown, before any restore, and before a delete or a new bracket.
//  2. After each backup, a WAL checkpoint, so the main database file stops lagging hours
//     behind what the operator sees.
//
// Two rules keep the backups worth having:
//  - A backup identical to the newest one is not written (the index keeps a fingerprint).
//  - An EMPTY state (no teams, no tournaments) is never written. If data disappears again,
//    empty backups must not push the good ones out of the rotation.
// The newest 30 are kept, plus the last one of each day for 14 days: on a busy day a backup
// a minute fills 30 in half an hour, and a mistake noticed after lunch must still be undoable.
//
// Pictures, fonts and themes are stored once, by content hash, in backups/shared, and each automatic
// backup names them ({ shared: <sha256> } in place of the bytes): 44 kept backups of an event with
// 60 MB of pictures used to be 44 copies of every picture. Pictures no kept backup names are deleted.
// Only automatic backups: Save a backup still writes one file with everything in it.
//
// Timers start in start() only, never in createApp(), so tests never write backups on
// their own.

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { APP_VERSION, DATA_DIR, TOURNAMENT_DB_PATH } from '../config';
import { getStores } from '../store/index';
import { getDatabase, isDatabaseOpen } from '../store/db';
import { readBackup, summarise } from '../domain/backup';
import type { RestoreReport } from '../store/backup';
import { onDataChange, notifyData } from './sync';
import { loadJson, writeJson } from '../lib/json';
import { getState } from '../store/live-state';
import { designOf } from '../domain/settings';

export const KEEP = 30;
const DAILY_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;
const AFTER_CHANGE_MS = 60 * 1000;
const EVERY_MS = 15 * 60 * 1000;
const NAME = /^auto-\d{8}-\d{6}(-\d+)?\.json$/;
export const isAutoBackupName = (name: string): boolean => NAME.test(name);

export type BackupReason = 'change' | 'interval' | 'start' | 'shutdown' | 'before-restore' | 'before-delete' | 'manual';

export interface AutoBackupEntry {
  name: string;
  at: number;          // ms since 1970
  reason: BackupReason;
  fingerprint: string; // sha256 of the data, not of the timestamps
  bytes: number;
  teams: number;
  tournaments: number;
  matches: number;
  drafts: number;
  shared?: string[];   // the hashes in backups/shared it needs; missing in entries older builds wrote
}

export type TakeResult =
  | { written: true; entry: AutoBackupEntry }
  | { written: false; skipped: 'empty' | 'unchanged' | 'failed'; error?: string };

// Worked out on use, not on import: tests point DATA_DIR at a temp folder first.
export const backupDir = (): string => path.join(DATA_DIR, 'backups');
const indexPath = (): string => path.join(backupDir(), 'index.json');
const sharedDir = (): string => path.join(backupDir(), 'shared');
const HASH = /^[0-9a-f]{64}$/;

type Json = Record<string, unknown>;
const asObj = (value: unknown): Json => (value && typeof value === 'object' && !Array.isArray(value) ? value as Json : {});
const sha256 = (body: Buffer | string): string => crypto.createHash('sha256').update(body).digest('hex');

// Every place in a backup's data that holds bytes: picture maps and the font list hold { bytes },
// a theme is a whole JSON value. put(undefined) removes it.
interface Spot { value: unknown; json: boolean; put(value: unknown): void }
function spots(data: unknown): Spot[] {
  const d = asObj(data);
  const out: Spot[] = [];
  for (const name of ['logos', 'skins', 'layoutImages', 'draftThemes']) {
    const map = asObj(d[name]);
    for (const key of Object.keys(map)) {
      out.push({ value: map[key], json: name === 'draftThemes', put: (v) => { if (v === undefined) delete map[key]; else map[key] = v; } });
    }
  }
  const fonts = d.fonts;
  if (Array.isArray(fonts)) fonts.forEach((v, i) => out.push({ value: v, json: false, put: (nv) => { fonts[i] = nv ?? null; } }));
  return out;
}

// Takes the bytes out of data, leaving { shared: hash }; returns what to store under each hash.
function shareOut(data: unknown): Map<string, Buffer> {
  const bodies = new Map<string, Buffer>();
  for (const spot of spots(data)) {
    const v = asObj(spot.value);
    const body = spot.json ? Buffer.from(JSON.stringify(spot.value)) : typeof v.bytes === 'string' ? Buffer.from(v.bytes, 'base64') : null;
    if (!body) continue;
    const hash = sha256(body);
    bodies.set(hash, body);
    if (spot.json) { spot.put({ shared: hash }); continue; }
    const { bytes: _bytes, ...rest } = v;
    spot.put({ ...rest, shared: hash });
  }
  return bodies;
}

// The reverse, before readBackup checks the file. A shared file that is gone drops only that picture.
function shareIn(data: unknown): void {
  for (const spot of spots(data)) {
    const v = asObj(spot.value);
    if (typeof v.shared !== 'string') continue;   // a self-contained (older) backup
    let body: Buffer | null = null;
    try { if (HASH.test(v.shared)) body = fs.readFileSync(path.join(sharedDir(), v.shared)); } catch { /* gone */ }
    if (!body) { spot.put(undefined); continue; }
    if (spot.json) {
      try { spot.put(JSON.parse(body.toString('utf8'))); } catch { spot.put(undefined); }
      continue;
    }
    const { shared: _shared, ...rest } = v;
    spot.put({ ...rest, bytes: body.toString('base64') });
  }
}

const refsOf = (data: unknown): string[] =>
  [...new Set(spots(data).map((s) => asObj(s.value).shared).filter((h): h is string => typeof h === 'string' && HASH.test(h)))];

// An automatic backup as restore reads it: parsed, with its shared pictures put back in.
export function readAutoBackupFile(name: string): unknown {
  const parsed = JSON.parse(fs.readFileSync(path.join(backupDir(), name), 'utf8'));
  shareIn(asObj(parsed).data);
  return parsed;
}

// A shared file is written once and never changed, so one already there is the same bytes.
function writeShared(bodies: Map<string, Buffer>): void {
  if (bodies.size) fs.mkdirSync(sharedDir(), { recursive: true });
  for (const [hash, body] of bodies) {
    const target = path.join(sharedDir(), hash);
    if (fs.existsSync(target)) continue;
    fs.writeFileSync(`${target}.tmp`, body);
    fs.renameSync(`${target}.tmp`, target);
  }
}

// Deletes shared files no kept backup names. If what one needs can't be told, nothing is deleted.
function pruneShared(kept: AutoBackupEntry[]): void {
  if (!fs.existsSync(sharedDir())) return;
  const used = new Set<string>();
  for (const entry of kept) {
    let refs = entry.shared;
    if (!refs) {
      try { refs = refsOf(asObj(JSON.parse(fs.readFileSync(path.join(backupDir(), entry.name), 'utf8'))).data); } catch { return; }
    }
    refs.forEach((h) => used.add(h));
  }
  for (const name of fs.readdirSync(sharedDir())) {
    if (used.has(name)) continue;
    try { fs.rmSync(path.join(sharedDir(), name), { force: true }); } catch { /* next time */ }
  }
}

function isEntry(value: unknown): value is AutoBackupEntry {
  const e = value as AutoBackupEntry;
  return !!e && typeof e.name === 'string' && NAME.test(e.name) && typeof e.at === 'number' && typeof e.fingerprint === 'string';
}

// The index is a convenience; the files are the truth. Entries whose file is gone are
// dropped, and files the index does not know are read back in.
export function listBackups(): AutoBackupEntry[] {
  const dir = backupDir();
  if (!fs.existsSync(dir)) return [];
  const raw = loadJson(indexPath(), [], { quiet: true });
  const known = (Array.isArray(raw) ? raw : []).filter(isEntry).filter((e) => fs.existsSync(path.join(dir, e.name)));
  const names = new Set(known.map((e) => e.name));
  for (const name of fs.readdirSync(dir)) {
    if (!NAME.test(name) || names.has(name)) continue;
    const entry = describeFile(name);
    if (entry) known.push(entry);
  }
  return known.sort((a, b) => b.at - a.at);
}

function describeFile(name: string): AutoBackupEntry | null {
  try {
    const full = path.join(backupDir(), name);
    const text = fs.readFileSync(full, 'utf8');
    const parsed = JSON.parse(text);
    const read = readBackup(parsed);   // counts only: shared pictures needn't be read for those
    if (read.error !== undefined) return null;
    const s = summarise(read.file);
    const data = asObj(parsed).data;
    return {
      name, at: Date.parse(read.file.exportedAt) || fs.statSync(full).mtimeMs, reason: 'manual',
      fingerprint: fingerprint(data), bytes: Buffer.byteLength(text),
      teams: s.teams, tournaments: s.tournaments, matches: s.matches, drafts: s.drafts, shared: refsOf(data)
    };
  } catch {
    return null;
  }
}

const fingerprint = (data: unknown): string => sha256(JSON.stringify(data));

// UTC, so the name sorts and never depends on the PC's calendar (a Thai culture writes
// 2569 for 2026; see docs/PLAN.md §9).
function fileName(at: number, taken: Set<string>): string {
  const iso = new Date(at).toISOString();
  const base = `auto-${iso.slice(0, 10).replace(/-/g, '')}-${iso.slice(11, 19).replace(/:/g, '')}`;
  let name = `${base}.json`;
  for (let n = 2; taken.has(name); n++) name = `${base}-${n}.json`;
  return name;
}

export function takeBackup(reason: BackupReason, now = Date.now()): TakeResult {
  // Someone who only ever uses the overlays has no database file, and a backup must not
  // be what creates one (the database opens lazily on purpose; see store/db.ts).
  if (!isDatabaseOpen() && !fs.existsSync(TOURNAMENT_DB_PATH)) return { written: false, skipped: 'empty' };
  try {
    // The overlay design rides along (B1), so going back to this point brings the look back too.
    const file = getStores().backup.exportAll(APP_VERSION, designOf(getState()), Infinity);
    const s = summarise(file);
    if (s.teams === 0 && s.tournaments === 0) return { written: false, skipped: 'empty' };

    const bodies = shareOut(file.data);
    const print = fingerprint(file.data);
    const existing = listBackups();
    if (existing[0] && existing[0].fingerprint === print && reason !== 'before-restore') {
      return { written: false, skipped: 'unchanged' };
    }

    fs.mkdirSync(backupDir(), { recursive: true });
    writeShared(bodies);   // before the file that names them
    const name = fileName(now, new Set(existing.map((e) => e.name)));
    const text = JSON.stringify(file);
    const temp = path.join(backupDir(), `${name}.tmp`);
    fs.writeFileSync(temp, text, 'utf8');
    fs.renameSync(temp, path.join(backupDir(), name));

    const entry: AutoBackupEntry = {
      name, at: now, reason, fingerprint: print, bytes: Buffer.byteLength(text),
      teams: s.teams, tournaments: s.tournaments, matches: s.matches, drafts: s.drafts, shared: [...bodies.keys()]
    };
    const all = [entry, ...existing].sort((a, b) => b.at - a.at);
    const kept = toKeep(all, now);
    for (const old of all) {
      if (kept.includes(old)) continue;
      try { fs.rmSync(path.join(backupDir(), old.name), { force: true }); } catch { /* next time */ }
    }
    writeJson(indexPath(), kept);
    pruneShared(kept);
    checkpoint();
    return { written: true, entry };
  } catch (error) {
    console.warn(`Automatic backup failed: ${(error as Error).message}`);
    return { written: false, skipped: 'failed', error: (error as Error).message };
  }
}

// Newest first in, newest first out: the newest KEEP, plus each day's newest for DAILY_DAYS.
// Days are UTC days, the same calendar as the file names.
function toKeep(newestFirst: AutoBackupEntry[], now: number): AutoBackupEntry[] {
  const days = new Set<string>();
  return newestFirst.filter((e, i) => {
    const day = new Date(e.at).toISOString().slice(0, 10);
    const dayNewest = !days.has(day);
    days.add(day);
    return i < KEEP || (dayNewest && now - e.at < DAILY_DAYS * DAY_MS);
  });
}

// Folds the WAL into the main file. TRUNCATE also empties the WAL, so the main file alone
// is a complete database again. Harmless when nothing is pending.
export function checkpoint(): void {
  if (!isDatabaseOpen()) return;
  try {
    getDatabase().exec('PRAGMA wal_checkpoint(TRUNCATE)');
  } catch (error) {
    console.warn(`Checkpoint failed: ${(error as Error).message}`);
  }
}

// Adds back what a backup holds and the PC does not: never deletes anything current.
// The current state is backed up first, so a restore can itself be undone.
export function restoreBackup(name: string): { report: RestoreReport } | { error: string; status: number } {
  if (!NAME.test(name)) return { error: 'That is not an automatic backup', status: 400 };
  const full = path.join(backupDir(), name);
  if (!fs.existsSync(full)) return { error: 'That backup is not there any more', status: 404 };
  let parsed: unknown;
  try {
    parsed = readAutoBackupFile(name);
  } catch {
    return { error: 'That backup file cannot be read', status: 400 };
  }
  const read = readBackup(parsed);
  if (read.error !== undefined) return { error: read.error, status: 400 };

  takeBackup('before-restore');
  let report: RestoreReport;
  try {
    report = getStores().backup.restore(read.file);
  } catch (error) {
    // The restore runs in one transaction, so nothing changed. Say why in words, not a bare 500.
    return { error: restoreFailure(error), status: 409 };
  }
  notifyData({ topic: 'teams' });
  notifyData({ topic: 'tournaments' });
  notifyData({ topic: 'fonts' });
  checkpoint();
  return { report };
}

// The one merge failure people actually meet: a bracket drawn again after the backup was taken
// has new match ids in the same positions (UNIQUE idx_matches_pos).
export function restoreFailure(error: unknown): string {
  const message = (error as Error).message || String(error);
  if (/UNIQUE constraint failed: matches\./.test(message)) {
    return 'Nothing was added: a bracket in this backup was drawn again here since, so its matches clash with today\'s. Use Go back to this point to return to the backup exactly as it was.';
  }
  return `Nothing was added, and nothing changed: ${message}`;
}

let changeTimer: NodeJS.Timeout | null = null;

export function startAutoBackups(): void {
  onDataChange(() => {
    if (changeTimer) clearTimeout(changeTimer);
    changeTimer = setTimeout(() => { changeTimer = null; takeBackup('change'); }, AFTER_CHANGE_MS);
    changeTimer.unref();
  });
  setTimeout(() => takeBackup('start'), 5000).unref();
  setInterval(() => takeBackup('interval'), EVERY_MS).unref();
}
