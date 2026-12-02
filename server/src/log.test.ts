import { afterEach, describe, expect, it, vi } from 'vitest';
import { log } from './log.ts';

describe('log', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('한 줄 JSON으로 ts·level·event·필드를 출력한다', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    log('warn', 'something_happened', { userId: 7, ok: false });
    expect(spy).toHaveBeenCalledTimes(1);
    const line = spy.mock.calls[0]?.[0] as string;
    expect(typeof line).toBe('string');
    expect(line).not.toContain('\n');
    const obj = JSON.parse(line) as Record<string, unknown>;
    expect(new Date(obj.ts as string).toISOString()).toBe(obj.ts);
    expect(obj).toMatchObject({
      level: 'warn',
      event: 'something_happened',
      userId: 7,
      ok: false,
    });
  });

  it('fields 생략 가능', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => {});
    log('info', 'e');
    const obj = JSON.parse(spy.mock.calls[0]?.[0] as string) as Record<
      string,
      unknown
    >;
    expect(Object.keys(obj).sort()).toEqual(['event', 'level', 'ts']);
    expect(obj.level).toBe('info');
  });
});
