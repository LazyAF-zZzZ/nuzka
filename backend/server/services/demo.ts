// งานตัวอย่าง ("Try with demo teams") และวงแหวนตั้งค่าบนหน้า Home ของ Nuzka 4
//
// งานตัวอย่าง = ทัวร์นาเมนต์หนึ่งรายการ แปดทีมพร้อมโลโก้และผู้เล่น สายแข่งที่จับแล้ว
// และคู่แรกที่เล่นจบ 2-0 พร้อมดราฟต์สองเกม คนใหม่ลองกดได้ทุกปุ่มโดยไม่เสี่ยงกับงานจริง
//
// "เป็นของตัวอย่าง" จำด้วย id ใน setup.json ไม่ใช่ด้วยชื่อ เพราะชื่อทีมซ้ำกันได้
// ผู้ใช้อาจมีทีมชื่อ Tigers ของจริงอยู่แล้ว ลบตามชื่อ = ลบของจริงทิ้ง

import fs from 'fs';
import path from 'path';
import { PUBLIC_DIR } from '../config';
import type { Stores } from '../store/index';
import type { Tournament } from '../store/tournaments';
import { readSetup, setDemo } from '../store/setup';
import { soundStatus } from './sound-pages';
import type { DemoIds } from '../store/setup';
import { LOGO_DIR, teamLogoFilePath, removeTeamLogoFiles } from '../domain/media';
import { POSITIONS } from '../domain/position';
import { defaultState } from '../domain/match';
import { heroesData } from '../domain/heroes';

// โลโก้ของทีมตัวอย่างมากับตัวแอพ (ไม่ใช่ของที่ผู้ใช้อัปโหลด pack.ps1 จึงส่งไปด้วย)
export const DEMO_LOGO_DIR = path.join(PUBLIC_DIR, 'images', 'demo');

export const DEMO_NAME = 'Demo Cup';
export const DEMO_TEAMS: ReadonlyArray<{ name: string; tag: string }> = [
  { name: 'Tigers', tag: 'TG' }, { name: 'Falcons', tag: 'FC' },
  { name: 'Night Owls', tag: 'NO' }, { name: 'Comets', tag: 'CM' },
  { name: 'Sharks', tag: 'SH' }, { name: 'Wolves', tag: 'WV' },
  { name: 'Dragons', tag: 'DR' }, { name: 'Pandas', tag: 'PD' }
];
const HANDLES = ['Ace', 'Blaze', 'Comet', 'Dash', 'Echo'];

export interface SetupStatus {
  eventMade: boolean;
  teamsAdded: boolean;
  lookPicked: boolean;
  // กราฟิกดราฟต์รายงานตัวจากใน OBS ตอนนี้ หรือเคยรายงานแล้ว (S1, services/sound-pages.ts)
  // จำไว้ใน setup.json: ปิด OBS ไปแล้วขั้นนี้ยังเสร็จอยู่ เหมือน lookPicked
  // ยังไม่เคยเห็น = null ("ยังไม่ได้ตรวจ") ไม่ใช่ false: OBS อาจแค่ยังไม่ได้เปิด
  graphicsInObs: boolean | null;
  demo: { tournamentId: string; name: string; teams: number } | null;
}

// งานตัวอย่างที่ยังอยู่จริง ผู้ใช้อาจลบทัวร์นาเมนต์หรือทีมไปเองแล้ว
function liveDemo(stores: Stores): DemoIds | null {
  const demo = readSetup().demo;
  if (!demo) return null;
  const teamIds = demo.teamIds.filter((id) => stores.teams.get(id));
  if (!stores.tournaments.get(demo.tournamentId) && teamIds.length === 0) return null;
  return { tournamentId: demo.tournamentId, teamIds };
}

// งานที่หน้า Home แสดง (ShellPages.cs LoadAsync): งานที่ออกอากาศอยู่ ไม่งั้นงานล่าสุดที่ยังแข่ง ไม่งั้นงานล่าสุด
function homeEvent(stores: Stores): Tournament | null {
  const events = stores.tournaments.list();
  const liveId = stores.liveMatch.get().matchId;
  const onAir = liveId ? stores.matches.get(liveId)?.tournamentId : undefined;
  const newest = (list: Tournament[]): Tournament | null =>
    list.reduce<Tournament | null>((best, t) => (!best || t.updatedAt > best.updatedAt ? t : best), null);
  return events.find((t) => t.id === onAir) ?? newest(events.filter((t) => t.status === 'active')) ?? newest(events);
}

export function setupStatus(stores: Stores): SetupStatus {
  const demo = liveDemo(stores);
  const tournament = demo ? stores.tournaments.get(demo.tournamentId) : null;
  return {
    eventMade: stores.tournaments.list().length > 0,
    // ทีมในงาน ไม่ใช่ในรายชื่อทีม: มีทีมในรายชื่อแต่งานว่าง สายแข่งยังจับไม่ได้
    teamsAdded: (homeEvent(stores)?.teamCount ?? 0) >= 2,
    lookPicked: readSetup().lookPicked,
    graphicsInObs: readSetup().obsSeen || soundStatus().graphicsInObs || null,
    demo: demo ? { tournamentId: demo.tournamentId, name: tournament?.name ?? DEMO_NAME, teams: demo.teamIds.length } : null
  };
}

export type DemoResult = { demo: DemoIds; error?: undefined } | { error: string; demo?: undefined };

export function createDemo(stores: Stores): DemoResult {
  if (liveDemo(stores)) return { error: 'The demo is already loaded.' };

  const made = stores.tournaments.create({ name: DEMO_NAME, format: 'single_elim', bestOf: 3 });
  if (made.error !== undefined) return { error: made.error };
  const tournamentId = made.tournament.id;
  const teamIds: string[] = [];
  // จดไว้ก่อนสร้างทีม ถ้าพังกลางทาง "Remove demo" ยังเก็บกวาดของที่สร้างไปแล้วได้
  setDemo({ tournamentId, teamIds });

  try {
    DEMO_TEAMS.forEach(({ name, tag }, i) => {
      const players = HANDLES.map((handle, slot) => ({
        name: `${tag} ${handle}`, position: POSITIONS[slot], isCaptain: slot === 0
      }));
      const created = stores.teams.create({ name, tag, players });
      if (created.error !== undefined) throw new Error(created.error);
      const id = created.team.id;
      teamIds.push(id);
      setDemo({ tournamentId, teamIds });

      // ไม่มีไฟล์โลโก้ (ลบออกจากโฟลเดอร์แอพ) ก็ยังได้ทีม แค่ไม่มีโลโก้
      const logo = path.join(DEMO_LOGO_DIR, `${tag.toLowerCase()}.png`);
      if (fs.existsSync(logo)) {
        fs.mkdirSync(LOGO_DIR, { recursive: true });
        fs.copyFileSync(logo, teamLogoFilePath(id, 'png'));
        stores.teams.setLogo(id, { v: Date.now(), ext: 'png' });
      }
      const added = stores.tournaments.addTeam(tournamentId, id, i + 1);
      if (added.error !== undefined) throw new Error(added.error);
    });

    const drawn = stores.matches.generate(tournamentId);
    if (drawn.error !== undefined) throw new Error(drawn.error);

    // คู่แรกเล่นจบ 2-0 พร้อมดราฟต์ครบสองเกม สถิติและผลล่าสุดจึงมีอะไรให้ดู
    const first = stores.matches.list(tournamentId).find((m) => m.round === 1 && m.teamAId && m.teamBId);
    if (first) {
      const frozen = stores.games.forMatch(first.id)[0];
      const heroes = heroesData.heroes;
      [0, 1].forEach((n) => {
        const game = stores.games.ensure(first.id, n + 1, {
          blueTeamId: frozen?.blueTeamId ?? first.teamAId, redTeamId: frozen?.redTeamId ?? first.teamBId,
          blueName: frozen?.blueName ?? '', redName: frozen?.redName ?? ''
        });
        const pick = (from: number, count: number): string[] => heroes.slice(from + n * 18, from + n * 18 + count);
        stores.games.captureDraft(game.id, {
          ...defaultState,
          teamBlue: { ...defaultState.teamBlue, name: game.blueName, picks: pick(0, 5), bans: pick(10, 4) },
          teamRed: { ...defaultState.teamRed, name: game.redName, picks: pick(5, 5), bans: pick(14, 4) }
        });
        stores.games.setWinner(game.id, 'blue');
      });
      stores.matches.setResult(first.id, 2, 0);
    }
  } catch (error) {
    removeDemo(stores);
    return { error: `Could not make the demo: ${(error as Error).message}` };
  }
  return { demo: { tournamentId, teamIds } };
}

// ลบเฉพาะของที่จดไว้ว่าเป็นงานตัวอย่าง ของที่ผู้ใช้ลบไปเองแล้วนับเป็น "หายแล้ว" ไม่ใช่ความผิดพลาด
export function removeDemo(stores: Stores): { tournament: boolean; teams: number } {
  const demo = readSetup().demo;
  if (!demo) return { tournament: false, teams: 0 };
  const tournament = stores.tournaments.remove(demo.tournamentId).error === undefined;
  let teams = 0;
  demo.teamIds.forEach((id) => {
    if (!stores.teams.get(id)) return;
    // ลบไฟล์ก่อนแถว เหมือน DELETE /api/teams/:id ไม่งั้นไฟล์โลโก้กลายเป็นขยะกำพร้า
    removeTeamLogoFiles(id);
    if (stores.teams.remove(id).error === undefined) teams += 1;
  });
  setDemo(null);
  return { tournament, teams };
}
