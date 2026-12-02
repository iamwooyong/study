import express from 'express';
import './config.ts'; // 모듈 로드 시 환경변수 검증

export const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '16kb' }));
