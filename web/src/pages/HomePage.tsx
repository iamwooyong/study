import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { ApiError, getStamps, type StampSummary } from '../api';
import { useAuth } from '../auth';
import '../components/form.css';

export function HomePage() {
  const { member } = useAuth();
  const [stamps, setStamps] = useState<StampSummary | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    getStamps()
      .then(setStamps)
      .catch((e) =>
        setError(
          e instanceof ApiError ? e.message : '잠시 후 다시 시도해 주세요.',
        ),
      );
  }, []);

  return (
    <>
      <h1>{member?.nickname}님, 안녕하세요</h1>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {stamps && (
        <section aria-label="학습 현황">
          <p>
            {stamps.hasStampToday
              ? '오늘 도장을 받았어요.'
              : '오늘은 아직 도장이 없어요.'}
          </p>
          <p>연속 학습일 {stamps.streak}일</p>
        </section>
      )}
      <div className="home-actions">
        <Link className="bigbtn primary" to="/setup">
          학습 시작
        </Link>
        <Link className="bigbtn" to="/nickname">
          닉네임 수정
        </Link>
      </div>
    </>
  );
}
