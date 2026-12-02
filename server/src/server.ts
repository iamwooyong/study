// app.ts가 로드 시 config를 검증하므로 .env를 먼저 읽고 동적 import한다
process.loadEnvFile();
const { app } = await import('./app.ts');
const { config } = await import('./config.ts');
const { log } = await import('./log.ts');

app.listen(config.port, () =>
  log('info', 'server_started', { port: config.port }),
);
