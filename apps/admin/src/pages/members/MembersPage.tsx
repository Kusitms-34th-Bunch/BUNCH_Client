import { PageHeader } from '@app/design-system';

// 화면은 후속 이슈에서 구현. 지금은 페이지 제목만(문구는 기능명세 9.2.1, 여백은 레이아웃이 줘서 0)
export function MembersPage() {
  return (
    <PageHeader
      title="회원 조회・정지"
      description="닉네임으로 회원을 찾아 상태를 확인하고 조치해요."
      className="p-0"
    />
  );
}
