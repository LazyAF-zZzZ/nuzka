// Raw copies of tournament.db (B1 data safety, docs/PLAN.md "Data safety").
//
// The JSON backups in services/auto-backup.ts need an open, migrated database to be written,
// so they can't protect the moments that matter most: the start (before anything opens the
// file) and a migration. These copies are the files themselves, in <data>/backups/db/:
//
//   start-<UTC stamp>.db            the database as it was before this start opened it,
//                                   plus start-<stamp>.db-wal when the WAL had anything in it
//                                   (2026-09-28: the data lived only in the WAL)
//   migrate-<from>-<to>-<stamp>.db  VACUUM INTO, taken just before a migration
//   before-restore-<stamp>.db       today's files, moved aside by "go back to this point";
//                                   never pruned, so a go-back can itself be undone
//
// Each copy may have a <name>.json beside it with its team, tournament and match counts,
// written when they are known (a copy of a corrupt file has none).

import fs from 'fs';
import path from 'path';
import { DatabaseSync } from 'node:sqlite';

export const COPY_NAME = /^(start|migrate-\d+-\d+|before-restore)-(\d{8})-(\d{6})(-\d+)?\.db$/;
const KEEP = 5;

export interface Counts { teams: number; tournaments: number; matches: number }

export interface DbCopy extends Partial<Counts> {
  name: string;
  at: number;
  reason: 'start' | 'migrate' | 'before-restore';
}

export const copyDir = (dbPath: string): string => path.join(path.dirname(dbPath), 'backups', 'db');

// UTC, like the JSON backups, so names sort and never depend on the PC's calendar.
function newCopyPath(dbPath: string, prefix: string, at: number): string {
  const iso = new Date(at).toISOString();
  const base = `${prefix}-${iso.slice(0, 10).replace(/-/g, '')}-${iso.slice(11, 19).replace(/:/g, '')}`;
  const dir = copyDir(dbPath);
  fs.mkdirSync(dir, { recursive: true });
  let file = path.join(dir, `${base}.db`);
  for (let n = 2; fs.existsSync(file); n++) file = path.join(dir, `${base}-${n}.db`);
  return file;
}

export function countRows(db: DatabaseSync): Counts | null {
  try {
    const n = (table: string): number => Number((db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n);
    return { teams: n('teams'), tournaments: n('tournaments'), matches: n('matches') };
  } catch {
    return null;
  }
}

export function writeCounts(copyFile: string, counts: Counts): void {
  try { fs.writeFileSync(`${copyFile}.json`, JSON.stringify(counts)); } catch { /* the copy itself matters more */ }
}

function removeCopy(file: string): void {
  for (const f of [file, `${file}-wal`, `${file}.json`]) {
    try { fs.rmSync(f, { force: true }); } catch { /* next time */ }
  }
}

// Newest KEEP of each kind; before-restore copies are never pruned.
function prune(dbPath: string, kind: 'start' | 'migrate'): void {
  listCopies(dbPath).filter((c) => c.reason === kind).slice(KEEP)
    .forEach((c) => removeCopy(path.join(copyDir(dbPath), c.name)));
}

// Called before anything in this process opens the database, so nothing holds the files.
export function rawCopy(dbPath: string, at = Date.now()): string | null {
  if (!fs.existsSync(dbPath)) return null;
  const file = newCopyPath(dbPath, 'start', at);
  fs.copyFileSync(dbPath, file);
  const wal = `${dbPath}-wal`;
  if (fs.existsSync(wal) && fs.statSync(wal).size > 0) fs.copyFileSync(wal, `${file}-wal`);
  prune(dbPath, 'start');
  return file;
}

// VACUUM INTO reads through the connection, so rows still in the WAL are in the copy.
export function vacuumCopy(db: DatabaseSync, dbPath: string, from: number, to: number, at = Date.now()): string {
  const file = newCopyPath(dbPath, `migrate-${from}-${to}`, at);
  db.prepare('VACUUM INTO ?').run(file);
  const counts = countRows(db);
  if (counts) writeCounts(file, counts);
  prune(dbPath, 'migrate');
  return file;
}

function readCounts(file: string): Partial<Counts> {
  try {
    const c = JSON.parse(fs.readFileSync(`${file}.json`, 'utf8')) as Record<string, unknown>;
    const n = (v: unknown): number | undefined => (Number.isInteger(v) && (v as number) >= 0 ? v as number : undefined);
    return { teams: n(c.teams), tournaments: n(c.tournaments), matches: n(c.matches) };
  } catch {
    return {};
  }
}

export function listCopies(dbPath: string): DbCopy[] {
  const dir = copyDir(dbPath);
  if (!fs.existsSync(dir)) return [];
  const copies: DbCopy[] = [];
  for (const name of fs.readdirSync(dir)) {
    const m = COPY_NAME.exec(name);
    if (!m) continue;
    const [, kind, d, t, n] = m as unknown as [string, string, string, string, string | undefined];
    const at = Date.parse(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}T${t.slice(0, 2)}:${t.slice(2, 4)}:${t.slice(4)}Z`)
      + (n ? Number(n.slice(1)) : 0);   // same-second copies keep their order
    const reason = kind.startsWith('migrate') ? 'migrate' : kind as DbCopy['reason'];
    copies.push({ name, at, reason, ...readCounts(path.join(dir, name)) });
  }
  return copies.sort((a, b) => b.at - a.at);
}

// Moves today's database files into a before-restore copy: never deleted, so this can be undone.
// The -shm is only an index SQLite rebuilds from the WAL, and a stale one must not meet another WAL.
export function moveAside(dbPath: string, at = Date.now()): string | null {
  try { fs.rmSync(`${dbPath}-shm`, { force: true }); } catch { /* rebuilt anyway */ }
  if (!fs.existsSync(dbPath)) {
    try { fs.rmSync(`${dbPath}-wal`, { force: true }); } catch { /* nothing to pair it with */ }
    return null;
  }
  // Counted first so the list can say what it holds; a damaged or too-new file just goes uncounted.
  let counts: Counts | null = null;
  try {
    const db = new DatabaseSync(dbPath, { readOnly: true });
    try { counts = countRows(db); } finally { db.close(); }
  } catch { /* moved aside all the same */ }
  const file = newCopyPath(dbPath, 'before-restore', at);
  fs.renameSync(dbPath, file);
  if (fs.existsSync(`${dbPath}-wal`)) fs.renameSync(`${dbPath}-wal`, `${file}-wal`);
  if (counts) writeCounts(file, counts);
  return path.basename(file);
}

// The database must be closed. Returns the name today's files were moved aside to.
export function putCopyInPlace(dbPath: string, name: string, at = Date.now()): string | null {
  if (!COPY_NAME.test(name)) throw new Error('That is not a database copy');
  const source = path.join(copyDir(dbPath), name);
  if (!fs.existsSync(source)) throw new Error('That copy is not there any more');
  const aside = moveAside(dbPath, at);
  fs.copyFileSync(source, dbPath);
  if (fs.existsSync(`${source}-wal`)) fs.copyFileSync(`${source}-wal`, `${dbPath}-wal`);
  return aside;
}
