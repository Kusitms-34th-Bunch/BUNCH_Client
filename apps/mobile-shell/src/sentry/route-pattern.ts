// 웹 화면 주소의 정적 경로 이름(apps/web/src/app의 폴더 이름과 약관 문서 키). 목록 밖의 칸은 모두 ID·코드로 지움
// 소문자 ID·초대 코드·닉네임이 새로 생겨도 새지 않게 허용 목록으로 둠(웹 화면을 추가하면 여기도 추가, 빠지면 `:id`로 보일 뿐)
const STATIC_SEGMENTS = new Set([
  'add',
  'blocked',
  'bunch',
  'bunches',
  'bundles',
  'complete',
  'confirm',
  'create',
  'delete',
  'demographics',
  'description',
  'drafts',
  'edit',
  'enter',
  'feed',
  'follows',
  'intro',
  'invitation',
  'invite',
  'join',
  'leave',
  'login',
  'members',
  'menu',
  'mood',
  'my',
  'new',
  'notifications',
  'onboarding',
  'photos',
  'pick',
  'places',
  'privacy',
  'profile',
  'recommendations',
  'requests',
  'roles',
  'service',
  'signup',
  'terms',
  'transfer',
  'viewer',
  'visibility',
  'withdrawal',
]);

/**
 * 오류 수집에 남길 웹 경로 패턴(ID·초대 코드·쿼리·해시를 지움). 앱 출처가 아니면 `external`, 읽을 수 없으면 `unknown`
 * 예: `/bunches/12/bundles/34?focus=comments` → `/bunches/:id/bundles/:id`, `/invite/abcd` → `/invite/:id`
 */
export const routePattern = (url: string, webUrl: string) => {
  try {
    const target = new URL(url);
    if (target.origin !== new URL(webUrl).origin) return 'external';
    const segments = target.pathname.split('/').filter(Boolean);
    // 초대 코드는 목록의 이름과 같아도 지움(대소문자를 바꾼 주소도 같은 화면으로 보는 쉘 링크 판별과 맞춤)
    const pattern = segments.map((segment, index) =>
      STATIC_SEGMENTS.has(segment) && segments[index - 1]?.toLowerCase() !== 'invite'
        ? segment
        : ':id',
    );
    return `/${pattern.join('/')}`;
  } catch {
    return 'unknown';
  }
};
