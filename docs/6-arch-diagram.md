# 기술 아키텍처 다이어그램: 스터디 앱

## 0. 문서 정보

| 항목 | 내용 |
|---|---|
| 문서 ID | DOC-ARCH-01 |
| 버전 | v0.2 |
| 작성일 | 2026-12-03 |
| 기반 문서 | `docs/2-PRD.md` (DOC-PRD-01 v0.9) 9장·10장, `docs/5-project-principle.md` (DOC-PRINCIPLE-01 v0.14) 2장·5.9·5.10·6장 |

**변경 이력**

| 버전 | 날짜 | 변경 내용 |
|---|---|---|
| v0.1 | 2026-12-03 | 초안 |
| v0.2 | 2026-12-04 | 현재 코드와 맞춤: 외부 시스템에 Google Cloud TTS 추가(1장), 2장을 통화 흐름(인사 → 듣기 → 응답 → 재생)으로 갱신 |

---

## 1. 시스템 구성도

```mermaid
flowchart LR
    subgraph Browser["사용자 브라우저"]
        SPA["React 18 SPA"]
        Speech["Web Speech API<br/>STT / 기기 TTS"]
        Audio["Web Audio<br/>고품질 음성 재생"]
        SPA <-->|"음성 ↔ 텍스트"| Speech
        SPA -->|"MP3"| Audio
    end

    Web["Vercel 프론트<br/>app.도메인"]
    API["Vercel Functions<br/>Express 백엔드<br/>api.도메인"]
    DB[("Neon PostgreSQL")]
    Claude["Claude API<br/>claude-sonnet-5-5"]
    TTS["Google Cloud TTS<br/>Chirp 3 HD (선택)"]

    Web -->|"정적 파일"| SPA
    SPA -->|"HTTPS REST, 텍스트만<br/>쿠키 인증"| API
    API -->|"SQL (pg)"| DB
    API -->|"프롬프트·응답"| Claude
    API -->|"텍스트 → MP3 (fetch)"| TTS
```

- 음성 오디오는 브라우저 안에서 텍스트로 바뀌고, 서버에는 텍스트만 전달된다. 서버는 오디오를 받거나 저장하지 않는다 (PRD 9.2, NF-02).
- 대화 상대 음성은 `POST /api/tts`로 Google Cloud TTS에 합성을 맡겨 MP3(base64)를 받아 재생한다. 서버에 `GOOGLE_TTS_API_KEY`가 없거나(503) 호출이 실패하면(502) 기기 음성(Web Speech API)으로 재생한다. iOS에서는 Safari 제약으로 처음부터 기기 음성만 쓴다 (원칙 2.3).
- 프론트(`app.`)와 백엔드(`api.`)는 Vercel 프로젝트 2개로 분리 배포한다. 같은 사이트의 하위 도메인이라 `SameSite=Lax; Secure; HttpOnly` 쿠키가 동작하며, 백엔드는 `CORS_ORIGINS`에 정확히 일치하는 출처만 허용한다 (원칙 5.9, 5.10).
- 인증은 DB 세션(`auth_session`) + HttpOnly 쿠키다 (PRD 9.4, NFR-05).
- Claude API와 Google Cloud TTS는 백엔드에서만 호출하며 API 키는 서버 환경변수에 둔다 (PRD 9.2, PA-08, NFR-07, 원칙 5.2).

---

## 2. 통화 흐름 (인사 → 듣기 → 응답 → 재생)

```mermaid
sequenceDiagram
    actor U as 학습자
    participant B as 브라우저 SPA
    participant S as 백엔드 Express
    participant D as Neon DB
    participant C as Claude API
    participant G as Google Cloud TTS

    U->>B: 통화 시작
    B->>S: POST /api/sessions/:id/greeting
    S->>C: 언어·난이도·테마 + 통화 시작 지시
    C-->>S: 인사
    S->>D: PARTNER 발화 INSERT
    S-->>B: PARTNER 발화 텍스트
    loop 통화 중
        B->>S: POST /api/tts (상대 발화 텍스트)
        S->>G: 텍스트·목소리
        G-->>S: MP3
        S-->>B: MP3 (base64)
        B->>U: 재생 (실패 시 기기 음성)
        U->>B: 말하기
        B->>B: STT로 텍스트 변환
        B->>S: POST /api/sessions/:id/utterances (텍스트)
        S->>D: LEARNER 발화 INSERT 후 커밋
        S->>C: 언어·난이도·테마 + 최근 발화
        C-->>S: 대화 상대 응답
        S->>D: PARTNER 발화 INSERT
        S-->>B: PARTNER 발화 텍스트
    end
```

- 통화를 시작하면 대화 상대가 먼저 인사한다. 인사 생성이 실패해도 통화는 듣기부터 이어 간다.

- 발화 흐름은 PRD 9.2와 FR-09를 따른다. 사용자 발화를 먼저 저장하고 커밋한 뒤 Claude를 호출한다.
- Claude 호출은 DB 트랜잭션 밖에서 한다. 호출이 커넥션과 행 잠금을 오래 붙잡지 않게 하기 위해서다 (원칙 2.3, NFR-01).
- Claude 호출이 실패하면 LEARNER 발화는 저장된 채로 남고 오류가 응답된다 (원칙 2.3, AC-09-5).
- 각 요청은 쿠키로 로그인 확인과 세션 소유권 검사를 거친다 (PRD 9.2).

---

## 3. 다이어그램에 넣지 않은 것

세부 폴더·레이어 구조(원칙 6장), 전체 API 목록(PRD 9.3), ERD(PRD 10장), 세션 종료·교정·도장 흐름, CORS·CSRF 세부 규칙과 Preview 환경, 로컬 개발 환경(Docker), 테스트·린트 도구.
