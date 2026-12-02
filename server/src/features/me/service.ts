import { query } from '../../db.ts';
import { MEMBER_COLUMNS, type Member } from '../auth/service.ts';

export async function updateNickname(
  memberId: string,
  nickname: string,
): Promise<Member> {
  const { rows } = await query<Member>(
    `UPDATE member SET nickname = $2 WHERE id = $1 RETURNING ${MEMBER_COLUMNS}`,
    [memberId, nickname],
  );
  const member = rows[0];
  if (!member) throw new Error('nickname update returned no row');
  return member;
}
