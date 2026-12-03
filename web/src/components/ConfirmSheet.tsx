import { useEffect, useRef } from 'react';
import './ConfirmSheet.css';

type Props = {
  missing: number;
  onContinue: () => void;
  onEnd: () => void;
};

export function ConfirmSheet({ missing, onContinue, onEnd }: Props) {
  const continueRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    continueRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onContinue();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onContinue]);

  return (
    <div className="sheet-backdrop">
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
      >
        <h2 id="sheet-title">학습을 끝낼까요?</h2>
        <p>도장을 받으려면 {missing}개 더 말해야 해요.</p>
        <div className="sheet-actions">
          <button
            ref={continueRef}
            type="button"
            className="sheet-primary"
            onClick={onContinue}
          >
            계속 말하기
          </button>
          <button type="button" onClick={onEnd}>
            그래도 종료
          </button>
        </div>
      </div>
    </div>
  );
}
