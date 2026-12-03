import { useState } from 'react';

/**
 * 탭(목록의 큰 구분)을 바꾼 직후에는 이전 탭 목록을 대신 보여 주지 않고 Skeleton을 보이게 함
 * 목록 조회는 페이지·정렬·검색을 바꾸는 동안 표 높이를 지키려고 이전 값(placeholder)을 두는데,
 * 탭이 바뀌면 이미 바뀐 탭 버튼 아래에 다른 탭 행이 남아 어긋나 보임
 * 새 탭에서 실제 값을 받아야 평소대로(실패한 뒤 조건을 바꿔도 이전 탭 값이 다시 들어오지 않게 실패로는 끄지 않음)
 */
export function useSkeletonOnSwitch(
  tab: string,
  { isPlaceholderData, hasData }: { isPlaceholderData: boolean; hasData: boolean },
) {
  const [shownTab, setShownTab] = useState(tab);
  const [switching, setSwitching] = useState(false);
  // 렌더 중 값 맞추기(탭이 바뀌면 켜고, 대신 보여 주는 값이 아닌 실제 값을 받으면 끔)
  if (shownTab !== tab) {
    setShownTab(tab);
    setSwitching(true);
  }
  if (switching && hasData) setSwitching(false);
  return switching && isPlaceholderData;
}
