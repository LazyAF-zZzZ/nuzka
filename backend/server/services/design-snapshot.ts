// Design snapshots (Nuzka 4, the Easy editor's "Start over" and the undo of picking a look).
//
// The Easy editor takes one when it opens; "Start over" puts it back. It is B1's design backup kept on its own:
// designOf(state) (looks, layouts, texts, draft-bar settings; never the live match or hotkeys) plus a copy of the
// layout pictures, because uploading a picture overwrites the file the design points at. Putting it back goes
// through applyDesign, so sanitizeState stays the only gate. Never resetSceneLayout: that deletes added text and
// pictures, which is exactly what Start over must not lose.

import fs from 'fs';
import path from 'path';
import { designOf } from '../domain/settings';
import { LAYOUT_IMAGE_DIR } from '../domain/media';
import { getState, emitState } from '../store/live-state';
import { loadJson, writeJson } from '../lib/json';
import { backupDir } from './auto-backup';
import { applyDesign } from './data-safety';

const KEEP = 10;
const ID = /^editor-\d{13}-[0-9a-f]{6}$/;
const IMAGE_FILE = /^[a-z0-9-]+\.(png|jpg|webp|gif)$/;

const snapshotDir = (): string => path.join(backupDir(), 'design');

export const isSnapshotId = (id: unknown): id is string => typeof id === 'string' && ID.test(id);

function imageFiles(dir: string): string[] {
  try { return fs.readdirSync(dir).filter((name) => IMAGE_FILE.test(name)); } catch { return []; }
}

export function takeDesignSnapshot(now = Date.now()): string {
  const id = `editor-${now}-${Math.floor(Math.random() * 0x1000000).toString(16).padStart(6, '0')}`;
  const dir = path.join(snapshotDir(), id);
  fs.mkdirSync(dir, { recursive: true });
  imageFiles(LAYOUT_IMAGE_DIR).forEach((name) => fs.copyFileSync(path.join(LAYOUT_IMAGE_DIR, name), path.join(dir, name)));
  writeJson(path.join(dir, 'design.json'), { at: now, design: designOf(getState()) });
  prune();
  return id;
}

// Oldest first out; an editor open longer than ten others started meanwhile loses its Start over (it says so).
function prune(): void {
  const all = (() => { try { return fs.readdirSync(snapshotDir()).filter((n) => ID.test(n)).sort(); } catch { return []; } })();
  all.slice(0, Math.max(0, all.length - KEEP)).forEach((name) => fs.rmSync(path.join(snapshotDir(), name), { recursive: true, force: true }));
}

// false = no such snapshot (pruned, or never there). Pictures go back first, so the restored design never points at
// a newer file under its old version number.
export function restoreDesignSnapshot(id: unknown): boolean {
  if (!isSnapshotId(id)) return false;
  const dir = path.join(snapshotDir(), id);
  const saved = loadJson(path.join(dir, 'design.json'), null, { quiet: true }) as { design?: unknown } | null;
  if (!saved || !saved.design || typeof saved.design !== 'object') return false;
  const files = imageFiles(dir);
  if (files.length) fs.mkdirSync(LAYOUT_IMAGE_DIR, { recursive: true });
  files.forEach((name) => {
    const base = name.replace(/\.[^.]+$/, '');
    // the same part saved later as another type: that file goes, or the page could load the wrong one
    imageFiles(LAYOUT_IMAGE_DIR).filter((n) => n !== name && n.replace(/\.[^.]+$/, '') === base)
      .forEach((n) => fs.rmSync(path.join(LAYOUT_IMAGE_DIR, n), { force: true }));
    fs.copyFileSync(path.join(dir, name), path.join(LAYOUT_IMAGE_DIR, name));
  });
  applyDesign(saved.design);
  emitState();
  return true;
}
