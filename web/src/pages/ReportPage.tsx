import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import type { EndSessionResponse, SessionReportResponse } from '../api';
import { ApiError, getReport } from '../api';
import { DIFFICULTY_LABELS, LANGUAGE_LABELS } from '../domain';
import './ReportPage.css';

// 새로고침 등으로 종료 응답(router state)이 없으면 도장 결과는 알 수 없어 배너를 생략한다.
export function ReportPage() {
  const { sessionId } = useParams();
  const passed = useLocation().state as EndSessionResponse | null;
  const [fetched, setFetched] = useState<SessionReportResponse | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (passed || !sessionId) return;
    getReport(sessionId)
      .then(setFetched)
      .catch((e: unknown) =>
        setError(e instanceof ApiError ? e.message : '불러오지 못했어요.'),
      );
  }, [passed, sessionId]);

  const data = passed ?? fetched;
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <p role="status">불러오는 중…</p>;

  const { learningSession: s, report } = data;
  const date = new Date(s.endedAt ?? s.startedAt).toLocaleDateString('ko-KR');

  return (
    <div className="report">
      <h1>학습 리포트</h1>
      <p className="report-meta">
        {LANGUAGE_LABELS[s.targetLanguage]} ·{' '}
        {DIFFICULTY_LABELS[s.difficultyLevel]} · {s.theme.name} · {date}
      </p>

      {passed && (
        <p className="report-banner" role="status">
          {passed.isStampAwarded
            ? `🎉 오늘 도장을 받았어요! 연속 학습 ${passed.streak}일`
            : passed.hasStampToday
              ? `오늘 도장은 이미 받았어요 · 연속 ${passed.streak}일`
              : '다음에는 5개 이상 말해서 도장을 받아요'}
        </p>
      )}

      <h2>교정 ({report.corrections.length}건)</h2>
      {report.corrections.length === 0 ? (
        <p>교정할 표현이 없어요. 잘했어요!</p>
      ) : (
        <ul className="report-list">
          {report.corrections.map((c) => (
            <li key={c.id}>
              <p>
                <span role="img" aria-label="원래 문장">
                  ✗
                </span>{' '}
                {c.originalText}
              </p>
              <p>
                <span role="img" aria-label="교정 문장">
                  ✓
                </span>{' '}
                {c.correctedText}
              </p>
            </li>
          ))}
        </ul>
      )}

      <div className="report-actions">
        <Link to="/setup" className="report-btn primary">
          다시 학습하기
        </Link>
        <Link to="/" className="report-btn">
          홈으로
        </Link>
      </div>
    </div>
  );
}
