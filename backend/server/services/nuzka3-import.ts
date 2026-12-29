// "Bring my events from Nuzka 3" (docs/PLAN.md "Nuzka 4: its own app, and the Nuzka 3 import").
//
// Rule one: Nuzka 3's folder is only ever read, by plain file copies (the database twice, until two reads match). Not even SQLite opens it:
// opening a WAL database writes a -shm and checkpoints on close (PLAN §9). Everything is copied
// into <data>/backups/nuzka3-import/<id>/incoming first, and only those copies are ever opened.
//
// Two ways in:
//   fill   Nuzka 4 has no teams and no tournaments yet. The copies take the place of Nuzka 4's
//          files at the next start (ROV_RESTORE_POINT=import-nuzka3-<id>, the same restart as
//          "go back to this point"), so everything matches Nuzka 3 exactly.
//   merge  Nuzka 4 has events of its own. Teams and tournaments it lacks are added through the
//          same merge restore as a backup or the v2 import, plus the themes, fonts, sounds and
//          supporter key it lacks. Nothing already here is overwritten.
// Both keep today's files in <id>/before first. "Undo import" (ROV_RESTORE_POINT=undo-nuzka3-<id>)
// puts them back at the next start, and keeps whatever it takes away in <id>/undone.
//
// settings.json is never read here: it holds Nuzka 3's port and update channel. The desktop app
// copies the language itself.

import fs from 'fs';
import path from 'path';
import { DATA_DIR, USER_MEDIA_DIR, USER_SOUND_DIR, SHIPPED_SOUND_DIR, STATE_PATH } from '../config';
import { readV2 } from '../domain/import-v2';
import { readBackup, summarise } from '../domain/backup';
import type { BackupSummary } from '../domain/backup';
import type { RestoreReport } from '../store/backup';
import { ensureSoundDir, SOUND_FILES } from '../domain/media';
import { sanitizeState } from '../domain/match';
import { getDatabase } from '../store/db';
import { getStores } from '../store/index';
import { flushState, getState, setState } from '../store/live-state';
import { saveSupporterKey, setRevokedIds, supporterStatus } from '../store/supporter';
import { loadJson, writeJson } from '../lib/json';

type Area = 'data' | 'media' | 'sounds';
type Item = [Area, string];

// Exactly what comes across (the plan's "Moving in" list). The -shm is left behind on purpose:
// it is only an index SQLite rebuilds from the WAL, and a stale one must not meet another WAL.
const ALL: Item[] = [
  ['data', 'tournament.db'], ['data', 'tournament.db-wal'], ['data', 'state.json'],
  ['data', 'supporter.json'], ['data', 'revoked-keys.json'], ['data', 'draft-themes'],
  ['media', 'team-logos'], ['media', 'skins'], ['media', 'fonts'], ['media', 'layout-images'],
  ['sounds', '']
];
// What a merge can change, and so what its undo puts back. It never touches state.json or layout pictures.
const MERGED: Item[] = ALL.filter(([, rel]) => rel !== 'state.json' && rel !== 'layout-images');

const SOUND_EXTS = ['mp3', 'wav'];
const soundName = (file: string): string => file.replace(/\.\w+$/, '');
const STAMP = String.raw`\d{8}-\d{6}(?:-\d+)?`;
export const IMPORT_POINT = new RegExp(`^import-nuzka3-(${STAMP})$`);
export const UNDO_POINT = new RegExp(`^undo-nuzka3-(${STAMP})$`);
const ID = new RegExp(`^${STAMP}$`);

export interface ImportManifest {
  id: string;
  source: string;
  mode: 'fill' | 'merge';
  at: number;
  items: Item[];
  summary: BackupSummary;
  sounds: string[];
  applied?: number;
  undone?: number;
}

const importsDir = (): string => path.join(DATA_DIR, 'backups', 'nuzka3-import');
const dirOf = (id: string): string => path.join(importsDir(), id);
const manifestPath = (id: string): string => path.join(dirOf(id), 'import.json');
const liveRoot: Record<Area, () => string> = { data: () => DATA_DIR, media: () => USER_MEDIA_DIR, sounds: () => USER_SOUND_DIR };
const live = ([area, rel]: Item): string => path.join(liveRoot[area](), rel);
const inSet = (set: string, [area, rel]: Item): string => path.join(set, area, rel);

const exists = (p: string): boolean => fs.existsSync(p);
const hasData = (root: string): boolean =>
  exists(path.join(root, 'data', 'tournament.db')) || exists(path.join(root, 'data', 'state.json'));

// ROV_NUZKA3_DIR first: tests, and inside the Claude desktop app %APPDATA% is a merged sandbox copy.
export function findNuzka3(): string | null {
  const appData = process.env.APPDATA;
  const dir = process.env.ROV_NUZKA3_DIR || (appData ? path.join(appData, 'RovOverlayTool3') : '');
  return dir && hasData(dir) ? dir : null;
}

function readManifest(id: string): ImportManifest | null {
  if (!ID.test(id)) return null;
  const m = loadJson(manifestPath(id), null, { quiet: true }) as ImportManifest | null;
  return m && m.id === id ? m : null;
}

export function lastImport(): ImportManifest | null {
  if (!exists(importsDir())) return null;
  const ids = fs.readdirSync(importsDir()).filter((n) => ID.test(n)).sort().reverse();
  for (const id of ids) {
    const m = readManifest(id);
    if (m?.applied) return m;
  }
  return null;
}

function newId(now: number): string {
  const iso = new Date(now).toISOString();
  const base = `${iso.slice(0, 10).replace(/-/g, '')}-${iso.slice(11, 19).replace(/:/g, '')}`;
  let id = base;
  for (let n = 2; exists(dirOf(id)); n++) id = `${base}-${n}`;
  return id;
}

// Only Nuzka's own sound files, and never one that is byte for byte a sound Nuzka ships:
// those would hide Nuzka 4's own sounds and are not the user's.
function userSounds(dir: string, shipped: Buffer[]): string[] {
  const names: string[] = [];
  for (const name of SOUND_FILES) {
    for (const ext of SOUND_EXTS) {
      const file = path.join(dir, `${name}.${ext}`);
      if (!exists(file)) continue;
      const bytes = fs.readFileSync(file);
      if (!shipped.some((s) => s.equals(bytes))) names.push(`${name}.${ext}`);
    }
  }
  return names;
}

function shippedSounds(): Buffer[] {
  try {
    return fs.readdirSync(SHIPPED_SOUND_DIR).map((n) => fs.readFileSync(path.join(SHIPPED_SOUND_DIR, n)));
  } catch {
    return [];
  }
}

const DB_FILES = ['tournament.db', 'tournament.db-wal'];

// Nuzka 3 may still be writing (the app asks first, but the backend can't tell). A plain copy taken
// mid-write can tear a page, or pair a database and a WAL from either side of a checkpoint. Opening
// it with SQLite instead, even read-only, would write its -shm (rule one). So: read both files, wait,
// read them again, and keep the copy only when the two reads match. between: the wait, for tests.
export function copyDatabaseFiles(fromDir: string, toDir: string, between = (): void => sleep(150), attempts = 5): string[] {
  const read = (): (Buffer | null)[] => DB_FILES.map((name) => {
    try { return fs.readFileSync(path.join(fromDir, name)); } catch { return null; }
  });
  for (let i = 0; i < attempts; i++) {
    const first = read();
    between();
    const second = read();
    if (!first.every((b, n) => (b === null ? second[n] === null : second[n] !== null && b.equals(second[n] as Buffer)))) continue;
    fs.mkdirSync(toDir, { recursive: true });
    return DB_FILES.filter((name, n) => {
      if (second[n] === null) return false;
      fs.writeFileSync(path.join(toDir, name), second[n] as Buffer);
      return true;
    });
  }
  throw new Error('Nuzka 3 is still writing its database. Close Nuzka 3 and try again.');
}

function sleep(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

export type PrepareResult =
  | { manifest: ImportManifest; alreadyHere: { teams: number; tournaments: number }; error?: undefined }
  | { error: string; manifest?: undefined };

// Copies everything from Nuzka 3 into <id>/incoming and says what it holds. Writes nothing
// outside Nuzka 4's own backups folder. installDir: Nuzka 3's install folder (from the registry),
// for sounds kept in the old place before 3.4.1.
export function prepareImport(source: string, installDir: string | null = null, now = Date.now()): PrepareResult {
  const root = path.resolve(source);
  if (!hasData(root)) return { error: 'No Nuzka 3 data found in that folder' };
  if (path.resolve(root, 'data') === path.resolve(DATA_DIR)) return { error: 'That is this app\'s own folder' };

  // Leftovers of imports that were looked at and never run.
  if (exists(importsDir())) {
    for (const old of fs.readdirSync(importsDir())) {
      const m = readManifest(old);
      if (m && !m.applied) fs.rmSync(dirOf(old), { recursive: true, force: true });
    }
  }

  const id = newId(now);
  const incoming = path.join(dirOf(id), 'incoming');
  const items: Item[] = [];
  try {
    for (const name of copyDatabaseFiles(path.join(root, 'data'), path.join(incoming, 'data'))) items.push(['data', name]);
    for (const item of ALL) {
      if (item[0] === 'sounds' || DB_FILES.includes(item[1])) continue;
      const from = path.join(root, item[0], item[1]);
      if (!exists(from)) continue;
      fs.cpSync(from, inSet(incoming, item), { recursive: true });
      items.push(item);
    }

    // Sounds: the 3.4.1 folder first; a name it lacks may still be in the old install folder.
    const shipped = shippedSounds();
    const soundDirs = [path.join(root, 'sounds')];
    if (installDir) soundDirs.push(path.join(installDir, 'current', 'backend', 'public', 'images', 'sounds'));
    const sounds: string[] = [];
    for (const dir of soundDirs) {
      const taken = new Set(sounds.map(soundName));
      for (const file of userSounds(dir, shipped).filter((f) => !taken.has(soundName(f)))) {
        fs.mkdirSync(path.join(incoming, 'sounds'), { recursive: true });
        fs.copyFileSync(path.join(dir, file), path.join(incoming, 'sounds', file));
        sounds.push(file);
      }
    }
    if (sounds.length) items.push(['sounds', '']);

    const read = exists(inSet(incoming, ['data', 'tournament.db'])) ? readV2(path.join(incoming, 'data')) : null;
    if (read?.error !== undefined) throw new Error(read.error);
    const summary = read ? summarise(read.file) : summarise(emptyFile());
    const { teamIds, tournamentIds } = getStores().backup.existing();
    const manifest: ImportManifest = {
      id, source: root, at: now, items, summary, sounds,
      mode: teamIds.size + tournamentIds.size === 0 ? 'fill' : 'merge'
    };
    writeJson(manifestPath(id), manifest);
    return {
      manifest,
      alreadyHere: {
        teams: read ? read.file.data.teams.filter((t) => teamIds.has(t.id)).length : 0,
        tournaments: read ? read.file.data.tournaments.filter((t) => tournamentIds.has(t.id)).length : 0
      }
    };
  } catch (error) {
    fs.rmSync(dirOf(id), { recursive: true, force: true });
    return { error: `Could not copy the Nuzka 3 data: ${(error as Error).message}` };
  }
}

function emptyFile(): Parameters<typeof summarise>[0] {
  return {
    format: '', version: 0, kind: 'full', app: '', exportedAt: '',
    data: { teams: [], tournaments: [], matches: [], games: [], logos: {}, skins: {}, state: null }
  };
}

// Merge, while running. Today's database is copied with VACUUM INTO (rows still in the WAL
// included), the folders the merge can write to are copied, then only missing things are added.
export function mergeImport(id: string): { report: RestoreReport | null; manifest: ImportManifest } {
  const manifest = readManifest(id);
  if (!manifest) throw new Error('That import is not there any more');
  if (manifest.applied) throw new Error('That import has already been run');
  const incoming = path.join(dirOf(id), 'incoming');
  const before = path.join(dirOf(id), 'before');

  const db = getDatabase();
  for (const item of MERGED) {
    if (item[1].startsWith('tournament.db')) continue;
    if (exists(live(item))) fs.cpSync(live(item), inSet(before, item), { recursive: true });
  }
  fs.mkdirSync(path.join(before, 'data'), { recursive: true });
  db.prepare('VACUUM INTO ?').run(inSet(before, ['data', 'tournament.db']));

  let report: RestoreReport | null = null;
  if (exists(inSet(incoming, ['data', 'tournament.db']))) {
    const read = readV2(path.join(incoming, 'data'));
    if (read.error !== undefined) throw new Error(read.error);
    read.file.data.fonts = fontsOf(path.join(incoming, 'media', 'fonts'));
    read.file.data.draftThemes = themesOf(path.join(incoming, 'data', 'draft-themes'));
    const checked = readBackup(read.file);
    if (checked.error !== undefined) throw new Error(checked.error);
    report = getStores().backup.restore(checked.file);
  }

  // A sound name Nuzka 4 has no file for, in either format.
  const soundsIn = path.join(incoming, 'sounds');
  const hasOwn = new Set(manifest.sounds.map(soundName)
    .filter((name) => SOUND_EXTS.some((ext) => exists(path.join(USER_SOUND_DIR, `${name}.${ext}`)))));
  for (const file of manifest.sounds.filter((f) => !hasOwn.has(soundName(f)))) {
    fs.mkdirSync(USER_SOUND_DIR, { recursive: true });
    fs.copyFileSync(path.join(soundsIn, file), path.join(USER_SOUND_DIR, file));
  }

  // The supporter key through the same check as typing it in; the revoked list first, so a revoked key stays off.
  if (!exists(live(['data', 'revoked-keys.json']))) {
    const list = loadJson(inSet(incoming, ['data', 'revoked-keys.json']), null, { quiet: true });
    if (Array.isArray(list)) setRevokedIds(list);
  }
  const key = (loadJson(inSet(incoming, ['data', 'supporter.json']), {}, { quiet: true }) as { key?: unknown }).key;
  if (typeof key === 'string' && supporterStatus().state === 'none') saveSupporterKey(key);

  manifest.items = MERGED;
  manifest.applied = Date.now();
  writeJson(manifestPath(id), manifest);
  return { report, manifest };
}

function fontsOf(dir: string): { id: string; name: string; thai: boolean | null; bytes: string }[] {
  const index = loadJson(path.join(dir, 'fonts.json'), [], { quiet: true }) as Array<{ id?: unknown; file?: unknown; name?: unknown; thai?: unknown }>;
  if (!Array.isArray(index)) return [];
  const fonts: { id: string; name: string; thai: boolean | null; bytes: string }[] = [];
  for (const f of index) {
    if (typeof f?.id !== 'string' || typeof f.file !== 'string' || path.basename(f.file) !== f.file) continue;
    try {
      fonts.push({ id: f.id, name: String(f.name ?? f.id), thai: typeof f.thai === 'boolean' ? f.thai : null, bytes: fs.readFileSync(path.join(dir, f.file)).toString('base64') });
    } catch { /* a font in the index with no file: nothing to bring */ }
  }
  return fonts;
}

function themesOf(dir: string): Record<string, unknown> {
  const themes: Record<string, unknown> = {};
  if (!exists(dir)) return themes;
  for (const name of fs.readdirSync(dir)) {
    if (!name.endsWith('.json')) continue;
    try { themes[name.slice(0, -5)] = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')); } catch { /* skipped, as a backup would */ }
  }
  return themes;
}

// Moves each item from one set to another, after moving whatever is already at the target into
// `aside`. Nothing is deleted.
function moveItems(items: Item[], from: (i: Item) => string, to: (i: Item) => string, aside: string): void {
  for (const item of items) {
    const target = to(item);
    if (exists(target)) {
      fs.mkdirSync(path.dirname(inSet(aside, item)), { recursive: true });
      fs.renameSync(target, inSet(aside, item));
    }
    if (exists(from(item))) {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.renameSync(from(item), target);
    }
  }
}

// After state.json was swapped underneath it: the copy in memory is replaced, through sanitizeState.
function reloadState(): void {
  if (!exists(STATE_PATH)) return;
  setState(sanitizeState(loadJson(STATE_PATH, getState(), { quiet: true })));
}

// Called by goBackAtStart, before the server listens and with the database closed.
// Returns where today's files were kept, or throws with nothing moved.
export function applyAtStart(point: string): string {
  const fill = IMPORT_POINT.exec(point);
  const undo = UNDO_POINT.exec(point);
  const id = (fill ?? undo)?.[1] ?? '';
  const manifest = readManifest(id);
  if (!manifest) throw new Error('That import is not there any more');
  const dir = dirOf(id);
  fs.rmSync(`${live(['data', 'tournament.db'])}-shm`, { force: true });

  if (fill) {
    if (manifest.applied) throw new Error('That import has already been run');
    if (manifest.mode !== 'fill') throw new Error('Nuzka 4 already has events: this import can only add to them');
    // Today's database goes aside with its WAL whatever the import carries.
    const items: Item[] = [...manifest.items.filter(([, rel]) => !rel.startsWith('tournament.db')),
      ['data', 'tournament.db'], ['data', 'tournament.db-wal']];
    moveItems(items, (i) => inSet(path.join(dir, 'incoming'), i), live, path.join(dir, 'before'));
    manifest.items = items;
    manifest.applied = Date.now();
  } else {
    if (!manifest.applied || manifest.undone) throw new Error('There is nothing to undo for that import');
    if (!exists(path.join(dir, 'before'))) throw new Error('The copy taken before that import is missing');
    moveItems(manifest.items, (i) => inSet(path.join(dir, 'before'), i), live, path.join(dir, 'undone'));
    manifest.undone = Date.now();
  }
  writeJson(manifestPath(id), manifest);
  reloadState();
  flushState();
  ensureSoundDir();
  return path.join('backups', 'nuzka3-import', id, fill ? 'before' : 'undone');
}
