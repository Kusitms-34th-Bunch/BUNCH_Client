import { PageHeader } from '@app/design-system';

// 화면은 후속 이슈에서 구현. 지금은 페이지 제목만(문구는 기능명세 9.3.1, 여백은 레이아웃이 줘서 0)
export function ReportsPage() {
  return (
    <PageHeader
      title="신고 조회・처리"
      description="신고된 번들, 댓글, 답글, 번치를 확인하고 숨김・삭제・기각 처리할 수 있어요."
      className="p-0"
    />
  );
}
