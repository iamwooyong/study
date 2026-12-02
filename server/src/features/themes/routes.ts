import { Router } from 'express';
import { requireLogin } from '../../http/auth.ts';
import { listPresetThemes } from './service.ts';

export const themesRouter = Router();

themesRouter.get('/api/themes', requireLogin, async (_req, res) => {
  res.json({ themes: await listPresetThemes() });
});
