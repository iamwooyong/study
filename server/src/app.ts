import express from 'express';
import { query } from './db.ts';
import { adminRouter } from './features/admin/routes.ts';
import { authRouter } from './features/auth/routes.ts';
import { meRouter } from './features/me/routes.ts';
import { sessionsRouter } from './features/sessions/routes.ts';
import { themesRouter } from './features/themes/routes.ts';
import { ttsRouter } from './features/tts/routes.ts';
import { cors, csrfGuard } from './http/cors.ts';
import { errorHandler, notFoundHandler } from './http/errors.ts';
import { requestLog } from './http/request-log.ts';

export const app = express();
app.set('trust proxy', 1);
app.use(requestLog);
app.use(cors);
app.use(csrfGuard);
app.use(express.json({ limit: '16kb' }));

app.get('/api/health', async (_req, res) => {
  await query('SELECT 1');
  res.json({ status: 'ok' });
});

app.use(authRouter);
app.use(adminRouter);
app.use(themesRouter);
app.use(meRouter);
app.use(sessionsRouter);
app.use(ttsRouter);

app.use(notFoundHandler);
app.use(errorHandler);
