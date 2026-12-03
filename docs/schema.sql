-- 스터디 앱 데이터베이스 스키마 (PostgreSQL)
-- 기반: docs/7-erd.md (DOC-ERD-01 v0.1), docs/2-PRD.md 10장, docs/5-project-principle.md 3.5
-- 규칙: enum은 text + CHECK, 시각은 timestamptz(UTC), 날짜는 date(KST), 제약 이름 명시(23505 매핑용)
-- 서버 검사로만 보장하는 규칙(BR-13, BR-15, BR-08의 "반드시 1개", BR-10 도장 판정)은 7-erd.md 3.2 참조
-- 실행 기준 파일은 server/migrations/001_init.sql (DB-02). 스키마를 바꿀 때는 새 마이그레이션을 추가하고 이 문서를 함께 갱신한다.
-- 갱신일: 2026-12-04. server/migrations/001_init.sql과 대조해 테이블·컬럼·타입·제약·인덱스가 같음을 확인했다(이 파일만 BEGIN/COMMIT을 직접 쓴다).

BEGIN;

-- 회원 (BR-01, BR-12, BR-16, AC-01-6)
CREATE TABLE member (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  login_id          text NOT NULL,
  password_hash     text NOT NULL,                       -- crypto.scrypt, 솔트 포함 (NFR-06)
  nickname          text NOT NULL,
  role              text NOT NULL,
  status            text NOT NULL,
  consent_agreed_at timestamptz NOT NULL,                -- 관리자 시드는 시드 시각 (NF-01, PA-03)
  signed_up_at      timestamptz NOT NULL,
  CONSTRAINT member_login_id_key UNIQUE (login_id),
  CONSTRAINT member_login_id_format_check CHECK (login_id ~ '^[a-z0-9]{4,20}$'),
  CONSTRAINT member_nickname_check CHECK (nickname = btrim(nickname) AND char_length(nickname) BETWEEN 1 AND 12),
  CONSTRAINT member_role_check CHECK (role IN ('ADMIN', 'LEARNER')),
  CONSTRAINT member_status_check CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED'))
);

-- 테마 (BR-07, BR-17, A-08)
CREATE TABLE theme (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name       text NOT NULL,
  type       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT theme_name_check CHECK (name = btrim(name) AND char_length(name) BETWEEN 1 AND 20),
  CONSTRAINT theme_type_check CHECK (type IN ('PRESET', 'CUSTOM'))
);

-- 학습 세션 (BR-05, BR-06, BR-14, BR-18)
CREATE TABLE learning_session (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  member_id        bigint NOT NULL REFERENCES member (id),
  target_language  text NOT NULL,
  difficulty_level text NOT NULL,
  theme_id         bigint NOT NULL REFERENCES theme (id),
  status           text NOT NULL,
  started_at       timestamptz NOT NULL,
  ended_at         timestamptz,                          -- IN_PROGRESS 동안 NULL (AC-10-1)
  CONSTRAINT learning_session_target_language_check CHECK (target_language IN ('EN', 'JA')),
  CONSTRAINT learning_session_difficulty_level_check CHECK (difficulty_level IN (
    'KINDERGARTEN', 'ELEMENTARY_LOWER', 'ELEMENTARY_UPPER',
    'MIDDLE_SCHOOL', 'HIGH_SCHOOL', 'ADULT_BEGINNER', 'ADULT_ADVANCED')),
  CONSTRAINT learning_session_status_check CHECK (status IN ('IN_PROGRESS', 'COMPLETED'))
);

-- 회원당 IN_PROGRESS 세션 최대 1개 (BR-14, NFR-04, AC-08-3)
CREATE UNIQUE INDEX learning_session_one_in_progress_per_member
  ON learning_session (member_id) WHERE status = 'IN_PROGRESS';

-- 발화 (BR-13은 서버 검사, NF-02: 텍스트만 저장)
CREATE TABLE utterance (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id bigint NOT NULL REFERENCES learning_session (id),
  speaker    text NOT NULL,
  text       text NOT NULL,
  spoken_at  timestamptz NOT NULL,
  CONSTRAINT utterance_speaker_check CHECK (speaker IN ('LEARNER', 'PARTNER')),
  CONSTRAINT utterance_text_check CHECK (char_length(btrim(text)) >= 1 AND char_length(text) <= 500)
);

-- 학습 리포트: 세션당 최대 1개 (BR-08)
CREATE TABLE learning_report (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  session_id bigint NOT NULL REFERENCES learning_session (id),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT learning_report_session_id_key UNIQUE (session_id)
);

-- 교정: 근거 발화 정확히 1개, LEARNER 발화 여부는 서버 검사 (BR-15)
CREATE TABLE correction (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  report_id      bigint NOT NULL REFERENCES learning_report (id),
  utterance_id   bigint NOT NULL REFERENCES utterance (id),
  original_text  text NOT NULL,
  corrected_text text NOT NULL
);

-- 도장: 회원·날짜당 1개, 근거 세션은 도장 1개에만 (BR-09, BR-10)
CREATE TABLE stamp (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  member_id  bigint NOT NULL REFERENCES member (id),
  study_date date NOT NULL,                               -- 근거 세션 ended_at의 KST 날짜 (NFR-12)
  session_id bigint NOT NULL REFERENCES learning_session (id),
  CONSTRAINT stamp_member_study_date_key UNIQUE (member_id, study_date),
  CONSTRAINT stamp_session_id_key UNIQUE (session_id)
);

-- 로그인 세션 (NFR-05, 원칙 DA-01, AC-02-4)
CREATE TABLE auth_session (
  id         bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  member_id  bigint NOT NULL REFERENCES member (id),
  token_hash text NOT NULL,                               -- SHA-256 16진 문자열 (원칙 5.3)
  expires_at timestamptz NOT NULL,                        -- 로그인 시각 + 14일
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT auth_session_token_hash_key UNIQUE (token_hash)
);

COMMIT;
