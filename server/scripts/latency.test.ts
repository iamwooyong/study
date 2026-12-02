import { describe, expect, it } from 'vitest';
import { calcLatency } from './latency.ts';

const line = (fields: Record<string, unknown>) => JSON.stringify(fields);
const reply = (durationMs: number) =>
  line({ level: 'info', event: 'partner_reply', durationMs, claudeMs: 1 });

describe('BE-16 calcLatency (최근접 순위 p50·p95)', () => {
  it('직접 JSON과 message로 감싼 JSON을 모두 세고, 다른 이벤트·깨진 줄은 건너뛴다', () => {
    const lines = [
      reply(50),
      line({ message: reply(10), timestamp: 1 }), // Vercel 형식 (DQ-09)
      reply(40),
      line({ event: 'http_request', durationMs: 9999 }),
      line({ message: line({ event: 'corrections', durationMs: 8888 }) }),
      'not json {',
      line({ message: 'plain text, not json' }),
      '',
      line({ message: reply(20) }),
      reply(30),
    ];
    // 정렬 [10,20,30,40,50]: p50 = 3번째, p95 = 5번째 (보간하면 48이 된다)
    expect(calcLatency(lines)).toEqual({ count: 5, p50: 30, p95: 50 });
  });

  it('1건이면 p50·p95가 그 값이다', () => {
    expect(calcLatency([reply(123)])).toEqual({
      count: 1,
      p50: 123,
      p95: 123,
    });
  });

  it('20건이면 p50은 10번째, p95는 19번째 값이다', () => {
    const lines = Array.from({ length: 20 }, (_, i) => reply((20 - i) * 10));
    expect(calcLatency(lines)).toEqual({ count: 20, p50: 100, p95: 190 });
  });

  it.each([
    ['빈 입력', []],
    ['partner_reply가 없는 입력', ['oops', line({ event: 'http_request' })]],
  ])('%s이면 count 0, p50·p95 null', (_label, lines: string[]) => {
    expect(calcLatency(lines)).toEqual({ count: 0, p50: null, p95: null });
  });
});
