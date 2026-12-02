import { readFile } from 'node:fs/promises';

type Latency = { count: number; p50: number | null; p95: number | null };

function parseLine(line: string): unknown {
  try {
    const obj: unknown = JSON.parse(line);
    // Vercel 등 플랫폼이 원래 줄을 message 문자열로 감쌀 수 있다 (DQ-09)
    if (
      typeof obj === 'object' &&
      obj !== null &&
      !('event' in obj) &&
      'message' in obj &&
      typeof obj.message === 'string'
    ) {
      return JSON.parse(obj.message);
    }
    return obj;
  } catch {
    return null;
  }
}

/** partner_reply 로그 줄의 durationMs로 최근접 순위 p50/p95를 낸다. 해당 줄이 없으면 null. */
export function calcLatency(lines: string[]): Latency {
  const values: number[] = [];
  for (const line of lines) {
    const obj = parseLine(line);
    if (
      typeof obj === 'object' &&
      obj !== null &&
      'event' in obj &&
      obj.event === 'partner_reply' &&
      'durationMs' in obj &&
      typeof obj.durationMs === 'number' &&
      Number.isFinite(obj.durationMs)
    ) {
      values.push(obj.durationMs);
    }
  }
  values.sort((a, b) => a - b);
  const rank = (p: number): number | null =>
    values.length === 0
      ? null
      : (values[Math.max(0, Math.ceil((p / 100) * values.length) - 1)] ?? null);
  return { count: values.length, p50: rank(50), p95: rank(95) };
}

/* v8 ignore start */
if (import.meta.main) {
  const file = process.argv[2];
  if (!file) {
    console.error('usage: node scripts/latency.ts <log-file>');
    process.exit(1);
  }
  const text = await readFile(file, 'utf8');
  console.log(JSON.stringify(calcLatency(text.split('\n'))));
}
/* v8 ignore stop */
