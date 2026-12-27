// Bringing in one tournament sent from another PC (B3). The file is a backup of kind
// 'tournament' (store/backup.ts exportTournament), read through readBackup like any backup.
//
// Unlike a backup restore, which only adds what is missing, this really updates: sending an
// edited copy again must leave this PC with the edited copy. Two ways in:
//   add      a new tournament here (keeps the file's id when this PC does not have it yet)
//   replace  this PC's tournament takes the file's name, roster, matches and games
// Teams are the shared registry: a team in the file is found here by id (it came from the
// same file before), else by name without case, and is updated to the file's copy; only a
// team found neither way is added. Match and game ids are always new, so a re-send can't
// clash with anything already here.

import fs from 'fs';
import path from 'path';
import type { DatabaseSync } from 'node:sqlite';
import type { BackupData, BackupTeam } from '../domain/backup';
import { newId } from '../domain/ids';
import { sanitizeRoster } from '../domain/team';
import { LOGO_DIR, isTeamLogoId, teamLogoFilePath, removeTeamLogoFiles } from '../domain/media';
import { USER_MEDIA_DIR } from '../config';

export type ImportMode = 'add' | 'replace';

export interface TournamentFilePreview {
  name: string;
  teams: number;
  teamsHere: number;       // found here by id or name; updated to the file's copy
  matches: number;
  games: number;
  sameId: { id: string; name: string } | null;   // this PC already has this tournament
}

export interface TournamentImportReport {
  tournamentId: string;
  mode: ImportMode;
  teamsAdded: number;
  teamsUpdated: number;
  matches: number;
  games: number;
  logosWritten: number;
}

export type ImportResult = { report: TournamentImportReport; error?: undefined; status?: undefined }
  | { error: string; status: number; report?: undefined };

interface Row { [key: string]: unknown }

export function createTournamentFileStore(db: DatabaseSync) {
  const q = {
    teamById: db.prepare('SELECT id FROM teams WHERE id = ?'),
    teamByName: db.prepare('SELECT id FROM teams WHERE name = ? COLLATE NOCASE ORDER BY created_at LIMIT 1'),
    insertTeam: db.prepare('INSERT INTO teams (id, name, tag, logo_v, logo_ext, created_at, updated_at) VALUES (?, ?, ?, 0, \'\', ?, ?)'),
    updateTeam: db.prepare('UPDATE teams SET name = ?, tag = ?, updated_at = ? WHERE id = ?'),
    clearPlayers: db.prepare('DELETE FROM team_players WHERE team_id = ?'),
    insertPlayer: db.prepare('INSERT INTO team_players (team_id, slot, name, position, is_captain) VALUES (?, ?, ?, ?, ?)'),
    setLogo: db.prepare('UPDATE teams SET logo_v = ?, logo_ext = ? WHERE id = ?'),
    tournament: db.prepare('SELECT id, name FROM tournaments WHERE id = ?'),
    insertTournament: db.prepare(
      'INSERT INTO tournaments (id, name, status, format, best_of, note, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ),
    updateTournament: db.prepare(
      'UPDATE tournaments SET name = ?, status = ?, format = ?, best_of = ?, note = ?, updated_at = ? WHERE id = ?'
    ),
    clearMatches: db.prepare('DELETE FROM matches WHERE tournament_id = ?'),
    clearRoster: db.prepare('DELETE FROM tournament_teams WHERE tournament_id = ?'),
    onAir: db.prepare('SELECT 1 AS n FROM live_match l JOIN matches m ON m.id = l.match_id WHERE m.tournament_id = ?'),
    insertRoster: db.prepare('INSERT OR IGNORE INTO tournament_teams (tournament_id, team_id, seed, added_at) VALUES (?, ?, ?, ?)'),
    insertMatch: db.prepare(
      `INSERT INTO matches
        (id, tournament_id, bracket, round, slot, team_a_id, team_b_id, best_of,
         status, score_a, score_b, winner_id, is_bye,
         next_round, next_slot, next_side, next_bracket,
         loser_round, loser_slot, loser_side, loser_bracket, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ),
    insertGame: db.prepare(
      `INSERT INTO games
        (id, match_id, game_no, blue_team_id, red_team_id, blue_name, red_name,
         draft_locked, winner, started_at, updated_at, sides_swapped, ended_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ),
    insertSlot: db.prepare('INSERT OR IGNORE INTO game_slots (game_id, side, kind, idx, hero, lane) VALUES (?, ?, ?, ?, ?, ?)'),
    insertGamePlayer: db.prepare('INSERT OR IGNORE INTO game_players (game_id, side, idx, name) VALUES (?, ?, ?, ?)')
  };

  const localTeam = (team: BackupTeam): string | null => {
    const byId = q.teamById.get(team.id) as Row | undefined;
    if (byId) return String(byId.id);
    const byName = q.teamByName.get(team.name) as Row | undefined;
    return byName ? String(byName.id) : null;
  };

  return {
    preview(data: BackupData): TournamentFilePreview | null {
      const t = data.tournaments[0];
      if (!t) return null;
      const here = q.tournament.get(t.id) as Row | undefined;
      return {
        name: t.name,
        teams: data.teams.length,
        teamsHere: data.teams.filter((team) => localTeam(team) !== null).length,
        matches: data.matches.length,
        games: data.games.length,
        sameId: here ? { id: String(here.id), name: String(here.name) } : null
      };
    },

    importFile(data: BackupData, mode: ImportMode, targetId?: string): ImportResult {
      const t = data.tournaments[0];
      if (!t) return { error: 'That file has no tournament in it', status: 400 };
      if (mode === 'replace') {
        if (!targetId || !q.tournament.get(targetId)) return { error: 'Choose the tournament to replace', status: 404 };
        // Its live match pointer would quietly go (ON DELETE SET NULL) while the overlay still shows it.
        if (q.onAir.get(targetId)) return { error: 'A match of that tournament is on air. Take it off air first.', status: 409 };
      }

      const now = Date.now();
      const report: TournamentImportReport = {
        tournamentId: '', mode, teamsAdded: 0, teamsUpdated: 0, matches: 0, games: 0, logosWritten: 0
      };
      const teamMap = new Map<string, string>();   // file team id -> this PC's team id
      const matchMap = new Map<string, string>();
      const mapTeam = (id: string | null): string | null => (id ? teamMap.get(id) ?? null : null);

      db.exec('BEGIN');
      try {
        data.teams.forEach((team) => {
          let id = localTeam(team);
          if (id) {
            q.updateTeam.run(team.name, team.tag, now, id);
            report.teamsUpdated += 1;
          } else {
            id = team.id;
            q.insertTeam.run(id, team.name, team.tag, team.createdAt, now);
            report.teamsAdded += 1;
          }
          q.clearPlayers.run(id);
          sanitizeRoster(team.players).forEach((p) => q.insertPlayer.run(id, p.slot, p.name, p.position, p.isCaptain ? 1 : 0));
          teamMap.set(team.id, id);
        });

        let tid: string;
        if (mode === 'replace') {
          tid = targetId as string;
          q.clearMatches.run(tid);   // games, draft slots and players go with them (CASCADE)
          q.clearRoster.run(tid);
          q.updateTournament.run(t.name, t.status, t.format, t.bestOf, t.note, now, tid);
        } else {
          tid = q.tournament.get(t.id) ? newId('tournament') : t.id;
          q.insertTournament.run(tid, t.name, t.status, t.format, t.bestOf, t.note, t.createdAt, now);
        }
        report.tournamentId = tid;

        t.teams.forEach((e) => {
          const id = mapTeam(e.teamId);
          if (id) q.insertRoster.run(tid, id, e.seed, e.addedAt);
        });

        data.matches.forEach((m) => {
          const id = newId('match');
          matchMap.set(m.id, id);
          q.insertMatch.run(
            id, tid, m.bracket, m.round, m.slot, mapTeam(m.teamAId), mapTeam(m.teamBId), m.bestOf,
            m.status, m.scoreA, m.scoreB, mapTeam(m.winnerId), m.isBye ? 1 : 0,
            m.nextRound, m.nextSlot, m.nextSide, m.nextBracket,
            m.loserRound, m.loserSlot, m.loserSide, m.loserBracket, m.createdAt
          );
          report.matches += 1;
        });

        data.games.forEach((g) => {
          const matchId = matchMap.get(g.matchId);
          if (!matchId) return;
          const id = newId('game');
          q.insertGame.run(
            id, matchId, g.gameNo, mapTeam(g.blueTeamId) ?? g.blueTeamId, mapTeam(g.redTeamId) ?? g.redTeamId,
            g.blueName, g.redName, g.draftLocked ? 1 : 0, g.winner, g.startedAt, g.updatedAt,
            g.sidesSwapped === true ? 1 : g.sidesSwapped === false ? 0 : null, g.endedAt ?? null
          );
          g.slots.forEach((s) => q.insertSlot.run(id, s.side, s.kind, s.idx, s.hero, s.lane || ''));
          (g.players || []).forEach((p) => q.insertGamePlayer.run(id, p.side, p.idx, p.name));
          report.games += 1;
        });

        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        return { error: `Nothing was imported, and nothing changed: ${(error as Error).message}`, status: 409 };
      }

      // Pictures after the database: a failed transaction must leave no file touched.
      fs.mkdirSync(LOGO_DIR, { recursive: true });
      const root = path.resolve(USER_MEDIA_DIR) + path.sep;
      Object.entries(data.logos).forEach(([fileId, image]) => {
        const id = teamMap.get(fileId);
        if (!id || !isTeamLogoId(id)) return;
        const target = path.resolve(teamLogoFilePath(id, image.ext));
        if (!target.startsWith(root)) return;
        removeTeamLogoFiles(id);
        fs.writeFileSync(target, Buffer.from(image.bytes, 'base64'));
        // v = when it was written, so browsers and OBS fetch the new picture
        q.setLogo.run(Date.now(), image.ext, id);
        report.logosWritten += 1;
      });

      return { report };
    }
  };
}
