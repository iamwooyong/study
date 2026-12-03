# 작업 실행 계획 (WBS): 스터디 앱

## 0. 문서 정보

| 항목 | 내용 |
|---|---|
| 문서 ID | DOC-PLAN-01 |
| 버전 | v0.8 |
| 상태 | Draft |
| 작성일 | 2026-12-03 |
| 기반 문서 | `docs/1-domain-definition.md` (DOC-DOMAIN-01 v0.7), `docs/2-PRD.md` (DOC-PRD-01 v0.9), `docs/3-user-scenario.md` (DOC-SCENARIO-01 v0.6), `docs/4-wireframes.md` (DOC-WIREFRAME-01 v0.7), `docs/5-project-principle.md` (DOC-PRINCIPLE-01 v0.15), `docs/6-arch-diagram.md` (DOC-ARCH-01 v0.2), `docs/7-erd.md` (DOC-ERD-01 v0.2), `docs/schema.sql` (ERD v0.1 기반, 실행 검증 전) |
| 작성자 / 승인자 | (작성 필요) / (미정) |

**변경 이력**

| 버전 | 날짜 | 변경 내용 |
|---|---|---|
| v0.1 | 2026-12-03 | 초안 |
| v0.8 | 2026-12-04 | 코드·문서 불일치 3건 해소: FE-05(`TalkPage`의 `speechSynthesis` 직접 사용 → `speech.ts`의 `onVoicesChanged`), FE-12(`ConfirmSheet.css`의 색상 값 → 테마 변수 `--backdrop`), FE-08(종료 확인 시트를 페이지 파일 안으로) |
| v0.7 | 2026-12-04 | 현재 코드에 맞춤: FE-03·FE-04·FE-06·FE-07·FE-08·FE-10 화면 파일 이름(`SignupPage`·`AdminMembersPage`·`SetupPage`·`TalkPage`+`talkReducer`), BE-12 `end.ts`, BE-17 파일 경로, FE-11 선행에 BE-18 추가, 의존 그래프에 FE-12 선행 간선 추가, BE-17·BE-18을 6장으로 옮기고 FE-13을 FE-12 뒤로, 8.2·10장 작업량 합계(56.5h), 11장 외부 서비스 연동에 Google Cloud TTS 예외 표기 |
| v0.6 | 2026-12-04 | 사용자 요청으로 BE-18 통화 시작 인사 API 추가, FE-11에 상대가 먼저 인사 반영, 11장에서 W-04 제외(결정됨), 기반 문서 와이어프레임 v0.6·원칙 v0.13 |
| v0.5 | 2026-12-03 | 사용자 요청으로 고품질 음성 추가: BE-17 음성 합성 API(Google Cloud TTS), FE-13 고품질 음성 재생, 기반 문서 원칙 v0.12 |
| v0.4 | 2026-12-03 | 사용자 요청으로 FE-12 UI 통일·다크/라이트 모드 추가, FE-11에 통화 화면 UI 반영, 기반 문서 와이어프레임 v0.5 |
| v0.3 | 2026-12-03 | 사용자 요청으로 FE-11 통화형 음성 대화(전화 기능) 추가. 기반 문서에 없는 기능이며 FR-09 확장으로 다룬다 |
| v0.2 | 2026-12-03 | API 명세(`docs/swagger.json`)와 정합성 맞춤: BE-02 오류 상태 목록에 502 추가(원칙 5.6), FE-02 오류 본문 표기를 원칙 3.7 형식으로 명확화, 기반 문서 버전 갱신 |

**작성 원칙**

- 이 문서에서 새로 부여하는 ID는 Task ID(`OPS-xx`, `DB-xx`, `BE-xx`, `FE-xx`)뿐이다. 나머지 ID(R/BR/A/Q/UC, FR/AC/NFR/PA/PQ/RK/KPI, SC/SA/G, W, DA/DQ)는 기반 문서 것을 그대로 쓴다.
- 파일 경로·폴더 이름은 원칙 6장 디렉토리 구조를 따른다. 기반 문서에 없는 기능은 넣지 않았다.

---

## 1. 계획 원칙

1. **P0(FR-01~FR-14)만 일정에 넣는다.** P1(FR-15, FR-16)은 "여유 시"로 표시하고, P2(FR-17)는 9장 범위 밖에만 둔다 (PRD 6장, 11장).
2. **Task 하나는 0.5~4시간, 한 번에 검증 가능한 단위다.** 완료 조건은 체크박스로 쓰고, 관련 AC/BR/SC ID를 붙인다.
3. **배포는 Day 1에 먼저 뚫는다.** Vercel 2개, Neon, 하위 도메인, 빈 앱 배포로 쿠키·CORS·함수 실행 시간을 먼저 확인한다 (PRD 11장, 원칙 DQ-09).
4. **위험한 일은 앞으로 당긴다.** 음성 API는 Day 2에 `speech.ts`만 먼저 검증하고, Claude 연동은 Day 3에 API 수준에서 끝낸다 (PRD 11장 일정 원칙, RK-02, RK-03).
5. **테스트는 기능 Task 안에 넣는다.** 별도 "테스트 작성" Task를 두지 않는다. 단, 여러 기능에 걸친 SC-18 권한 테스트(BE-15)와 부하 테스트(OPS-06)만 따로 둔다 (원칙 4장).
6. **자동 테스트 공통 규칙** (원칙 4.1~4.6): 통합 테스트는 실제 PostgreSQL(`study_test`)에서 돌리고, Claude는 `vi.mock`으로 대체한다. 날짜 규칙은 `vi.setSystemTime`으로 시각을 고정하고, 테스트 이름에는 BR·AC ID를 넣는다.

---

## 2. Task 요약

| ID | 제목 | 그룹 | 선행 | Day | 우선순위 |
|---|---|---|---|---|---|
| OPS-01 | 모노레포 골격·품질 도구 | 공통 | 없음 | 1 | P0 |
| OPS-02 | Vercel·Neon·도메인 구성과 빈 앱 배포 확인 | 공통 | BE-02, FE-01 | 1 | P0 |
| OPS-03 | 운영 DB 마이그레이션·시드, 운영 로그인 쿠키 확인 | 공통 | OPS-02, DB-03, FE-03 | 2 | P0 |
| OPS-04 | Day 3 범위 점검 (FR-16 승격 판단) | 공통 | FE-05, BE-10 | 3 | P0 |
| OPS-05 | 수동 점검: 반응형·브라우저·난이도·P0 수용 기준 | 공통 | FE-04, FE-08, FE-09 | 5 | P0 |
| OPS-06 | 부하 테스트 (KPI-01~03) | 공통 | OPS-03, BE-10, BE-12 | 5 | P0 |
| OPS-07 | 운영 배포 최종 확인·보안 점검 | 공통 | OPS-05, OPS-06, BE-15 | 5 | P0 |
| DB-01 | `db.ts`와 마이그레이션 실행기 | DB | BE-01 | 1 | P0 |
| DB-02 | `001_init.sql` 이전·적용 검증 | DB | DB-01 | 1 | P0 |
| DB-03 | 시드 스크립트 (관리자·PRESET 테마) | DB | BE-04 | 2 | P0 |
| BE-01 | 서버 골격·환경변수 설정 | 백엔드 | OPS-01 | 1 | P0 |
| BE-02 | HTTP 공통: CORS·CSRF·오류·요청 로그·헬스 체크 | 백엔드 | DB-02 | 1 | P0 |
| BE-03 | 도메인 enum·입력 규칙 함수 | 백엔드 | BE-01 | 1 | P0 |
| BE-04 | 인증 API: 가입·로그인·로그아웃·내 정보 | 백엔드 | BE-02, BE-03 | 2 | P0 |
| BE-05 | 관리자 API: 승인 대기 목록·승인·거절 | 백엔드 | BE-04 | 2 | P0 |
| BE-06 | 테마 목록 API | 백엔드 | BE-04 | 2 | P0 |
| BE-07 | 학습 세션 시작·현재 세션 API | 백엔드 | BE-06 | 3 | P0 |
| BE-08 | 발화 저장 API (텍스트) | 백엔드 | BE-07 | 3 | P0 |
| BE-09 | Claude 클라이언트·프롬프트·교정 파서 | 백엔드 | BE-03 | 3 | P0 |
| BE-10 | 발화 API에 대화 상대 응답 연결 | 백엔드 | BE-08, BE-09 | 3 | P0 |
| BE-11 | 기준 날짜·연속 학습일 함수 | 백엔드 | BE-03 | 4 | P0 |
| BE-12 | 학습 종료 API: 리포트·도장·교정 | 백엔드 | BE-08, BE-09, BE-11 | 4 | P0 |
| BE-13 | 리포트·도장 조회 API | 백엔드 | BE-12 | 4 | P0 |
| BE-14 | 닉네임 수정 API | 백엔드 | BE-04 | 5 | P0 |
| BE-15 | 권한 거부 통합 테스트 (SC-18)와 테스트 매핑 점검 | 백엔드 | BE-05, BE-08, BE-13, BE-14 | 5 | P0 |
| BE-16 | 대화 상대 응답 지연 로깅 (FR-15) | 백엔드 | BE-10 | 5 | P1 (여유 시) |
| BE-17 | 음성 합성 API (Google Cloud TTS) | 백엔드 | BE-04 | 5 | P0 |
| BE-18 | 통화 시작 인사 API | 백엔드 | BE-10 | 5 | P0 |
| FE-01 | 웹 골격 | 프론트 | OPS-01 | 1 | P0 |
| FE-02 | API 통로·로그인 컨텍스트·라우트 가드 | 프론트 | FE-01, BE-04 | 2 | P0 |
| FE-03 | 로그인·가입 화면 | 프론트 | FE-02 | 2 | P0 |
| FE-04 | 승인 대기 목록 화면 | 프론트 | FE-02, BE-05 | 5 | P0 |
| FE-05 | `speech.ts` 음성 모듈 (조기 검증) | 프론트 | FE-01 | 2 | P0 |
| FE-06 | 학습 설정 화면 | 프론트 | FE-02, BE-07 | 3 | P0 |
| FE-07 | 음성 대화 화면 | 프론트 | FE-05, FE-06, BE-10 | 4 | P0 |
| FE-08 | 종료 확인·학습 리포트 화면 | 프론트 | FE-07, BE-13 | 4 | P0 |
| FE-09 | 홈(도장·연속 학습일)·닉네임 화면 | 프론트 | FE-02, BE-13, BE-14 | 5 | P0 |
| FE-10 | 텍스트 입력 대체 (FR-16) | 프론트 | FE-07 | 5 | P1 (여유 시) |
| FE-11 | 통화형 음성 대화 (전화 기능) | 프론트 | FE-07, BE-18 | 5 | P0 |
| FE-12 | UI 통일(큰 버튼)·다크/라이트 모드 | 프론트 | FE-03, FE-08, FE-09, FE-11 | 5 | P0 |
| FE-13 | 고품질 음성 재생 (Google 목소리) | 프론트 | FE-11, BE-17 | 5 | P0 |

**Task 수**: 공통 7, DB 3, 백엔드 18(P1 1개 포함), 프론트 13(P1 1개 포함). 합계 41개(P0 39, P1 2).

---

## 3. 의존 관계

선행 Task를 통해 이미 이어지는 간선은 생략했다. 점선은 P1이다.

```mermaid
flowchart LR
    OPS01[OPS-01] --> BE01[BE-01]
    OPS01 --> FE01[FE-01]
    BE01 --> DB01[DB-01]
    DB01 --> DB02[DB-02]
    DB02 --> BE02[BE-02]
    BE02 --> OPS02[OPS-02]
    FE01 --> OPS02
    BE01 --> BE03[BE-03]
    BE02 --> BE04[BE-04]
    BE03 --> BE04
    BE04 --> DB03[DB-03]
    BE04 --> BE05[BE-05]
    BE04 --> BE06[BE-06]
    BE04 --> BE14[BE-14]
    FE01 --> FE02[FE-02]
    BE04 --> FE02
    FE02 --> FE03[FE-03]
    OPS02 --> OPS03[OPS-03]
    DB03 --> OPS03
    FE03 --> OPS03
    FE01 --> FE05[FE-05]
    BE06 --> BE07[BE-07]
    BE07 --> BE08[BE-08]
    BE03 --> BE09[BE-09]
    BE08 --> BE10[BE-10]
    BE09 --> BE10
    FE02 --> FE06[FE-06]
    BE07 --> FE06
    FE05 --> OPS04[OPS-04]
    BE10 --> OPS04
    FE05 --> FE07[FE-07]
    FE06 --> FE07
    BE10 --> FE07
    BE03 --> BE11[BE-11]
    BE08 --> BE12[BE-12]
    BE09 --> BE12
    BE11 --> BE12
    BE12 --> BE13[BE-13]
    FE07 --> FE08[FE-08]
    BE13 --> FE08
    FE02 --> FE04[FE-04]
    BE05 --> FE04
    FE02 --> FE09[FE-09]
    BE13 --> FE09
    BE14 --> FE09
    BE05 --> BE15[BE-15]
    BE08 --> BE15
    BE13 --> BE15
    BE14 --> BE15
    FE04 --> OPS05[OPS-05]
    FE08 --> OPS05
    FE09 --> OPS05
    OPS03 --> OPS06[OPS-06]
    BE10 --> OPS06
    BE12 --> OPS06
    OPS05 --> OPS07[OPS-07]
    OPS06 --> OPS07
    BE15 --> OPS07
    BE10 -.-> BE16[BE-16 P1]
    BE16 -.-> OPS06
    FE07 -.-> FE10[FE-10 P1]
    FE07 --> FE11[FE-11]
    FE11 --> FE12[FE-12]
    FE03 --> FE12
    FE08 --> FE12
    FE09 --> FE12
    BE04 --> BE17[BE-17]
    BE10 --> BE18[BE-18]
    BE18 --> FE11
    FE11 --> FE13[FE-13]
    BE17 --> FE13
```

---

## 4. 공통 (인프라·품질)

#### OPS-01 모노레포 골격·품질 도구

- **선행**: 없음 · **예상**: 0.5h · **배정**: Day 1 · **우선순위**: P0
- **관련**: PRD 9.4, 원칙 2.5, 4.7, 5.9, 6.1

**수행 작업**
- 루트 `package.json`: npm workspaces `["web", "server"]`, 공통 스크립트 `dev`, `check`, `build`. `check`는 `tsc --noEmit`(web, server) + `biome check` + `vitest run`을 차례로 실행한다 (원칙 4.7).
- `biome.json`: 들여쓰기 2칸, 작은따옴표, 세미콜론.
- `.gitignore`: `.env`, `node_modules`, `dist`, `.vercel`.
- `docker-compose.yml`: PostgreSQL 1개에 개발 DB와 테스트 DB(`study_test`)를 둔다.

**완료 조건**
- [x] `docker compose up db` 후 개발 DB와 `study_test`에 각각 접속된다. (2026-12-03: Docker 미사용 PC라 Homebrew PostgreSQL 15로 대체 확인. docker-compose.yml은 미실행)
- [x] `server/.env`, `web/.env`를 만들어도 `git status`에 나타나지 않는다.
- [x] BE-01·FE-01이 끝난 뒤 루트에서 `npm run check`가 오류 없이 끝난다. (2026-12-03: FE-01 후 web 포함 통과)

#### OPS-02 Vercel·Neon·도메인 구성과 빈 앱 배포 확인

- **선행**: BE-02, FE-01 · **예상**: 2h · **배정**: Day 1 · **우선순위**: P0
- **관련**: PRD 9.1, 11장 Day 1, NFR-08, RK-09, DQ-01, DQ-08, DQ-09, DQ-10, DQ-11, 원칙 5.1, 5.9, 5.10

**수행 작업**
- Vercel 프로젝트 2개를 만든다. `study-web`(Root Directory `web`, Vite 프리셋)과 `study-server`(Root Directory `server`)이며 둘 다 Git 연동한다.
- Neon을 Vercel 마켓플레이스로 `study-server`에 연결해 `DATABASE_URL`(풀링)과 `DATABASE_URL_UNPOOLED`를 받는다. 함수 리전은 Neon 리전과 맞춘다.
- 자체 도메인을 연결하고 `app.<도메인>`은 프론트, `api.<도메인>`은 백엔드로 나눈다 (DQ-08).
- 환경변수는 원칙 5.9 표대로 넣는다.
  - Production: `VITE_API_BASE_URL`, `CORS_ORIGINS`, `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=lax`, `ANTHROPIC_API_KEY`(Sensitive), `CLAUDE_MODEL`.
  - Preview: `CORS_ORIGIN_PATTERN`, Neon Preview 브랜치 DB, `COOKIE_SAME_SITE=none`.
- **DQ-09 확인**: 요금제가 `maxDuration` 60초를 허용하는지, 런타임 로그 보관 기간과 내보내기 방법, Neon 무료 플랜 한도(연결 수·저장 용량).
- **DQ-11 확인**: 첫 Preview 배포 주소에서 팀 슬러그와 주소 형식(브랜치 이름이 길 때 잘리는지)을 보고 `CORS_ORIGIN_PATTERN`을 확정한다.

**완료 조건**
- [ ] `https://api.<도메인>/api/health`가 200을 주고, `https://app.<도메인>`에 빈 앱이 HTTPS로 뜬다.
- [ ] `app.<도메인>`의 브라우저 콘솔에서 `api.<도메인>/api/health` 호출이 CORS 오류 없이 성공한다. 허용하지 않은 출처로 보낸 요청에는 CORS 헤더가 없다.
- [ ] `app.<도메인>/report/1` 같은 경로를 새로고침해도 404 없이 앱이 뜬다 (SPA 폴백).
- [ ] `server/vercel.json`의 `maxDuration`이 배포 설정에 반영된 것을 확인한다.
- [ ] DQ-09 세 항목과 DQ-11 확인 결과를 기록한다(원칙 7.2 갱신 대상). `CORS_ORIGIN_PATTERN`은 Preview 범위에만 있고 Production에는 없다.
- [ ] 쿠키 왕복은 로그인 API가 생긴 뒤 OPS-03에서 확인한다(이 Task에서는 확인하지 않음).

#### OPS-03 운영 DB 마이그레이션·시드, 운영 로그인 쿠키 확인

- **선행**: OPS-02, DB-03, FE-03 · **예상**: 0.5h · **배정**: Day 2 · **우선순위**: P0
- **관련**: FR-02, FR-14, AC-02-4, AC-14-1, NFR-05, NFR-08, DQ-08, 원칙 5.3, 5.8, 5.10

**수행 작업**
- 개발자 PC에서 Neon `DATABASE_URL_UNPOOLED`로 `scripts/migrate.ts`, 이어서 `scripts/seed.ts`를 실행한 뒤 `main`에 push한다(마이그레이션 → 시드 → push, 원칙 5.8).
- 운영 프론트에서 시드 관리자로 로그인해 쿠키를 확인하고, 로그인이 유지되는지 본 뒤 로그아웃한다.

**완료 조건**
- [ ] 운영 DB의 `schema_migrations`에 `001`이 기록되어 있다.
- [ ] 운영에서 관리자 로그인 후 쿠키 `sid`가 `HttpOnly; Secure; SameSite=Lax`이고, 새로고침해도 `GET /api/me`가 200이다.
- [ ] 로그아웃 후 `GET /api/me`가 401이다 (SA-05).
- [ ] 허용하지 않은 `Origin`으로 보낸 `POST /api/auth/login`이 403이다 (원칙 5.10 CSRF).

#### OPS-04 Day 3 범위 점검 (FR-16 승격 판단)

- **선행**: FE-05, BE-10 · **예상**: 0.5h · **배정**: Day 3 (종료 시점) · **우선순위**: P0
- **관련**: RK-01, RK-02, FR-16, PRD 11장 일정 원칙, SC-17, W-01

**수행 작업**
- 두 가지 결과를 근거로 판단한다. 하나는 FE-05의 Chrome 음성 인식 결과(EN/JA), 다른 하나는 BE-10에서 실제 Claude로 받은 응답이다.
- 음성이 불안정하면 FE-10(FR-16)을 P0로 올려 Day 4에 넣고, 그만큼 밀리는 Task를 정한다.
- 남은 Task 시간을 다시 계산해, Day 5에 다 끝나지 않을 Task를 미리 정한다 (RK-01).

**완료 조건**
- [ ] "음성 유지" 또는 "FR-16 승격" 판정과 근거를 기록한다.
- [ ] 재배치가 있으면 이 문서의 8장 일정표를 고치고 버전을 올린다.

#### OPS-05 수동 점검: 반응형·브라우저·난이도·P0 수용 기준

- **선행**: FE-04, FE-08, FE-09 · **예상**: 1.5h · **배정**: Day 5 · **우선순위**: P0
- **관련**: NFR-10, NFR-11, KPI-04, AC-06-4, RK-06, SC-01~SC-17, 원칙 4.1(수동)

**수행 작업**
- P0 화면 8개(로그인, 가입, 홈, 닉네임, 학습 설정, 음성 대화, 리포트, 승인 대기 목록)를 360px·1280px 폭에서 점검한다.
- 실제 음성 대화를 Chrome 데스크톱과 Android Chrome에서 각각 해 본다.
- 같은 발화를 `KINDERGARTEN` 세션과 `ADULT_ADVANCED` 세션에 보내 응답을 비교한다 (SC-08 확인 포인트).
- 시나리오 SC-01~SC-17 주요 흐름으로 P0 수용 기준 체크리스트를 돌린다.

**완료 조건**
- [ ] 8개 화면 모두 두 폭에서 가로 스크롤이 없다 (NFR-10).
- [ ] Android Chrome에서 실제 음성 대화가 1회 이상 성공한다 (NFR-11).
- [ ] 난이도 양 끝 응답의 어휘·문장 길이 차이를 기록한다 (AC-06-4, RK-06).
- [ ] KPI-04 결과(통과·실패 AC 목록)와 발견 버그 목록을 기록한다.

#### OPS-06 부하 테스트 (KPI-01~03)

- **선행**: OPS-03, BE-10, BE-12 (BE-16을 했다면 함께) · **예상**: 2h · **배정**: Day 5 · **우선순위**: P0
- **관련**: KPI-01, KPI-02, KPI-03, NFR-01, NFR-02, NFR-03, RK-03, DQ-05, DQ-09, 원칙 5.7

**수행 작업**
- `server/scripts/load/k6-sessions.js`를 작성한다. 가상 사용자 5명이 로그인 → 세션 시작 → 발화 10회 → 종료를 반복하고, 이를 10분간 유지한다. Claude는 실제 API를 쓴다(PRD 11장).
- 실행 전에 승인된 테스트 회원 5명을 준비하고, Claude 요금제의 요청 한도를 다시 확인한다 (RK-03).
- 테스트 직후 런타임 로그를 내려받는다(DQ-09, 보관 기간이 짧음). KPI-02 p95는 `http_request` 로그로 계산하되 발화·종료 API는 뺀다(DQ-05). KPI-03 p50/p95는 `scripts/latency.ts`로 계산한다.

**완료 조건**
- [ ] KPI-01: `IN_PROGRESS` 세션 5개를 동시에 처리하는 동안 API 오류율이 1% 미만인지 기록한다.
- [ ] KPI-02: 발화·종료 API를 뺀 앱 API의 p95가 500ms 미만인지 기록한다.
- [ ] KPI-03: BE-16을 했으면 `partner_reply`의 p50/p95를, 안 했으면 "미측정"으로 기록한다.
- [ ] 내려받은 로그 파일을 저장해 둔다.

#### OPS-07 운영 배포 최종 확인·보안 점검

- **선행**: OPS-05, OPS-06, BE-15 · **예상**: 1h · **배정**: Day 5 · **우선순위**: P0
- **관련**: NFR-07, NFR-08, PRD 11장 Day 5, DQ-10, 원칙 4.1, 5.2, 5.8, 5.10, 도메인 10장

**수행 작업**
- 최종 배포는 마이그레이션 → 시드 → push 순서로 한다.
- 프론트 빌드 산출물 `web/dist`에서 `sk-ant` 문자열을 검색한다 (NFR-07).
- 운영에서 SC-09 흐름(로그인 → 세션 → 발화 5개 → 종료 → 리포트 → 홈 도장)을 1회 해 본다.
- 도메인 10장 추적 매트릭스의 `구현`·`테스트` 열에 경로를 채운다 (원칙 4.1).
- DQ-10(Vercel Pro 전환)은 고객 공개 전에 결정해야 할 사항으로 기록한다.

**완료 조건**
- [ ] `web/dist`에 `sk-ant` 문자열이 없다 (NFR-07).
- [ ] `https://app.<도메인>`과 `https://api.<도메인>`이 HTTPS로 동작하고, `/api/health`가 200이다.
- [ ] Production 환경변수에 `CORS_ORIGIN_PATTERN`이 없다.
- [ ] 운영에서 SC-09 흐름이 끝까지 성공한다.
- [ ] 추적 매트릭스를 갱신하고, DQ-10 결정 요청을 기록한다.

---

## 5. 데이터베이스

#### DB-01 `db.ts`와 마이그레이션 실행기

- **선행**: BE-01 · **예상**: 1h · **배정**: Day 1 · **우선순위**: P0
- **관련**: NFR-04, NFR-05, NFR-08, NFR-12, 원칙 2.3(PostgreSQL), 3.3, 5.8

**수행 작업**
- `server/src/db.ts`를 만든다. 원칙 2.3 예시대로 `pg.Pool`(`max: 3`), DATE 타입 파서(1082 → 문자열), `query`, `withTransaction`을 둔다.
- `server/scripts/migrate.ts`(약 30줄)를 만든다.
  - `server/migrations/NNN_*.sql`을 번호 순으로 실행하고, 파일마다 트랜잭션 하나를 연다.
  - `schema_migrations(version, applied_at)`에 이력을 남기고, 이미 적용된 파일은 건너뛴다. 접속은 `DATABASE_URL_UNPOOLED`로 한다.
- `server/package.json`에 `migrate` 스크립트를 추가한다(개발 DB·테스트 DB 각각 실행).

**완료 조건**
- [x] 같은 DB에 두 번 실행하면 두 번째에는 아무것도 적용하지 않는다.
- [x] 문법 오류가 있는 임시 마이그레이션은 롤백되고 `schema_migrations`에 기록되지 않는다(확인 뒤 파일 삭제).
- [x] `date` 컬럼 값이 `'YYYY-MM-DD'` 문자열로 조회된다 (BR-09~BR-11 날짜 밀림 방지).

#### DB-02 `001_init.sql` 이전·적용 검증

- **선행**: DB-01 · **예상**: 0.5h · **배정**: Day 1 · **우선순위**: P0
- **관련**: PRD 10장, ERD 3.1·3.2, NFR-04, BR-08, BR-09, BR-14, BR-16, BR-18, AC-01-6, 원칙 3.5, 5.8

**수행 작업**
- `docs/schema.sql`을 `server/migrations/001_init.sql`로 옮긴다. 이 파일은 **아직 실행해 본 적이 없다.**
- 파일 안의 `BEGIN;`/`COMMIT;`은 실행기가 여는 트랜잭션과 겹친다. 트랜잭션은 한쪽에서만 열리게 정리한다(원칙 5.8: 파일 1개 = 트랜잭션 1개).
- 개발 DB와 `study_test`에 적용한다.

**완료 조건**
- [x] 두 DB 모두 테이블 8개(`member`, `theme`, `learning_session`, `utterance`, `learning_report`, `correction`, `stamp`, `auth_session`)와 `schema_migrations`가 생긴다.
- [x] 제약 이름이 원칙 3.5와 같다: `learning_session_one_in_progress_per_member`, `stamp_member_study_date_key`, `learning_report_session_id_key`, `member_login_id_key`.
- [x] psql 수동 확인 결과 아래 4건이 모두 거부된다.
  - 같은 회원으로 `IN_PROGRESS` 2행 INSERT → `23505` (BR-14)
  - `login_id = 'AB'` → CHECK 위반 (AC-01-6)
  - 닉네임 13자 → CHECK 위반 (BR-16)
  - `difficulty_level = 'UNIVERSITY'` → CHECK 위반 (BR-18)
  - 자동 테스트는 BE-07에서 작성한다. (2026-12-03: `server/migrations/001_init.test.ts`에 거부 케이스 자동 테스트 선반영)

#### DB-03 시드 스크립트 (관리자·PRESET 테마)

- **선행**: BE-04 · **예상**: 0.5h · **배정**: Day 2 · **우선순위**: P0
- **관련**: FR-14, AC-14-1, PA-04, PA-07, Q-04, 원칙 5.8

**수행 작업**
- `server/scripts/seed.ts`를 만든다.
  - **관리자**: `ADMIN_LOGIN_ID`, `ADMIN_PASSWORD`로 `ADMIN`/`APPROVED` 회원을 만든다. `ON CONFLICT (login_id) DO NOTHING`을 쓰고, 비밀번호 해시는 BE-04의 함수를 재사용한다.
  - **PRESET 테마**: 문서 예시(여행, 축구, 음식, 학교)를 넣는다. 같은 이름의 `PRESET`이 이미 있으면 넣지 않는다.

**완료 조건**
- [x] 두 번 실행해도 관리자는 1명, PRESET 테마는 이름별로 1개다 (멱등).
- [x] 시드 관리자로 `POST /api/auth/login`이 성공한다 (AC-14-1, SC-02 0단계).
- [x] `ADMIN_LOGIN_ID`나 `ADMIN_PASSWORD`가 없으면 아무것도 만들지 않고 실패한다.

---

## 6. 백엔드

#### BE-01 서버 골격·환경변수 설정

- **선행**: OPS-01 · **예상**: 1.5h · **배정**: Day 1 · **우선순위**: P0
- **관련**: NFR-05, NFR-07, PA-08, DQ-07, 원칙 2.5, 4.7, 5.1, 5.9, 5.10, 6.3

**수행 작업**
- **패키지·설정 파일**
  - `server/package.json`: 런타임 의존성은 `express`, `pg`, `@anthropic-ai/sdk`, 개발 의존성은 `typescript`, `vitest`, `@types/*`.
  - `tsconfig.json`: `strict`, `noUncheckedIndexedAccess`, `erasableSyntaxOnly`, `allowImportingTsExtensions`.
  - `vitest.config.ts`.
- **설정 읽기**
  - `src/config.ts`: 원칙 5.1 환경변수를 읽고 검증한다. 필수 값이 없으면 시작하지 않는다. `VERCEL_ENV=production`인데 `CORS_ORIGIN_PATTERN`이 있으면 오류를 낸다.
  - `src/config.test.ts`: 위 검증의 단위 테스트.
- **앱과 진입점**
  - `src/log.ts`: `log(level, event, fields)` JSON 한 줄 로거.
  - `src/app.ts`: Express 앱 조립. `app.set('trust proxy', 1)`, `express.json({ limit: '16kb' })`를 두고 정적 파일은 서빙하지 않는다.
  - `src/index.ts`: Vercel 진입점. `export default app`만 하고 `listen`은 하지 않는다.
  - `src/server.ts`: 로컬 진입점. `process.loadEnvFile()` 후 `app.listen(PORT)`.
- **환경 파일**: `server/.env.example`, `server/vercel.json`(`maxDuration` 60초, 리전).
- **DQ-07**: 로컬에서 `node --watch src/server.ts`가 되는지 확인하고, 안 되면 `tsx`로 바꾼다.

**완료 조건**
- [x] 로컬에서 `src/server.ts`로 `:3000`이 뜬다. DQ-07 결과(타입 제거 실행 또는 `tsx`)를 기록한다. (DQ-07: Node 24.23.0 타입 제거 실행 `node --watch src/server.ts`로 동작, tsx 불필요)
- [x] `config.test.ts`: 필수 변수가 빠지면 오류, `VERCEL_ENV=production`과 `CORS_ORIGIN_PATTERN`이 함께 있으면 오류 (원칙 5.10).
- [x] 모델 ID는 `CLAUDE_MODEL`(기본 `claude-sonnet-5-5`)로만 읽고, 코드에 API 키나 모델 ID가 하드코딩되어 있지 않다.
- [x] `tsc --noEmit`이 통과한다.

#### BE-02 HTTP 공통: CORS·CSRF·오류·요청 로그·헬스 체크

- **선행**: DB-02 · **예상**: 2h · **배정**: Day 1 · **우선순위**: P0
- **관련**: NFR-02(KPI-02 로그), NFR-08, NFR-09, 원칙 3.7, 5.5, 5.6, 5.7, 5.10

**수행 작업**
- `src/http/cors.ts`
  - CORS 허용: `CORS_ORIGINS`와 정확히 일치하거나, Preview 환경에서만 `CORS_ORIGIN_PATTERN`에 맞을 때만 허용 헤더를 준다. `OPTIONS`에는 204로 답한다.
  - CSRF: 상태 변경 요청(`POST`, `PATCH`)은 `Origin`이 허용 출처가 아니면 403이다. 본문은 `Content-Type: application/json`만 받는다.
- `src/http/errors.ts`
  - `AppError(code)`를 두고, 공통 에러 미들웨어에서 에러 코드를 HTTP 상태(400/401/403/404/409/502)로 바꾼다. 코드 목록은 원칙 3.4.
  - `23505`(유니크 위반)는 제약 이름을 보고 에러 코드로 바꾼다.
  - 예상하지 못한 오류는 500과 고정 메시지로 답한다. 오류 응답 형식은 `{ "error": { "code", "message" } }`이다.
- `src/http/request-log.ts`: 응답이 끝나면 `http_request` 로그(`method`, 라우트 패턴 `path`, `status`, `durationMs`)를 남긴다.
- `GET /api/health`: `SELECT 1`이 성공하면 200.
- `test/helpers.ts`(초안): `app`을 `listen(0)`으로 띄우는 함수, 테이블 `TRUNCATE`, `Origin` 헤더를 붙여 보내는 `fetch` 헬퍼.
- `test/cors.test.ts`.

**완료 조건**
- [x] `cors.test.ts` 기본 4건: 허용 출처 → CORS 헤더 있음, 미허용 출처 → 헤더 없음, 미허용 출처의 `POST` → 403, `OPTIONS` → 204.
- [x] `cors.test.ts` 미리보기 패턴: 패턴에 맞는 주소는 허용한다. 팀 슬러그만 다른 주소, `http://` 주소, `…vercel.app.evil.com`, 패턴 미설정 상태의 미리보기 주소는 모두 거부한다.
- [x] 오류 응답에도 CORS 헤더가 붙는다.
- [x] 로컬 `GET /api/health`가 200이다.
- [x] 요청 로그에 쿠키, 요청 본문, 토큰이 남지 않는다 (원칙 5.7).

#### BE-03 도메인 enum·입력 규칙 함수

- **선행**: BE-01 · **예상**: 1h · **배정**: Day 1 · **우선순위**: P0
- **관련**: BR-06, BR-10, BR-16, BR-17, BR-18, A-11, A-13, DA-03, 도메인 6.1, 원칙 3.4, 3.6, 4.1, 4.2

**수행 작업**
- `src/domain/enums.ts`: 원칙 3.6 표의 7개 타입(`MemberRole`, `MemberStatus`, `TargetLanguage`, `DifficultyLevel`, `ThemeType`, `SessionStatus`, `Speaker`)을 `as const` 배열과 유니온 타입으로 둔다.
- `src/domain/rules.ts`
  - 함수: `normalizeNickname`(BR-16), `normalizeCustomThemeName`(BR-17), `isQualifyingSession`(BR-10).
  - 이름 있는 상수: `STAMP_MIN_LEARNER_UTTERANCES = 5`, 닉네임 12자, 테마 20자, 발화 500자, 로그인 아이디 형식(4~20자 영문 소문자·숫자), 비밀번호 8~72자.
- `src/domain/rules.test.ts`.

**완료 조건**
- [x] 닉네임: `"  "`과 13자는 거부, 12자는 통과 (도메인 6.1 BR-16 단위).
- [x] 테마: `" 축구 "` → `"축구"`, 21자는 거부, 20자는 통과 (도메인 6.1 BR-17 단위).
- [x] 인정 세션: `LEARNER` 발화 4개는 아님, 5개는 인정 (도메인 6.1 BR-10 첫 번째 예시의 단위 테스트).
- [x] `domain/`은 `pg`, `express`, `claude/`를 import하지 않고 `Date.now()`도 쓰지 않는다.

#### BE-04 인증 API: 가입·로그인·로그아웃·내 정보

- **선행**: BE-02, BE-03 · **예상**: 3h · **배정**: Day 2 · **우선순위**: P0
- **관련**: FR-01, FR-02, FR-14(AC-14-2), BR-01, BR-02, BR-12, BR-16, NF-01, NFR-05, NFR-06, NFR-09, PA-02, PA-03, PA-10, DA-01, DA-02, DA-03, DA-10, SC-01, SC-04, 원칙 5.3, 5.4

**수행 작업**
- `src/features/auth/routes.ts`, `service.ts`에 `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/me`를 만든다.
- **가입**
  - 받는 필드는 로그인 아이디, 비밀번호, 닉네임, 동의뿐이다. `role`·`status`는 무시하고 항상 `LEARNER`/`PENDING`으로 만든다.
  - `consent_agreed_at`과 `signed_up_at`은 라우트가 넘긴 `now`로 채운다.
- **비밀번호**: `crypto.scrypt`(솔트 16바이트)로 해시하고 `timingSafeEqual`로 비교한다. 해시 함수는 시드(DB-03)에서 재사용할 수 있게 export한다.
- **로그인**
  - 순서는 아이디 조회 → 비밀번호 확인 → 회원 상태 확인이다 (DA-10).
  - 성공하면 32바이트 토큰을 쿠키 `sid`로 준다. 쿠키는 HttpOnly이고 `SameSite`·`Secure`는 config 값을 따른다.
  - `auth_session`에는 SHA-256 해시와 `expires_at = now + 14일`을 저장한다.
- **로그아웃**: `auth_session` 행을 삭제한다.
- `src/http/auth.ts`
  - `requireLogin`: `auth_session`과 `member`를 조인하고, 만료되지 않았으며 `APPROVED`인지 확인한다. 아니면 401.
  - `requireRole(role)`: 역할이 다르면 403.
- `test/helpers.ts`에 회원 생성(상태 지정)과 로그인 헬퍼를 추가하고, `test/auth.test.ts`를 작성한다.

**완료 조건**
- [x] AC-01-1: 가입하면 `LEARNER`/`PENDING` 회원이 생기고, `password_hash`가 평문과 다르다.
- [x] SC-01 대체 입력 7건이 모두 통과한다.
  - 동의 없음, 닉네임 `"  "`, 닉네임 13자, 중복 아이디 → 거부 (AC-01-2, AC-01-3, AC-01-4)
  - 닉네임 12자, 다른 회원과 같은 닉네임 → 성공 (BR-16, PA-10)
  - 본문에 `role: "ADMIN"` → `ADMIN`이 만들어지지 않음 (AC-14-2)
- [x] AC-01-6: 로그인 아이디 3자·21자·대문자, 비밀번호 7자·73자는 거부된다.
- [x] SC-04 대체 입력이 모두 통과한다 (AC-02-1~AC-02-3, 도메인 6.1 BR-02).
  - 비밀번호가 틀리면 `PENDING`이든 `APPROVED`든 같은 거부 메시지를 준다.
  - 비밀번호가 맞으면 `PENDING`은 "승인 대기 중", `REJECTED`는 "가입이 거절됨"으로 거부된다.
- [x] AC-02-4: `vi.setSystemTime`으로 로그인 후 14일이 지나게 하면 `GET /api/me`가 401이다.
- [x] 로그아웃 후 보호 API가 401이다 (SA-05).
- [x] 로그에 비밀번호·토큰·쿠키가 남지 않는다.

#### BE-05 관리자 API: 승인 대기 목록·승인·거절

- **선행**: BE-04 · **예상**: 1h · **배정**: Day 2 · **우선순위**: P0
- **관련**: FR-03, FR-04, BR-03, UC-A1~UC-A3, SA-07, SC-02, SC-03, 도메인 6.1 BR-03

**수행 작업**
- `src/features/admin/routes.ts`, `service.ts`를 만들고 모두 `requireRole('ADMIN')`을 건다.
  - `GET /api/admin/members?status=PENDING`: 닉네임, 로그인 아이디, 가입 신청일을 신청일 순으로 준다.
  - `POST /api/admin/members/:id/approve`, `/reject`: `WHERE id = $1 AND status = 'PENDING'` 조건으로 갱신한다. 갱신된 행이 없으면 거부한다.
- `test/admin.test.ts`.

**완료 조건**
- [x] AC-03-1: 먼저 신청한 회원이 먼저 나온다(SC-02 `kid01` → `mj2012`). 승인·거절한 회원은 목록에서 빠진다 (SA-07).
- [x] AC-03-2: `LEARNER`가 목록을 요청하면 403이다.
- [x] AC-04-1: 승인하면 `APPROVED`, 거절하면 `REJECTED`가 된다.
- [x] AC-04-2: 이미 `APPROVED`·`REJECTED`인 회원에게 승인·거절하면 거부되고 상태가 바뀌지 않는다 (SC-02·SC-03 대체 입력).
- [x] AC-04-3: `LEARNER`가 승인을 시도하면 거부되고 대상 상태가 바뀌지 않는다 (도메인 6.1 BR-03).

#### BE-06 테마 목록 API

- **선행**: BE-04 · **예상**: 0.5h · **배정**: Day 2 · **우선순위**: P0
- **관련**: FR-07, AC-07-1, PA-07, DA-11, G-08, 원칙 5.4

**수행 작업**
- `src/features/themes/routes.ts`, `service.ts`에 `GET /api/themes`를 만든다. `requireLogin`을 걸고 `PRESET`만 돌려준다.

**완료 조건**
- [x] DB에 `CUSTOM` 테마가 있어도 응답에는 `PRESET`만 나온다 (DA-11, G-08).
- [x] 로그인하지 않으면 401이다.

#### BE-07 학습 세션 시작·현재 세션 API

- **선행**: BE-06 · **예상**: 2.5h · **배정**: Day 3 · **우선순위**: P0
- **관련**: FR-06, FR-07, FR-08, BR-05, BR-06, BR-07, BR-14, BR-17, BR-18, A-08, PA-06, NFR-04, RK-05, SC-06, SC-07, SC-14, 도메인 6.1 BR-14·BR-17, 원칙 4.4

**수행 작업**
- `src/features/sessions/routes.ts`, `service.ts`
  - `POST /api/sessions` (`requireRole('LEARNER')`)
    - 언어·난이도·테마를 받고 enum을 검사한다. 테마는 PRESET 테마 id나 직접 입력 이름 중 하나로 받는다.
    - 직접 입력이면 `normalizeCustomThemeName`을 거쳐 `CUSTOM` 테마를 INSERT하고, 같은 트랜잭션에서 세션을 `IN_PROGRESS`로 INSERT한다(`started_at = now`).
    - `learning_session_one_in_progress_per_member` 위반은 409 `SESSION_ALREADY_IN_PROGRESS`로 바꾼다. 미리 조회하는 것은 메시지용일 뿐이다.
  - `GET /api/sessions/current`: 본인의 `IN_PROGRESS` 세션(언어·난이도·테마), 발화 목록, `LEARNER` 발화 수를 준다. 없으면 없다는 응답을 준다.
- `test/sessions.test.ts`.

**완료 조건**
- [x] AC-08-4, AC-06-3: 세션이 `IN_PROGRESS`로 생기고 언어·난이도가 세션에 저장된다. 회원 행은 바뀌지 않는다 (PA-06).
- [x] SC-06 대체 입력: 테마 누락(AC-08-1), 언어 `ZH`(AC-06-1), 난이도 `UNIVERSITY`(AC-06-2)는 모두 거부된다.
- [x] AC-07-2, AC-07-3
  - `" 축구 "`는 `CUSTOM` 테마 `"축구"`로 저장된다 (도메인 6.1 BR-17).
  - 공백만, 21자는 거부, 20자는 성공한다 (SC-07).
- [x] AC-08-2: `ADMIN`이 시작하면 403이다.
- [x] 도메인 6.1 BR-14: `IN_PROGRESS` 세션이 있으면 새 시작이 409로 거부된다.
- [x] 동시성(원칙 4.4): 같은 회원으로 `POST /api/sessions` 2건을 `Promise.all`로 보내면 201 1건과 409 1건이 나오고 `IN_PROGRESS` 행은 1개다.
- [x] 제약 직접 확인: 서비스를 거치지 않고 SQL로 두 번째 `IN_PROGRESS`를 INSERT하면 `23505`이고, 제약 이름이 `learning_session_one_in_progress_per_member`다.
- [x] `GET /api/sessions/current`가 기존 발화와 발화 수를 준다 (SC-14 2단계).

#### BE-08 발화 저장 API (텍스트)

- **선행**: BE-07 · **예상**: 1h · **배정**: Day 3 · **우선순위**: P0
- **관련**: FR-09, AC-09-1, AC-09-3, BR-13, NF-02, DA-03, DQ-04, SC-18 #5·#6, 원칙 5.4, 5.5

**수행 작업**
- `POST /api/sessions/:id/utterances` (`requireRole('LEARNER')`)
  - 텍스트 1~500자를 검사한다.
  - 조건(세션 id, 본인 `member_id`, `IN_PROGRESS`)을 건 INSERT로 `LEARNER` 발화를 저장한다(`spoken_at = now`).
  - 저장된 행이 없을 때: 본인 `COMPLETED` 세션이면 409 `SESSION_NOT_IN_PROGRESS`, 타인 세션이거나 없는 세션이면 404.
- 대화 상대 응답은 BE-10에서 붙인다.

**완료 조건**
- [x] AC-09-1: 정상 텍스트는 `LEARNER` 발화로 저장된다. 0자, 공백만, 501자는 거부된다.
- [x] AC-09-3: 본인의 `COMPLETED` 세션에 보내면 거부되고 발화 수가 바뀌지 않는다 (SC-18 #6, BR-13). 테스트에서는 세션 상태를 SQL로 바꿔 준비한다.
- [x] 타인 세션에 보내면 404이다 (SC-18 #5, DQ-04).

#### BE-09 Claude 클라이언트·프롬프트·교정 파서

- **선행**: BE-03 · **예상**: 2.5h · **배정**: Day 3 · **우선순위**: P0
- **관련**: FR-09, FR-10, AC-06-4, AC-09-2, AC-10-3, BR-15, PA-08, NFR-07, RK-03, RK-06, RK-07, DA-04, 원칙 2.3(Claude), 4.5

**수행 작업**
- `src/claude/client.ts`: SDK를 import하는 유일한 파일이다.
  - 공개 함수: `generatePartnerReply({ targetLanguage, difficultyLevel, themeName, recentUtterances })`, `generateCorrections({ targetLanguage, difficultyLevel, learnerUtterances })`.
  - 호출 조건: 모델 `CLAUDE_MODEL`, 타임아웃 20초, 재시도 1회, `max_tokens` 상한, 최근 발화 20개만 전송 (DA-04).
- `src/claude/prompts.ts`: 시스템 프롬프트에 언어·테마와 난이도 7단계별 지침(어휘 범위·문장 길이)을 넣는다 (AC-06-4, RK-06). 교정은 JSON으로 요청한다.
- `src/claude/parse.ts`: 교정 JSON을 파싱하고 검증한다. 다음 항목은 버린다(RK-07, BR-15).
  - 파싱 실패
  - 세션에 없는 `utteranceId`
  - `PARTNER` 발화를 가리키는 항목
- `src/claude/parse.test.ts`.
- **RK-03**: Anthropic 요금제의 요청 한도를 확인해 기록한다.

**완료 조건**
- [x] `parse.test.ts`: 정상, 잘못된 JSON, 없는 발화 ID, `PARTNER` 발화 ID 경우를 각각 1건 이상 테스트한다. 파서는 모킹하지 않고 실제 문자열을 넣는다.
- [ ] 로컬 수동 호출로 EN·JA 응답을 각 1회 받는다. `KINDERGARTEN`과 `ADULT_ADVANCED` 응답 차이를 눈으로 확인한다 (SC-08 확인 포인트).
- [x] `@anthropic-ai/sdk` import가 `client.ts`에만 있다.
- [x] API 키와 발화 텍스트가 로그·오류 응답에 나오지 않는다 (NFR-07, 원칙 5.2).
- [ ] 요청 한도 확인 결과를 기록한다 (RK-03).

#### BE-10 발화 API에 대화 상대 응답 연결

- **선행**: BE-08, BE-09 · **예상**: 1.5h · **배정**: Day 3 · **우선순위**: P0
- **관련**: FR-09, AC-09-2, AC-09-5, BR-13, DA-05, G-06, NFR-01, SC-08, SC-15, 원칙 2.3(발화 순서), 4.5

**수행 작업**
- BE-08의 발화 API를 원칙 2.3 순서로 확장한다. Claude 호출은 트랜잭션 밖에서 한다.
  1. `LEARNER` 발화를 INSERT하고 커밋한다.
  2. 세션의 언어·난이도·테마와 최근 발화로 `generatePartnerReply`를 호출한다.
  3. `PARTNER` 발화를 INSERT한다. 이때도 `IN_PROGRESS` 조건을 건다.
- 응답에는 `PARTNER` 발화와 현재 `LEARNER` 발화 수를 넣는다.
- 2단계가 실패하면 오류로 응답하되, 1단계에서 저장한 `LEARNER` 발화는 남긴다 (DA-05).

**완료 조건**
- [x] `vi.mock` 정상 반환: `LEARNER`·`PARTNER` 발화가 모두 저장되고, 응답에 `PARTNER` 텍스트가 있다 (AC-09-2, SC-08).
- [x] `vi.mock` 예외: 오류 응답을 주고, `LEARNER` 발화는 유지되며, 세션은 `IN_PROGRESS`다. 다음 발화는 정상 처리된다 (AC-09-5, SC-15).
- [x] 코드 리뷰: `withTransaction` 안에서 Claude를 호출하지 않는다.
- [ ] 로컬에서 실제 Claude로 EN·JA 세션에 HTTP 발화를 각 1회 보내 응답을 받는다(OPS-04 판단 자료).

#### BE-11 기준 날짜·연속 학습일 함수

- **선행**: BE-03 · **예상**: 1h · **배정**: Day 4 · **우선순위**: P0
- **관련**: BR-09, BR-10, BR-11, A-03, A-05, A-12, NFR-12, AC-13-3, 도메인 6.1 BR-10, 원칙 4.3

**수행 작업**
- `src/domain/study-date.ts`
  - `toStudyDate(instant)`: `Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' })`로 KST 날짜를 만든다.
  - `calcStreak(stampDates, today)`: 연속 학습일을 계산한다.
- `src/domain/study-date.test.ts`.

**완료 조건**
- [x] 도메인 BR-11 예시 표 4건이 모두 통과한다 (AC-13-3).
- [x] KST 날짜 경계: 00:00:00 정각, 23:59:59, KST 08:59(UTC로는 전날), 12/31 → 1/1이 모두 맞다.
- [x] 도메인 6.1 BR-10 세 번째 예시: `2026-12-02T15:10:00Z`(KST 12/3 00:10)가 `'2026-12-03'`이 된다.

#### BE-12 학습 종료 API: 리포트·도장·교정

- **선행**: BE-08, BE-09, BE-11 · **예상**: 3.5h · **배정**: Day 4 · **우선순위**: P0
- **관련**: FR-10, FR-12, AC-10-1~AC-10-7, AC-12-1~AC-12-4, BR-08, BR-09, BR-10, BR-15, A-06, A-09, A-11, PA-08, DA-07, DQ-03, NFR-04, NFR-12, RK-07, SC-09~SC-12, SC-16, 원칙 2.3(종료 순서), 4.4, 4.6, 5.7

**수행 작업**
- `POST /api/sessions/:id/end` (`requireRole('LEARNER')`). `src/features/sessions/end.ts`로 파일을 나눴다. 처리 순서는 원칙 2.3을 따른다.
  1. **한 트랜잭션**: 본인 세션을 `COMPLETED`로 바꾸고 `ended_at = now`를 기록한다. 리포트를 INSERT한다. `LEARNER` 발화 수가 `isQualifyingSession`을 만족하면 도장을 `INSERT ... ON CONFLICT DO NOTHING`으로 넣는다(`study_date = toStudyDate(now)`).
  2. 커밋 후 `generateCorrections`를 호출한다.
  3. 파서를 통과한 교정만 INSERT한다. 2·3단계가 실패하면 교정 0건 리포트로 두고 `corrections` 이벤트를 `level: "error"`로 남긴다.
- **멱등**: 이미 `COMPLETED`인 세션이면 기존 리포트를 그대로 돌려주고, 리포트·도장을 더 만들지 않는다 (DQ-03).
- **응답**: 리포트(교정 목록), 이 종료로 도장을 받았는지, 오늘 도장 여부, 연속 학습일(`calcStreak`)을 담는다 (AC-10-7).
- `test/sessions-end.test.ts`: `vi.mock`(Claude)과 `vi.setSystemTime`(시각 고정)을 쓴다.

**완료 조건**
- [x] AC-10-1, AC-10-2: 세션이 `COMPLETED`가 되고 `ended_at`이 기록된다. 교정이 0건이어도 리포트는 정확히 1개다.
- [x] AC-10-3: 모킹한 Claude가 `PARTNER` 발화 ID를 돌려주면 그 교정은 저장되지 않는다.
- [x] AC-10-4 / SC-16: `generateCorrections`가 예외를 던져도 세션은 `COMPLETED`이고, 교정 0건 리포트가 생기며, 인정 세션이면 도장을 받는다. error 로그도 남는다.
- [x] AC-10-6: 같은 세션에 종료를 다시 호출하면 같은 리포트가 오고, 리포트·도장 행 수는 바뀌지 않는다.
- [x] AC-10-7: 응답에 도장 결과, 오늘 도장 여부, 연속 학습일이 있다.
- [x] 도메인 6.1 BR-10 3건(시각 고정)
  - `LEARNER` 발화 4개 → 도장 없음
  - 10:00·15:00에 끝난 인정 세션 → 도장 1개, 근거는 10:00 세션 (AC-12-2, AC-12-3, SC-11)
  - 23:50 시작·00:10 종료 → 12/3 도장 (AC-12-4, SC-12)
- [x] 동시성(원칙 4.4)
  - 같은 세션에 종료 2건을 동시에 보내면 둘 다 같은 리포트가 오고, 리포트는 1개, 도장은 최대 1개다.
  - 같은 날 도장 INSERT 2건을 서로 다른 커넥션에서 동시에 하면 1건만 남는다 (AC-12-2).
- [x] 코드 리뷰: Claude 호출이 트랜잭션 밖에 있다 (DA-07).

#### BE-13 리포트·도장 조회 API

- **선행**: BE-12 · **예상**: 1h · **배정**: Day 4 · **우선순위**: P0
- **관련**: FR-11, FR-13, AC-11-1, AC-11-3, AC-13-1~AC-13-3, BR-11, A-05, DQ-04, SC-13, SC-18 #4·#9

**수행 작업**
- `GET /api/sessions/:id/report`: 본인 세션이면 교정 목록(원래 표현 → 교정된 표현)과 세션 정보를 준다. 타인 세션이면 404다.
- `GET /api/me/stamps` (`src/features/me/`): 오늘 도장 여부와 연속 학습일을 준다. 오늘은 `toStudyDate(now)`로 정한다.
- 테스트는 `test/sessions-end.test.ts`(리포트)와 `test/me.test.ts`(도장)에 추가한다.

**완료 조건**
- [x] AC-11-1: 교정 목록이 원래 표현과 교정된 표현 쌍으로 온다.
- [x] AC-11-3: 다른 회원의 리포트를 요청하면 404다 (SC-18 #4).
- [x] AC-13-3 / SC-13: 시각을 고정한 4건(12/2, 12/3 학습 전, 12/3 학습 후, 12/4)이 연속 2, 2, 3, 0이다.
- [x] AC-13-2: 연속 학습일을 저장하는 컬럼·테이블이 없다(조회 시 계산).
- [x] 로그인하지 않고 `GET /api/me/stamps`를 요청하면 401이다 (SC-18 #9).

#### BE-14 닉네임 수정 API

- **선행**: BE-04 · **예상**: 1h · **배정**: Day 5 · **우선순위**: P0
- **관련**: FR-05, AC-05-1~AC-05-3, BR-04, BR-16, SC-05, SC-18 #3, 도메인 6.1 BR-16, 원칙 5.4

**수행 작업**
- `PATCH /api/me/nickname` (`src/features/me/`): 대상은 로그인한 회원 id뿐이다. 본문에서는 `nickname`만 꺼내고 `normalizeNickname`을 적용한다.
- `test/me.test.ts`.

**완료 조건**
- [x] AC-05-3: `" 민준킹 "`은 `"민준킹"`으로 저장된다 (SC-05).
- [x] AC-05-2: `"  "`과 13자는 거부되고 기존 닉네임이 유지된다 (도메인 6.1 BR-16 통합).
- [x] AC-05-1: 본문에 다른 회원 id를 넣어도 본인 닉네임만 바뀌고, 그 회원 닉네임은 그대로다 (SC-18 #3).

#### BE-15 권한 거부 통합 테스트 (SC-18)와 테스트 매핑 점검

- **선행**: BE-05, BE-08, BE-13, BE-14 · **예상**: 1h · **배정**: Day 5 · **우선순위**: P0
- **관련**: SC-18, NFR-06, AC-03-2, AC-04-3, AC-05-1, AC-08-2, AC-09-3, AC-11-3, AC-14-2, KPI-04, KPI-05, 원칙 4.1, 4.2

**수행 작업**
- `test/authorization.test.ts`: SC-18 표 9행을 테스트 9건으로 옮긴다. 모두 API를 직접 호출한다.
- 원칙 4.2 표를 기준으로, 도메인 6.1 검증 예시 8건이 어느 테스트 파일에 있는지 확인한다.

**완료 조건**
- [x] SC-18 #1~#9가 모두 통과하고, 각 건에서 대상 데이터가 바뀌지 않았음을 DB로 확인한다.
- [x] 도메인 6.1 검증 예시 8건이 모두 자동 테스트로 통과한다 (KPI-05). 아래는 테스트 위치다.
  - BR-02, BR-03: BE-04, BE-05
  - BR-10 3건: BE-03, BE-11, BE-12
  - BR-14: BE-07
  - BR-16: BE-03, BE-14
  - BR-17: BE-03, BE-07
- [x] BR 18개와 P0 AC 전부에 테스트(또는 OPS-05 수동 항목)가 1개 이상 대응한다 (원칙 4.1 완료 기준). (2026-12-03: BR 18/18, P0 AC 54개 중 자동 51(AC-14-1은 DB-03 seed.test.ts)·OPS-05 수동 3(AC-01-5, AC-10-5, AC-13-1))
- [x] 루트 `npm run check`가 통과한다.

#### BE-16 대화 상대 응답 지연 로깅 (FR-15) — P1, 여유 시

- **선행**: BE-10 · **예상**: 1h · **배정**: Day 5 (OPS-06 전, 여유 시) · **우선순위**: P1
- **관련**: FR-15, AC-15-1, NF-03, NFR-03, KPI-03, Q-21, 원칙 5.7

**수행 작업**
- 발화 API에 `partner_reply` 로그를 추가한다. 필드는 `durationMs`(요청 수신 ~ 응답 반환), `claudeMs`, `ok`이고 발화 텍스트는 넣지 않는다.
- `server/scripts/latency.ts`: 내려받은 로그에서 `partner_reply`의 p50/p95를 계산한다.

**완료 조건**
- [x] AC-15-1: 발화 요청마다 `partner_reply` 로그가 한 줄씩 남는다.
- [x] 샘플 로그 파일로 `latency.ts`를 실행하면 p50/p95가 출력된다.
- [x] 한 줄짜리 작업이라 OPS-06 전에 하는 것을 권장한다. 안 하면 KPI-03은 측정할 수 없다.

#### BE-17 음성 합성 API (Google Cloud TTS)

- **선행**: BE-04 · **예상**: 1.5h · **배정**: Day 5 · **우선순위**: P0
- **관련**: 사용자 요청(2026-12-03, 기기 음성이 부자연스러움), FR-09, AC-09-2, NF-02, 원칙 3.4·5.2·5.6

**수행 작업**
- `src/features/tts/routes.ts`, `service.ts`: `POST /api/tts` (`LEARNER`만). 입력 `{ text(1~500자), language(EN/JA), voice(Aoede·Kore·Puck·Charon) }`, 응답 `{ audio: MP3 base64 }`.
- Google Text-to-Speech REST(`v1/text:synthesize`, Chirp 3 HD)를 `fetch`로 호출한다. 새 의존성은 없다. 키는 헤더(`x-goog-api-key`)로 보내고 타임아웃은 10초.
- `GOOGLE_TTS_API_KEY`는 선택 환경변수다. 없으면 503 `TTS_UNAVAILABLE`, Google 실패는 502 `TTS_FAILED`. 합성 결과는 저장하지 않는다.

**완료 조건**
- [x] 통합 테스트: 성공, 입력 검증 400(빈 문장·500자 초과·언어·목소리), 401, 관리자 403, 503·502 (`test/tts.test.ts`).
- [x] 단위 테스트: 키 없음, 요청 형태(Chirp 3 HD 이름·키 헤더), Google 오류·연결 실패 (`src/features/tts/service.test.ts`).
- [x] 실제 키로 EN·JA 합성이 된다. (2026-12-03: 목소리 4개 × 2개 언어 200, 합성 0.6~0.7초)

#### BE-18 통화 시작 인사 API

- **선행**: BE-10 · **예상**: 1h · **배정**: Day 5 · **우선순위**: P0
- **관련**: 사용자 요청(2026-12-04), W-04(결정), G-04, FR-09, AC-09-2

**수행 작업**
- `POST /api/sessions/:id/greeting` (`LEARNER`, 본인 `IN_PROGRESS` 세션): Claude가 세션 언어·난이도·테마에 맞춰 짧은 인사와 첫 질문을 만들고 PARTNER 발화로 저장해 `{ partnerUtterance }`(201)를 돌려준다.
- 발화 API와 같은 응답 생성·저장 함수(`addPartnerReply`)를 쓴다. 로그 `partner_reply`, 실패 502 `PARTNER_REPLY_FAILED`, 남의·없는 세션 404, 끝난 세션 409.
- `claude/client.ts`: 인사 요청은 마지막 user 메시지로 인사 지시를 붙인다. 대화가 PARTNER로 시작하면 버리지 않고 앞에 "통화 시작" user 메시지를 붙여 Claude가 자기 인사를 알게 한다.

**완료 조건**
- [x] 통합 테스트: 저장·응답 형태, 도장 인정 발화 수 불변, Claude 실패 502(저장 없음), 404·409·401·403 (`test/sessions.test.ts`).
- [x] 단위 테스트: 인사 지시 메시지, PARTNER로 시작하는 대화의 메시지 형태 (`src/claude/client.test.ts`).
- [ ] 실제 Claude로 EN·JA 인사가 난이도·테마에 맞게 나온다.

---

## 7. 프론트엔드

#### FE-01 웹 골격

- **선행**: OPS-01 · **예상**: 1h · **배정**: Day 1 · **우선순위**: P0
- **관련**: NFR-10, RK-08, PRD 9.4, 원칙 2.5, 5.1, 5.9, 6.2, 와이어프레임 1장

**수행 작업**
- **패키지·설정**
  - `web/package.json`: `react`·`react-dom`은 `^18`, 그리고 `react-router`. 개발 의존성은 `vite`, `@vitejs/plugin-react`.
  - `vite.config.ts`(`/api`를 `:3000`으로 프록시), `tsconfig.json`, `index.html`.
- **소스**
  - `src/main.tsx`, `src/App.tsx`(빈 라우트 표).
  - `src/config.ts`: `VITE_API_BASE_URL`을 읽는다.
  - `src/styles.css`: 분기점은 768px 하나다. 버튼 높이 최소 48px, 본문 16px, 콘텐츠 최대 폭 960px.
- **배포 파일**: `web/vercel.json`(모든 경로를 `/index.html`로 보내는 rewrites), `web/.env.example`.

**완료 조건**
- [x] 로컬 Vite 개발 서버에서 빈 화면이 뜨고, `vite build`가 성공한다.
- [x] 설치된 `react` 버전이 18.x다.
- [x] `import.meta.env`는 `src/config.ts`에서만 읽는다.

#### FE-02 API 통로·로그인 컨텍스트·라우트 가드

- **선행**: FE-01, BE-04 · **예상**: 1.5h · **배정**: Day 2 · **우선순위**: P0
- **관련**: FR-02, SA-01, SA-05, DA-08, 원칙 5.10(쿠키), 6.1, 6.2

**수행 작업**
- `src/api.ts`
  - fetch 래퍼 하나를 둔다: `${API_BASE_URL}/api/...`로 호출하고, `credentials: 'include'`를 붙이며, 오류 응답 본문 `{ "error": { "code", "message" } }`(원칙 3.7)에서 `{ code, message }`를 꺼내 넘기고, 401이면 로그인 화면으로 보낸다.
  - 엔드포인트별 함수를 둔다.
- `src/auth.tsx`: 앱이 시작될 때 `GET /api/me`로 로그인 회원을 읽어 컨텍스트로 제공한다. 전역 상태는 이것 하나다.
- `src/App.tsx`: 화면 8개의 라우트를 두고, 로그인 가드와 역할 가드를 건다. `ADMIN`은 승인 대기 목록으로, `LEARNER`는 홈으로 보낸다 (SA-01).
- `src/domain.ts`: enum 사본(`// 원본: server/src/domain/enums.ts`), 한국어 라벨, 입력 길이 상수.
- `src/components/Layout.tsx`: 헤더에 앱 이름, 닉네임, 로그아웃.
- `src/pages/HomePage.tsx`: 지금은 "학습 시작"과 로그아웃만 둔다. 도장·연속 학습일은 FE-09에서 붙인다.

**완료 조건**
- [x] 로그인하지 않은 상태로 보호 경로에 들어가면 로그인 화면으로 간다 (SA-05).
- [x] 로그인 후 새로고침해도 로그인 상태가 유지된다(`GET /api/me`).
- [x] `pages/`와 `components/`에 `fetch`를 직접 호출하는 코드가 없다 (grep).

#### FE-03 로그인·가입 화면

- **선행**: FE-02 · **예상**: 1.5h · **배정**: Day 2 · **우선순위**: P0
- **관련**: FR-01, FR-02, AC-01-3, AC-01-5, AC-02-2, NF-01, PA-02, PA-03, SC-01, SC-04, 원칙 5.5

**수행 작업**
- `src/pages/LoginPage.tsx`: 로그인 아이디와 비밀번호를 받는다. 서버 오류 메시지(승인 대기, 거절, 일반 거부)를 그대로 보여 준다.
- `src/pages/SignupPage.tsx`: 로그인 아이디, 비밀번호, 닉네임, 필수 동의 체크박스("보호자 동의 또는 본인이 성인임")를 받는다.
  - 화면 검증은 `domain.ts` 상수로 하는 편의 기능일 뿐이고, 최종 검증은 서버가 한다.
  - 가입이 끝나면 "관리자 승인 후 로그인할 수 있다"고 안내한다.

**완료 조건**
- [x] SC-01 1~3단계를 브라우저에서 해 보면 AC-01-5 안내가 표시된다.
- [x] 동의 체크 없이는 제출되지 않는다(서버도 거부, AC-01-3).
- [x] SC-04: `PENDING`, `REJECTED`, 틀린 비밀번호 각각의 메시지가 AC-02-2대로 다르게 표시된다.
- [x] 360px 폭에서 가로 스크롤이 없다.

#### FE-04 승인 대기 목록 화면

- **선행**: FE-02, BE-05 · **예상**: 1h · **배정**: Day 5 · **우선순위**: P0
- **관련**: FR-03, FR-04, SA-01, SA-07, SC-02, SC-03

**수행 작업**
- `src/pages/AdminMembersPage.tsx`(+`AdminMembersPage.css`)
  - 목록(닉네임, 로그인 아이디, 가입 신청일)과 행마다 "승인"·"거절" 버튼을 둔다.
  - 처리한 행은 목록에서 뺀다. `ADMIN`이 로그인하면 이 화면이 첫 화면이다.
- Day 2~4에는 이 화면 대신 API로 승인한다(BE-05 테스트 헬퍼 또는 직접 호출).

**완료 조건**
- [x] SC-02 1~4단계와 SC-03 1단계를 브라우저에서 해 보면 통과한다.
- [x] `LEARNER`로 이 경로에 들어가면 화면이 열리지 않는다(서버도 403).

#### FE-05 `speech.ts` 음성 모듈 (조기 검증)

- **선행**: FE-01 · **예상**: 1.5h · **배정**: Day 2 · **우선순위**: P0
- **관련**: FR-09, PA-01, NFR-11, RK-02, SC-17, W-01, 원칙 2.3(브라우저 음성)

**수행 작업**
- `src/speech.ts`를 만든다.
  - 공개 함수: `isSpeechSupported()`, `listen({ lang, onInterim })`, `speak(text, lang)`.
  - 언어 매핑은 `EN` → `en-US`, `JA` → `ja-JP`이다.
  - 브라우저 미지원이나 권한 거부는 예외 대신 상태 값으로 돌려준다.
- Day 3의 위험을 줄이려고 대화 화면보다 먼저 만들어 실제 브라우저에서 검증한다. 확인용 임시 코드는 커밋하지 않는다.

**완료 조건**
- [ ] Chrome 데스크톱에서 `en-US`·`ja-JP` 인식(중간 결과 콜백 포함)과 `speak` 재생이 동작한다 (RK-02).
- [ ] 마이크 권한을 차단하거나 음성 인식 미지원 브라우저에서 열어도 예외 없이 상태 값을 돌려준다 (SC-17).
- [x] `SpeechRecognition`·`speechSynthesis`를 직접 접근하는 코드가 이 파일에만 있다.
- [ ] 확인 결과를 OPS-04 판단 자료로 기록한다.

#### FE-06 학습 설정 화면

- **선행**: FE-02, BE-07 · **예상**: 2.5h · **배정**: Day 3 · **우선순위**: P0
- **관련**: FR-06, FR-07, FR-08, AC-07-2, AC-08-1, AC-08-3, BR-05, BR-17, SC-06, SC-07, SC-14, 와이어프레임 2장

**수행 작업**
- `src/pages/SetupPage.tsx`(+`SetupPage.css`)
  - 화면에 들어오면 바로 `GET /api/sessions/current`를 호출한다. 진행 중 세션이 있으면 설정 대신 안내 카드 "진행 중인 학습이 있어요"와 `[ 진행 중인 학습으로 이동 ]`을 보여 준다.
  - 선택 항목: 언어 2개, 난이도 7개(한국어 라벨), 테마. 테마는 `GET /api/themes`의 PRESET 칩과 직접 입력란(`0/20` 카운터)이다.
  - 와이어프레임 2.3 동작을 따른다.
    - PRESET 칩과 직접 입력은 둘 중 하나만 선택된다.
    - 직접 입력이 1~20자가 아니면 안내 문구를 보인다.
    - 세 항목을 다 고르기 전에는 시작 버튼이 비활성이다.
    - 시작 요청 중에는 로딩을 표시하고 중복 클릭을 막는다.
  - 시작에 성공하면 대화 화면으로 이동한다.
- 레이아웃은 와이어프레임 2.1·2.2를 따른다. 모바일은 시작 버튼을 하단에 고정하고 칩 목록을 가로로 스크롤한다.

**완료 조건**
- [x] SC-06 1~5단계와 SC-07(`" 축구 "` 입력)을 브라우저에서 해 보면 통과한다.
- [x] 와이어프레임 2.3의 상태 5개가 모두 표시대로 동작한다 (AC-08-1, AC-07-2).
- [x] 진행 중 세션이 있으면 안내 카드가 보인다 (AC-08-3, SC-14 1단계).
- [x] 360px·1280px에서 가로 스크롤이 없다.

#### FE-07 음성 대화 화면

- **선행**: FE-05, FE-06, BE-10 · **예상**: 3h · **배정**: Day 4 · **우선순위**: P0
- **관련**: FR-08(재진입), FR-09, AC-09-1, AC-09-2, AC-09-4, AC-09-5, NF-02, SA-02, SA-03, G-02, W-01, SC-08, SC-14, SC-15, SC-17, 와이어프레임 3장, 원칙 4.1, 6.2

**수행 작업**
- `src/pages/TalkPage.tsx`(+`TalkPage.css`)
  - **불러오기**: 화면에 들어오면 `GET /api/sessions/current`로 기존 발화를 불러온다(재진입).
  - **마이크 상태**: `useReducer` 하나로 와이어프레임 3.3의 상태(대기, 듣는 중, 응답 기다림, 응답 재생 중, 응답 실패, 음성 미지원·권한 거부)를 표현한다.
  - **발화 흐름**: 중간 인식 결과를 화면에 보여 주고, 인식이 끝나면 자동으로 전송한다(SA-03). 대화 상대 응답은 `speak`로 재생하고, `[🔊 다시]`는 서버 호출 없이 다시 재생한다.
  - **발화 수 표시**: `LEARNER` 발화 수를 `n / 5`로 보여 주고, 5개 이상이면 "오늘 도장 조건 달성"을 표시한다.
  - **안내**: 발화가 없을 때는 "먼저 말해 보세요"를 보여 준다(SA-02). 새 말풍선이 생기면 맨 아래로 자동 스크롤한다.
  - **음성 미지원**: 마이크 버튼을 숨기고 안내 문구만 보여 준다(W-01, P0 범위).
  - **"학습 종료" 버튼**: 동작은 FE-08에서 연결한다.
- 레이아웃: 데스크톱은 2열(대화 / 세션 정보), 모바일은 상단에 세션 정보 한 줄, 하단에 고정 버튼이다.
- 마이크 상태 전이 reducer는 `src/pages/talkReducer.ts`에 두고 `talkReducer.test.ts`로 Vitest 단위 테스트를 붙인다(원칙 4.1이 허용하는 유일한 프론트 테스트).

**완료 조건**
- [ ] Chrome에서 실제 음성으로 EN·JA 세션 각 1회 대화가 성공한다 (PRD 11장 Day 3 산출물, AC-09-1, AC-09-2).
- [x] 발화 수 표시가 맞고, 5개 이상이면 조건 달성 문구가 나온다 (AC-09-4).
- [x] Claude 실패 상황(로컬 키 무효화 등)에서 오류 띠와 "다시 말하기"가 나오고 기존 대화가 유지된다 (AC-09-5, SC-15).
- [x] 음성 미지원·권한 거부 시 마이크 버튼이 숨고 안내가 나온다 (SC-17 P0 범위).
- [x] 탭을 닫았다가 설정 화면의 "진행 중인 학습으로 이동"으로 돌아오면 기존 대화가 보인다 (SC-14 2단계).
- [x] 개발자 도구 Network 탭에 오디오 전송이 없다 (NF-02).
- [x] 마이크 상태 reducer 단위 테스트가 통과한다.

#### FE-08 종료 확인·학습 리포트 화면

- **선행**: FE-07, BE-13 · **예상**: 2.5h · **배정**: Day 4 · **우선순위**: P0
- **관련**: FR-10, FR-11, AC-10-5, AC-10-6, AC-11-1, AC-11-2, AC-11-4, SA-04, G-07, G-13, W-02, W-03, SC-09, SC-10, SC-11, SC-16, 와이어프레임 4장, 5장

**수행 작업**
- **종료 흐름** (`TalkPage.tsx`)
  - `LEARNER` 발화가 5개 미만이면 종료 확인 시트(`TalkPage.tsx` 안의 `ConfirmSheet`, 스타일은 `TalkPage.css`)를 띄운다. 데스크톱은 가운데 모달(400px), 모바일은 하단 시트다. 문구는 "도장을 받으려면 N개 더", 버튼은 `계속 말하기`(기본 강조)와 `그래도 종료`.
  - 5개 이상이면 확인 없이 바로 종료한다.
  - 종료 처리 중에는 전체 화면에 "리포트를 만들고 있어요…"를 띄우고 버튼을 막는다. 응답이 끊기면 다시 요청한다(종료 API가 멱등).
- **리포트 화면** (`src/pages/ReportPage.tsx`)
  - 상단: 세션 정보(언어·난이도·테마·날짜).
  - 도장 배너: 종료 API 응답에 따라 "오늘 도장을 받았어요" / "이미 받았어요" / "5개 이상 말하면 도장" 중 하나와 연속 학습일을 보여 준다.
  - 교정 목록(✗ 원래 / ✓ 교정)을 보여 주고, 0건이면 "교정할 표현이 없어요"를 보여 준다.
  - 버튼: `홈으로`, `다시 학습하기`.
  - 종료 응답은 라우터 상태로 넘긴다. 새로고침 등으로 상태가 없으면 `GET /api/sessions/:id/report`로 교정만 보여 준다.
- 교정 생성 실패도 0건과 같게 표시한다(G-07·W-03이 미결이라 현재 PRD를 따른다).

**완료 조건**
- [x] SC-09 1~3단계: 발화 5개면 확인 없이 종료되고, 리포트와 "오늘 도장을 받았어요 · 연속 N일" 배너가 보인다 (AC-11-1, AC-11-4).
- [x] SC-10 1~4단계 (AC-10-5, AC-11-2)
  - 발화 3개로 종료하면 "2개 더" 확인 창이 뜬다.
  - `계속 말하기`를 누르면 세션이 유지된다.
  - `그래도 종료`를 누르면 0건 문구와 도장 미달 배너가 보인다.
- [x] SC-11: 같은 날 두 번째 인정 세션을 종료하면 "이미 받았어요" 배너가 보인다.
- [x] 리포트 화면을 새로고침해도 오류 없이 교정 목록이 보인다.
- [x] 360px·1280px에서 가로 스크롤이 없다.

#### FE-09 홈(도장·연속 학습일)·닉네임 화면

- **선행**: FE-02, BE-13, BE-14 · **예상**: 1.5h · **배정**: Day 5 · **우선순위**: P0
- **관련**: FR-05, FR-13, AC-05-2, AC-13-1, SA-01, SC-05, SC-09, SC-10, SC-13

**수행 작업**
- `src/pages/HomePage.tsx`: 화면에 들어오면 `GET /api/me/stamps`로 오늘 도장 여부와 연속 학습일을 보여 준다. 닉네임, "학습 시작", 닉네임 수정 진입점도 둔다.
- `src/pages/NicknamePage.tsx`: 닉네임 입력란과 1~12자 안내를 두고, 저장하면 홈으로 이동한다.

**완료 조건**
- [x] SC-05 1~2단계: 저장한 닉네임이 홈과 헤더에 보인다.
- [x] 종료 후 홈에서 SC-09 4단계(도장 있음, 연속 2)와 SC-10 5단계(도장 없음)가 표시된다 (AC-13-1).
- [x] 360px·1280px에서 가로 스크롤이 없다.

#### FE-10 텍스트 입력 대체 (FR-16) — P1, 여유 시

- **선행**: FE-07 · **예상**: 1.5h · **배정**: Day 5 여유 시 (OPS-04에서 승격되면 Day 4, P0) · **우선순위**: P1
- **관련**: FR-16, AC-16-1, PQ-02, RK-02, SC-17 2b, 와이어프레임 3.3(P1 행)

**수행 작업**
- `TalkPage.tsx`: 음성 미지원이나 권한 거부일 때 마이크 자리에 `[입력란] [보내기]`를 둔다. 보내기는 같은 발화 API를 쓴다.
- PQ-02(텍스트 발화를 도장 인정 발화로 세는지)는 미결이다. 지금 구조에서는 음성 발화와 같은 형식으로 저장되어 인정 발화로 세어진다는 점을 기록한다.

**완료 조건**
- [ ] AC-16-1: 권한을 차단한 Chrome에서 텍스트로 보낸 발화가 `LEARNER` 발화로 저장되고, 대화 상대 응답을 받는다.
- [x] PQ-02 결정 요청을 기록한다. (2026-12-03: 텍스트 발화도 음성과 같은 형식으로 저장되어 도장 인정 발화로 세어짐. 결정 요청은 이슈 #36에 기록)

#### FE-11 통화형 음성 대화 (전화 기능)

- **선행**: FE-07, BE-18 · **예상**: 1h · **배정**: Day 5 · **우선순위**: P0
- **관련**: FR-09 확장(사용자 요청, 2026-12-03), AC-09-1, AC-09-2, AC-09-5, NF-02
- 기반 문서(PRD·와이어프레임)에 없는 기능이다. PRD 반영은 별도로 한다.

**수행 작업**
- `src/pages/TalkPage.tsx`: 음성을 쓸 수 있을 때 `[📞 전화 걸기]` 버튼을 둔다.
  - 통화 중에는 듣기 → 발화 전송 → 응답 재생 → 다시 듣기를 버튼 없이 반복한다. 기존 `listen`·`speak`·발화 API와 마이크 상태 reducer를 그대로 쓴다.
  - 말이 들리지 않으면 계속 듣는다. 음성 미지원·권한 거부·인식 오류면 통화를 끝낸다.
  - 응답 실패 시 오류 띠를 보여 주고 통화는 이어서 다시 듣는다(AC-09-5).
  - `[📵 끊기]`는 듣기·재생을 멈추고 통화만 끝낸다. 세션은 유지되며 학습 종료는 기존 버튼으로 한다. 통화 중에는 `학습 종료`를 막는다.
  - 화면 상태 줄: "통화 중 · 듣고 있어요 / 생각 중 / 말하는 중".
  - **학습 시작 = 바로 통화**: 학습 설정의 `학습 시작`은 `unlockSpeech`를 부른 뒤 `/talk`로 `{ autoCall: true }`를 넘긴다. 대화 화면은 세션을 불러오면 한 번만 통화를 걸고 상태를 지운다(새로고침·재진입은 자동으로 걸지 않음).
  - **상대가 먼저 인사**: 통화를 걸면 `POST /api/sessions/:id/greeting`(BE-18)으로 인사를 받아 재생한 뒤 듣기를 시작한다. 실패하면 듣기부터 시작한다 (W-04).
  - **통화 화면**: 통화 중에는 iOS 통화 화면 형태의 전체 화면(아바타·상태, 자막, 원형 버튼: 도장 진행·학습 언어·목소리, 빨간 끊기)을 보여 준다 (와이어프레임 3.4).
  - **iOS Safari 대응**: `전화 걸기`·`말하기 시작`을 누를 때 소리 없는 재생으로 음성 재생을 미리 열어 둔다(`unlockSpeech`). 끊을 때는 인식을 abort와 stop 모두 하고 결과를 바로 끝내 마이크를 놓는다.
  - **상대 목소리 선택**: 세션 정보 영역에 브라우저 음성 중 학습 언어에 맞는 목록(`listVoices`)을 보여 준다. 고르면 샘플 문장을 바로 재생하고, 선택은 언어별로 브라우저(`localStorage`)에 기억한다. 서버·DB 변경은 없다.

**완료 조건**
- [ ] Chrome에서 `전화 걸기` 후 버튼 없이 3턴 이상 대화가 이어진다.
- [ ] `끊기` 후 세션과 대화 기록이 유지되고, `학습 종료`로 리포트까지 간다.
- [ ] 마이크 권한을 거부하면 통화가 끝나고 텍스트 입력 안내가 나온다.
- [ ] 상대 목소리를 바꾸면 통화 중 다음 응답부터 그 목소리로 재생되고, 새로고침해도 선택이 유지된다.
- [x] iPhone Safari에서 상대 응답이 소리로 재생된다 (2026-12-03 사용자 확인).

#### FE-12 UI 통일(큰 버튼)·다크/라이트 모드

- **선행**: FE-03, FE-08, FE-09, FE-11 · **예상**: 1.5h · **배정**: Day 5 · **우선순위**: P0
- **관련**: 사용자 요청(2026-12-03), 와이어프레임 1.1, 원칙 2.5(스타일)

**수행 작업**
- `src/styles.css`: 라이트/다크 테마 색상 변수를 정의한다. 기본은 기기 설정(`prefers-color-scheme`), 선택하면 `html[data-theme]`가 우선한다. 화면별 CSS의 색상 값은 모두 이 변수로 바꾼다.
- 공통 큰 버튼 `.bigbtn`(56px, 강조는 `.primary`)과 기본 버튼(48px, 둥근 회색)을 정한다.
- `src/components/Layout.tsx`: 헤더에 `[🌙 다크]`/`[☀️ 라이트]` 전환 버튼. 선택은 `localStorage`에 기억하고, `index.html` 인라인 스크립트가 첫 화면 전에 적용해 깜빡임을 막는다.
- 로그인·가입·닉네임·홈·학습 설정·대화·종료 확인 창·리포트·승인 대기 화면의 버튼·입력란·카드를 와이어프레임 1.1 규격으로 맞춘다.

**완료 조건**
- [x] 모든 화면이 라이트/다크 모두에서 읽히고, 390px에서 가로 스크롤이 없다.
- [x] 테마 선택이 새로고침 후에도 유지된다.
- [x] 화면별 CSS에 색상 값이 직접 남아 있지 않다.
- [ ] iPhone Safari에서 라이트/다크 모두 확인한다.
- [ ] 개발자 도구 Network 탭에 오디오 전송이 없다 (NF-02).

#### FE-13 고품질 음성 재생 (Google 목소리)

- **선행**: FE-11, BE-17 · **예상**: 1.5h · **배정**: Day 5 · **우선순위**: P0
- **관련**: BE-17, 와이어프레임 3.4

**수행 작업**
- `src/speech.ts`: 목소리를 고르지 않았거나(자동) Google 목소리를 고르면 `/api/tts`로 받은 MP3를 Web Audio로 재생한다. 실패하면 기기 음성으로 재생하고, 503이면 그 화면에서는 다시 묻지 않는다. 재생이 끝나면 오디오를 멈춘 뒤 다음 듣기로 넘긴다.
- `unlockSpeech`가 탭 안에서 오디오를 미리 열어 둔다. 끊기·화면 이탈·학습 종료는 `stopSpeaking`으로 두 재생을 모두 멈춘다.
- 목소리 목록: `자동 (Google 고품질)` / `Google 고품질` 4개 / `이 기기 목소리`(로봇·효과음 음성 제외, 자연스러운 순).
- **iOS 제약 (2026-12-04 확인)**: iOS Safari는 페이지가 오디오(`<audio>`·Web Audio)를 재생한 뒤 다음 음성 인식에 마이크 소리를 넣지 않는다. 첫 발화만 인식되고 두 번째부터 인식되지 않았다(멈춤 대기·재생 모드 변경으로도 해결 안 됨). 그래서 iPhone·iPad에서는 Google 목소리를 숨기고 기기 음성만 쓴다(`CLOUD_SUPPORTED`). 기기 음성(Web Speech 합성)은 이 문제가 없다.

**완료 조건**
- [x] 키가 없을 때 첫 재생에서 503을 받고 기기 음성으로 재생하며, 이후에는 서버에 다시 묻지 않는다.
- [x] Android Chrome에서 Google 목소리로 여러 턴 대화가 이어진다 (2026-12-04 사용자 확인).
- [x] iPhone Safari에서는 Google 목소리 목록이 숨고 기기 음성으로 재생된다 (iOS 제약, 위 참고).
- [ ] iPhone에서 기기 음성으로 여러 턴 대화가 이어진다.

---

## 8. 일차별 일정표

### 8.1 일정

| Day | Task (예상 시간) | 합계 | 하루 산출물 |
|---|---|---|---|
| Day 1 | OPS-01 (0.5), BE-01 (1.5), FE-01 (1), DB-01 (1), DB-02 (0.5), BE-02 (2), OPS-02 (2), BE-03 (1) | **9.5h** | 운영 주소(`app.`/`api.`)에 빈 앱 배포, `/api/health` 200, 스키마 적용, CORS 테스트 통과 |
| Day 2 | BE-04 (3), DB-03 (0.5), BE-05 (1), BE-06 (0.5), FE-02 (1.5), FE-03 (1.5), OPS-03 (0.5), FE-05 (1.5) | **10h** | 가입 → 승인(API) → 로그인 흐름 동작, AC-01~AC-04 자동 테스트 통과, 운영 로그인 쿠키 확인, Chrome 음성 인식 검증 |
| Day 3 | BE-07 (2.5), BE-08 (1), BE-09 (2.5), BE-10 (1.5), FE-06 (2.5), OPS-04 (0.5) | **10.5h** | 세션 시작·재진입, BR-14 동시성 테스트 통과, API 수준에서 실제 Claude 응답(EN/JA), FR-16 승격 판정 |
| Day 4 | FE-07 (3), BE-11 (1), BE-12 (3.5), BE-13 (1), FE-08 (2.5) | **11h** | 실제 음성 대화 → 종료 → 리포트·도장. 도메인 6.1 BR-10 3건 포함 핵심 흐름 동작 |
| Day 5 | BE-14 (1), FE-04 (1), FE-09 (1.5), FE-11 (1), FE-12 (1.5), BE-17 (1.5), FE-13 (1.5), BE-18 (1), BE-15 (1), OPS-05 (1.5), OPS-06 (2), OPS-07 (1) | **15.5h** | P0 전체, KPI-01~05 결과 기록, 운영 최종 배포 |
| 여유 시 | BE-16 (1, P1), FE-10 (1.5, P1) | 2.5h | — |

### 8.2 작업량 점검 (하루 8시간 기준)

- **P0 합계는 56.5h다.** 5일 × 8h = 40h보다 16.5h(약 41%) 많아서, 모든 날이 8h를 넘는다(9.5~15.5h). 버그 수정 버퍼와 P1에 쓸 시간은 없다.
- 크리티컬 패스(9장)는 22h로 짧다. 일정을 정하는 것은 의존 관계보다 **1인 총작업량**이다.
- 예상 시간은 원칙 문서가 구현 방식을 이미 상세히 정해 두었다는 전제의 값이다. Day 1·2 실적이 예상보다 길면 즉시 아래 중 하나를 결정해야 한다.
  1. 하루 10시간 작업을 받아들인다(현재 계획).
  2. 하루(Day 6)를 추가한다.
  3. 범위를 줄인다: OPS-06 부하 테스트를 축소하거나, P0 중 화면 다듬기(와이어프레임의 데스크톱 2열 등)를 최소로 한다. 범위 축소는 PRD 우선순위 변경이므로 PRD 갱신이 필요하다.
- 일정을 다시 정하는 시점은 Day 3 끝의 OPS-04다 (RK-01).

### 8.3 PRD 11장 일정과 다른 점

| PRD 11장 | 이 계획 | 이유 |
|---|---|---|
| Day 1: 가입·로그인·승인(FR-01~FR-04) | Day 2 (BE-04, BE-05, FE-03). 승인 화면 FE-04는 Day 5 | Day 1은 골격 + 배포 확인만으로 9.5h다. Day 2 동안 승인은 API로 대신한다 |
| Day 2: 닉네임(FR-05) | Day 5 (BE-14, FE-09) | 위험이 낮고 다른 Task가 의존하지 않는다 |
| Day 2: 학습 설정·세션 시작·텍스트 발화 API | Day 3 (BE-07, BE-08, FE-06) | Day 1 작업이 하루씩 밀렸다 |
| Day 3: 음성 대화(STT/TTS + Claude) | 음성 모듈 검증은 Day 2(FE-05), Claude는 Day 3(BE-09, BE-10), 대화 화면은 Day 4(FE-07) | 위험 요소(브라우저 음성, Claude)는 앞당겨 검증하고, 화면 조립만 Day 4로 미뤘다. "실제 음성 EN/JA 대화" 산출물은 Day 4 오전에 나온다 |
| Day 4: 종료·리포트·도장, 6.1 테스트 | 같음. 6.1 테스트는 Day 1~5의 해당 Task에 나눠 넣었다 | 원칙 5: 테스트는 기능 Task 안에 둔다 |
| Day 5: 반응형·배포·부하·버그 | 같음, 단 BE-14·FE-04·FE-09가 추가되어 버그 수정 버퍼가 거의 없다 | 8.2 참조 |

---

## 9. 크리티컬 패스

```
OPS-01 → BE-01 → DB-01 → DB-02 → BE-02 → BE-04 → BE-06 → BE-07 → BE-08
       ┬→ BE-10 → FE-07 ─────────┬→ FE-08 → OPS-05 → OPS-07
       └→ BE-12 → BE-13 ─────────┘
```

- 길이는 약 22h(0.5 + 1.5 + 1 + 0.5 + 2 + 3 + 0.5 + 2.5 + 1 + 4.5 + 2.5 + 1.5 + 1)다. BE-08 이후 두 갈래(BE-10 → FE-07, BE-12 → BE-13)는 각각 4.5h로 같다.
- 이 경로에서 하나라도 밀리면 최종 배포가 그대로 밀린다. 특히 BE-04(인증), BE-07(세션 시작), BE-12(종료)가 크고 위험하다.
- BE-09(Claude)는 BE-10·BE-12 둘 다의 선행이다. 경로 위에 있지는 않지만 Day 3에 끝나지 않으면 두 갈래가 함께 막힌다.

---

## 10. 리스크와 버퍼

### 10.1 PRD 리스크(RK) 대응 위치

| ID | 리스크 | 대응 Task | 내용 |
|---|---|---|---|
| RK-01 | 5일 1인 일정 초과 | OPS-04, 8.2 | 이미 약 41% 초과 상태로 계획했다. Day 3 끝에 재조정하고, P1은 일정에 넣지 않았다 |
| RK-02 | 브라우저 음성 품질·지원 편차 | FE-05, FE-07, OPS-04, FE-10 | Day 2에 Chrome EN/JA를 먼저 검증한다. 미지원 안내는 P0이고, 불안정하면 FR-16을 P0로 승격한다 |
| RK-03 | Claude 지연·비용·요청 한도 | BE-09, OPS-06, BE-16 | 최근 20개 발화만 보내고, 타임아웃 20초·재시도 1회, 요청 한도 확인(BE-09, OPS-06 직전), 지연 로깅(P1) |
| RK-04 | 아동 개인정보·보호자 동의 | BE-04, FE-03 | 수집 항목을 최소화하고 동의 체크박스를 필수로 둔다. 정식 동의 방식(Q-19)은 범위 밖이다 |
| RK-05 | 중도 이탈 세션이 새 세션을 막음 | BE-07, FE-06, FE-07 | `GET /api/sessions/current`로 재진입 후 종료할 수 있다 |
| RK-06 | 난이도별 응답 차이 부족 | BE-09, OPS-05 | 단계별 프롬프트 지침을 두고, 양 끝 난이도를 수동으로 비교한다 |
| RK-07 | 교정 JSON 형식 오류 | BE-09, BE-12 | 파서 단위 테스트를 두고, 실패하면 교정 0건 리포트로 처리한다 |
| RK-08 | 접근성 미고려 | FE-01 | 버튼 48px·글자 16px 이상, 한 화면의 주요 행동 1~2개만 적용한다 |
| RK-09 | 호스팅 비용(Vercel Hobby 비상업, Neon 한도) | OPS-02, OPS-07 | 한도는 Day 1에 확인한다(DQ-09). Pro 전환(DQ-10)은 고객 공개 전 결정 요청으로 기록한다 |

### 10.2 미결 확인 작업(DQ 등) 배치

| ID | 내용 | 넣은 Task | 처리 |
|---|---|---|---|
| DQ-07 | Node 24 타입 제거 실행이 로컬에서 되는지 | BE-01 | 안 되면 `tsx`로 바꾸고 결과를 기록한다 |
| DQ-09 | `maxDuration` 60초 허용 여부, 로그 보관·내보내기, Neon 한도 | OPS-02 (확인), OPS-06 (로그 즉시 내려받기) | Day 1에 확인 결과를 기록한다 |
| DQ-10 | Vercel Pro 전환 | OPS-07 | 개발·시연은 Hobby로 하고, 고객 공개 전 결정 요청을 기록한다(코드 작업 없음) |
| DQ-11 | Preview 주소 형식·팀 슬러그, `CORS_ORIGIN_PATTERN` 확정 | OPS-02 (패턴 확정), BE-02 (`cors.test.ts`) | Day 1 첫 Preview 배포에서 확인한다 |
| DQ-06 | 로그인 시도 횟수 제한 | — | 열림. MVP에서는 두지 않는다(11장) |
| PQ-02 | 텍스트 발화를 도장 인정 발화로 세는지 | FE-10 | FR-16을 할 때 결정 요청을 기록한다 |
| Q-21 | 응답 지연 목표치 | BE-16, OPS-06 | 측정·기록만 한다 |
| G-02 / W-01 | 음성 미지원 시 P0 동작 | FE-07 | 안내 문구만 보여 준다(와이어프레임 3.3) |
| G-07 / W-03 | 교정 실패와 교정 0건의 화면 구분 | FE-08 | 미결이라 현재 PRD대로 같은 문구를 쓴다 |
| schema.sql | 실행 검증 전 | DB-02 | Day 1에 적용하고 제약을 수동으로 확인한다. 자동 테스트는 BE-07·BE-12에서 작성한다 |

### 10.3 버퍼

- **8시간 기준 버퍼는 0이다(−16.5h).** 하루 10시간 작업을 전제로 해야 5일 안에 들어간다.
- 실질 버퍼는 P1 2.5h(BE-16, FE-10)를 하지 않는 것뿐이다. 다만 FR-16은 Day 3 판정에서 P0로 승격될 수 있고, 그러면 Day 4가 12.5h가 된다.
- Day 5는 PRD상 버그 수정일인데 P0 Task가 15.5h 들어가 있다. OPS-05에서 나온 버그를 고칠 시간이 모자랄 가능성이 가장 크다.

---

## 11. 범위 밖 항목

| 항목 | 근거 |
|---|---|
| FR-17 도장 달력 표시 (P2) | PRD 7.1, 13장 |
| 외부 서비스 연동(Google Calendar, Slack 등), 네이티브 앱. 단 Google Cloud TTS 음성 합성은 사용자 요청으로 BE-17에서 구현 | PRD 5.2, 13장 |
| 거절 후 재신청, 회원 정지·탈퇴 | Q-02, Q-03 |
| 세션 자동 종료, 중도 이탈 상태 `ABANDONED` | Q-12 |
| 과거 리포트 이력 조회, 리포트 추가 항목, 최장 연속 학습일 | Q-15, Q-16, G-14 |
| 발음 교정 | Q-17 |
| 관리자 학습 콘텐츠 관리, 관리자 학습 이력 조회 | Q-11, Q-18 |
| 정식 보호자 동의 방식·연령 확인, 데이터 보관 기간 | Q-19, Q-20 |
| 음성 원본 저장 | NF-02 |
| 로그인 시도 횟수 제한 | DQ-06 (열림) |
| 교정 실패 전용 문구, 홈의 "진행 중 학습 이어하기" 노출 | G-07/W-03, G-03 (미결) |
| 접근성(WCAG) 정식 대응 | PRD 5.2, RK-08 |
| CI, pre-commit 훅, 커버리지 게이트, 프론트 자동 테스트(마이크 reducer 제외) | 원칙 4.1, 4.7 |
| ORM, 상태관리 라이브러리, UI 라이브러리, Redis, 큐, 공용 패키지 | 원칙 1.1 |
