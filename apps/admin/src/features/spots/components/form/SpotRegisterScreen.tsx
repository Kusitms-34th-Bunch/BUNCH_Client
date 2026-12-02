import { useNavigate } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import { SpotFormScreen } from './SpotFormScreen';

type SpotRegisterScreenProps = {
  /** 주소의 이어 쓸 임시 저장 ID(없으면 빈 폼) */
  draft: string | null;
};

/**
 * 번치 스팟 등록 화면의 주소 연결: 새 폼에서 처음 임시 저장하면 주소를 `?draft=ID`로 바꿔 새로고침해도 이어서 쓰고,
 * 다시 저장해도 임시 저장이 하나 더 생기지 않게 함(2026-12-02 사용자 결정)
 * 이 화면이 만든 ID로 주소만 바뀐 경우에는 폼을 다시 그리지 않고 입력 중인 값을 그대로 둠. 다른 주소로 옮기면 새로 시작
 */
export function SpotRegisterScreen({ draft }: SpotRegisterScreenProps) {
  const navigate = useNavigate();
  // created: 이 화면이 만든 임시 저장 ID, settled: 주소가 그 ID로 바뀐 것을 본 뒤인지
  const [entry, setEntry] = useState({
    draft,
    created: null as string | null,
    settled: false,
    // 새로 시작할 때마다 늘려 폼을 다시 그림(주소가 같은 빈 폼이어도)
    reset: 0,
  });
  const ownAddress = draft !== null && draft === entry.created;
  // 렌더 중 자기 state 갱신(조건마다 한 번만)
  if (ownAddress && !entry.settled) {
    setEntry((prev) => ({ ...prev, settled: true }));
  } else if (
    !ownAddress &&
    // 다른 주소로 옮겼거나, 만든 ID 주소로 바뀐 뒤 빈 폼 주소로 오면 새로 시작(바뀌기 직전의 빈 주소는 제외)
    (draft !== entry.draft || (entry.settled && draft === null))
  ) {
    setEntry((prev) => ({ draft, created: null, settled: false, reset: prev.reset + 1 }));
  }
  // 저장 응답이 화면을 떠난 뒤 오면 주소를 끌어오지 않음
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  return (
    <SpotFormScreen
      key={`${entry.draft ?? 'new'}-${entry.reset}`}
      kind="register"
      draftId={entry.draft}
      onDraftCreated={(id) => {
        if (!mountedRef.current) return;
        setEntry((prev) => ({ ...prev, created: id }));
        void navigate({ to: '/spots/new', search: { draft: id }, replace: true });
      }}
    />
  );
}
