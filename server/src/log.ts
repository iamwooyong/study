export function log(
  level: 'info' | 'warn' | 'error',
  event: string,
  fields: Record<string, unknown> = {},
): void {
  console.log(
    JSON.stringify({ ts: new Date().toISOString(), level, event, ...fields }),
  );
}
