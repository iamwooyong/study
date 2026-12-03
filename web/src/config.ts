// 비어 있으면 상대 경로로 호출해 개발 서버 프록시(/api)를 쓴다.
export const API_BASE_URL: string = import.meta.env.VITE_API_BASE_URL ?? '';
