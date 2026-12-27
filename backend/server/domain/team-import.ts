// Teams from a spreadsheet (B3): pasted from Excel or Google Sheets, or a CSV file.
//
// Organisers with 32 teams used to type every one by hand. The sheet is team, tag, players,
// one team per row. Nothing here saves anything: planImport says exactly what would be saved
// and everything that would be cut or dropped, so the preview is the truth, not a guess.
// The same plan is recomputed when the operator says yes, from the same text.

import { sanitizeText } from '../lib/sanitize';
import { NAME_MAX, TAG_MAX, ROSTER_SIZE } from './team';

const PLAYER_NAME_MAX = 24;
// A sheet bigger than this is not a team list; the rest is reported, not read.
export const MAX_IMPORT_ROWS = 500;

export type SheetEncoding = 'utf-8' | 'utf-16le' | 'utf-16be' | 'cp874';

// A file's bytes as text. Excel's "CSV" on Thai Windows is cp874, not UTF-8, and has no BOM:
// anything that is not valid UTF-8 is read as cp874 (every byte decodes, Thai lands right).
export function decodeSheet(bytes: Buffer): { text: string; encoding: SheetEncoding } {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { text: new TextDecoder('utf-8').decode(bytes.subarray(3)), encoding: 'utf-8' };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: new TextDecoder('utf-16le').decode(bytes.subarray(2)), encoding: 'utf-16le' };
  }
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { text: new TextDecoder('utf-16be').decode(bytes.subarray(2)), encoding: 'utf-16be' };
  }
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(bytes), encoding: 'utf-8' };
  } catch {
    return { text: new TextDecoder('windows-874').decode(bytes), encoding: 'cp874' };
  }
}

// Rows of cells. A paste from Excel or Sheets is tab-separated; a CSV uses commas (or
// semicolons, from a European Excel). Quoted cells may hold the separator, "" and newlines.
export function parseSheet(text: string): string[][] {
  const body = text.replace(/^\uFEFF/, '');
  const firstLine = body.split(/\r?\n/, 1)[0] || '';
  const count = (ch: string): number => firstLine.split(ch).length - 1;
  const sep = body.includes('\t') ? '\t' : (count(';') > count(',') ? ';' : ',');

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (quoted) {
      if (ch === '"' && body[i + 1] === '"') { cell += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell.trim() === '') {
      quoted = true;
      cell = '';
    } else if (ch === sep) {
      row.push(cell); cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && body[i + 1] === '\n') i++;
      row.push(cell); rows.push(row);
      row = []; cell = '';
    } else {
      cell += ch;
    }
  }
  if (cell !== '' || row.length > 0) { row.push(cell); rows.push(row); }
  // Blank lines (and lines of only separators) are not rows anyone meant.
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

type Column = 'name' | 'tag' | 'player' | 'skip';

const HEADER_WORDS: Record<string, Column> = {
  team: 'name', 'team name': 'name', name: 'name', 'ทีม': 'name', 'ชื่อทีม': 'name', 'ชื่อ': 'name',
  tag: 'tag', 'แท็ก': 'tag', 'ตัวย่อ': 'tag', 'ชื่อย่อ': 'tag',
  player: 'player', 'ผู้เล่น': 'player', 'นักกีฬา': 'player'
};

function headerColumn(cell: string): Column | null {
  const word = cell.trim().toLowerCase().replace(/[\s_#.:-]*\d+$/, '').trim();
  return HEADER_WORDS[word] ?? null;
}

// A first row whose every non-empty cell is a known header word is a header, and says which
// column is which. Without one: team, tag, then players.
function columnsOf(rows: string[][]): { columns: Column[] | null; hasHeader: boolean } {
  const first = rows[0];
  if (!first) return { columns: null, hasHeader: false };
  const filled = first.filter((c) => c.trim() !== '');
  if (filled.length === 0 || !filled.every((c) => headerColumn(c) !== null)) return { columns: null, hasHeader: false };
  // An empty heading is a player column: "Players" often heads only the first of five.
  const columns = first.map((c) => (c.trim() === '' ? 'player' : headerColumn(c) as Column));
  // Only one name and one tag column; a second "Team" heading is a player column nobody meant.
  let seenName = false; let seenTag = false;
  columns.forEach((c, i) => {
    if (c === 'name') { if (seenName) columns[i] = 'skip'; seenName = true; }
    if (c === 'tag') { if (seenTag) columns[i] = 'skip'; seenTag = true; }
  });
  return { columns: seenName ? columns : null, hasHeader: seenName };
}

export type CutKind =
  | 'nameCut' | 'tagCut' | 'playerCut' | 'playersDropped'
  | 'noName' | 'duplicate' | 'exists' | 'tooMany';

export interface CutNote {
  row: number;          // the sheet's own row number, 1-based, header included
  team: string;         // the name as it will be saved ('' when the row has none)
  kind: CutKind;
  from?: string;        // what the sheet said
  to?: string;          // what will be saved
  dropped?: string[];   // players past the fifth
}

export interface PlannedTeam {
  row: number;
  name: string;
  tag: string;
  players: { name: string }[];
}

export interface ImportPlan {
  teams: PlannedTeam[];
  notes: CutNote[];
  rows: number;         // team rows read (header not counted)
  hasHeader: boolean;
}

// existingNames: the registry's team names. A name already there is skipped, never a second
// team with the same name: pasting the same sheet twice must not double the registry.
export function planImport(rows: string[][], existingNames: Iterable<string>): ImportPlan {
  const { columns, hasHeader } = columnsOf(rows);
  const start = hasHeader ? 1 : 0;
  const taken = new Map<string, 'exists' | 'sheet'>();
  for (const name of existingNames) taken.set(name.trim().toLowerCase(), 'exists');

  const teams: PlannedTeam[] = [];
  const notes: CutNote[] = [];
  const dataRows = rows.slice(start);

  dataRows.forEach((cells, i) => {
    const row = start + i + 1;
    if (i >= MAX_IMPORT_ROWS) {
      if (i === MAX_IMPORT_ROWS) notes.push({ row, team: '', kind: 'tooMany', from: String(dataRows.length - MAX_IMPORT_ROWS) });
      return;
    }
    let rawName = '';
    let rawTag = '';
    const rawPlayers: string[] = [];
    cells.forEach((cell, c) => {
      const col: Column = columns ? (columns[c] ?? 'player') : (c === 0 ? 'name' : c === 1 ? 'tag' : 'player');
      if (col === 'name') rawName = cell;
      else if (col === 'tag') rawTag = cell;
      else if (col === 'player' && cell.trim() !== '') rawPlayers.push(cell.trim());
    });

    const name = sanitizeText(rawName, NAME_MAX);
    if (!name) {
      notes.push({ row, team: '', kind: 'noName', from: cells.map((c) => c.trim()).filter(Boolean).join(', ') });
      return;
    }
    const key = name.toLowerCase();
    const clash = taken.get(key);
    if (clash) {
      notes.push({ row, team: name, kind: clash === 'exists' ? 'exists' : 'duplicate', from: rawName.trim() });
      return;
    }
    taken.set(key, 'sheet');

    if (name !== rawName.trim()) notes.push({ row, team: name, kind: 'nameCut', from: rawName.trim(), to: name });
    const tag = sanitizeText(rawTag, TAG_MAX);
    if (tag !== rawTag.trim()) notes.push({ row, team: name, kind: 'tagCut', from: rawTag.trim(), to: tag });

    const players = rawPlayers.slice(0, ROSTER_SIZE).map((raw) => {
      const clean = sanitizeText(raw, PLAYER_NAME_MAX);
      if (clean !== raw) notes.push({ row, team: name, kind: 'playerCut', from: raw, to: clean });
      return { name: clean };
    });
    if (rawPlayers.length > ROSTER_SIZE) {
      notes.push({ row, team: name, kind: 'playersDropped', dropped: rawPlayers.slice(ROSTER_SIZE) });
    }
    teams.push({ row, name, tag, players });
  });

  return { teams, notes, rows: dataRows.length, hasHeader };
}
