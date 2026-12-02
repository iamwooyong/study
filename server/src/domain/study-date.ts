const DAY_MS = 24 * 60 * 60 * 1000;

// UTC 시각 → KST 기준 날짜 'YYYY-MM-DD' (A-12). 'en-CA' 로캘이 YYYY-MM-DD 형식을 준다.
export const toStudyDate = (instant: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(instant);

// 'YYYY-MM-DD'를 UTC 자정 Date로 바꿔 하루씩 뺀다 (KST는 서머타임이 없어 안전)
export function calcStreak(stampDates: string[], today: string): number {
  const stamped = new Set(stampDates);
  const day = new Date(`${today}T00:00:00Z`);
  if (!stamped.has(today)) day.setTime(day.getTime() - DAY_MS);
  let streak = 0;
  while (stamped.has(day.toISOString().slice(0, 10))) {
    streak++;
    day.setTime(day.getTime() - DAY_MS);
  }
  return streak;
}
