// Heroes the operator adds (B3; rules in domain/heroes.ts).
//
// GET /api/heroes (api-state.ts) still lists every hero; this adds which of them are the
// operator's own, adding one, and removing one. Pages that cache the hero list hear
// dataChanged with topic 'heroes' and fetch it again.

import express, { Router } from 'express';
import { addUserHero, removeUserHero, userHeroNames, HERO_PICTURE_MAX_BYTES, HERO_ICON_MAX_BYTES } from '../domain/heroes';
import { requireControl } from './auth';
import { notifyData } from '../services/sync';

export function heroRoutes(): Router {
  const router = express.Router();
  const pictureJson = express.json({ limit: Math.ceil((HERO_PICTURE_MAX_BYTES + HERO_ICON_MAX_BYTES) * 4 / 3) + 1024 });

  router.get('/api/user-heroes', (_req, res) => {
    res.json({ heroes: userHeroNames() });
  });

  router.post('/api/user-heroes', requireControl, pictureJson, (req, res) => {
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as { name?: unknown; full?: unknown; icon?: unknown };
    const bytes = (value: unknown): Buffer => Buffer.from(typeof value === 'string' ? value : '', 'base64');
    let result;
    try {
      result = addUserHero(body.name, bytes(body.full), bytes(body.icon));
    } catch (error) {
      res.status(500).json({ error: `Could not save the hero: ${(error as Error).message}` });
      return;
    }
    if (result.error !== undefined) { res.status(400).json({ error: result.error }); return; }
    notifyData({ topic: 'heroes' });
    res.json({ ok: true, name: result.name });
  });

  router.delete('/api/user-heroes/:name', requireControl, (req, res) => {
    if (!removeUserHero(req.params.name)) { res.status(404).json({ error: 'No hero of yours by that name' }); return; }
    notifyData({ topic: 'heroes' });
    res.json({ ok: true });
  });

  return router;
}
