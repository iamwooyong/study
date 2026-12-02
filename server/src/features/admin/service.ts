import { query } from '../../db.ts';
import type { MemberStatus } from '../../domain/enums.ts';
import { AppError } from '../../http/errors.ts';

export type AdminMember = {
  id: string;
  loginId: string;
  nickname: string;
  status: MemberStatus;
  signedUpAt: Date;
};

const ADMIN_MEMBER_COLUMNS =
  'id, login_id AS "loginId", nickname, status, signed_up_at AS "signedUpAt"';

export async function listPendingMembers(): Promise<AdminMember[]> {
  const { rows } = await query<AdminMember>(
    `SELECT ${ADMIN_MEMBER_COLUMNS} FROM member WHERE status = 'PENDING' ORDER BY signed_up_at, id`,
  );
  return rows;
}

async function decideMember(
  id: string,
  status: 'APPROVED' | 'REJECTED',
): Promise<AdminMember> {
  const { rows } = await query<AdminMember>(
    `UPDATE member SET status = $2 WHERE id = $1 AND status = 'PENDING' RETURNING ${ADMIN_MEMBER_COLUMNS}`,
    [id, status],
  );
  const member = rows[0];
  if (member) return member;
  const found = await query('SELECT 1 FROM member WHERE id = $1', [id]);
  throw new AppError(found.rowCount ? 'MEMBER_NOT_PENDING' : 'NOT_FOUND');
}

export function approveMember(id: string): Promise<AdminMember> {
  return decideMember(id, 'APPROVED');
}

export function rejectMember(id: string): Promise<AdminMember> {
  return decideMember(id, 'REJECTED');
}
