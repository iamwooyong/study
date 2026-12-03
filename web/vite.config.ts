import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { '/api': 'http://localhost:3000' },
    // 아이폰 테스트용 cloudflared 터널 주소
    allowedHosts: ['study.dndyd.com'],
  },
});
