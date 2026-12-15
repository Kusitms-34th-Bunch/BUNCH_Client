import { COMMON_MESSAGES } from '@/shared/constants/messages';

export const FEED_MESSAGES = {
  title: '피드',
  // 피드 위 번들 업로드 상태 줄(Figma 피드_업로드중 `13082:47785`·피드_업로드완료 `13082:48582`, #791) 「{번치 이름}에 번들 업로드 중..」의 이름 뒤 부분
  // 번치 이름을 받지 못했으면 이름 없이 안내
  bundleUploadingSuffix: (bunchName: string) =>
    bunchName ? '에 번들 업로드 중..' : '번들 업로드 중..',
  // 완료 문구는 바뀐 기능명세서(2026-12-15) 기준. Figma 「업로드 되었어요!」·「친구들과 공유해보세요.」보다 명세 우선
  bundleUploaded: (bunchName: string) =>
    bunchName ? `${bunchName}에 번들이 업로드되었어요!` : '번들이 업로드되었어요!',
  bundleUploadedHint: '함께한 순간이 모였어요.',
  /** 로고 버튼(맨 위로) */
  scrollTop: 'BUNCH, 맨 위로',
  notifications: '알림',
  // 읽지 않은 알림이 있을 때 헤더 알림 링크 이름(명세에 문구가 없어 제안, 번치 홈 헤더와 같음)
  notificationsUnread: COMMON_MESSAGES.notificationsUnread,
  currentBunch: (name: string) => `${name} 번치 홈`,
  followingDone: '팔로우한 번치의 소식을 모두 확인했어요',
  allDone: '모든 피드를 확인했어요',
  feedLoading: '피드를 불러오는 중이에요',
  moreLoading: '피드를 더 불러오는 중이에요',
  moreFailed: '피드를 더 불러오지 못했어요',
  /** 이어 받기 자리(광고가 사라지고 다음 카드가 없을 때 초점을 받음) */
  moreArea: '다음 피드',
  retry: '다시 시도',
  /** 소속 번치가 없을 때 번치 명의 행동(기능명세서 6.1.7) */
  joinRequired: '번치에 참여하면 할 수 있어요.',
  likeFailed: '좋아요를 반영하지 못했어요. 다시 시도해 주세요',
  bundleUnavailable: '삭제되었거나 볼 수 없는 내용이에요',
  bundleLoading: '번들을 불러오는 중이에요',
  memberLoading: '멤버 프로필을 불러오는 중이에요',
  /** 번치 정보를 받지 못했을 때 번치 버튼 이름 */
  unknownBunch: '번치',
  commentsTitle: '댓글',
  noComments: '아직 작성된 댓글이 없어요',
  memberCommentsLabel: '멤버별 코멘트',
  memberChipsLabel: '참여 멤버',
  memberCommentOf: (name: string) => `${name}의 코멘트: `,
  leftMember: '작성자',
  deletedMemberComment: '삭제된 코멘트입니다',
  commentPlaceholder: '댓글 달기',
  commentPlaceholderAs: (bunchRo: string) => `${bunchRo} 댓글 달기`,
  replyPlaceholder: '답글 달기',
  replyPlaceholderAs: (bunchRo: string) => `${bunchRo} 답글 달기`,
  /** 닉네임을 모를 때 내 댓글 작성자 */
  commentAdded: '댓글을 등록했어요',
  commentPosting: '등록 중…',
  me: '나',
  commentPostingAnnounce: '댓글을 등록하는 중이에요',
  replyPostingAnnounce: '답글을 등록하는 중이에요',
  previousCommentPosting: '앞의 댓글을 등록하는 중이에요. 잠시 뒤에 보내 주세요.',
  commentLabel: (author: string) => `${author}님의 댓글`,
  replyLabel: (author: string) => `${author}님의 답글`,
  deletedCommentLabel: '삭제된 댓글',
  replyAdded: '답글을 등록했어요',
  commentsLoading: '댓글을 불러오는 중이에요',
  moreCommentsLoading: '댓글을 더 불러오는 중이에요',
  // 기능명세서 6.2.8: 쓰는 사이 번들이 지워졌거나 멤버 공개로 바뀜, 답글 대상이 지워짐
  bundleGone: '더 이상 볼 수 없는 번들이에요.',
  replyTargetDeleted: '삭제된 댓글입니다',
  /** 번들 상세 하단 댓글 입력 영역(답글 닫기 뒤 초점이 가는 자리) */
  composerGroup: '댓글 작성',
  // 기능명세 1.4.3 로직 4·6.2.8: 댓글·답글에 금칙어(토스트라 마침표 있음)
  prohibitedWord: '사용할 수 없는 단어가 포함되어 있어요.',
  moreCommentsFailed: '댓글을 더 불러오지 못했어요',
  commentMenuTitle: '댓글 더보기',
  deleteComment: '삭제',
  report: '신고',
  bundleMore: '번들 더보기',
  /** 같은 작성자 이름이 겹쳐도 내 댓글 메뉴를 구분 */
  myCommentMore: (preview: string) => `내 댓글 더보기: ${preview}`,
  /** 같은 작성자의 댓글이 여럿이어도 구분되게 내용 앞부분을 붙임 */
  commentMore: (author: string, preview: string) => `${author} 댓글 더보기: ${preview}`,
  reportCommentTitle: '이 댓글을 신고할까요?',
  reportBundleTitle: '이 게시글을 신고할까요?',
  reportAs: (bunchName: string) => `${bunchName} 계정으로 신고해요`,
  reported: COMMON_MESSAGES.reported,
  reportLimited: '이미 신고가 접수되어 검토 중이에요.',
  edit: '수정하기',
  visibilitySetting: '공개 범위 설정',
  deleteBundle: '삭제하기',
  deleteBundleTitle: '게시글을 삭제할까요?',
  deleteBundleDescription: '데이터가 삭제되며 복구 불가능해요.',
  deleteBundleConfirm: '삭제',
  bundleDeleted: '번들을 삭제했어요',
  bundleDeleting: '번들을 삭제하는 중이에요',
  visibilitySaved: '공개 범위를 수정했어요.',
  visibilityTitle: '번들의 공개 범위를 설정해 주세요',
  visibilityAll: '전체 공개',
  visibilityAllDescription: '번치의 모든 사용자가 볼 수 있어요',
  visibilityPartial: '일부 공개',
  // Figma `5367:151697` 기준(1110판 명세는 「우리 번치의 팔로워도 볼 수 있어요」)
  visibilityPartialDescription: '우리 번치를 팔로우한 번치도 볼 수 있어요',
  visibilityMembers: '멤버 공개',
  visibilityMembersDescription: COMMON_MESSAGES.visibilityMembersDescription,
  cancel: '취소',
  deleteCommentTitle: '댓글을 삭제할까요?',
  deleteCommentDescription: '데이터가 삭제되며 복구 불가능해요.',
  // 기능명세서 6.2.10 문구(Figma `6079:178315`의 「댓글이 삭제 되었어요.」 대신 명세를 따르기로 함)
  commentDeleted: '댓글을 삭제했어요',
  roleLabels: { owner: '메인 관리자', coOwner: '공동 관리자' },
  pickCancelTitle: '이 장소의 콕을 삭제할까요?',
  pickCancelDescription: (name: string, particle: string) =>
    `‘${name}’${particle} 번치의 콕한 장소에서 삭제돼요.`,
  pickCancelNo: '아니요',
  pickCancelConfirm: '삭제하기',
  adHide: '숨기기',
  adHideTitle: '이 장소를 숨길까요?',
  adHiding: '장소를 숨기는 중이에요',
  // 사진 영역 링크 이름(화면 읽기용, 명세에 문구 없음)
  adLinkLabel: (title: string, newTab: boolean) =>
    newTab ? `${title} 링크 열기, 새 탭에서 열림` : `${title} 링크 열기`,
  adHiddenCardLabel: (title: string) => `광고 ${title}, 장소를 숨김 처리 했어요`,
  adHideDescription:
    'BUNCH 팀이 번치가 모이기 좋은 곳을 직접 골라 소개해요.\n현재 업체로부터 비용을 받고 있지 않아요.',
  memberBunchesTitle: '참여중인 번치',
  privateBunch: '비공개 번치',
  followLabels: { none: '팔로우', following: '팔로잉', requested: '요청됨' },
  followActions: { none: '', following: ', 누르면 팔로우 취소', requested: ', 누르면 요청 취소' },
  followed: (bunchName: string) => `${bunchName} 번치를 팔로우했어요.`,
  unfollowed: (bunchName: string) => `${bunchName} 번치 팔로우를 취소했어요.`,
  // 비공개 번치 팔로우 요청 결과: 화면 토스트가 없어 스크린 리더에만 읽힘(기획 원문 없는 접근성 안내)
  followRequested: (bunchName: string) => `${bunchName} 번치에 팔로우를 요청했어요.`,
  requestCanceled: COMMON_MESSAGES.followRequestCanceled,
  /** 내 정보를 받지 못해 번치 명의 행동을 할 수 없을 때 */
  actionFailed: COMMON_MESSAGES.temporaryFailure,
  // 기능명세서 6.2.11: 화면을 연 뒤 역할이 바뀌어 수정·삭제를 할 수 없게 됨
  permissionChanged: COMMON_MESSAGES.permissionChanged,
} as const;
