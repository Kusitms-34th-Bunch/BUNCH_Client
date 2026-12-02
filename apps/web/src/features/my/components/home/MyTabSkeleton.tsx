import { MyScreen } from './MyScreen';

const noop = () => {};

/**
 * MY 탭을 처음 열 때 로그인 확인을 기다리는 동안의 자리(MyScreen이 프로필을 받는 중일 때와 같은 모양)
 * 프로필 줄만 스켈레톤이고 메뉴는 고정 모양. 누를 수 없게 바깥(AuthGate)이 막음
 */
export function MyTabSkeleton() {
  return <MyScreen profile={{ nickname: '' }} profileLoading onLogout={noop} />;
}
