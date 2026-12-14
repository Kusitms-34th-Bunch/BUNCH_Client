import { APP_PATHS } from '@/shared/constants/paths';
import { ALL_MEMBERS } from '@/shared/lib/photos/types';

export const PHOTO_BOX_PATHS = {
  /** 사진함 탭(상세에서 돌아갈 곳) */
  list: APP_PATHS.photos,
  /** 사진 상세. 멤버 필터를 고른 채 열면 `?member=`로 그 멤버 사진만 넘김(「전체」는 붙이지 않음) */
  detail: (photoId: string, memberId: string = ALL_MEMBERS) =>
    memberId === ALL_MEMBERS
      ? `/photos/${photoId}`
      : `/photos/${photoId}?member=${encodeURIComponent(memberId)}`,
  // 번치 없음 화면에서 이어지는 온보딩 route(URL 계약만 두고 onboarding feature는 import하지 않음)
  createBunch: APP_PATHS.createBunch,
  joinBunch: APP_PATHS.joinBunch,
  /** 동적 route의 전환 경계 id(규칙과 화면 DOM의 data-ssgoi-transition에 함께 사용). 실제 URL이 아님 */
  transitionIds: {
    detail: '/photos/detail',
  },
} as const;

/** 사진함 썸네일과 사진 상세의 같은 사진을 잇는 화면 전환 공유 요소 키(SSGOI hero) */
export const photoHeroKey = (photoId: string) => `photo-${photoId}`;
