import { useEffect, useState } from 'react';
import {
  type AdminMember,
  ApiError,
  approveMember,
  listPendingMembers,
  rejectMember,
} from '../api';
import '../components/form.css';
import './AdminMembersPage.css';

const msg = (e: unknown) =>
  e instanceof ApiError ? e.message : '잠시 후 다시 시도해 주세요.';

export function AdminMembersPage() {
  const [members, setMembers] = useState<AdminMember[] | null>(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    listPendingMembers()
      .then((r) => setMembers(r.members))
      .catch((e) => setError(msg(e)));
  }, []);

  async function act(m: AdminMember, fn: typeof approveMember) {
    if (busyId) return;
    setBusyId(m.id);
    setError('');
    try {
      await fn(m.id);
      setMembers((cur) => cur?.filter((x) => x.id !== m.id) ?? null);
    } catch (e) {
      setError(msg(e));
      // 이미 처리된 회원(409)이면 목록이 낡은 것이므로 다시 불러온다.
      if (e instanceof ApiError && e.status === 409)
        listPendingMembers()
          .then((r) => setMembers(r.members))
          .catch(() => undefined);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <h1>승인 대기 목록</h1>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {members === null ? (
        !error && <p role="status">불러오는 중…</p>
      ) : members.length === 0 ? (
        <p>승인 대기 중인 회원이 없어요.</p>
      ) : (
        <ul className="pending-list">
          {members.map((m) => (
            <li key={m.id}>
              <div>
                <strong>{m.nickname}</strong>
                <div className="hint">아이디 {m.loginId}</div>
                <div className="hint">
                  가입 신청일{' '}
                  {new Date(m.signedUpAt).toLocaleDateString('ko-KR')}
                </div>
              </div>
              <div className="pending-actions">
                <button
                  type="button"
                  className="primary"
                  disabled={busyId !== null}
                  aria-label={`${m.nickname} 승인`}
                  onClick={() => void act(m, approveMember)}
                >
                  승인
                </button>
                <button
                  type="button"
                  disabled={busyId !== null}
                  aria-label={`${m.nickname} 거절`}
                  onClick={() => void act(m, rejectMember)}
                >
                  거절
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
