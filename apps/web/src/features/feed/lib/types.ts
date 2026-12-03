import type { CharacterType } from '@/shared/lib/profile/bunchProfile';

export type FeedBunch = { id: string; name: string; imageSrc?: string | undefined };

/** 번들에 등록된 장소 */
export type FeedPlace = {
  id: string;
  name: string;
  address?: string | undefined;
  /** 현재 번치의 콕한 장소에 담겨 있음(다른 멤버·다른 번들에서 콕한 것 포함) */
  picked: boolean;
};

/** 번들 참여 멤버(업로드 시점 멤버) */
export type FeedBundleMember = {
  /** 멤버 프로필로 갈 때 쓰는 ID. 나간·탈퇴한 멤버는 없음 */
  id?: string | undefined;
  name: string;
  imageSrc?: string | undefined;
  /** 역할 배지(일반 멤버는 없음) */
  role?: 'owner' | 'coOwner' | undefined;
  /** 나간·탈퇴한 멤버: 기본 이미지 + 「작성자」 */
  left?: boolean | undefined;
};

export type FeedBundle = {
  id: string;
  /** 번들을 올린 번치 */
  bunch: FeedBunch;
  /** 발행 시각(ISO) */
  publishedAt: string;
  title: string;
  /** 위치 글자(「{첫 위치} 외 N곳」은 서버가 만든 값) */
  location?: string | undefined;
  /** 등록된 장소(콕하기 시트) */
  places: FeedPlace[];
  /** 날짜 글자(예: 「2026년 7월 9일」) */
  date?: string | undefined;
  photos: {
    /** 서버 사진 id(카드 표지와 상세 첫 사진이 같은 사진인지 대조, 번치 홈 격자 미리 보기는 없음) */
    id?: string | undefined;
    src: string;
    alt?: string | undefined;
    /** 사진을 받는 동안 칸 배경에 먼저 보일 이미지(피드 카드로 이미 받은 같은 사진, `withCoverPlaceholder`) */
    placeholderSrc?: string | undefined;
    /** 이 사진을 pick한 멤버 */
    pickers?: { name: string; imageSrc?: string | undefined }[] | undefined;
  }[];
  members: FeedBundleMember[];
  /** 현재 번치가 좋아요했는지 */
  liked: boolean;
  likeCount: number;
  commentCount: number;
};

/** 광고(BUNCH SPOT) 카드 */
export type FeedAd = {
  id: string;
  /** 장소 이름 */
  title: string;
  imageSrc: string;
  logoSrc?: string | undefined;
  /** 홍보 문구 */
  tagline: string;
  description?: string | undefined;
  location?: string | undefined;
  tags?: readonly string[] | undefined;
  /** 현재 번치의 콕한 장소에 담겨 있음 */
  picked: boolean;
  /** 콕 취소에 쓰는 콕 ID(콕하지 않았거나 응답 전이면 없음) */
  pinId?: number | undefined;
  /** 사진을 누르면 여는 외부 링크(https만, 없으면 사진은 누를 수 없음) */
  linkUrl?: string | undefined;
};

/** 팔로우한 번치 구간과 공개 구간(앞 구간에 나온 번들은 서버가 뺌), 공개 구간 끝의 광고 */
export type FeedData = { following: FeedBundle[]; public: FeedBundle[]; ads: FeedAd[] };

/** 피드를 보는 사람의 지금 번치. 소속 번치가 없으면 null, 아직 모르면(첫 hydration) undefined */
export type FeedViewer = {
  bunchId: string;
  name: string;
  imageSrc?: string | undefined;
  /** 번치 성격(댓글 번치 배지 색) */
  characterType?: CharacterType | undefined;
  /** 내 닉네임과 프로필 이미지(댓글 작성자) */
  memberName?: string | undefined;
  memberImageSrc?: string | undefined;
} | null;

/** 번들 상세의 참여 멤버와 코멘트 */
export type FeedMemberComment = {
  id: string;
  name: string;
  imageSrc?: string | undefined;
  comment: string;
  /** 나간·탈퇴한 멤버: 기본 이미지 + 「작성자」, 내용 대신 「삭제된 코멘트입니다」 */
  left?: boolean | undefined;
};

export type FeedComment = {
  id: string;
  author: string;
  /** 작성자 회원 ID(프로필 화면). 탈퇴 등으로 없으면 프로필을 열지 않음 */
  memberId?: string | undefined;
  avatarSrc?: string | undefined;
  bunchName?: string | undefined;
  bunchColor?: 'brand' | 'gray' | 'pink' | 'green' | 'orange' | undefined;
  /** 「YYYY.MM.DD」 */
  date?: string | undefined;
  content?: string | undefined;
  reply?: boolean | undefined;
  /** 답글이면 원댓글 ID */
  parentId?: string | undefined;
  deleted?: boolean | undefined;
  replyCount?: number | undefined;
  /** 보낸 뒤 응답 전까지 화면에만 먼저 보이는 내 댓글(약한 낙관 반영, 서버 캐시에는 넣지 않음) */
  pending?: boolean | undefined;
  /** 서버 권한: 내 댓글 삭제, 원댓글에 답글, 남의 댓글 신고(명세 014, 소속 번치가 없으면 모두 false) */
  canDelete: boolean;
  canReply: boolean;
  canReport: boolean;
};

export type FeedBundleDetail = FeedBundle & {
  /** 멤버 공개 번들(제목 옆 뱃지) */
  memberOnly: boolean;
  /** 수정·공개 범위를 바꿀 수 있음(서버 `permissions.canEdit`, 헤더 관리 메뉴 기능명세서 6.2.11) */
  canEdit: boolean;
  /** 삭제할 수 있음(서버 `permissions.canDelete`) */
  canDelete: boolean;
  /** 신고할 수 있음(서버 `permissions.canReport`) */
  canReport: boolean;
  memberComments: FeedMemberComment[];
};

export type FeedFollowStatus = 'none' | 'following' | 'requested';

/** 멤버가 참여 중인 번치(팔로우 상태는 현재 번치 기준) */
export type FeedMemberBunch = {
  id: string;
  name: string;
  imageSrc?: string | undefined;
  isPrivate: boolean;
  followStatus: FeedFollowStatus;
  /** 언팔로우·요청 취소에 쓰는 관계 ID(팔로우하지 않았으면 없음) */
  followId?: string | undefined;
  /** 서버가 팔로우 버튼을 보이라고 함(지금 번치 자신의 줄·소속 번치 없음이면 false) */
  showFollowButton?: boolean | undefined;
};

export type FeedMemberProfile = {
  id: string;
  name: string;
  imageSrc?: string | undefined;
  bunches: FeedMemberBunch[];
};
