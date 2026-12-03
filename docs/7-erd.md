# ERD: 스터디 앱

## 0. 문서 정보

| 항목 | 내용 |
|---|---|
| 문서 ID | DOC-ERD-01 |
| 버전 | v0.2 |
| 상태 | Draft |
| 작성일 | 2026-12-03 |
| 기반 문서 | `docs/2-PRD.md` (DOC-PRD-01 v0.9, 10장·7장·NFR-04), `docs/1-domain-definition.md` (DOC-DOMAIN-01 v0.7, 3~6장), `docs/5-project-principle.md` (DOC-PRINCIPLE-01 v0.15, 3.5~3.6·4.4) |

**작성 원칙**

- 테이블은 PRD 10장의 8개(`member`, `theme`, `learning_session`, `utterance`, `learning_report`, `correction`, `stamp`, `auth_session`)만 쓴다. 컬럼도 PRD 10장 목록 그대로다.
- 타입은 원칙 3.5(`id`는 `bigint generated always as identity`, 시각 `timestamptz`, 날짜 `date`, enum은 `text` + `CHECK`)를 따른다. 문서에 없어 정한 타입·제약은 표에 **추정**으로 표시한다.
- 도메인 4장의 `VoiceConversation`은 **별도 테이블이 없다**. 세션과 1:1이므로 `utterance.session_id`가 세션을 직접 참조한다(PA-09). 연속 학습일(Streak)도 저장하지 않는다(A-05).
- `auth_session`은 로그인 상태 저장용이며 도메인 엔티티가 아니다(NFR-05, 원칙 DA-01). 학습 세션(`learning_session`)과 구분한다(원칙 3.2).
- 실행 기준은 `server/migrations/001_init.sql`이다. 이 문서와 `docs/schema.sql`은 그 마이그레이션과 같게 유지한다.

**변경 이력**

| 버전 | 날짜 | 변경 내용 |
|---|---|---|
| v0.1 | 2026-12-03 | 초안 |
| v0.2 | 2026-12-04 | `server/migrations/001_init.sql`과 대조: 제약 이름을 실제 이름으로 명시, 길이 CHECK의 공백 처리를 실제 식으로 정정 |

## 1. ERD

```mermaid
erDiagram
    member ||--o{ learning_session : "진행한다"
    member ||--o{ auth_session : "로그인 상태"
    member ||--o{ stamp : "하루 1개"
    theme ||--o{ learning_session : "주제로 쓰인다"
    learning_session ||--o{ utterance : "발화"
    learning_session ||--o| learning_report : "COMPLETED 시 1개"
    learning_session ||--o| stamp : "근거 세션"
    learning_report ||--o{ correction : "포함한다"
    utterance ||--o{ correction : "LEARNER 발화 근거"

    member {
        bigint id PK
        text login_id UK "4~20자 영문 소문자 숫자"
        text password_hash "scrypt 솔트 포함"
        text nickname "1~12자"
        text role "ADMIN LEARNER"
        text status "PENDING APPROVED REJECTED"
        timestamptz consent_agreed_at
        timestamptz signed_up_at
    }

    theme {
        bigint id PK
        text name "1~20자"
        text type "PRESET CUSTOM"
        timestamptz created_at
    }

    learning_session {
        bigint id PK
        bigint member_id FK
        text target_language "EN JA"
        text difficulty_level "7단계"
        bigint theme_id FK "NOT NULL"
        text status "IN_PROGRESS COMPLETED"
        timestamptz started_at
        timestamptz ended_at "IN_PROGRESS 중에는 NULL"
    }

    utterance {
        bigint id PK
        bigint session_id FK
        text speaker "LEARNER PARTNER"
        text text "1~500자"
        timestamptz spoken_at
    }

    learning_report {
        bigint id PK
        bigint session_id FK, UK
        timestamptz created_at
    }

    correction {
        bigint id PK
        bigint report_id FK
        bigint utterance_id FK "LEARNER 발화만"
        text original_text
        text corrected_text
    }

    stamp {
        bigint id PK
        bigint member_id FK
        date study_date "KST 기준 날짜"
        bigint session_id FK, UK
    }

    auth_session {
        bigint id PK
        bigint member_id FK
        text token_hash UK
        timestamptz expires_at "로그인 시각 + 14일"
        timestamptz created_at
    }
```

**카디널리티 근거**

| 관계 | 의미 | 근거 |
|---|---|---|
| member 1 : 0..N learning_session | 회원은 세션을 여러 개 가진다. 단 `IN_PROGRESS`는 동시에 1개 | 도메인 4장, BR-14 |
| theme 1 : 0..N learning_session | 세션은 테마가 반드시 1개(NOT NULL) | BR-05, PRD 10장 |
| learning_session 1 : 0..N utterance | 발화는 세션에 속한다(VoiceConversation 생략) | PA-09, BR-13 |
| learning_session 1 : 0..1 learning_report | `IN_PROGRESS`에는 없고 `COMPLETED`에는 정확히 1개 | BR-08 |
| learning_report 1 : 0..N correction | 교정 0건 리포트 가능 | A-06, AC-10-2 |
| utterance 1 : 0..N correction | 교정은 근거 발화가 정확히 1개, `LEARNER` 발화만 | BR-15 |
| member 1 : 0..N stamp | 회원·날짜당 1개 | BR-09 |
| learning_session 1 : 0..1 stamp | 도장은 근거 세션 1개, 세션 1개는 도장 최대 1개 | BR-10, `session_id` UNIQUE |
| member 1 : 0..N auth_session | 로그인 상태 | NFR-05 |

## 2. 테이블 상세

공통: PK `id`는 `bigint generated always as identity`(원칙 3.5). 아래 표의 "추정"은 문서에 명시되지 않아 정한 항목이다.

### 2.1 member

| 컬럼 | 타입 | 제약 | 설명 / 근거 ID |
|---|---|---|---|
| id | bigint | PK | |
| login_id | text | NOT NULL, UNIQUE, CHECK `~ '^[a-z0-9]{4,20}$'` | 4~20자 영문 소문자·숫자, 중복 거부. AC-01-4, AC-01-6, DA-03 |
| password_hash | text | NOT NULL | `crypto.scrypt` 솔트 포함 해시. 문자열 표현은 추정. NFR-06 |
| nickname | text | NOT NULL, CHECK 길이 1~12 | 앞뒤 공백 제거 후 값. 중복 허용. BR-16, PA-10 |
| role | text | NOT NULL, CHECK IN (`ADMIN`,`LEARNER`) | BR-01, BR-12 |
| status | text | NOT NULL, CHECK IN (`PENDING`,`APPROVED`,`REJECTED`) | 가입 시 `PENDING`. 도메인 5.1, BR-01 |
| consent_agreed_at | timestamptz | NOT NULL (추정) | 보호자 동의 시각. NF-01, PA-03. 관리자 시드는 시드 시각을 넣는다(추정) |
| signed_up_at | timestamptz | NOT NULL | 가입 신청일. 앱이 값을 넘긴다(원칙 4.6) |

### 2.2 theme

| 컬럼 | 타입 | 제약 | 설명 / 근거 ID |
|---|---|---|---|
| id | bigint | PK | |
| name | text | NOT NULL, CHECK 길이 1~20 | 앞뒤 공백 제거 후 값. BR-17, AC-07-2 |
| type | text | NOT NULL, CHECK IN (`PRESET`,`CUSTOM`) | `PRESET`은 시드(PA-07), `CUSTOM`은 직접 입력(A-08) |
| created_at | timestamptz | NOT NULL, DEFAULT now() | 감사용(원칙 4.6) |

### 2.3 learning_session

| 컬럼 | 타입 | 제약 | 설명 / 근거 ID |
|---|---|---|---|
| id | bigint | PK | |
| member_id | bigint | NOT NULL, FK → member.id | BR-14 |
| target_language | text | NOT NULL, CHECK IN (`EN`,`JA`) | BR-06 |
| difficulty_level | text | NOT NULL, CHECK IN (`KINDERGARTEN`,`ELEMENTARY_LOWER`,`ELEMENTARY_UPPER`,`MIDDLE_SCHOOL`,`HIGH_SCHOOL`,`ADULT_BEGINNER`,`ADULT_ADVANCED`) | BR-18 |
| theme_id | bigint | NOT NULL, FK → theme.id | 테마 필수. BR-05 |
| status | text | NOT NULL, CHECK IN (`IN_PROGRESS`,`COMPLETED`) | 도메인 5.2 |
| started_at | timestamptz | NOT NULL | AC-08-4 |
| ended_at | timestamptz | NULL 허용 | `COMPLETED`일 때 종료 일시. AC-10-1. 도장 날짜 계산 기준(BR-10) |

### 2.4 utterance

| 컬럼 | 타입 | 제약 | 설명 / 근거 ID |
|---|---|---|---|
| id | bigint | PK | |
| session_id | bigint | NOT NULL, FK → learning_session.id | VoiceConversation 대체. PA-09 |
| speaker | text | NOT NULL, CHECK IN (`LEARNER`,`PARTNER`) | 도메인 3장 |
| text | text | NOT NULL, CHECK 길이 1~500 | 텍스트만 저장, 음성 원본 없음. NF-02, AC-09-1, DA-03 |
| spoken_at | timestamptz | NOT NULL | 앱이 값을 넘긴다(원칙 4.6) |

### 2.5 learning_report

| 컬럼 | 타입 | 제약 | 설명 / 근거 ID |
|---|---|---|---|
| id | bigint | PK | |
| session_id | bigint | NOT NULL, UNIQUE, FK → learning_session.id | 세션당 최대 1개. BR-08 |
| created_at | timestamptz | NOT NULL, DEFAULT now() | |

### 2.6 correction

| 컬럼 | 타입 | 제약 | 설명 / 근거 ID |
|---|---|---|---|
| id | bigint | PK | |
| report_id | bigint | NOT NULL, FK → learning_report.id | |
| utterance_id | bigint | NOT NULL, FK → utterance.id | 근거 발화 정확히 1개. BR-15 |
| original_text | text | NOT NULL | 원래 표현. 길이 제한은 문서에 없음 |
| corrected_text | text | NOT NULL | 교정된 표현. 길이 제한은 문서에 없음 |

### 2.7 stamp

| 컬럼 | 타입 | 제약 | 설명 / 근거 ID |
|---|---|---|---|
| id | bigint | PK | |
| member_id | bigint | NOT NULL, FK → member.id | |
| study_date | date | NOT NULL | 종료 일시를 KST로 변환한 날짜. NFR-12, A-12. `'YYYY-MM-DD'` 문자열로 다룬다(원칙 2.3) |
| session_id | bigint | NOT NULL (추정), UNIQUE, FK → learning_session.id | 그날 처음 종료된 인정 세션. BR-10 |

### 2.8 auth_session

| 컬럼 | 타입 | 제약 | 설명 / 근거 ID |
|---|---|---|---|
| id | bigint | PK | |
| member_id | bigint | NOT NULL, FK → member.id | |
| token_hash | text | NOT NULL, UNIQUE | 무작위 토큰의 SHA-256 해시(원칙 5.3). 16진 문자열 표현은 추정 |
| expires_at | timestamptz | NOT NULL | 로그인 시각 + 14일. AC-02-4 |
| created_at | timestamptz | NOT NULL, DEFAULT now() | |

## 3. 핵심 제약

### 3.1 DB가 보장하는 규칙

제약 이름은 원칙 3.5 예시를 따르며, 아래 이름은 `001_init.sql`의 실제 이름이다. CHECK 이름은 `<테이블>_<컬럼>_check`(로그인 아이디 형식만 `member_login_id_format_check`)이다.

| 규칙 | DB 제약 | 근거 |
|---|---|---|
| 회원당 `IN_PROGRESS` 세션 1개 | 부분 유니크 인덱스 `CREATE UNIQUE INDEX learning_session_one_in_progress_per_member ON learning_session (member_id) WHERE status = 'IN_PROGRESS'` | BR-14, NFR-04, AC-08-3 |
| 회원·날짜당 도장 1개 | `UNIQUE (member_id, study_date)` (`stamp_member_study_date_key`) | BR-09, NFR-04, AC-12-2 |
| 도장 근거 세션은 도장 1개에만 | `stamp.session_id` UNIQUE (`stamp_session_id_key`) | PRD 10장 |
| 세션당 리포트 최대 1개 | `learning_report.session_id` UNIQUE (`learning_report_session_id_key`) | BR-08 |
| 로그인 아이디 중복 금지 | `member.login_id` UNIQUE (`member_login_id_key`) | AC-01-4 |
| 토큰 해시 중복 금지 | `auth_session.token_hash` UNIQUE (`auth_session_token_hash_key`) | PRD 10장 |
| enum 값 | `CHECK`: role, status, target_language, difficulty_level(7단계), theme.type, session status, speaker | BR-06, BR-18, 원칙 3.5 |
| 길이 | `CHECK`: nickname 1~12, theme.name 1~20, utterance.text 1~500 | BR-16, BR-17, DA-03 |
| 로그인 아이디 형식 | `CHECK (login_id ~ '^[a-z0-9]{4,20}$')` | AC-01-6, DA-03 |
| 필수 참조 | `NOT NULL` + FK: `learning_session.theme_id`, `utterance.session_id`, `correction.utterance_id` 등 | BR-05, BR-15 |

- 길이 CHECK의 공백 처리: `nickname`·`theme.name`은 `값 = btrim(값)`(앞뒤 공백 없이 저장)이면서 `char_length` 1~12 / 1~20, `utterance.text`는 `char_length(btrim(text)) >= 1 AND char_length(text) <= 500`이다. 정규화(trim) 자체는 앱이 한다(BR-16, BR-17).
- `learning_report.session_id`의 UNIQUE는 "최대 1개"만 보장한다. "`COMPLETED`이면 반드시 1개"는 종료 트랜잭션이 보장한다(3.2).
- 동시 요청 시 409 매핑은 유니크 위반(`23505`)의 제약 이름으로 한다(원칙 4.4).

### 3.2 서버(애플리케이션) 검사로만 보장하는 규칙

DB 제약으로 표현하지 않으므로 서비스 코드와 테스트가 책임진다.

| 규칙 | 검사 방법 | 근거 |
|---|---|---|
| `COMPLETED` 세션에는 발화 추가 불가, `IN_PROGRESS`일 때만 INSERT | 발화 INSERT 시 세션 상태·소유권 조건 확인 | BR-13, AC-09-3 |
| 교정은 `LEARNER` 발화에만, 근거 발화는 같은 세션의 발화 | 교정 INSERT 전 `speaker`·세션 소속 확인. Claude 응답의 `PARTNER`·타 세션 발화 ID 항목은 버린다 | BR-15, RK-07 |
| `COMPLETED`이면 리포트 정확히 1개 | 종료 트랜잭션에서 세션 갱신과 리포트 INSERT를 함께 수행 | BR-08, AC-10-2 |
| 도장 부여 조건과 근거 세션 | 종료 트랜잭션에서 인정 세션(`COMPLETED` + `LEARNER` 발화 5개 이상) 판정, 그날 처음 종료된 세션을 근거로 `INSERT ... ON CONFLICT DO NOTHING` | BR-10, A-11, AC-12-1, AC-12-3 |
| `stamp.study_date` = 근거 세션 `ended_at`의 KST 날짜 | `toStudyDate`로 계산해 INSERT | BR-10, NFR-12 |
| `ADMIN`은 세션 시작 불가, `APPROVED`만 로그인 | 라우트·서비스에서 역할·상태 확인 | BR-02, BR-14 |
| 연속 학습일 | 저장하지 않고 `stamp.study_date`에서 `calcStreak`으로 계산 | BR-11, A-05 |

## 4. 추정·결정 사항

| 항목 | 내용 |
|---|---|
| 컬럼 타입 | PRD 10장은 `study_date`만 DATE로 명시한다. 나머지 타입은 원칙 3.5 규칙(bigint, text, timestamptz)을 적용한 추정이다 |
| NOT NULL | PRD가 명시한 것은 `learning_session.theme_id`뿐이다. 나머지 NOT NULL은 도메인 규칙에서 추정했다. 특히 `member.consent_agreed_at`, `stamp.session_id` |
| 길이 CHECK의 공백 처리 | 위 3.1 참조 |
| `ended_at` | `COMPLETED`이면 NOT NULL이라는 CHECK는 문서에 없어 넣지 않았다. 필요하면 후속 결정 |
| FK 삭제 동작 | 문서에 없다. 탈퇴·삭제는 범위 밖(Q-03, Q-20)이라 기본값(NO ACTION)으로 둔다 |
| 인덱스 | 유니크 외 조회용 인덱스는 이번 문서 범위에서 제외했다 |
| `CUSTOM` 테마 소유자 | `theme`에 `member_id`가 없다(PRD 10장). 재사용 여부는 Q-09. `GET /api/themes`는 `PRESET`만 반환한다(원칙 5.4) |
