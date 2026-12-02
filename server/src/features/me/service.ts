import { query } from '../../db.ts';
import { calcStreak, toStudyDate } from '../../domain/study-date.ts';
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

export async function getStampSummary(
  memberId: string,
  now: Date,
): Promise<{ hasStampToday: boolean; streak: number }> {
  const { rows } = await query<{ studyDate: string }>(
    'SELECT study_date AS "studyDate" FROM stamp WHERE member_id = $1',
    [memberId],
  );
  const dates = rows.map((r) => r.studyDate);
  const today = toStudyDate(now);
  return {
    hasStampToday: dates.includes(today),
    streak: calcStreak(dates, today),
  };
}
