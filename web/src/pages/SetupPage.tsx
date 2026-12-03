import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import type { Theme } from '../api';
import { ApiError, getCurrentSession, listThemes, startSession } from '../api';
import type { DifficultyLevel, TargetLanguage } from '../domain';
import {
  CUSTOM_THEME_NAME_MAX_LENGTH,
  DIFFICULTY_LABELS,
  DIFFICULTY_LEVELS,
  LANGUAGE_LABELS,
  TARGET_LANGUAGES,
} from '../domain';
import { unlockSpeech } from '../speech';
import './SetupPage.css';

type Load = 'loading' | 'ready' | 'inProgress' | 'error';

export function SetupPage() {
  const navigate = useNavigate();
  const [load, setLoad] = useState<Load>('loading');
  const [loadError, setLoadError] = useState('');
  const [themes, setThemes] = useState<Theme[]>([]);
  const [language, setLanguage] = useState<TargetLanguage | null>(null);
  const [level, setLevel] = useState<DifficultyLevel | null>(null);
  const [themeId, setThemeId] = useState<string | null>(null);
  const [custom, setCustom] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.all([getCurrentSession(), listThemes()])
      .then(([cur, t]) => {
        if (!alive) return;
        setThemes(t.themes.filter((x) => x.type === 'PRESET'));
        setLoad(cur.learningSession ? 'inProgress' : 'ready');
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setLoadError(e instanceof ApiError ? e.message : '불러오지 못했어요.');
        setLoad('error');
      });
    return () => {
      alive = false;
    };
  }, []);

  if (load === 'loading') return <p role="status">불러오는 중…</p>;
  if (load === 'error') return <p role="alert">{loadError}</p>;
  if (load === 'inProgress') {
    return (
      <section className="setup-card">
        <h1>진행 중인 학습이 있어요</h1>
        <p>새 학습을 시작하려면 먼저 진행 중인 학습을 끝내 주세요.</p>
        <Link className="setup-btn" to="/talk">
          진행 중인 학습으로 이동
        </Link>
      </section>
    );
  }

  const trimmed = custom.trim();
  const customUsed = custom.length > 0;
  const customInvalid =
    customUsed &&
    (trimmed.length < 1 || trimmed.length > CUSTOM_THEME_NAME_MAX_LENGTH);
  const themeOk = customUsed ? !customInvalid : themeId !== null;
  const canStart = language && level && themeOk && !submitting;

  const pickPreset = (id: string) => {
    setThemeId(id);
    setCustom('');
  };
  const typeCustom = (v: string) => {
    setCustom(v);
    if (v) setThemeId(null);
  };

  const start = async () => {
    if (!language || !level || !canStart) return;
    // 대화 화면에서 바로 전화를 걸므로, iOS 음성 재생은 이 탭 안에서 미리 열어 둔다
    unlockSpeech();
    setSubmitting(true);
    setSubmitError('');
    try {
      await startSession({
        targetLanguage: language,
        difficultyLevel: level,
        ...(customUsed && !themeId
          ? { customThemeName: trimmed }
          : { themeId: themeId as string }),
      });
      navigate('/talk', { state: { autoCall: true } });
    } catch (e) {
      if (e instanceof ApiError && e.code === 'SESSION_ALREADY_IN_PROGRESS') {
        setLoad('inProgress');
        return;
      }
      setSubmitError(
        e instanceof ApiError ? e.message : '잠시 후 다시 시도해 주세요.',
      );
      setSubmitting(false);
    }
  };

  return (
    <form
      className="setup"
      onSubmit={(e) => {
        e.preventDefault();
        void start();
      }}
    >
      <h1>학습 설정</h1>

      <fieldset>
        <legend>1. 언어</legend>
        <div className="setup-options">
          {TARGET_LANGUAGES.map((l) => (
            <button
              key={l}
              type="button"
              className="setup-opt"
              aria-pressed={language === l}
              onClick={() => setLanguage(l)}
            >
              {LANGUAGE_LABELS[l]} ({l})
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>2. 난이도</legend>
        <div className="setup-options">
          {DIFFICULTY_LEVELS.map((d) => (
            <button
              key={d}
              type="button"
              className="setup-opt"
              aria-pressed={level === d}
              onClick={() => setLevel(d)}
            >
              {DIFFICULTY_LABELS[d]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>3. 테마</legend>
        <div className="setup-chips">
          {themes.map((t) => (
            <button
              key={t.id}
              type="button"
              className="setup-opt"
              aria-pressed={themeId === t.id}
              onClick={() => pickPreset(t.id)}
            >
              {t.name}
            </button>
          ))}
        </div>
        <label className="setup-custom">
          또는 직접 입력
          <input
            value={custom}
            onChange={(e) => typeCustom(e.target.value)}
            aria-invalid={customInvalid}
            aria-describedby="custom-help"
          />
        </label>
        <div id="custom-help" className="setup-help">
          <span role="alert">
            {customInvalid ? '1~20자로 입력해 주세요' : ''}
          </span>
          <span>
            {custom.length}/{CUSTOM_THEME_NAME_MAX_LENGTH}
          </span>
        </div>
      </fieldset>

      {submitError && <p role="alert">{submitError}</p>}
      <div className="setup-actions">
        <button
          type="submit"
          className="setup-btn"
          disabled={!canStart}
          aria-busy={submitting}
        >
          {submitting ? '시작하는 중…' : '학습 시작'}
        </button>
      </div>
    </form>
  );
}
