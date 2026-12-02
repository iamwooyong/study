import { once } from 'node:events';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from './app.ts';

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = app.listen(0);
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  server.close();
  await once(server, 'close');
});

const postJson = (body: unknown) =>
  fetch(`${baseUrl}/anything`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

describe('app', () => {
  it('trust proxy = 1', () => {
    expect(app.get('trust proxy')).toBe(1);
  });

  it('16kb 초과 JSON → 413', async () => {
    const res = await postJson({ s: 'a'.repeat(17_000) });
    expect(res.status).toBe(413);
  });

  it('작은 JSON → 라우트 없으므로 404', async () => {
    const res = await postJson({ s: 'a' });
    expect(res.status).toBe(404);
  });

  it('정적 파일을 서빙하지 않는다', async () => {
    const res = await fetch(`${baseUrl}/package.json`);
    expect(res.status).toBe(404);
  });
});
