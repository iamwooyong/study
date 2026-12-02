import { type Request, Router } from 'express';
import { requireRole } from '../../http/auth.ts';
import { AppError, parseIdParam } from '../../http/errors.ts';
import { approveMember, listPendingMembers, rejectMember } from './service.ts';

export const adminRouter = Router();

adminRouter.get(
  '/api/admin/members',
  ...requireRole('ADMIN'),
  async (req, res) => {
    if (req.query.status !== 'PENDING') throw new AppError('VALIDATION_ERROR');
    res.json({ members: await listPendingMembers() });
  },
);

adminRouter.post(
  '/api/admin/members/:id/approve',
  ...requireRole('ADMIN'),
  async (req: Request<{ id: string }>, res) => {
    res.json(await approveMember(parseIdParam(req.params.id)));
  },
);

adminRouter.post(
  '/api/admin/members/:id/reject',
  ...requireRole('ADMIN'),
  async (req: Request<{ id: string }>, res) => {
    res.json(await rejectMember(parseIdParam(req.params.id)));
  },
);
