// การ์ด Sound (S1): สามช่อง Pick, Ban, Last 10 seconds
//
//   GET    /api/sounds            ไฟล์ที่จะเล่นตอนนี้ (url มี ?v=<mtime>-<size>), สถานะแต่ละช่อง, โฟลเดอร์, กราฟิกที่มีเสียง
//   GET    /api/sounds/status     หน้ากราฟิกที่รายงานตัว: เสียงเปิดไหม ซ้ำไหม คำตัดสิน (services/sound-pages.ts)
//   POST   /api/sounds/settings   { modes?, graphic? } ผ่าน sanitizeSfx
//   POST   /api/sounds/reload     บอกทุกหน้าให้โหลดเสียงใหม่ (ไฟล์ที่วางเองผ่าน Open folder)
//   POST   /api/sounds/test       { name } เล่นเสียงนั้นบนหน้า OBS ที่มีเสียง
//   POST   /api/sounds/:slot      ไฟล์ดิบ mp3/wav ช่องนั้นเปลี่ยนเป็น "ไฟล์ของฉัน"
//   DELETE /api/sounds/:slot      ลบไฟล์ของผู้ใช้ ช่องนั้นกลับเป็นเสียงของ Nuzka
//
// แอพไม่เคยคัดลอกไฟล์เอง ส่งมาที่นี่ที่เดียว การตรวจกับ soundsChanged จึงอยู่ที่เดียว
// ชื่อไฟล์มาจากตาราง SOUND_KEYS เสมอ ไม่เคยมาจาก request

import express, { Router } from 'express';
import type { Request, Response } from 'express';
import {
  findSounds, ensureSoundDir, lastRescuedSounds, soundSlots, soundExtOf, saveUserSound, removeUserSound, SOUND_MAX_BYTES
} from '../domain/media';
import { sanitizeSfx, SFX_KEYS } from '../domain/settings';
import type { SfxKey } from '../domain/settings';
import { getState, emitState, broadcast } from '../store/live-state';
import { soundStatus, sendSoundTest } from '../services/sound-pages';
import { requireControl } from './auth';

const isSlot = (value: unknown): value is SfxKey => SFX_KEYS.includes(value as SfxKey);

function soundsReply(): unknown {
  const sfx = getState().sfx;
  return {
    dir: ensureSoundDir(),
    sounds: findSounds(sfx.modes),
    slots: soundSlots(sfx.modes),
    graphic: sfx.graphic ?? 'overlay',
    rescued: lastRescuedSounds()
  };
}

// ทุกหน้าที่เปิดอยู่โหลดเสียงใหม่จาก /api/sounds (RovSfx.reload) OBS ไม่ต้อง refresh
function soundsChanged(): void {
  broadcast('soundsChanged');
}

function setModes(modes: Partial<Record<SfxKey, string>>): void {
  const state = getState();
  state.sfx = sanitizeSfx({ ...state.sfx, modes: { ...state.sfx.modes, ...modes } });
  emitState();
}

export function soundRoutes(): Router {
  const router = express.Router();

  // หน้า /sfx-test กับ overlay ใช้ตอบว่าจะเล่นไฟล์ไหน และแอพใช้วาดการ์ด
  router.get('/api/sounds', (_req, res) => {
    res.json(soundsReply());
  });

  router.get('/api/sounds/status', (_req, res) => {
    res.json(soundStatus());
  });

  router.post('/api/sounds/settings', requireControl, express.json(), (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as { modes?: unknown; graphic?: unknown };
    const state = getState();
    const before = JSON.stringify(state.sfx.modes ?? {});
    // ค่าที่ใช้ไม่ได้ทิ้งก่อนรวม ช่องนั้นจึงคงโหมดเดิม ไม่ใช่ถอยกลับไปเป็นค่าที่เดาเอา
    const modes = { ...state.sfx.modes, ...sanitizeSfx({ modes: body.modes }).modes };
    state.sfx = sanitizeSfx({ ...state.sfx, modes, graphic: sanitizeSfx({ graphic: body.graphic }).graphic ?? state.sfx.graphic });
    emitState();
    if (JSON.stringify(state.sfx.modes ?? {}) !== before) soundsChanged();
    res.json(soundsReply());
  });

  router.post('/api/sounds/reload', requireControl, (_req, res) => {
    soundsChanged();
    res.json(soundsReply());
  });

  router.post('/api/sounds/test', requireControl, express.json(), (req, res) => {
    const name = (req.body as { name?: unknown } | undefined)?.name;
    if (!isSlot(name)) {
      res.status(400).json({ error: 'Unknown sound' });
      return;
    }
    res.json(sendSoundTest(name));
  });

  // ไม่ดู content-type: ชนิดไฟล์ตัดสินจาก magic bytes ใน soundExtOf เท่านั้น
  router.post('/api/sounds/:slot', requireControl, express.raw({ type: () => true, limit: SOUND_MAX_BYTES }),
    async (req: Request, res: Response) => {
      const slot = req.params.slot;
      if (!isSlot(slot)) {
        res.status(400).json({ error: 'Unknown sound slot' });
        return;
      }
      const body = req.body as unknown;
      if (!Buffer.isBuffer(body) || body.length === 0) {
        res.status(400).json({ error: 'Empty upload' });
        return;
      }
      const ext = soundExtOf(body);
      if (!ext) {
        res.status(415).json({ error: 'Use an MP3 or WAV file' });
        return;
      }
      try {
        await saveUserSound(slot, ext, body);
      } catch (error) {
        res.status(500).json({ error: `Could not save the sound: ${(error as Error).message}` });
        return;
      }
      setModes({ [slot]: 'file' });
      soundsChanged();
      res.json(soundsReply());
    });

  router.delete('/api/sounds/:slot', requireControl, async (req: Request, res: Response) => {
    const slot = req.params.slot;
    if (!isSlot(slot)) {
      res.status(400).json({ error: 'Unknown sound slot' });
      return;
    }
    try {
      await removeUserSound(slot);
    } catch (error) {
      res.status(500).json({ error: `Could not remove the sound: ${(error as Error).message}` });
      return;
    }
    setModes({ [slot]: 'nuzka' });
    soundsChanged();
    res.json(soundsReply());
  });

  return router;
}
