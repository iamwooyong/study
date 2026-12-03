# 프로젝트 구조 설계 원칙: 스터디 앱

## 0. 문서 정보

| 항목 | 내용 |
|---|---|
| 문서 ID | DOC-PRINCIPLE-01 |
| 버전 | v0.15 |
| 상태 | Draft |
| 작성일 | 2026-12-02 |
| 기반 문서 | `docs/1-domain-definition.md` (DOC-DOMAIN-01 v0.7), `docs/2-PRD.md` (DOC-PRD-01 v0.9), `docs/3-user-scenario.md` (DOC-SCENARIO-01 v0.6), `docs/4-wireframes.md` (DOC-WIREFRAME-01 v0.7) |
| 작성자 / 승인자 | (작성 필요) / (미정) |

**변경 이력**

| 버전 | 날짜 | 변경 내용 |
|---|---|---|
| v0.1 | 2026-12-02 | 초안 |
| v0.2 | 2026-12-02 | FE·BE 분리 배포로 변경: 백엔드 CORS 허용 출처 환경변수(`CORS_ORIGINS`), 프론트 API 주소 환경변수(`VITE_API_BASE_URL`), 교차 출처 쿠키·CSRF 규칙, 정적 파일 서빙 제거 (5.1, 5.3, 5.9, 5.10, 6장) |
| v0.3 | 2026-12-02 | 배포 플랫폼을 Cloudflare로 결정(DQ-01): 프론트 Cloudflare Pages, 백엔드 Cloudflare Workers(Express + `nodejs_compat` + `httpServerHandler`), 외부 PostgreSQL + Hyperdrive, 요청마다 DB 연결, wrangler vars/secrets, 하위 도메인 구성 확정(DQ-08), DQ-07 해소 (2.3, 2.4, 2.5, 5.1, 5.7, 5.8, 5.9, 6장, 7장) |
| v0.4 | 2026-12-03 | 배포 플랫폼을 **Vercel**로 변경(DQ-01 재결정): 프론트·백엔드를 각각 Vercel 프로젝트로 분리 배포, 백엔드는 Vercel Functions(Node.js, Fluid compute)에서 Express 실행, DB는 Neon(Vercel 마켓플레이스) PostgreSQL, `pg.Pool` 복원, `.env` 복원, Cloudflare 전용 항목(wrangler, Hyperdrive, `cloudflare:*`) 제거. 요금제는 DQ-10 |
| v0.5 | 2026-12-03 | 기술 스택 정합성 검토 반영: 6.3의 Worker 잔재 문구 제거, CI 언급 정리(4.7과 일치), 배포 순서에 "push 전 마이그레이션" 명시(5.8), 쿠키 속성을 환경변수 기준으로 정리(5.3), API 개수 14개로 정정, 기반 문서 버전 갱신 |
| v0.6 | 2026-12-03 | Vercel 미리보기(Preview) 배포 주소 CORS 허용: `CORS_ORIGIN_PATTERN`(Preview 백엔드 전용, 운영 금지), Preview용 DB 분리·쿠키 설정, 테스트 추가 (5.1, 5.9, 5.10, DQ-11) |
| v0.7 | 2026-12-03 | React 버전을 18로 명시(2.5, PRD v0.6 9.4와 일치), 기반 문서 PRD 버전 갱신 |
| v0.8 | 2026-12-03 | 문서 간 정합성 검토 반영: DQ-03 권장안 표기, DA-10(로그인 순서)·DA-11(테마 목록) 기록, DA-01·DQ-02·DQ-07 문구 정리, API 16개·도메인 테이블 7개, 마이그레이션 예시, 테스트 파일명·트리(`rules.test.ts`, `cors.test.ts`), 도메인 장 참조 명확화, ID 체계 목록, 기반 문서 버전 갱신 |
| v0.9 | 2026-12-03 | 미결 결정: DQ-02(scrypt), DQ-03(종료 API 멱등 + 도장 결과 응답), DQ-04(404), DQ-05(Claude 호출 API를 NFR-02에서 제외). DA-02·DA-03·DA-10의 PRD 반영 표시, 기반 문서 버전 갱신 |
| v0.10 | 2026-12-03 | API 명세(`docs/swagger.json`)와 정합성 맞춤: 3.4에 오류 코드 목록 추가, 5.6 상태 목록에 502(Claude 응답 실패) 추가, 5.10·6.2의 오류 본문 표기를 3.7 형식과 일치, 기반 문서 버전 갱신 |
| v0.11 | 2026-12-03 | 스타일 규칙 추가: 색상은 `styles.css` 테마 변수(라이트/다크)로만, 버튼 규격은 와이어프레임 1.1 (2.5), 기반 문서 와이어프레임 버전 갱신 |
| v0.12 | 2026-12-03 | 고품질 음성(Google Cloud TTS) 추가: `POST /api/tts`(API 17개), 오류 코드 `TTS_FAILED`(502)·`TTS_UNAVAILABLE`(503)(3.4, 5.6), 환경변수 `GOOGLE_TTS_API_KEY`(선택, 서버 전용) |
| v0.13 | 2026-12-04 | 통화 시작 인사 API `POST /api/sessions/:id/greeting` 추가(API 18개, W-04 결정). Claude 입력이 상대 발화로 시작하면 버리지 않고 통화 시작 표시를 앞에 붙인다 |
| v0.14 | 2026-12-04 | 현재 코드와 맞춤: Google TTS 격리(`features/tts/service.ts`, `fetch`)·`speech.ts` 공개 함수·iOS 제약(2.1, 2.3), 통화 시작 인사 순서(2.3), 스타일·테마·`localStorage`(2.5), 개발 의존성(2.5), 페이지 이름(3.3), 프론트 단위 테스트·TTS 모킹(4.1, 4.5), 로컬 휴대폰 테스트(5.9), 6장 디렉토리 트리(실제 파일명, `features/tts`, 테스트 파일, `docker/`, 미작성 k6 스크립트 제거) |
| v0.15 | 2026-12-04 | 코드 정리 반영: 종료 확인 시트를 `TalkPage.tsx` 안으로 이동(6.2 규칙), 파일 이름 규칙 문구 보완(3.x), `speech.ts`에 `onVoicesChanged` 추가(2.3), 반투명 배경도 테마 변수 `--backdrop` |

**작성 원칙**

- 용어와 ID(R/NF/BR/A/Q/UC, FR/AC/NFR/PA/PQ/RK/KPI/C, SC/SA/G/P, W)는 기반 문서를 그대로 쓴다. 이 문서에서 새로 부여하는 ID는 **가정 `DA-xx`**, **미결 `DQ-xx`** 두 가지뿐이다(7장). 원칙은 장·번호로 참조한다(`P-xx`는 시나리오 문서의 사용자 ID라 쓰지 않는다).
- 기반 문서와 충돌하면 기반 문서를 우선하고, 충돌·추가 결정은 7장에 기록한다.
- 이 문서는 "어떻게 나누고 어디에 두는가"만 정한다. 화면 문구·API 응답 상세는 다루지 않는다.

---

## 1. 모든 스택에 공통인 최상위 원칙

| # | 원칙 | 이유 |
|---|---|---|
| 1 | **가장 단순하게 동작하는 구조를 고른다.** 추상화는 같은 코드가 3번 반복되거나 실제 문제가 생겼을 때 도입한다. | 1인 5일 MVP(PRD 1장, RK-01). 쓰지 않는 유연성은 일정만 잡아먹는다. |
| 2 | **도메인 용어를 코드·DB·API에 그대로 쓴다.** 도메인 3장 유비쿼터스 언어의 영문 식별자와 enum 값을 바꾸지 않는다(3장). | 문서 ↔ 코드 ↔ 테스트를 ID로 추적한다(도메인 10장 추적 매트릭스). |
| 3 | **정합성은 DB 제약이 최종 보장한다.** 애플리케이션 검사는 사용자 메시지용이고, 동시 요청에서의 정합성은 제약이 책임진다. | NFR-04, AC-08-3, AC-12-2. 동시 5명(NFR-01)이라도 같은 회원의 이중 클릭은 생긴다. |
| 4 | **서버를 신뢰 경계로 둔다.** 권한·소유권·입력 검증은 서버에서 한다. 프론트 검증은 편의일 뿐이다. | NFR-06, NFR-08, SC-18(모두 API 직접 호출로 검증). |
| 5 | **외부 시스템(Claude API, Google Cloud TTS, 브라우저 음성 API)은 한 파일 뒤에 가둔다.** 나머지 코드는 그 파일의 함수만 부른다. | 모킹(SC-15, SC-16), 실패 처리(AC-09-5, AC-10-4), 교체 비용 최소화. |
| 6 | **시간은 코드에서 정하고, 저장은 UTC, 날짜 계산은 KST.** 도메인 시각(종료 일시, 기준 날짜)을 DB `now()`로 정하지 않는다. | NFR-12, A-12, SA-06(테스트에서 시각 고정). |
| 7 | **서버는 무상태다.** 메모리에 로그인·세션 상태를 두지 않는다. | NFR-05. 재시작·재배포해도 진행 중 세션이 유지된다(RK-05 재진입). |
| 8 | **개인정보는 최소 수집·최소 기록.** 음성 원본은 서버로 오지 않고, 로그에 발화 텍스트·비밀번호를 남기지 않는다. | NF-01, NF-02, NFR-09 (아동 사용자 포함). |
| 9 | **규칙에는 테스트가 붙는다.** BR·AC ID를 테스트 이름에 넣는다. | KPI-04, KPI-05. 추적 매트릭스의 `테스트` 열을 채운다. |
| 10 | **의존성은 적을수록 좋다.** 표준 라이브러리·플랫폼 기능으로 50줄 안에 되면 직접 쓴다(2.4). | 1인 유지보수, 보안 업데이트 부담. |

### 1.1 하지 않는 것 (과도한 추상화)

| 피하는 것 | 이유 | 도입 기준 (나중에 필요해지면) |
|---|---|---|
| 마이크로서비스, 별도 워커/큐 | 동시 5명(PA-05)에 배포 단위만 늘어난다. | 교정 생성 등 긴 작업이 요청 타임아웃을 넘기거나 동시 사용자가 수십 명 이상일 때 큐 도입 |
| 클린 아키텍처 풀 레이어(엔티티/유스케이스/어댑터/프레젠터) | 도메인 테이블 7개·API 18개 규모에서 파일만 4배가 된다. | 같은 도메인 로직을 HTTP 외 진입점(배치, 메시지)에서도 써야 할 때 |
| DI 컨테이너 | 교체할 구현이 Claude 클라이언트 하나뿐이고, 테스트는 모듈 모킹으로 충분하다. | 같은 인터페이스의 실제 구현이 2개 이상 공존할 때 |
| 리포지토리 인터페이스 / 테이블마다 리포지토리 클래스 | DB를 바꿀 계획이 없고, SQL은 서비스 함수 안에 있어야 읽기 쉽다. | 같은 쿼리를 3곳 이상에서 쓰면 그 쿼리만 함수로 뽑는다 |
| ORM | 부분 유니크 인덱스·`ON CONFLICT`·KST 변환은 어차피 SQL로 쓴다(2.5). | 테이블이 수십 개로 늘고 단순 CRUD가 대부분일 때 |
| 전역 상태관리 라이브러리(Redux, Zustand 등) | 화면 간 공유 상태는 "로그인한 회원" 하나뿐이다. | 3개 이상 화면이 같은 서버 데이터를 수정·공유할 때 TanStack Query 먼저 검토 |
| Redis 캐시 | DB 부하가 없는 규모(NFR-02 p95 500ms는 인덱스로 충분). | 측정한 p95가 목표를 넘고 원인이 반복 조회일 때 |
| 공용 패키지(`packages/shared`) | enum 상수 몇 줄을 공유하려고 빌드·모듈 해석 설정이 늘어난다(6.1). | 프론트·백엔드가 공유할 로직(검증 등)이 100줄을 넘을 때 |
| GraphQL, OpenAPI 코드 생성 | API 18개(PRD 9.3 표 14행 + 고품질 음성·통화 시작 인사 2개)를 손으로 쓰는 편이 빠르다. | 외부 클라이언트가 생기거나 API가 30개를 넘을 때 |

---

## 2. 의존성/레이어 원칙

### 2.1 의존 방향

```
[web]  pages ─→ api.ts ─────HTTP────→ [server]  routes ─→ services ─→ db.ts (pg)
         └───→ speech.ts (Web Speech API, Web Audio)  │       ├──→ claude/ (Anthropic SDK)
                  └──→ api.ts (고품질 음성 /api/tts)    │       ├──→ features/tts/service.ts (fetch → Google Cloud TTS)
                                                        └───────┴──→ domain/ (순수 함수, 의존 없음)
```

- 화살표 반대 방향 import는 금지한다. `domain/`은 아무것도 import하지 않는다(Node 표준 라이브러리 제외).
- 프론트엔드와 백엔드는 HTTP로만 통신한다. 서로의 소스를 import하지 않는다(6.1).

### 2.2 레이어 간 규칙 (백엔드)

| 레이어 | 하는 일 | 하지 않는 일 |
|---|---|---|
| `routes` (기능별 `routes.ts`) | 요청 파싱, 형식 검증(타입·필수값·enum), 인증 미들웨어 적용, 서비스 호출, 응답·상태 코드 결정 | SQL 실행, Claude 호출, 비즈니스 규칙 판단 |
| `services` (기능별 `service.ts`) | 유스케이스 1개 = 함수 1개(`startLearningSession`, `endLearningSession` 등). 트랜잭션 경계, SQL, Claude 호출 순서, 소유권 조건 | `req`/`res` 접근, HTTP 상태 코드 결정 |
| `domain/` | enum 정의, BR 규칙 함수(닉네임·테마 정규화, 인정 세션 판정, 기준 날짜, 연속 학습일) | I/O(DB, 네트워크, 현재 시각 읽기) |
| `claude/` | 프롬프트 구성, SDK 호출, 응답 파싱 | DB 접근, 도메인 상태 변경 |
| `db.ts` | 커넥션 풀(모듈 범위 1개), `query`·`withTransaction` 헬퍼, 타입 파서 설정 | 비즈니스 로직 |

- 서비스는 도메인 에러를 던지고(`AppError('SESSION_ALREADY_IN_PROGRESS')`), 에러 → HTTP 상태 변환은 공통 에러 미들웨어 한 곳에서 한다(5.6).
- 서비스는 현재 시각을 인자 `now: Date`로 받는다. 라우트가 `new Date()`를 넘긴다(1장 원칙 6, 4.5).

### 2.3 외부 의존성 격리

**Claude API (`server/src/claude/`)**

- SDK를 import하는 파일은 `claude/client.ts` 하나뿐이다. 공개 함수는 두 개다.
  - `generatePartnerReply({ targetLanguage, difficultyLevel, themeName, recentUtterances, greeting? })` → `string` (FR-09, AC-06-4). `greeting: true`면 마지막 user 메시지로 통화 시작 지시를 붙여 인사를 만든다
  - `generateCorrections({ targetLanguage, difficultyLevel, learnerUtterances })` → `{ utteranceId, originalText, correctedText }[]` (FR-10)
- 모델 ID는 환경변수 `CLAUDE_MODEL`(기본 `claude-sonnet-5-5`, PA-08)로 둔다. 코드에 하드코딩하지 않는다.
- 요청마다 타임아웃(예: 20초)·`max_tokens` 상한을 둔다. 대화 맥락은 최근 N개 발화만 보낸다(RK-03, DA-04).
- 교정 응답은 JSON으로 요청하고, 파싱 실패·세션에 없는 `utteranceId`·`PARTNER` 발화를 가리키는 항목은 버린다(RK-07, BR-15). 파싱은 순수 함수로 분리해 단위 테스트한다.
- **Claude 호출을 DB 트랜잭션 안에 두지 않는다.** 수 초짜리 외부 호출이 커넥션과 행 잠금을 붙잡으면 동시 5명에서도 풀이 막힌다(NFR-01). 순서는 아래와 같다.

| 유스케이스 | 순서 | 근거 |
|---|---|---|
| 발화 (FR-09) | (1) `LEARNER` 발화 INSERT(세션 `IN_PROGRESS`·소유권 조건) 커밋 → (2) Claude 호출 → (3) `PARTNER` 발화 INSERT(다시 `IN_PROGRESS` 조건). (2) 실패 시 (1)은 남고 오류 응답 | AC-09-5, BR-13, G-06 |
| 통화 시작 인사 (`POST /api/sessions/:id/greeting`) | (1) 본인 세션·`IN_PROGRESS` 확인(아니면 404/409) → (2) Claude 호출(`greeting: true`) → (3) `PARTNER` 발화 INSERT(`IN_PROGRESS` 조건). (2) 실패 시 `PARTNER_REPLY_FAILED`, 앱은 듣기부터 이어 간다 | W-04, AC-09-5 |
| 종료 (FR-10, FR-12) | (1) 트랜잭션: 세션 `COMPLETED`·`ended_at` 갱신, 리포트 INSERT, 인정 세션이면 도장 `INSERT ... ON CONFLICT DO NOTHING` → (2) Claude로 교정 생성 → (3) 교정 INSERT. (2)(3) 실패 시 교정 0건 리포트로 남고 로그만 기록 | BR-08, BR-10, AC-10-4, PRD 9.2 |

- 종료 API 재호출 시 이미 `COMPLETED`면 기존 리포트를 그대로 돌려준다(멱등, DQ-03 결정, PRD AC-10-6). 응답에는 리포트와 도장 결과·오늘 도장 여부·연속 학습일을 담는다(PRD AC-10-7).

**Google Cloud Text-to-Speech (`server/src/features/tts/service.ts`)**

- Google 호출은 이 파일의 `synthesize({ text, language, voice })` 하나뿐이다. SDK 없이 `fetch`로 REST(`text:synthesize`)를 부르고, 키는 `x-goog-api-key` 헤더로 보낸다(새 의존성 없음, 2.4).
- 목소리는 Chirp 3 HD 4개(`Aoede`, `Kore`, `Puck`, `Charon`)만 허용하고, 언어는 `EN` → `en-US`, `JA` → `ja-JP`로 바꾼다. 결과는 MP3 base64로 응답하며 서버에 저장하지 않는다(NF-02).
- 타임아웃 10초. 키가 없으면 Google을 부르지 않고 `TTS_UNAVAILABLE`(503), Google 오류·연결 실패는 `TTS_FAILED`(502). Google 응답 본문은 오류에 넣지 않는다(키 노출 방지).

**PostgreSQL (`server/src/db.ts`)**

- `pg`의 `Pool` 하나를 모듈 범위에 두고 재사용한다. Vercel Functions(Fluid compute)는 한 인스턴스가 여러 요청을 처리하므로 풀이 요청 사이에 재사용된다(NFR-05).
- 서버리스는 인스턴스가 여러 개 뜰 수 있으므로 풀 크기를 작게(`max: 3`) 두고, 운영 `DATABASE_URL`은 **Neon의 풀링 접속 문자열**(PgBouncer, 호스트에 `-pooler`)을 쓴다. 마이그레이션은 직접 접속 문자열(`DATABASE_URL_UNPOOLED`)을 쓴다(5.8).
- 트랜잭션은 `withTransaction(async (client) => ...)` 헬퍼로만 연다.
- 모든 쿼리는 파라미터 바인딩(`$1`)만 쓴다. 문자열 연결로 SQL을 만들지 않는다(NFR-08).
- `DATE` 타입은 `'YYYY-MM-DD'` 문자열로 받는다. 기본 동작(로컬 타임존 `Date` 변환)은 날짜를 하루 밀리게 만든다(BR-09~BR-11).

```ts
import pg from 'pg';
pg.types.setTypeParser(1082, (v) => v); // DATE를 문자열 그대로: 프로세스 타임존에 따라 하루 밀리는 문제 방지

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 3 }); // 서버리스 인스턴스가 여럿이라 작게

export async function withTransaction<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const r = await fn(c);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}
```

**브라우저 음성 (`web/src/speech.ts`)**

- Web Speech API(`SpeechRecognition`, `speechSynthesis`)와 고품질 음성 재생(Web Audio `AudioContext`)은 이 파일에서만 접근한다. 공개 함수: `isSpeechSupported()`, `listen({ lang, onInterim })`(→ `result`·`stop()`·`abort()`), `speak(text, lang, voiceURI?)`, `stopSpeaking()`, `unlockSpeech()`(탭 핸들러에서 재생 허용), `listVoices(lang)`, `onVoicesChanged(listener)`(목록 갱신 구독, 정리 함수 반환), 상수 `CLOUD_VOICES`·`CLOUD_SUPPORTED`.
- 언어 매핑(`EN` → `en-US`, `JA` → `ja-JP`)도 여기서 한다. 미지원·권한 거부는 예외 대신 상태 값으로 돌려준다(SC-17, W-01).
- `speak`는 Google 목소리(기본값)면 `api.ts`의 `/api/tts`로 합성해 재생하고, 실패하면 기기 음성으로 대체한다. 503을 한 번 받으면 그 화면에서는 다시 요청하지 않는다. 기기 음성은 로봇·효과음 음성을 빼고 자연스러운 순으로 고르며 속도 1.1로 재생한다.
- **iOS에서는 Google 목소리를 쓰지 않는다**(`CLOUD_SUPPORTED = false`). iOS Safari는 페이지가 오디오를 재생한 뒤 다음 음성 인식에 마이크 소리를 넣어 주지 않기 때문이다.

### 2.4 의존성 추가 기준

새 패키지는 아래를 **모두** 만족할 때만 추가하고, 2.5 표에 한 줄 이유와 함께 적는다.

1. Node/브라우저 표준 기능이나 이미 있는 의존성으로 50줄 안에 못 만든다.
2. 직접 만들면 보안·정확성 위험이 크다(암호화, 프로토콜 파싱 등).
3. 최근 1년 안에 릴리스가 있고 런타임 의존성이 적다.

예: 날짜 라이브러리 대신 `Intl.DateTimeFormat`, `dotenv` 대신 `process.loadEnvFile()`, `bcrypt` 대신 `crypto.scrypt`, `supertest` 대신 `fetch`, 로깅 라이브러리 대신 `console.log(JSON.stringify(...))`.

### 2.5 기술 선택 (확정 권장)

| 항목 | 선택 | 이유 |
|---|---|---|
| 언어 | **TypeScript** (프론트·백엔드 모두) | enum 값 7종 이상(BR-18 등)과 API 응답 형태의 오타를 컴파일 시점에 잡는다. 1인 개발에서 리뷰어 역할을 대신한다. |
| 백엔드 실행 | **운영: Vercel Functions(Node.js 런타임, Fluid compute)** — `src/index.ts`가 Express 앱을 `export default`하면 Vercel이 감지해 배포한다. **로컬: Node.js 24 LTS 타입 제거로 `src/server.ts` 직접 실행.** `tsc --noEmit`은 타입 검사만 | 배포 플랫폼 결정(DQ-01). 운영·테스트가 같은 Node 런타임이라 표준 라이브러리(`crypto.scrypt`, `pg`)를 그대로 쓴다. TS `enum`·`namespace` 대신 `as const`(3.6). |
| DB 호스팅 | **Neon PostgreSQL (Vercel 마켓플레이스 연동)** | Vercel 프로젝트에 연결하면 `DATABASE_URL`(풀링)·`DATABASE_URL_UNPOOLED`(직접)가 환경변수로 들어온다. 서버리스용 풀링(PgBouncer) 제공. 리전은 백엔드 함수 리전과 맞춘다. |
| 웹 프레임워크 | **Express 5** | PRD 9.1 제약. 5부터 async 핸들러의 예외가 에러 미들웨어로 전달되어 래퍼가 필요 없다. |
| DB 접근 | **순수 SQL + `pg`(node-postgres)**, 쿼리 빌더·ORM 없음 | 핵심 정합성(부분 유니크 인덱스, `ON CONFLICT`, KST 변환)이 SQL 기능이다. 쿼리 수가 적어 빌더의 이득이 없다. |
| 마이그레이션 | **번호 붙은 `.sql` 파일 + 직접 쓴 실행 스크립트(약 30줄)** | `schema_migrations` 테이블에 적용 이력만 기록한다. 도구를 배울 시간이 실행기를 쓰는 시간보다 길다. |
| 인증 | **DB 세션 + HttpOnly 쿠키** (`auth_session` 테이블, 무작위 토큰의 SHA-256 해시 저장) | 로그아웃 즉시 무효화, 회원 상태 확인이 쉽다. JWT 서명·갱신 로직과 라이브러리가 필요 없다. NFR-05의 "DB 세션" 선택지. FE·BE 분리 배포이므로 CORS·쿠키 규칙은 5.10을 따른다. |
| 비밀번호 해시 | **Node `crypto.scrypt`** (솔트 16바이트, `timingSafeEqual` 비교) | 표준 라이브러리, 네이티브 빌드 없음. NFR-06 권장 알고리즘(확정은 DQ-02). |
| Claude 호출 | **`@anthropic-ai/sdk`** | 재시도·타임아웃·타입 제공. 직접 HTTP 호출보다 짧고 안전하다. |
| 고품질 음성 | **Google Cloud Text-to-Speech REST (`fetch`)**, SDK 없음 | 요청 하나·응답 필드 하나라 Node 내장 `fetch`로 30줄 안에 된다(2.4). 키가 없으면 기기 음성만 쓰는 선택 기능이다. |
| 테스트 러너 | **Vitest** (프론트·백엔드 공통) | TS를 설정 없이 실행, 모듈 모킹(`vi.mock`)과 시각 고정(`vi.setSystemTime`)이 내장. Vite와 같은 계열이라 프론트 설정 공유. |
| 린트/포맷 | **Biome** (린트 + 포맷 하나) | ESLint + Prettier + 플러그인 조합보다 의존성·설정 파일이 적다. |
| 프론트 빌드 | **Vite + React 18** (18.x 고정, PRD 9.4) | 개발 서버 프록시(`/api`)와 정적 빌드가 기본 제공된다. `package.json`에 `react`·`react-dom`을 `^18`로 고정하고 19 전용 API(`use`, Actions, `ref` prop 등)는 쓰지 않는다. 새 라이브러리는 React 18 지원을 확인하고 추가한다(2.4). |
| 라우팅 | **React Router** | 화면 8개(로그인, 가입, 홈, 닉네임, 학습 설정, 음성 대화, 리포트, 승인 대기 목록). 직접 구현할 이유가 없는 유일한 프론트 의존성. |
| 스타일 | **일반 CSS 파일**: 전역 `styles.css` + 페이지·컴포넌트별 CSS(`TalkPage.css`, `components/form.css` 등)를 해당 `.tsx`에서 import | 와이어프레임 1장의 분기점 1개(`768px`)만 쓴다. UI 라이브러리 불필요(PRD 11장 일정 원칙). 색상은 `styles.css`의 테마 색상 변수(라이트/다크)로만 정하고, 버튼 규격은 와이어프레임 1.1을 따른다. 테마는 OS 설정이 기본이고 헤더 버튼으로 바꾸면 `html[data-theme]`가 우선한다. |
| 브라우저 저장소 | **`localStorage`는 화면 선호값만**: 테마(`theme`), 언어별 상대 목소리(`partnerVoice.<언어>`) | 서버에 둘 필요 없는 기기별 설정이다. 로그인·학습 데이터는 저장하지 않는다(1장 원칙 7·8). 접근 실패는 무시한다. |
| 로컬 DB | **Docker Compose로 PostgreSQL 1개** (개발·테스트 DB 분리) | 동시성 테스트는 실제 PostgreSQL 제약이 필요하다(4.4). 메모리 DB 대체품은 부분 인덱스 동작이 다를 수 있다. |
| 부하 테스트 | **k6** (npm 의존성 아님, 바이너리) | KPI-01, KPI-02에 PRD가 명시. |

**전체 의존성 목록 (이 외 추가 시 2.4 기준 적용)**

- `server` 런타임: `express`, `pg`, `@anthropic-ai/sdk`
- `web` 런타임: `react`, `react-dom`, `react-router`
- 개발: `typescript`, `vitest`, `@vitest/coverage-v8`(server, `npm run test:coverage`), `@biomejs/biome`, `vite`, `@vitejs/plugin-react`, `@types/*`

---

## 3. 코드/네이밍 원칙

### 3.1 도메인 용어 고정

도메인 3장 용어집의 영문 식별자를 그대로 쓴다. 동의어로 바꾸지 않는다.

| 쓸 것 | 쓰지 않을 것 | 비고 |
|---|---|---|
| `member` / `Member` | `user`, `account` | "사용자"는 `role = LEARNER`인 회원(도메인 2장) |
| `learner` | `student` | 역할 값·화자 값 모두 `LEARNER` |
| `learningSession` / `learning_session` | `lesson`, `class`, bare `session` | 로그인 세션과 혼동 금지(3.2) |
| `utterance` | `message`, `chat`, `turn` | |
| `partner` | `bot`, `ai`, `tutor` | 화자 값 `PARTNER` |
| `correction` | `feedback`, `fix` | |
| `learningReport` / `learning_report` | `result`, `summary` | |
| `stamp` | `badge`, `checkin`, `attendance` | |
| `streak` | `combo`, `consecutiveDays` | 저장하지 않는 계산값(A-05) |
| `studyDate` / `study_date` | `day`, `kstDate` | KST 기준 날짜(A-12) |
| `theme` | `topic`, `interest` | "관심사"는 테마에 포함(A-04) |
| `signUp`, `approve`, `reject`, `endSession` | `register`, `accept`, `deny`, `finish` | 도메인 3장 행위 용어 |

### 3.2 로그인 세션과 학습 세션의 구분

"session"은 도메인에서 학습 세션(LearningSession)이다. 로그인 상태는 항상 `auth`를 붙인다.

- 테이블 `auth_session`, 쿠키 이름 `sid`, 변수 `authSession`. 코드에서 단독 `session`이라는 이름을 쓰지 않는다.
- API 경로 `/api/sessions`는 PRD 9.3대로 학습 세션이다.

### 3.3 파일·폴더

| 대상 | 규칙 | 예 |
|---|---|---|
| 폴더 | kebab-case, 기능명은 도메인 용어 복수형이 아닌 기능 단위 | `features/sessions/`, `features/admin/` |
| 일반 TS 파일 | kebab-case | `study-date.ts`, `client.ts` |
| React 컴포넌트·페이지 | PascalCase, 파일당 내보내는 컴포넌트 1개. 한 페이지에서만 쓰는 조각은 내보내지 않고 그 페이지 파일 안에 둔다(6.2) | `TalkPage.tsx`(+내부 `ConfirmSheet`), `Layout.tsx` |
| 테스트 | 대상 파일명 + `.test.ts` | `study-date.test.ts`, `sessions.test.ts` |
| 마이그레이션 | `NNN_설명.sql` (3자리 번호, snake_case) | `001_init.sql`, `002_add_stamp_index.sql` |

### 3.4 변수·함수·타입

| 대상 | 규칙 | 예 |
|---|---|---|
| 변수·함수 | camelCase, 함수는 동사로 시작 | `startLearningSession`, `calcStreak`, `toStudyDate` |
| 타입 | PascalCase, 도메인 식별자 그대로 | `MemberRole`, `DifficultyLevel`, `LearningSession` |
| 상수 배열(enum 값 목록) | UPPER_SNAKE | `DIFFICULTY_LEVELS`, `STAMP_MIN_LEARNER_UTTERANCES = 5` |
| 불리언 | `is`/`has` 접두 | `isQualifyingSession`, `hasStampToday` |
| 에러 코드 | UPPER_SNAKE, 상황을 명사로 | `SESSION_ALREADY_IN_PROGRESS`, `SESSION_NOT_IN_PROGRESS`, `LOGIN_ID_TAKEN` |

**오류 코드 목록** (`AppError(code)`와 오류 응답 `error.code` 값. 상세는 `docs/swagger.json`)

| 코드 | HTTP | 상황 |
|---|---|---|
| `VALIDATION_ERROR` | 400 | 입력 형식·규칙 위반(5.5), JSON이 아닌 상태 변경 요청 |
| `INVALID_CREDENTIALS` | 401 | 로그인: 아이디 없음 또는 비밀번호 불일치(5.3) |
| `UNAUTHENTICATED` | 401 | 로그인 필요(쿠키 없음·만료·`APPROVED` 아님, 5.3, 5.4) |
| `MEMBER_PENDING` | 403 | 로그인: 비밀번호는 맞지만 `PENDING`(AC-02-2) |
| `MEMBER_REJECTED` | 403 | 로그인: 비밀번호는 맞지만 `REJECTED`(AC-02-2) |
| `FORBIDDEN` | 403 | 역할 불일치(5.4) |
| `ORIGIN_NOT_ALLOWED` | 403 | 상태 변경 요청의 `Origin`이 허용 출처가 아님(5.10) |
| `NOT_FOUND` | 404 | 없거나 본인 소유가 아닌 리소스(5.4, DQ-04) |
| `LOGIN_ID_TAKEN` | 409 | 가입: 이미 쓰는 로그인 아이디(AC-01-4) |
| `MEMBER_NOT_PENDING` | 409 | 승인/거절 대상이 `PENDING`이 아님(AC-04-2) |
| `SESSION_ALREADY_IN_PROGRESS` | 409 | 이미 `IN_PROGRESS` 세션이 있음(BR-14) |
| `SESSION_NOT_IN_PROGRESS` | 409 | `COMPLETED` 세션에 발화 추가(BR-13) |
| `PARTNER_REPLY_FAILED` | 502 | 발화 API에서 Claude 응답 생성 실패(AC-09-5, DA-05) |
| `TTS_FAILED` | 502 | 음성 합성 API에서 Google TTS 호출 실패·타임아웃(BE-17). 앱은 기기 음성으로 대체 |
| `TTS_UNAVAILABLE` | 503 | 서버에 `GOOGLE_TTS_API_KEY`가 없음(BE-17). 앱은 기기 음성으로 대체 |
| `INTERNAL_ERROR` | 500 | 예상하지 못한 오류(5.6) |

매직 넘버(5개, 12자, 20자)는 `domain/`의 이름 있는 상수로 둔다. 값이 임시이기 때문이다(A-11, A-13).

### 3.5 DB 테이블·컬럼

- 테이블: snake_case **단수형**, PRD 10장 이름 그대로(`member`, `theme`, `learning_session`, `utterance`, `learning_report`, `correction`, `stamp`) + 인증용 `auth_session`, 이력용 `schema_migrations`.
- 컬럼: snake_case. PK `id`(`bigint generated always as identity`), FK `<참조 테이블>_id`.
- 시각은 `*_at timestamptz`(UTC 저장), 날짜는 `*_date date`(KST 기준 날짜). `timestamp without time zone`은 쓰지 않는다(NFR-12).
- enum 컬럼은 PostgreSQL `ENUM` 타입 대신 **`text` + `CHECK` 제약**을 쓴다. 값 추가가 마이그레이션 한 줄로 끝나고, 값은 도메인 enum 문자열과 같다.
- 제약·인덱스 이름을 명시한다. 유니크 위반(`23505`)을 제약 이름으로 에러 코드에 매핑하기 위해서다.

```sql
CREATE UNIQUE INDEX learning_session_one_in_progress_per_member
  ON learning_session (member_id) WHERE status = 'IN_PROGRESS';           -- BR-14
ALTER TABLE stamp ADD CONSTRAINT stamp_member_study_date_key
  UNIQUE (member_id, study_date);                                         -- BR-09
ALTER TABLE learning_report ADD CONSTRAINT learning_report_session_id_key
  UNIQUE (session_id);                                                    -- BR-08
```

### 3.6 enum

- 값은 도메인 정의 그대로 UPPER_SNAKE 문자열이다. 번역·약어·소문자 변환을 하지 않는다. 화면 표시용 한국어 라벨은 프론트에서만 매핑한다(예: `ADULT_BEGINNER` → "성인 초급").
- TS `enum` 대신 `as const` 배열 + 유니온 타입을 쓴다. 타입 제거 실행과 호환되고, 배열을 그대로 입력 검증에 쓴다.

```ts
export const DIFFICULTY_LEVELS = ['KINDERGARTEN', 'ELEMENTARY_LOWER', 'ELEMENTARY_UPPER',
  'MIDDLE_SCHOOL', 'HIGH_SCHOOL', 'ADULT_BEGINNER', 'ADULT_ADVANCED'] as const; // BR-18
export type DifficultyLevel = (typeof DIFFICULTY_LEVELS)[number];
```

| 타입 이름 | 값 | 근거 |
|---|---|---|
| `MemberRole` | `ADMIN`, `LEARNER` | 도메인 2장 |
| `MemberStatus` | `PENDING`, `APPROVED`, `REJECTED` | 도메인 5.1 |
| `TargetLanguage` | `EN`, `JA` | BR-06 |
| `DifficultyLevel` | 위 7개 | BR-18 |
| `ThemeType` | `PRESET`, `CUSTOM` | 도메인 3장 Theme 유형(타입 이름은 DA-06) |
| `SessionStatus` | `IN_PROGRESS`, `COMPLETED` | 도메인 5.2 |
| `Speaker` | `LEARNER`, `PARTNER` | 도메인 3장 Utterance |

### 3.7 API

- 경로: PRD 9.3을 따른다. `/api` 접두, 리소스는 kebab-case **복수형**, 본인 리소스는 `/api/me/...`, 상태 전이 행위는 `POST .../동사`(`/approve`, `/reject`, `/end`).
- JSON 필드: camelCase. DB의 snake_case는 SQL 별칭(`ended_at AS "endedAt"`)으로 바꾼다. 변환 라이브러리를 쓰지 않는다.
- 시각은 ISO 8601 UTC 문자열(`2026-12-02T11:30:00.000Z`), 기준 날짜는 `'YYYY-MM-DD'`(KST).
- 오류 응답 형식은 하나로 통일한다.

```json
{ "error": { "code": "SESSION_ALREADY_IN_PROGRESS", "message": "진행 중인 학습이 있어요." } }
```

---

## 4. 테스트/품질 원칙

### 4.1 무엇을 어느 수준으로

| 수준 | 대상 | 방식 | 근거 |
|---|---|---|---|
| 단위 (DB 없음) | `domain/` 전부: 닉네임·테마 정규화(BR-16, BR-17), enum 검증(BR-06, BR-18), 인정 세션 판정(BR-10, A-11), `toStudyDate`, `calcStreak`(BR-11). `claude/`의 응답 파서(RK-07, BR-15) | 순수 함수 입출력. 경계값 필수(12자/13자, 20자/21자, 발화 4개/5개, KST 23:59:59/00:00:00) | KPI-05 |
| 통합 (HTTP + 실제 PostgreSQL, Claude 모킹) | API별 수용 기준(AC-xx), 도메인 6.1 검증 예시 8건, SC-18 권한 거부 9건, 시나리오 대체 입력 표 | `app`을 `listen(0)`으로 띄우고 `fetch`로 호출. 테스트마다 테이블 `TRUNCATE` | KPI-04, NFR-06 |
| 동시성 | 4.4 | 실제 PostgreSQL 필수 | NFR-04 |
| 수동 | 음성 인식·재생(Chrome), 난이도별 응답 차이(SC-08 확인 포인트, RK-06), 반응형(NFR-10) | 체크리스트 | NFR-10, NFR-11 |
| 부하 | KPI-01, KPI-02, KPI-03 | k6 스크립트, 실제 Claude API 사용(PRD 11장) | Day 5 |

- **프론트엔드 자동 테스트는 MVP에서 쓰지 않는다.** 화면 로직이 얇고, 규칙은 서버 테스트가 보장한다. 프론트에 분기 많은 로직이 생기면 그 함수만 Vitest 단위 테스트한다. 현재는 대화 화면 마이크 상태 전이(와이어프레임 3.3)를 순수 함수 `pages/talkReducer.ts`로 빼서 `talkReducer.test.ts`로 테스트한다.
- **커버리지 게이트는 두지 않는다.** 대신 "BR 18개와 P0 AC 전부에 테스트가 1개 이상"을 완료 기준으로 한다. 측정이 필요하면 `server/src/domain`·`features/*/service.ts` 기준 80%를 참고치로 본다.
- 테스트 이름에 ID를 넣는다: `it('BR-10: 12/2 23:50 시작, 12/3 00:10 종료 → 12/3 도장')`. 도메인 10장 `테스트` 열에는 테스트 파일 경로를 적는다.

### 4.2 도메인 6.1 검증 예시 매핑

| 6.1 예시 | 수준 | 테스트 위치 |
|---|---|---|
| BR-02 `PENDING` 로그인 거부 | 통합 | `test/auth.test.ts` |
| BR-03 `LEARNER`의 승인 시도 거부 | 통합 | `test/admin.test.ts` |
| BR-10 발화 4개 → 도장 없음 | 단위 + 통합 | `domain/rules.test.ts`, `test/sessions-end.test.ts` |
| BR-10 10:00·15:00 인정 세션 → 도장 1개, 근거 10:00 | 통합 (시각 고정) | `test/sessions-end.test.ts` |
| BR-10 23:50 시작·00:10 종료 → 12/3 도장 | 단위 + 통합 (시각 고정) | `domain/study-date.test.ts`, `test/sessions-end.test.ts` |
| BR-14 `IN_PROGRESS` 있을 때 새 세션 거부 | 통합 + 동시성 | `test/sessions.test.ts` |
| BR-16 `"  "` / 13자 거부 | 단위 + 통합 | `domain/rules.test.ts`, `test/me.test.ts` |
| BR-17 `" 축구 "` → `"축구"` | 단위 + 통합 | `domain/rules.test.ts`, `test/sessions.test.ts` |

### 4.3 날짜 계산 (BR-10, BR-11)

- 기준 날짜 계산은 `domain/study-date.ts`의 함수 하나로만 한다. SQL과 JS 양쪽에서 따로 계산하지 않는다.

```ts
// UTC 시각 → KST 기준 날짜 'YYYY-MM-DD' (A-12). 'en-CA' 로캘이 YYYY-MM-DD 형식을 준다.
export const toStudyDate = (instant: Date): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(instant);
```

- `calcStreak(stampDates: string[], today: string): number`는 순수 함수로, 도메인 BR-11 예시 표 4건(AC-13-3)을 그대로 테스트 케이스로 쓴다. 날짜 덧셈·뺄셈은 `'YYYY-MM-DD'`를 UTC 자정 `Date`로 바꿔 하루씩 빼서 처리한다(서머타임 없는 KST라 안전).
- 필수 경계 테스트: KST 00:00:00 정각, 23:59:59, UTC로는 전날인 KST 08:59, 월·연 경계(12/31 → 1/1).

### 4.4 DB 제약 동시성 테스트 (NFR-04)

애플리케이션 검사를 통과한 두 요청이 동시에 INSERT하는 상황을 재현한다. 각 테스트는 "응답 결과"와 "DB 행 수" 둘 다 확인한다.

| 테스트 | 방법 | 기대 결과 |
|---|---|---|
| 세션 동시 시작 (AC-08-3, SC-14 대체 입력) | 같은 회원으로 `POST /api/sessions` 2건을 `Promise.all` | 하나는 201, 하나는 409 `SESSION_ALREADY_IN_PROGRESS`. `IN_PROGRESS` 행 1개 |
| 종료 동시 호출 (BR-08, G-12) | 같은 세션에 `POST /end` 2건 동시 | 둘 다 같은 리포트 반환(멱등, DQ-03). 리포트 1개, 도장 최대 1개 |
| 같은 날 도장 중복 (AC-12-2) | 도장 INSERT 2건을 서로 다른 커넥션에서 동시 | 1건만 남음 |
| 제약 자체 | 서비스를 거치지 않고 SQL로 두 번째 `IN_PROGRESS` INSERT | `23505` 오류, 제약 이름 `learning_session_one_in_progress_per_member` |

- 409 매핑은 서비스가 미리 조회해서가 아니라 **유니크 위반 오류를 잡아서** 만든다. 미리 조회는 메시지용으로만 쓴다.

### 4.5 Claude 모킹

- 자동 테스트에서 실제 Claude API를 호출하지 않는다(비용, 비결정성, 네트워크 의존).
- `vi.mock('../src/claude/client.ts')`로 `generatePartnerReply`, `generateCorrections`를 대체한다. 시나리오별 반환값:
  - 정상: 고정 문자열 / 고정 교정 목록 (SC-08, SC-09)
  - 빈 목록: 교정 0건 리포트 (SC-10, AC-11-2)
  - 예외 throw: 응답 실패(SC-15, AC-09-5), 교정 실패(SC-16, AC-10-4)
- 파서는 모킹하지 않고 잘못된 JSON·없는 발화 ID 등 실제 문자열로 단위 테스트한다(RK-07).
- 실제 API 확인은 수동(EN/JA 각 1회, 난이도 양 끝 비교)과 Day 5 부하 테스트에서만 한다.
- Google TTS도 실제로 호출하지 않는다. 통합 테스트(`test/tts.test.ts`)는 `synthesize`를 `vi.mock`으로 대체하고, 단위 테스트(`features/tts/service.test.ts`)는 `vi.spyOn(globalThis, 'fetch')`로 요청 형식·오류 변환(503/502)을 확인한다.

### 4.6 시각 고정 (SA-06)

- 서비스는 `now`를 인자로 받으므로 단위·서비스 테스트는 원하는 시각을 직접 넘긴다.
- HTTP 통합 테스트는 `vi.useFakeTimers({ toFake: ['Date'] })` + `vi.setSystemTime('2026-12-02T14:50:00Z')`로 `Date`만 고정한다. 타이머까지 가짜로 만들면 `pg`·HTTP의 타임아웃이 멈춘다.
- DB 기본값 `DEFAULT now()`는 감사용 컬럼(`created_at`)에만 쓴다. 도메인 시각(`signed_up_at`, `started_at`, `ended_at`, `spoken_at`, `study_date`)은 항상 애플리케이션이 값을 넘긴다. 그래야 시각 고정이 DB까지 일관된다.

### 4.7 린트/포맷/검사

- `npm run check` 한 명령으로 `tsc --noEmit`(web, server) + `biome check` + `vitest run`을 실행한다. 커밋 전에 직접 돌린다.
- Biome 기본 규칙 + 포맷(들여쓰기 2칸, 작은따옴표, 세미콜론). 규칙 커스터마이즈는 실제로 걸리는 문제가 생길 때만 한다.
- `tsconfig`: `strict: true`, `noUncheckedIndexedAccess: true`, 서버는 `erasableSyntaxOnly: true`, `allowImportingTsExtensions: true`.
- pre-commit 훅(husky 등)과 CI는 MVP에서 두지 않는다. 1인 개발이라 `npm run check`로 충분하다. 협업자가 생기면 GitHub Actions에서 같은 명령을 실행한다.

---

## 5. 설정/보안/운영 원칙

### 5.1 환경변수

- 모든 설정은 환경변수(`process.env`)로 받고, `server/src/config.ts` 한 곳에서 읽어 모듈 로드 시 검증한다. 필수 값이 없으면 함수가 뜨지 않게 한다(조용한 기본값 금지).
- **운영**: Vercel 프로젝트 설정의 Environment Variables(Production/Preview 구분)에 넣는다. `ANTHROPIC_API_KEY`는 Sensitive로 표시한다. Neon 연동 시 DB 변수는 자동으로 들어온다.
- **로컬**: `server/.env`를 `process.loadEnvFile()`(Node 내장)로 읽는다. `.env`는 `.gitignore`, `server/.env.example`만 커밋한다. 필요하면 `vercel env pull`로 개발용 값을 받는다.

| 변수 | 용도 | 비고 |
|---|---|---|
| `DATABASE_URL` | 앱의 PostgreSQL 접속 | 운영은 Neon 풀링 문자열(자동 주입). 로컬은 Docker, 테스트는 별도 DB(`study_test`) |
| `DATABASE_URL_UNPOOLED` | 마이그레이션·시드 스크립트용 직접 접속 | 운영 Neon 연동 시 자동 주입. 로컬은 `DATABASE_URL`과 같아도 된다 |
| `ANTHROPIC_API_KEY` | Claude API 키 | 서버 전용(5.2). 운영은 Vercel 환경변수(Sensitive) |
| `CLAUDE_MODEL` | 모델 ID | 기본 `claude-sonnet-5-5` (PA-08) |
| `GOOGLE_TTS_API_KEY` | Google Cloud Text-to-Speech API 키 (선택) | 서버 전용(5.2). Text-to-Speech API만 허용하도록 키를 제한한다. 없으면 앱은 기기 음성만 쓴다. 운영은 Vercel 환경변수(Sensitive) |
| `ADMIN_LOGIN_ID`, `ADMIN_PASSWORD` | 관리자 시드 | 시드 스크립트에서만 읽음(FR-14, AC-14-1) |
| `PORT` | 로컬 `src/server.ts` 포트(기본 3000) | Vercel에서는 쓰지 않는다 |
| `COOKIE_SECURE` | 쿠키 `Secure` 속성 | 운영 `true`, 로컬 HTTP 개발만 `false` |
| `CORS_ORIGINS` | CORS 허용 출처 목록(쉼표 구분, 정확히 일치) | **필수**(Preview는 `CORS_ORIGIN_PATTERN`이 있으면 비워도 됨). 예: 운영 `https://app.example.com`, 로컬 `http://localhost:5173`. `*` 금지(5.10) |
| `CORS_ORIGIN_PATTERN` | 미리보기 프론트 주소를 허용하는 정규식 1개(`^…$` 고정) | **Vercel Preview 환경에만** 넣는다. 예: `^https://study-web-[a-z0-9-]+-<팀슬러그>\.vercel\.app$`. `VERCEL_ENV=production`에서 값이 있으면 서버가 뜨지 않는다(5.10) |
| `COOKIE_SAME_SITE` | 쿠키 `SameSite` 속성 | 기본 `lax`. FE·BE가 서로 다른 사이트(등록 도메인이 다름)일 때만 `none`(5.10) |

**프론트엔드 (`web/`)**

- Vite 규칙대로 `web/.env`(로컬), `web/.env.production`(또는 배포 플랫폼 빌드 환경변수)에서 읽는다. `web/.env.example`만 커밋한다.
- 값은 **빌드 시점에** 번들에 박힌다. API 주소를 바꾸면 프론트를 다시 빌드해야 한다.
- `import.meta.env`는 `web/src/config.ts` 한 곳에서만 읽고, 다른 파일은 이 모듈을 import한다.

| 변수 | 용도 | 비고 |
|---|---|---|
| `VITE_API_BASE_URL` | 백엔드 API 주소(출처만, 끝 `/` 없음) | 예: `https://api.example.com`. 로컬은 비워 두면 Vite 프록시(`/api` → `:3000`)를 쓴다. 비밀 값 아님(5.2) |

### 5.2 Claude API 키는 서버에만 (NFR-07)

- 프론트엔드에는 비밀 값이 하나도 없다. `VITE_` 접두 환경변수에 키·토큰을 넣지 않는다(빌드 산출물에 그대로 들어간다).
- 배포 전 `web/dist`에서 `sk-ant` 문자열이 없는지 검사한다(NFR-07 검증 방법).
- 키는 로그·오류 응답에 출력하지 않는다. SDK 오류 객체를 그대로 응답에 넣지 않는다.
- `GOOGLE_TTS_API_KEY`도 같다. 프론트는 Google을 직접 부르지 않고 `POST /api/tts`(로그인 `LEARNER`만)를 거친다.

### 5.3 비밀번호·인증 (NFR-06, FR-02)

- 비밀번호는 `crypto.scrypt`(솔트 포함) 해시만 저장한다. 비교는 `timingSafeEqual`.
- 로그인 순서: 아이디 조회 → **비밀번호 확인** → 회원 상태 확인. 비밀번호가 틀리면 아이디 존재·상태와 무관하게 같은 401 메시지를 준다. `PENDING`/`REJECTED` 메시지(AC-02-2)는 비밀번호가 맞을 때만 보여 준다(G-12 제안 채택).
- 로그인 성공 시 무작위 32바이트 토큰을 쿠키 `sid`(HttpOnly 고정. `SameSite`·`Secure`는 5.1의 `COOKIE_SAME_SITE`·`COOKIE_SECURE`를 따르며 운영 기본은 `Lax`·`Secure`)로 주고, DB에는 SHA-256 해시와 만료 시각만 저장한다. 로그아웃은 행 삭제.
- 인증 미들웨어는 매 요청 `auth_session` ↔ `member`를 조인해 `status = APPROVED`를 확인한다(BR-02). 상태가 바뀌면 다음 요청부터 거부된다.
- 쿠키 `SameSite` 값은 `COOKIE_SAME_SITE`를 따른다. 분리 배포에서의 쿠키·CSRF 규칙은 5.10.

### 5.4 권한·소유권 검사

| 검사 | 위치 | 규칙 |
|---|---|---|
| 로그인 여부 | 미들웨어 `requireLogin` | 없으면 401 (SA-05) |
| 역할 | 미들웨어 `requireRole('ADMIN')` / `requireRole('LEARNER')` | 다르면 403 (AC-03-2, AC-04-3, AC-08-2) |
| 소유권 | 서비스의 SQL 조건 | `WHERE id = $1 AND member_id = $2`. 결과 없으면 404 (AC-11-3, SC-18 #4, #5) |
| 본인 리소스 | 경로가 `/api/me/...`이고 대상 ID를 **요청에서 받지 않음** | 닉네임 수정은 로그인 회원 ID만 사용(BR-04, SC-18 #3) |
| 대량 할당 | 라우트에서 허용 필드만 꺼냄 | 가입 요청의 `role`·`status`는 무시, 항상 `LEARNER`/`PENDING`(BR-01, AC-14-2) |

- 타인 리소스에 403이 아니라 404를 주는 이유: 다른 회원의 세션 ID 존재 여부를 알려 주지 않기 위해서다(DQ-04 결정).
- `GET /api/themes`는 `PRESET`만 반환한다. 다른 회원이 입력한 `CUSTOM` 테마가 노출되지 않게 한다(G-08 제안 채택).

### 5.5 입력 검증 위치

| 단계 | 하는 일 | 예 |
|---|---|---|
| 1. 라우트 | 형식: 타입, 필수값, enum 포함 여부, 최대 길이, 허용 필드만 추출 | `targetLanguage`가 `TARGET_LANGUAGES`에 있는가(BR-06), 발화 텍스트 1~500자(DA-03) |
| 2. 도메인 함수 | 규칙: 정규화와 BR 검증. 라우트가 호출 | `normalizeNickname`(BR-16), `normalizeCustomThemeName`(BR-17) |
| 3. 서비스 | 상태 조건: 현재 DB 상태에 따른 허용 여부 | `IN_PROGRESS`에서만 발화 추가(BR-13), `PENDING`에만 승인(BR-03) |
| 4. DB | 최종 보장: `CHECK`, `UNIQUE`, `NOT NULL`, FK | enum `CHECK`, 길이 `CHECK`, 부분 유니크 인덱스 |

- 검증 라이브러리(zod 등)는 쓰지 않는다. 입력 받는 API가 6개 남짓이고 필드가 적다. 입력 API가 늘어 검증 코드가 반복되면 도입한다.
- 프론트 검증(와이어프레임 2.3의 버튼 비활성, "1~20자" 안내)은 같은 상수를 복사해 쓰되 서버 검증을 대신하지 않는다.
- `express.json({ limit: '16kb' })`로 본문 크기를 제한한다.

### 5.6 오류 처리

- 서비스는 `AppError(code)`를 던진다. 공통 에러 미들웨어가 코드 → HTTP 상태(400/401/403/404/409/502)로 바꾸고 3.7 형식으로 응답한다. 502는 외부 API 호출 실패에만 쓴다(Claude `PARTNER_REPLY_FAILED`, AC-09-5 / Google TTS `TTS_FAILED`). 503은 선택 기능의 키가 없을 때만 쓴다(`TTS_UNAVAILABLE`). 교정 생성 실패는 오류로 응답하지 않는다(AC-10-4).
- `pg`의 `23505`(유니크 위반)는 제약 이름으로 에러 코드에 매핑한다(4.4).
- 예상하지 못한 오류는 500 + 고정 메시지로 응답하고, 스택은 로그에만 남긴다.

### 5.7 로깅·지연 측정 (FR-15, NF-03, KPI-02, KPI-03)

- `console.log(JSON.stringify({...}))`로 한 줄 JSON을 쓴다. 운영 로그는 Vercel 런타임 로그에 모인다. 로거 헬퍼 `log(level, event, fields)` 하나만 둔다.
- 공통 필드: `ts`, `level`, `event`, `reqId`, `memberId`(있으면).
- 요청 로그: 응답 완료 시 `event: "http_request"`, `method`, `path`(ID는 `:id`로 치환한 라우트 패턴), `status`, `durationMs`. KPI-02 p95 계산용.
- **응답 지연 로그 (FR-15)**: 발화 API와 통화 시작 인사 API에서 `event: "partner_reply"`, `durationMs`(요청 수신 ~ 응답 반환), `claudeMs`(Claude 호출만), `ok`. 종료 API에서 `event: "corrections"`, `claudeMs`, `ok`, `count`. 교정 생성 실패는 `level: "error"`(AC-10-4).
- p50/p95는 부하 테스트 동안의 런타임 로그를 JSON으로 내려받아(`vercel logs` 또는 대시보드) `scripts/latency.ts`로 계산한다. 메트릭 서버는 두지 않는다. 로그 보관 기간이 요금제마다 짧으므로 테스트 직후 내려받는다(DQ-09).
- **로그에 남기지 않는 것**: 비밀번호, 쿠키·토큰, API 키, 발화 텍스트, 교정 내용(NF-02, NFR-09). 디버깅에 필요하면 길이·ID만 남긴다.
- 헬스 체크: `GET /api/health` → `SELECT 1` 성공 시 200. 배포 직후 수동 확인과 외부 모니터링에 쓴다.

### 5.8 마이그레이션·시드

- `server/migrations/NNN_*.sql`을 번호 순서로 실행한다. 각 파일은 한 트랜잭션, 적용 이력은 `schema_migrations(version, applied_at)`.
- **적용된 파일은 수정하지 않는다.** 변경은 새 번호 파일로 한다. 롤백 파일은 쓰지 않는다(전진 수정만). MVP 기간 운영 데이터가 없으므로 로컬은 DB를 지우고 다시 만들어도 된다.
- 시드(`scripts/seed.ts`)는 멱등이다: 관리자(`ON CONFLICT (login_id) DO NOTHING`), `PRESET` 테마(PA-07).
- 마이그레이션·시드는 함수 안에서 돌리지 않는다. 개발자 PC에서 Node로 `DATABASE_URL_UNPOOLED`(직접 접속)에 실행한다(CI는 MVP에 없음, 4.7). PgBouncer 풀링 연결은 여러 문장의 마이그레이션 트랜잭션에 맞지 않을 수 있다.
- 배포는 `main` 브랜치 push 시 Vercel Git 연동으로 백엔드·프론트가 자동 배포된다. 그래서 **스키마가 바뀐 변경은 push 전에** 개발자 PC에서 운영 DB에 마이그레이션 → 시드를 먼저 적용한다. 순서: 마이그레이션 → 시드 → push(백엔드·프론트 자동 배포).
- 마이그레이션은 새 코드와 이전 코드가 모두 동작하는 방향(컬럼·테이블 추가 위주)으로 쓴다. 이전 코드가 잠깐 새 스키마에서 돌 수 있기 때문이다.

### 5.9 배포

- **플랫폼: Vercel** (DQ-01 결정). 한 저장소에서 Vercel 프로젝트 2개를 만들고 각각 Root Directory를 지정한다.

| 구성 | Vercel 프로젝트 | 비고 |
|---|---|---|
| 프론트엔드 | `study-web` (Root Directory `web`, Vite 프리셋) | 빌드 환경변수에 `VITE_API_BASE_URL`. SPA 폴백은 `web/vercel.json`의 rewrites(모든 경로 → `/index.html`). 없으면 `/report/123` 같은 경로를 새로고침할 때 404가 난다 |
| 백엔드 | `study-server` (Root Directory `server`) | `src/index.ts`가 Express 앱을 `export default` → Vercel Functions(Node.js, Fluid compute). `/api/*`만 처리하고 정적 파일은 서빙하지 않는다. Claude 대기 시간 때문에 `server/vercel.json`에 `maxDuration` 60초를 지정한다(DA-04, DQ-09). 리전은 `sin1` |
| DB | Neon (Vercel 마켓플레이스) | 2.5. 백엔드 프로젝트에 연결 |

- **도메인 구성 (DQ-08 결정)**: 자체 도메인을 Vercel에 연결하고 하위 도메인으로 나눈다. 프론트 `app.<도메인>`, 백엔드 `api.<도메인>`. 교차 출처지만 같은 사이트라 `SameSite=Lax` 쿠키가 그대로 동작한다(5.10).
- 기본 주소 `*.vercel.app`을 운영에 쓰지 않는다. `vercel.app`은 공개 접미사 목록에 있어 두 프로젝트가 서로 다른 사이트로 취급되고, 교차 사이트 쿠키가 막혀 로그인이 유지되지 않는다. Preview 배포에서 로그인까지 확인하려면 별도 하위 도메인을 쓴다.
- 백엔드 함수 리전은 Neon DB 리전과 같게 둔다(왕복 지연 감소).
- **HTTPS 필수**: 마이크 접근(`getUserMedia`/음성 인식)은 보안 컨텍스트에서만 동작한다(NFR-08). TLS는 Vercel이 처리한다. Express는 `app.set('trust proxy', 1)`로 `X-Forwarded-Proto`를 믿고 `Secure` 쿠키를 인식한다.
- DB는 Neon PostgreSQL 1개(NFR-01 규모). 함수 인스턴스 수는 Vercel이 요청에 맞춰 조절하므로 관리하지 않는다(대신 풀 크기를 작게, 2.3).
- 배포 시 짝 맞추기: 프론트의 `VITE_API_BASE_URL` = 백엔드 주소, 백엔드의 `CORS_ORIGINS` = 프론트 주소. 한쪽만 바꾸면 모든 API 호출이 CORS 오류로 실패한다.
- 환경별 설정 요약

| Vercel 환경 | 프론트 `VITE_API_BASE_URL` | 백엔드 `CORS_ORIGINS` | 백엔드 `CORS_ORIGIN_PATTERN` | 백엔드 `COOKIE_SAME_SITE` | DB |
|---|---|---|---|---|---|
| Production | `https://api.<도메인>` | `https://app.<도메인>` | (비움) | `lax` | Neon 운영 |
| Preview | 백엔드 Preview 주소(브랜치별) | (비워도 됨) | 미리보기 프론트 정규식 | `none` | Neon Preview 브랜치 |
| 로컬 | 비움(프록시) 또는 `http://localhost:3000` | `http://localhost:5173` | (비움) | `lax` | Docker |
- 로컬 개발: `docker compose up db` → 백엔드 `node --watch src/server.ts`(`:3000`) + Vite(`:5173`, `/api`를 `:3000`으로 프록시). 분리 배포와 같은 조건으로 확인하려면 `VITE_API_BASE_URL=http://localhost:3000`으로 두고 프록시 없이 띄운다(이때 `CORS_ORIGINS=http://localhost:5173`).
- 로컬 개발에서 휴대폰(iOS)으로 확인할 때는 cloudflared 터널로 Vite 개발 서버를 연다. 터널 호스트는 `web/vite.config.ts`의 `server.allowedHosts`에 넣는다. 운영 구성이 아니다.

### 5.10 CORS·교차 출처 쿠키 (분리 배포)

**백엔드 CORS**

- `cors` 패키지 없이 `server/src/http/cors.ts` 미들웨어 하나(약 20줄)로 처리한다(2.4 의존성 기준).
- 요청의 `Origin`이 `CORS_ORIGINS`에 **정확히 일치**하거나, **Preview 환경에 한해** `CORS_ORIGIN_PATTERN` 정규식에 맞을 때만 다음 헤더를 준다. 와일드카드(`*`)와 부분 일치(`endsWith` 등)는 쓰지 않는다.
  - `Access-Control-Allow-Origin: <요청 Origin 그대로>` (`*` 금지: 쿠키 인증과 함께 쓸 수 없다)
  - `Access-Control-Allow-Credentials: true`
  - `Vary: Origin`
- 프리플라이트(`OPTIONS`)에는 `Access-Control-Allow-Methods: GET, POST, PATCH`, `Access-Control-Allow-Headers: Content-Type`, `Access-Control-Max-Age: 600`을 주고 204로 끝낸다.
- 라우터보다 먼저 등록한다. 에러 응답에도 CORS 헤더가 붙어야 프론트가 오류 본문(`{ "error": { "code", "message" } }`, 3.7)을 읽을 수 있다.

```ts
// server/src/http/cors.ts (요지)
const allowed = new Set(config.corsOrigins);
const previewPattern = config.corsOriginPattern ? new RegExp(config.corsOriginPattern) : null; // Preview 환경에서만 값이 있음
export const isAllowedOrigin = (origin) => allowed.has(origin) || (previewPattern?.test(origin) ?? false);

export function cors(req, res, next) {
  const origin = req.headers.origin;
  if (origin && isAllowedOrigin(origin)) {
    res.set({ 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Credentials': 'true', Vary: 'Origin' });
  }
  if (req.method === 'OPTIONS') { /* Allow-Methods/Headers/Max-Age 설정 */ return res.sendStatus(204); }
  next();
}
```

**CSRF**

- 상태 변경 요청(`POST`, `PATCH`, `DELETE`)은 `Origin` 헤더가 `isAllowedOrigin()`을 통과할 때만 처리하고, 없거나 다르면 403. CORS 헤더는 브라우저의 응답 읽기만 막을 뿐 요청 자체는 막지 않으므로 서버에서 따로 거부한다.
- 상태 변경 API는 `Content-Type: application/json`만 허용한다(단순 요청이 아니게 되어 프리플라이트가 강제된다).
- 별도 CSRF 토큰은 두지 않는다. 위 두 가지 + `SameSite`로 충분하다(동시 5명 MVP).

**쿠키**

- 프론트는 모든 요청을 `credentials: 'include'`로 보낸다(6.2 `api.ts`).
- 같은 사이트 하위 도메인 구성(권장, 5.9): `SameSite=Lax; Secure; HttpOnly`. 쿠키 `Domain` 속성은 지정하지 않는다(API 호스트 전용 쿠키).
- 다른 사이트 구성(예: `study-web.vercel.app` ↔ `study-server.vercel.app`, 5.9에서 운영 사용 금지): `COOKIE_SAME_SITE=none` + `Secure` 필수. 단, Safari 등 서드파티 쿠키를 막는 브라우저에서는 **로그인이 유지되지 않는다**. 이 구성을 쓸 수밖에 없으면 인증을 `Authorization: Bearer` 토큰 방식으로 바꾸는 것을 검토한다(DQ-08).

**미리보기(Preview) 배포**

Vercel은 브랜치·PR마다 `study-web-<해시>-<팀슬러그>.vercel.app`, `study-web-git-<브랜치>-<팀슬러그>.vercel.app` 같은 주소를 새로 만든다. 주소가 매번 바뀌므로 `CORS_ORIGINS`(정확히 일치)로는 허용할 수 없어 정규식을 쓴다.

- **운영 백엔드는 미리보기 주소를 허용하지 않는다.** `CORS_ORIGIN_PATTERN`은 Vercel 환경변수의 **Preview** 범위에만 넣는다. `config.ts`는 `VERCEL_ENV === 'production'`인데 이 값이 있으면 시작 시 오류를 낸다(실수로 운영에 넣는 것 방지).
- 정규식은 프로젝트 이름과 **팀 슬러그를 모두** 고정하고 `^…$`로 감싼다. `.`은 `\.`로 쓴다. `vercel.app`은 누구나 배포할 수 있는 공용 도메인이라 느슨한 패턴(`.*\.vercel\.app`)은 남의 사이트를 허용한다.
- 그래도 다른 팀이 이름을 맞춰 패턴을 통과할 가능성이 완전히 없지는 않다. 그래서 **Preview 백엔드는 운영 DB에 붙이지 않는다**: Neon 연동의 Preview 브랜치 DB(또는 별도 개발 DB)를 쓰고, 실제 회원 데이터를 넣지 않는다.
- 프론트 Preview의 `VITE_API_BASE_URL`은 Vercel의 브랜치별 Preview 환경변수로 백엔드 Preview 주소(예: `https://study-server-git-<브랜치>-<팀슬러그>.vercel.app`)를 넣는다. 운영 백엔드 주소를 넣지 않는다.
- 쿠키: 미리보기는 프론트·백엔드가 모두 `*.vercel.app`이라 서로 다른 사이트다. Preview 백엔드에는 `COOKIE_SAME_SITE=none`을 넣는다. Chrome에서는 로그인이 유지되지만 Safari 등 서드파티 쿠키를 막는 브라우저에서는 미리보기 로그인이 안 된다. 지원 범위가 Chrome이므로(NFR-11) 미리보기 확인은 Chrome으로 한다.

**테스트**

- `test/cors.test.ts`: 허용 출처 → CORS 헤더 있음, 미허용 출처 → 헤더 없음, 미허용 출처의 `POST` → 403, `OPTIONS` → 204.
- 같은 파일에 미리보기 패턴: 패턴에 맞는 주소 → 허용, 팀 슬러그만 다른 주소·`http://`·뒤에 문자가 더 붙은 주소(`…vercel.app.evil.com`) → 거부, 패턴 미설정 시 미리보기 주소 → 거부.
- `config` 단위 테스트: `VERCEL_ENV=production` + `CORS_ORIGIN_PATTERN` 설정 → 오류.

---

## 6. 디렉토리 구조

### 6.1 모노레포 최상위

```
study/
├── docs/                     # 기획 문서 (1~8번) + schema.sql, swagger.json
├── web/                      # 프론트엔드 (React SPA, Vercel 프로젝트 study-web)
├── server/                   # 백엔드 (Express API 전용, Vercel 프로젝트 study-server)
├── docker-compose.yml        # 로컬 PostgreSQL 17 (개발 DB study + 테스트 DB study_test)
├── docker/initdb/01-test-db.sql  # 컨테이너 첫 기동 시 study_test 생성
├── biome.json                # 린트·포맷 설정 (web, server 공통)
├── package.json              # npm workspaces ["web", "server"], 공통 스크립트(dev, check, build)
├── package-lock.json
└── .gitignore                # .env, node_modules, dist, coverage, .vercel
```

- npm workspaces로 설치·스크립트만 묶는다. `web`과 `server`는 서로 import하지 않는다.
- enum 상수는 서버(`server/src/domain/enums.ts`)가 원본이고, 프론트(`web/src/domain.ts`)는 화면용 사본을 둔다. 각 사본 위에 `// 원본: server/src/domain/enums.ts` 주석을 단다. 값이 7개 남짓이라 공용 패키지보다 복사가 싸다(1.1).

### 6.2 프론트엔드 (`web/`)

```
web/
├── index.html                # 첫 화면 전에 저장된 테마를 적용하는 인라인 스크립트
├── .env.example              # VITE_API_BASE_URL (값 예시만)
├── vite.config.ts            # React 플러그인, 개발 서버 /api 프록시 → :3000, allowedHosts(휴대폰 테스트 터널) (로컬 전용)
├── vercel.json               # SPA 폴백 rewrites (5.9)
├── tsconfig.json
├── package.json
└── src/
    ├── main.tsx              # 진입점: App 마운트, styles.css
    ├── App.tsx               # 라우터·AuthProvider, 라우트 표, 로그인·역할 가드
    ├── auth.tsx              # 로그인 회원 컨텍스트 (유일한 전역 상태)
    ├── config.ts             # import.meta.env 읽기 (VITE_API_BASE_URL)
    ├── api.ts                # fetch 래퍼 1개 + 엔드포인트별 함수, 오류 형식 해석
    ├── speech.ts             # 브라우저 음성 격리 (STT/TTS, 고품질 음성 재생, 지원 여부, 2.3)
    ├── domain.ts             # enum 사본, 한국어 라벨, 입력 길이 상수(화면 검증용)
    ├── styles.css            # 전역 스타일, 라이트/다크 테마 변수, 768px 분기점 1개
    ├── pages/                # 라우트 1개 = 파일 1개, 화면 전용 CSS는 같은 이름 .css
    │   ├── LoginPage.tsx
    │   ├── SignupPage.tsx
    │   ├── HomePage.tsx               # 오늘 도장·연속 학습일, 학습 시작 (SA-01)
    │   ├── NicknamePage.tsx
    │   ├── SetupPage.tsx / .css       # 언어·난이도·테마, 진행 중 세션 안내 (와이어프레임 2)
    │   ├── TalkPage.tsx / .css        # 음성 대화(통화 모드, 상대 목소리 선택), 종료 확인 시트(파일 안 ConfirmSheet) (와이어프레임 3, 4)
    │   ├── talkReducer.ts             # 마이크 상태 전이 순수 함수 (+ talkReducer.test.ts)
    │   ├── ReportPage.tsx / .css      # 교정 목록 (와이어프레임 5)
    │   └── AdminMembersPage.tsx / .css  # 승인 대기 목록
    └── components/           # 2개 이상 페이지에서 쓰는 것만
        ├── Layout.tsx                 # 헤더(테마 전환, 로그아웃) + Outlet
        └── form.css                   # 로그인·가입·닉네임 등 폼 공통 스타일
```

| 폴더/파일 | 역할 | 규칙 |
|---|---|---|
| `pages/` | 화면 단위. 데이터 로드(`useEffect` + `api.ts`)와 화면 상태(`useState`)를 직접 가진다 | 페이지끼리 import하지 않는다 |
| `components/` | 재사용 UI | 한 페이지에서만 쓰는 조각은 그 페이지 파일 안에 둔다. 두 번째 사용처가 생기면 옮긴다 |
| `api.ts` | 서버 호출의 유일한 통로. URL은 `${API_BASE_URL}/api/...`, `credentials: 'include'`, 오류 응답 본문 `{ "error": { "code", "message" } }`(3.7)에서 `{ code, message }`를 꺼내 넘김, 401이면 로그인 화면으로 | 컴포넌트에서 `fetch` 직접 호출 금지 |
| `speech.ts` | 브라우저 음성 API·고품질 음성 재생의 유일한 통로. 고품질 음성 합성은 `api.ts`를 거친다 | 컴포넌트에서 `window.SpeechRecognition`·`speechSynthesis`·`AudioContext` 직접 접근 금지 |
| `auth.tsx` | 앱 시작 시 `GET /api/me`로 로그인 회원을 불러와 컨텍스트로 제공 | 전역 상태는 이것 하나 |

- 상태관리 라이브러리·데이터 패칭 라이브러리 없이 시작한다(1.1). 대화 화면의 마이크 상태(와이어프레임 3.3)는 `useReducer` 하나(`talkReducer.ts`)로 표현한다.
- 기기별 선호값(테마, 상대 목소리)만 `localStorage`에 둔다(2.5).

### 6.3 백엔드 (`server/`)

```
server/
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── vercel.json               # 함수 maxDuration, 리전 (5.9)
├── .env.example              # 로컬 환경변수 목록 (값 없음). .env는 커밋 금지
├── migrations/
│   ├── 001_init.sql          # 테이블 8개 + CHECK·UNIQUE·부분 유니크 인덱스
│   └── 001_init.test.ts      # 테이블·제약 이름·제약 거부 테스트
├── scripts/                  # 각 스크립트 옆에 *.test.ts (migrate, latency)
│   ├── migrate.ts            # migrations/ 순서 적용
│   ├── seed.ts               # 관리자(FR-14), PRESET 테마(PA-07). 멱등
│   └── latency.ts            # 로그에서 partner_reply p50/p95 계산 (FR-15)
├── src/
│   ├── index.ts              # Vercel 진입점: export default app (listen 없음)
│   ├── server.ts             # 로컬 진입점: process.loadEnvFile() → app.listen(PORT)
│   ├── app.ts                # Express 앱 조립 (CORS, 미들웨어, 라우터, 에러 핸들러). 정적 파일 서빙 없음. 테스트에서 재사용
│   ├── config.ts             # 환경변수 읽기·검증 (단위 테스트 config.test.ts 옆에 둠)
│   ├── db.ts                 # pg Pool(max 3), query, withTransaction, DATE 타입 파서
│   ├── log.ts                # JSON 한 줄 로거
│   ├── http/
│   │   ├── cors.ts           # CORS 허용 출처 검사 + 상태 변경 요청 Origin 검사 (5.10)
│   │   ├── auth.ts           # requireLogin, requireRole, 쿠키 토큰 처리
│   │   ├── errors.ts         # AppError, 에러 코드 → HTTP 상태, 23505 매핑, 에러 미들웨어
│   │   └── request-log.ts    # 요청 로그 미들웨어 (durationMs)
│   ├── domain/               # 순수 함수. I/O 없음
│   │   ├── enums.ts          # 3.6의 enum 원본
│   │   ├── rules.ts          # normalizeNickname(BR-16), normalizeCustomThemeName(BR-17), isQualifyingSession(BR-10)
│   │   └── study-date.ts     # toStudyDate, calcStreak (BR-09~BR-11)
│   ├── claude/
│   │   ├── client.ts         # SDK 호출. generatePartnerReply(통화 시작 인사 포함), generateCorrections
│   │   ├── prompts.ts        # 난이도별 지침(RK-06), 시스템 프롬프트
│   │   └── parse.ts          # 교정 JSON 파싱·검증 (RK-07, BR-15)
│   └── features/             # 기능별: routes.ts(HTTP) + service.ts(유스케이스·SQL)
│       ├── auth/             # signup, login, logout, GET /api/me (FR-01, FR-02)
│       ├── admin/            # 승인 대기 목록, approve/reject (FR-03, FR-04)
│       ├── me/               # 닉네임 수정, 도장·연속 학습일 (FR-05, FR-13)
│       ├── themes/           # PRESET 목록 (FR-07)
│       ├── sessions/         # 시작·현재·발화·통화 시작 인사 (service.ts), 종료·리포트 (end.ts) (FR-08~FR-12)
│       └── tts/              # POST /api/tts, Google Cloud TTS 호출 (service.ts + service.test.ts, 2.3)
└── test/                     # 통합·동시성 테스트 (실제 DB, Claude·TTS 모킹)
    ├── helpers.ts            # 앱 기동, DB 초기화, 회원 생성·로그인 헬퍼
    ├── auth.test.ts
    ├── admin.test.ts
    ├── me.test.ts
    ├── themes.test.ts
    ├── sessions.test.ts
    ├── sessions-end.test.ts
    ├── tts.test.ts
    ├── authorization.test.ts # SC-18 9건
    ├── cors.test.ts          # CORS·CSRF·미리보기 패턴 (5.10)
    ├── http.test.ts          # health, 요청 로그 (5.7)
    └── seed.test.ts          # 시드 멱등
```

- `src/` 단위 테스트는 대상 옆에 둔다: `app.test.ts`, `config.test.ts`, `db.test.ts`, `log.test.ts`, `http/errors.test.ts`, `domain/*.test.ts`, `claude/*.test.ts`, `features/tts/service.test.ts`.
- 부하 테스트(k6) 스크립트는 아직 없다(Day 5, 4.1).

| 폴더 | 역할 | 규칙 |
|---|---|---|
| `features/<기능>/` | API 라우트와 유스케이스. 기능이 커지면 같은 폴더 안에서 파일만 나눈다(예: `sessions/end.ts`) | 다른 기능의 `service.ts`를 import해도 되지만 `routes.ts`는 import하지 않는다 |
| `domain/` | 도메인 규칙의 단일 출처. 단위 테스트는 같은 폴더에 `*.test.ts`로 둔다 | `pg`, `express`, `claude/`, `Date.now()` 금지 |
| `claude/` | 외부 LLM 경계 (2.3) | DB 접근 금지 |
| `http/` | 기능 공통 HTTP 관심사 | 비즈니스 규칙 금지 |
| `migrations/`, `scripts/` | 앱 실행과 분리된 운영 작업. 개발자 PC에서 Node로 실행(배포 함수에 포함되지 않음) | 앱 코드(`src/`)의 `db.ts`, `config.ts`는 재사용 가능 |
| `src/index.ts`, `src/server.ts` | 진입점 2개(운영 Vercel / 로컬). 둘 다 `app.ts`만 import하고 로직을 두지 않는다 | 테스트도 `app.ts`를 직접 띄운다 |
| `test/` | HTTP 수준 테스트. 단위 테스트는 대상 파일 옆 | 실제 Claude 호출 금지 |

---

## 7. 가정 및 미결 사항

### 7.1 가정 (이 문서에서 정한 것)

| ID | 가정 | 관련 |
|---|---|---|
| DA-01 | 로그인 상태는 DB 세션(`auth_session` 테이블) + HttpOnly 쿠키로 관리한다. PRD 10장에 반영됨(PRD v0.4) | NFR-05, G-11 |
| DA-02 | 로그인 세션 만료는 마지막 로그인 후 14일로 한다(갱신 없음). PRD AC-02-4에 반영 | G-11 |
| DA-03 | 발화 텍스트 최대 500자, 로그인 아이디 4~20자 영문 소문자·숫자, 비밀번호 8~72자로 한다. PRD AC-01-6, AC-09-1, 10장에 반영 | G-11, NFR-08 |
| DA-04 | 대화 상대 응답 생성 시 최근 20개 발화만 보내고, Claude 호출 타임아웃은 20초, 재시도 1회로 한다 | RK-03, Q-21, G-06 |
| DA-05 | 발화 API에서 Claude 호출이 실패해도 방금 저장한 `LEARNER` 발화는 유지되고 도장 인정 발화로 센다 | AC-09-5, G-06 |
| DA-06 | 테마 유형 타입 이름은 `ThemeType`으로 한다(도메인 3장에 유형 값만 있고 타입 이름은 없음) | 도메인 3장 |
| DA-07 | 종료 API는 (1) 완료·리포트·도장 트랜잭션 → (2) 교정 생성 → (3) 교정 저장 순서로 처리한다. 교정 생성이 끝날 때까지 응답을 기다린다 | PRD 9.2, AC-10-4, G-13 |
| DA-08 | enum 상수는 서버가 원본이고 프론트는 복사본을 둔다 | 6.1 |
| DA-09 | 타인 리소스 접근은 404, 역할 불일치는 403으로 응답한다(DQ-04 결정) | NFR-06, SC-18 |
| DA-10 | 로그인은 아이디 조회 → 비밀번호 확인 → 회원 상태 확인 순서로 한다. 상태 메시지(AC-02-2)는 비밀번호가 맞을 때만 보여 준다. PRD AC-02-2에 반영 | G-12, AC-02-2, 5.3 |
| DA-11 | `GET /api/themes`는 `PRESET`만 반환한다 | G-08, PRD 9.3, 5.4 |

### 7.2 미결 사항

| ID | 질문 | 관련 | 상태 |
|---|---|---|---|
| DQ-01 | 배포 플랫폼(HTTPS 자동 제공 PaaS + 관리형 PostgreSQL)과 월 비용 상한은? | 5.9, PQ-05 | 결정 (2026-12-03): Vercel(프론트·백엔드 프로젝트 분리) + Neon PostgreSQL. 2026-12-02의 Cloudflare 결정을 대체. 월 비용 상한은 DQ-10 |
| DQ-02 | 비밀번호 해시를 `crypto.scrypt`로 확정하는가? | NFR-06 | 결정 (2026-12-03): scrypt (PRD NFR-06) |
| DQ-03 | 종료 API 재호출 시 기존 리포트 반환(멱등)으로 확정하는가? 응답에 도장 결과·연속 학습일을 포함하는가(W-02)? | G-12, G-09, W-02 | 결정 (2026-12-03): 멱등 + 응답에 도장 결과·연속 학습일 포함 (PRD AC-10-6, AC-10-7, AC-11-4) |
| DQ-04 | 타인 리소스 접근 응답을 404로 확정하는가? (SC-18은 "거부"만 명시) | SC-18, DA-09 | 결정 (2026-12-03): 404 (PRD AC-11-3) |
| DQ-05 | 종료 API는 교정 생성 시간(Claude)을 포함해 NFR-02(p95 500ms)를 넘는다. NFR-02 제외 대상에 교정 생성을 추가하는가? | G-13, NFR-02 | 결정 (2026-12-03): 발화 API·종료 API 모두 NFR-02에서 제외, 로그로 별도 측정 (PRD NFR-02, KPI-02) |
| DQ-06 | 로그인 시도 횟수 제한(무차별 대입 방지)이 MVP에 필요한가? 지금은 두지 않는다 | NFR-06 | 열림 |
| DQ-07 | Node 24의 타입 제거 실행이 배포 플랫폼에서 지원되는가? 안 되면 `tsx`로 대체 | 2.5 | 결정 (2026-12-03): 운영은 Vercel이 빌드하므로 로컬 개발에만 해당. 로컬에서 안 되면 `tsx`. 확인 (2026-12-03, BE-01): Node 24.23.0에서 `node --watch src/server.ts` 동작, tsx 불필요 |
| DQ-08 | FE·BE를 같은 등록 도메인의 하위 도메인으로 배포할 수 있는가? 불가하면 교차 사이트 쿠키가 Safari 등에서 막히므로 Bearer 토큰 인증으로 바꿀지 결정 | 5.9, 5.10, DQ-01 | 결정 (2026-12-03): 자체 도메인의 `app.`/`api.` 하위 도메인. `*.vercel.app`은 운영에 쓰지 않음 |
| DQ-09 | Vercel 확인(Day 1): 요금제별 함수 최대 실행 시간이 `maxDuration` 60초를 허용하는지, 런타임 로그 보관 기간·내보내기 방법, Neon 무료 플랜 한도(연결 수·저장 용량) | 2.5, 5.7, 5.9, DA-04 | 열림 |
| DQ-10 | Vercel 요금제: Hobby는 비상업적 용도 전용이므로 실제 고객 서비스는 Pro가 필요하다. 개발·시연 기간에는 Hobby, 고객 공개 전 Pro로 전환하는가? | 5.9, PQ-05, DQ-01 | 열림 (권장: 공개 전 Pro) |
| DQ-11 | Vercel 팀 슬러그와 실제 미리보기 주소 형식(브랜치 이름이 길 때 잘림 등)을 첫 Preview 배포에서 확인하고 `CORS_ORIGIN_PATTERN`을 확정한다 | 5.10 | 열림 (Day 1 확인) |
