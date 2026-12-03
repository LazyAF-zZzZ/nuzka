// สำรองข้อมูลแล้วกู้คืน ต้องได้ของเดิมกลับมาครบ
//
// เทสต์ที่สำคัญที่สุดคือการวนกลับ: เก็บ -> ล้างทิ้ง -> กู้ -> เทียบกับของเดิม
// ฟีเจอร์สำรองข้อมูลที่กู้ได้ไม่ครบ แย่กว่าไม่มีเลย เพราะคนจะเชื่อมันแล้วไม่สำรองทางอื่น

import test from 'node:test';
import assert from 'node:assert';
import fs from 'fs';
import os from 'os';
import path from 'path';

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rov-backup-'));
process.env.ROV_USER_DATA_DIR = path.join(TMP, 'data');
process.env.ROV_USER_MEDIA_DIR = path.join(TMP, 'media');
process.env.CONTROL_TOKEN = '';

const { LOGO_DIR, teamLogoFilePath, skinFilePath } = require('../server/domain/media') as
  typeof import('../server/domain/media');

import { openDatabase } from '../server/store/db';
import { createTeamStore } from '../server/store/teams';
import { createTournamentStore } from '../server/store/tournaments';
import { createMatchStore } from '../server/store/matches';
import { createGameStore } from '../server/store/games';
import { createBackupStore } from '../server/store/backup';
import { readBackup } from '../server/domain/backup';
import { defaultState } from '../server/domain/match';
import { heroesData } from '../server/domain/heroes';
import { must } from './helpers';

const PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(32, 7)
]);

test.after(() => {
  try { fs.rmSync(TMP, { recursive: true, force: true }); } catch { /* ระบบเก็บเอง */ }
});

function build() {
  const db = openDatabase(':memory:');
  const teams = createTeamStore(db);
  const tournaments = createTournamentStore(db, teams);
  const games = createGameStore(db);
  const matches = createMatchStore(db, tournaments, games);
  const backup = createBackupStore(db);
  return { db, teams, tournaments, games, matches, backup };
}

// สร้างงานหนึ่งชุดที่มีของครบทุกชนิดที่ต้องรอด
function populate(s: ReturnType<typeof build>) {
  const tournament = must(s.tournaments.create({
    name: 'Season Cup', format: 'single_elim', bestOf: 3, note: 'the big one'
  }).tournament);

  const ids: string[] = [];
  ['FW', 'EA', 'BAC', 'TAL'].forEach((name, i) => {
    const team = must(s.teams.create({
      name,
      tag: name.slice(0, 3),
      players: [
        { name: `${name}-P1`, position: 'jungle', isCaptain: true },
        { name: `${name}-P2`, position: 'midlane' }
      ]
    }).team);
    ids.push(team.id);
    s.tournaments.addTeam(tournament.id, team.id, i);
  });

  must(s.matches.generate(tournament.id).matches);
  const first = must(s.matches.list(tournament.id).filter((m) => m.round === 1)[0]);
  must(s.matches.setResult(first.id, 2, 1).match);

  // ดราฟต์จริงหนึ่งเกม
  const game = s.games.ensure(first.id, 1, {
    blueTeamId: first.teamAId, redTeamId: first.teamBId, blueName: 'FW', redName: 'EA'
  });
  s.games.captureDraft(game.id, {
    ...defaultState,
    teamBlue: {
      ...defaultState.teamBlue,
      name: 'FW',
      picks: heroesData.heroes.slice(0, 5),
      bans: heroesData.heroes.slice(20, 24)
    },
    teamRed: {
      ...defaultState.teamRed,
      name: 'EA',
      picks: heroesData.heroes.slice(5, 10),
      bans: heroesData.heroes.slice(24, 28)
    }
  });

  // โลโก้จริงหนึ่งไฟล์
  fs.mkdirSync(LOGO_DIR, { recursive: true });
  const withLogo = must(ids[0]);
  fs.writeFileSync(teamLogoFilePath(withLogo, 'png'), PNG);
  // setLogo ไม่ใช่ update: update เป็นการเขียนทับทั้งทีมแบบ PUT
  // ส่งไปแค่โลโก้ รายชื่อผู้เล่นจะถูกล้างไปด้วย (ตั้งใจ มีผู้เรียกที่เดียวคือฟอร์มทั้งใบ)
  s.teams.setLogo(withLogo, { v: 3, ext: 'png' });

  return { tournament, ids, matchId: first.id, gameId: game.id, logoTeam: withLogo };
}

test('a backup carries every kind of record the app keeps', () => {
  const s = build();
  const made = populate(s);

  const file = s.backup.exportAll('2.0.0-beta');

  assert.strictEqual(file.kind, 'full');
  assert.strictEqual(file.data.teams.length, 4);
  assert.strictEqual(file.data.tournaments.length, 1);
  assert.ok(file.data.matches.length >= 3, 'the bracket is in there');
  assert.ok(file.data.games.length >= 1);

  const team = must(file.data.teams.find((t) => t.id === made.logoTeam));
  assert.strictEqual(team.players.length, 5, 'roster slots are padded to five, as stored');
  assert.strictEqual(must(team.players[0]).name, 'FW-P1');
  assert.strictEqual(must(team.players[0]).position, 'jungle');
  assert.strictEqual(must(team.players[0]).isCaptain, true);

  const tournament = must(file.data.tournaments[0]);
  assert.strictEqual(tournament.teams.length, 4, 'seeding survives');

  const drafted = must(file.data.games.find((g) => g.slots.length > 0));
  assert.strictEqual(drafted.slots.length, 18, 'a full draft is 18 slots');
  assert.ok(drafted.draftLocked, 'and it is marked locked');

  // รูปเดินทางไปกับไฟล์ ไม่ใช่ชี้ไปที่ path บนเครื่องเดิม
  const logo = must(file.data.logos[made.logoTeam]);
  assert.strictEqual(logo.ext, 'png');
  assert.strictEqual(Buffer.from(logo.bytes, 'base64').toString('hex'), PNG.toString('hex'));

  s.db.close();
});

// วนกลับให้ครบวง: นี่คือคำถามเดียวที่ผู้ใช้สนใจจริงๆ
test('a backup restores onto an empty machine and nothing is missing', () => {
  const source = build();
  const made = populate(source);
  const file = source.backup.exportAll('2.0.0-beta');
  const before = {
    teams: source.teams.list().map((t) => `${t.id}:${t.name}:${t.tag}`).sort(),
    matches: source.matches.list(made.tournament.id)
      .map((m) => `${m.bracket}/${m.round}/${m.slot}:${m.scoreA}-${m.scoreB}:${m.status}`).sort(),
    slots: source.games.forMatch(made.matchId)
      .flatMap((g) => g.slots.map((sl) => `${g.gameNo}:${sl.side}:${sl.kind}:${sl.idx}:${sl.hero}`)).sort()
  };
  source.db.close();

  // เครื่องใหม่ ว่างเปล่า และผ่านตัวอ่านไฟล์เหมือนที่ผู้ใช้นำเข้าจริง
  const target = build();
  const parsed = must(readBackup(JSON.parse(JSON.stringify(file))).file);
  const report = target.backup.restore(parsed);

  assert.strictEqual(report.teamsAdded, 4);
  assert.strictEqual(report.tournamentsAdded, 1);
  assert.ok(report.matchesAdded >= 3);
  assert.ok(report.gamesAdded >= 1);
  assert.strictEqual(report.logosWritten, 1);

  const after = {
    teams: target.teams.list().map((t) => `${t.id}:${t.name}:${t.tag}`).sort(),
    matches: target.matches.list(made.tournament.id)
      .map((m) => `${m.bracket}/${m.round}/${m.slot}:${m.scoreA}-${m.scoreB}:${m.status}`).sort(),
    slots: target.games.forMatch(made.matchId)
      .flatMap((g) => g.slots.map((sl) => `${g.gameNo}:${sl.side}:${sl.kind}:${sl.idx}:${sl.hero}`)).sort()
  };

  assert.deepStrictEqual(after.teams, before.teams, 'every team came back, ids and all');
  assert.deepStrictEqual(after.matches, before.matches, 'the bracket and its results came back');
  assert.deepStrictEqual(after.slots, before.slots, 'and every recorded draft slot');

  // ไฟล์โลโก้ถูกเขียนลงที่ที่หน้าเว็บจะไปหาจริง
  const written = fs.readFileSync(teamLogoFilePath(made.logoTeam, 'png'));
  assert.strictEqual(written.toString('hex'), PNG.toString('hex'));

  target.db.close();
});

// นำเข้าไฟล์เดิมซ้ำ ต้องไม่ได้ทุกอย่างสองชุด
test('restoring the same backup twice does not duplicate anything', () => {
  const s = build();
  populate(s);
  const file = must(readBackup(JSON.parse(JSON.stringify(s.backup.exportAll('x')))).file);

  const fresh = build();
  fresh.backup.restore(file);
  const second = fresh.backup.restore(file);

  assert.strictEqual(second.teamsAdded, 0);
  assert.strictEqual(second.teamsSkipped, 4, 'the second pass recognised them all');
  assert.strictEqual(second.tournamentsAdded, 0);
  assert.strictEqual(fresh.teams.list().length, 4, 'still four teams, not eight');

  s.db.close();
  fresh.db.close();
});

// กู้แบบรวม ต้องไม่ทับงานที่ทำอยู่
test('merge keeps what is already here', () => {
  const s = build();
  populate(s);
  const file = must(readBackup(JSON.parse(JSON.stringify(s.backup.exportAll('x')))).file);
  s.db.close();

  const target = build();
  const mine = must(target.teams.create({ name: 'MY OWN TEAM' }).team);
  target.backup.restore(file);

  assert.ok(target.teams.get(mine.id), 'my team is still here');
  assert.strictEqual(target.teams.list().length, 5, 'four imported plus mine');
  target.db.close();
});

// A merge after the operator changed a logo must keep the new logo. The backup's old one
// once replaced it, and with a different extension the team pointed at a deleted file.
test('merge never replaces the logo or background of what is already here', () => {
  const s = build();
  const made = populate(s);
  const file = must(readBackup(JSON.parse(JSON.stringify(s.backup.exportAll('x')))).file);
  // The backup also carries an overlay background.
  file.data.skins = { ...file.data.skins, overlayTop1080: { ext: 'png', bytes: PNG.toString('base64') } };
  s.db.close();
  fs.rmSync(LOGO_DIR, { recursive: true, force: true });

  // This PC already has the team, with a newer logo of another type, and its own background.
  const target = build();
  const restoredOnce = target.backup.restore(file);
  assert.strictEqual(restoredOnce.logosWritten, 1);
  assert.strictEqual(restoredOnce.skinsWritten, 1, 'a background missing here is added');
  fs.rmSync(teamLogoFilePath(made.logoTeam, 'png'));
  const newer = Buffer.from('newer logo');
  fs.writeFileSync(teamLogoFilePath(made.logoTeam, 'jpg'), newer);
  target.teams.setLogo(made.logoTeam, { v: 9, ext: 'jpg' });
  const background = skinFilePath('overlayTop1080', 'png');
  fs.writeFileSync(background, 'mine');

  const report = target.backup.restore(file);

  assert.strictEqual(report.logosWritten, 0);
  assert.strictEqual(report.skinsWritten, 0);
  assert.deepStrictEqual(fs.readFileSync(teamLogoFilePath(made.logoTeam, 'jpg')), newer, 'the newer logo is untouched');
  assert.ok(!fs.existsSync(teamLogoFilePath(made.logoTeam, 'png')), 'the old logo did not come back');
  assert.strictEqual(fs.readFileSync(background, 'utf8'), 'mine', 'my background is untouched');
  target.db.close();
});

// ถ้าเขียนฐานล้มกลางทาง ต้องไม่เหลืออะไรค้าง
//
// การกู้ที่สำเร็จครึ่งเดียวคือสิ่งที่ต้องมานั่งแกะตอนงานกำลังจะเริ่ม
// ซึ่งแย่กว่าการกู้ไม่สำเร็จเลยแล้วรู้ตัวทันที
test('a restore that fails partway leaves the database untouched', () => {
  const s = build();
  populate(s);
  const file = must(readBackup(JSON.parse(JSON.stringify(s.backup.exportAll('x')))).file);
  s.db.close();

  const target = build();
  const mine = must(target.teams.create({ name: 'KEEP ME' }).team);

  // The last team in the file lists the same player slot twice: its second insert hits
  // the PRIMARY KEY after the other teams are already written.
  const last = must(file.data.teams[file.data.teams.length - 1]);
  const twice = { ...last, players: [...last.players, must(last.players[0])] };
  const broken = {
    ...file,
    data: { ...file.data, teams: [...file.data.teams.slice(0, -1), twice] }
  };

  assert.throws(() => target.backup.restore(broken), /UNIQUE|constraint/i);

  // The teams written before the failure must be rolled back too.
  assert.ok(target.teams.get(mine.id), 'my data is still here');
  assert.strictEqual(target.teams.list().length, 1, 'nothing from the file stayed');
  target.db.close();
});

// ฝั่งที่ลงเล่นจริงกับผู้เล่นในแต่ละแถว เป็นข้อมูลที่สถิติรายทีมใช้ และเก็บได้แค่ตอนดราฟต์
// กู้คืนแล้วหายเมื่อไหร่ คือหายตลอดไป เพราะไม่มีที่ไหนให้คิดย้อนหลังได้อีก
test('the side played and the players in each row survive a backup and restore', () => {
  const source = build();
  const made = populate(source);

  // ดราฟต์เดิมเล่นบนจอที่สลับฝั่ง: EA ขึ้นน้ำเงิน FW ขึ้นแดง พร้อมชื่อผู้เล่นจริง
  source.games.captureDraft(made.gameId, {
    ...defaultState,
    teamBlue: {
      ...defaultState.teamBlue,
      name: 'EA',
      picks: heroesData.heroes.slice(5, 10),
      bans: heroesData.heroes.slice(24, 28),
      players: ['EA-1', 'EA-2', 'EA-3', 'EA-4', 'EA-5']
    },
    teamRed: {
      ...defaultState.teamRed,
      name: 'FW',
      picks: heroesData.heroes.slice(0, 5),
      bans: heroesData.heroes.slice(20, 24),
      players: ['FW-1', 'FW-2', 'FW-3', 'FW-4', 'FW-5']
    }
  });
  assert.strictEqual(must(source.games.get(made.gameId)).sidesSwapped, true);
  const players = (s: ReturnType<typeof build>) =>
    s.games.playersFor(made.gameId).map((p) => `${p.side}:${p.idx}:${p.name}`).sort();
  const before = players(source);
  assert.strictEqual(before.length, 10);
  assert.ok(before.includes('blue:0:FW-1'), 'FW is recorded on its frozen side, not the side it was shown on');

  const file = source.backup.exportAll('x');
  source.db.close();

  const target = build();
  target.backup.restore(must(readBackup(JSON.parse(JSON.stringify(file))).file));
  assert.strictEqual(must(target.games.get(made.gameId)).sidesSwapped, true, 'the side played survives');
  assert.deepStrictEqual(players(target), before, 'and so does every player in every row');
  target.db.close();
});

// ไฟล์สำรองที่ทำก่อนมีสองช่องนี้ ต้องยังกู้ได้ และต้องไม่เดาฝั่งให้
test('a backup made before sides and players were recorded still restores, with the side unknown', () => {
  const source = build();
  const made = populate(source);
  const raw = JSON.parse(JSON.stringify(source.backup.exportAll('x'))) as { data: { games: Record<string, unknown>[] } };
  source.db.close();
  raw.data.games.forEach((g) => { delete g.sidesSwapped; delete g.players; });

  const target = build();
  const report = target.backup.restore(must(readBackup(raw).file));
  assert.ok(report.gamesAdded >= 1);
  assert.strictEqual(must(target.games.get(made.gameId)).sidesSwapped, null, 'unknown, not guessed');
  assert.deepStrictEqual(target.games.playersFor(made.gameId), []);
  target.db.close();
});
