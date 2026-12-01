import { PageHeader } from '@app/design-system';

// 화면은 후속 이슈에서 구현. 지금은 페이지 제목만(문구는 기능명세 9.4.1, 여백은 레이아웃이 줘서 0)
export function SpotsPage() {
  return (
    <PageHeader
      title="번치 스팟 관리"
      description="피드 번들 사이에 보이는 BUNCH SPOT 카드의 등록과 노출을 관리해요."
      className="p-0"
    />
  );
}
