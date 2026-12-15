import { COMMON_MESSAGES } from '@/shared/constants/messages';

/** 번들 작성 화면의 사용자 안내 문구(기획 문서 docs/specs/bundle-create.md 4.3) */
export const BUNDLE_MESSAGES = {
  headerSaved: '저장 완료',
  headerSaving: '저장 중',
  headerSaveFailed: '저장 실패',
  upload: '업로드',
  offlineBanner: '인터넷 연결을 확인해 주세요.',
  offlineRetry: '재시도',
  membersTitle: '참여 멤버',
  titleLabel: '번들 제목',
  titlePlaceholder: '제목을 입력해주세요.',
  titleMax: '제목은 40자까지 쓸 수 있어요',
  // 제목·코멘트에 금칙어(기능명세 1.4.3 로직 4·4.3.3·4.3.8, 입력란 아래 빨간 글씨라 마침표 없음)
  prohibitedWord: '사용할 수 없는 단어가 포함되어 있어요',
  // 사진 제목 옆 「픽하기 >」: 대표 사진 투표 화면으로(Figma `5367:146358`)
  // 코멘트 카드 아래 안내 문구(Figma `5730:142491`, 별표 한 칸 뒤 문구)
  commentsNotice: '코멘트와 픽하기는 업로드 이후 수정이 불가해요',
  pickLink: '픽하기',
  // 대표 사진 투표 화면(Figma `5699:103571`~`103708`)
  pickTitle: '마음에 드는 사진을 픽해보세요',
  pickNotice: '번들이 업로드되면 누가 픽했는지 보여요.',
  pickPhotos: '번들 사진',
  pickCarousel: '사진 넘기기, 좌우 방향키로 이동',
  pickedByMe: ' (나)',
  pickButton: '이 사진 픽하기',
  pickedButton: '사진을 픽했어요',
  pickedCount: (count: number) => `${count}명이 픽했어요`,
  pickFailed: COMMON_MESSAGES.temporaryFailure,
  pickDeletedTitle: COMMON_MESSAGES.deletedPhoto,
  pickDeletedDescription: '삭제된 사진은 픽할 수 없어요.',
  photoCount: (count: number) => `사진 ${count}장`,
  // 갤러리에서 가져온 사진이 올라가는 동안 읽어 주는 문구(사진함 올리기와 같음)
  galleryUploading: '사진을 올리는 중이에요.',
  photosTitle: '사진',
  locationAdd: '위치 추가',
  locationMax: '위치는 최대 3개까지 추가할 수 있어요.',
  locationDuplicate: '이미 추가한 위치예요.',
  locationRemoved: '다른 멤버가 삭제한 위치예요.',
  locationSaveFailed: COMMON_MESSAGES.temporaryFailure,
  locationField: '위치',
  dateAdd: '날짜 추가',
  dateField: '날짜',
  commentsTitle: '코멘트',
  commentMax: '코멘트는 400자까지 쓸 수 있어요.',
  visibilityTitle: '공개 범위',
  visibilityMembers: '멤버 공개',
  visibilityPublic: '공개',
  visibilityHelp: '공개 범위 설명',
  // 공개 범위 툴팁 원문(Figma `2255:43328`)
  visibilityTooltip: '비공개 번치에서 번들을 공개로 업로드하면 팔로워만 볼 수 있어요.',
  leaveQuestion: '작성중인 번들에서 나갈까요?',
  leave: '나가기',
  // 작성 중 번들이 없어졌을 때의 안내 창(Figma `5618:81986`·`81997`)
  deletedDraftTitle: '번들이 삭제됐어요',
  deletedDraftDescription: '작성 중이던 번들이 삭제되어 더 이상 편집할 수 없어요.',
  publishedDraftTitle: '번들이 업로드됐어요',
  // 기능 spec 4.3.1: 「{닉네임}님이 번들을 업로드해…」. 발행자 닉네임을 받지 못했을 때만 이름 없이 안내
  publishedDraftDescription: (nickname: string | undefined) =>
    nickname
      ? `${nickname}님이 번들을 업로드해 더 이상 편집할 수 없어요.`
      : '다른 멤버가 번들을 업로드해 더 이상 편집할 수 없어요.',
  missingDraftConfirm: '확인',
  // 서버 저장·발행 실패는 기능명세 공통 오류 문구(4.3.9·4.3.12 예외)
  saveFailed: COMMON_MESSAGES.temporaryFailure,
  publishFailed: COMMON_MESSAGES.temporaryFailure,
  // 버전 충돌은 명세에 따로 없어 서버 오류와 같은 공통 문구(기능명세 4.3.9 예외)
  publishConflict: COMMON_MESSAGES.temporaryFailure,
  // 발행 때 서버가 다시 검사한 제목·코멘트에 금칙어가 있음(명세에 문구 없음, 댓글 금칙어 문구에 다시 업로드 안내를 붙임, 사용자 결정 2026-11-18)
  publishProhibited:
    '사용할 수 없는 단어가 포함되어 있어요. 내용을 확인한 뒤 다시 업로드해 주세요.',
  // 「멤버 공개」 업로드 완료 토스트(번치 홈으로 이동하며 띄움, 기능명세서 4.3.12 상세 6)
  published: '번들을 업로드했어요.',
  editOnlyParticipants: '참여 멤버만 편집할 수 있어요',
  // 편집 중 참여 멤버에서 빠졌을 때(기능 spec 4.3.2)
  removedFromDraft: '번들 참여 멤버에서 제외되어 보기만 할 수 있어요.',
  uploadForbidden: '번치 관리자와 해당 번들 생성자만 업로드할 수 있어요.',
  // 갤러리에서 가져온 사진이 정원(20장)에 막혀 일부만 담겼을 때(기능명세서 4.3.14 로직 4). 하나도 못 담은 경우는 명세에 문구가 없어 앞 문장만 씀
  photosAddedUpTo: (count: number) =>
    count === 0
      ? '사진은 최대 20장까지 담을 수 있어요.'
      : `사진은 최대 20장까지 담을 수 있어요. ${count}장만 추가했어요.`,
  // 사진 빼기·이동·추가를 서버에 보내지 못했을 때(기능명세 공통 오류 문구)
  photosChangeFailed: COMMON_MESSAGES.temporaryFailure,
  uploadUnsaved: '저장하지 못한 내용이 있어요. 내용을 다시 바꾸면 저장을 다시 시도해요.',
  uploadSaving: '저장이 끝난 뒤에 업로드할 수 있어요.',
  uploadIncomplete: '필수 항목을 모두 입력해야 업로드 할 수 있어요.',
  // 먼저 보낸 발행 요청의 응답을 기다리는 중 다시 업로드할 때(명세에 문구 없음, #791). 「멤버 공개」는 피드에 나오지 않아 위치를 말하지 않음
  uploadInProgress: '번들을 업로드하고 있어요. 잠시 뒤 다시 확인해 주세요.',
  // 스스로 나가기 확인 창 문구는 기능명세서 최종본 4.3.2 상세 4(Figma Dialog `2082:49691`보다 명세 우선)
  leaveConfirmTitle: '번들에서 나갈까요?',
  // 초안 생성자가 나갈 때는 번들이 삭제됨을 알림(Figma `5699:106127`)
  leaveCreatorTitle: '번들에서 나갈까요?',
  leaveCreatorDescription: '번들을 만든 멤버가 나가면 번들이 삭제되고, 되돌릴 수 없어요.',
  // 「삭제되며,」 뒤에서 줄이 바뀜
  leaveConfirmDescription: '작성한 코멘트는 삭제되며,\n다시 참여해도 복구할 수 없어요.',
  // 업로드 확인 창 문구는 기획 전달 원문(기능 spec 4.3.12의 질문 + 설명)
  uploadConfirmTitle: '번들을 업로드할까요?',
  uploadConfirmDescription: '업로드 이후에는 관리자만 수정할 수 있어요.',
  // 다른 멤버가 편집 중일 때의 업로드 확인 창(기획 전달 원문, 업로드는 막지 않음)
  // Figma 작성 화면 더보기 메뉴(`5699:105934`): 번들 나가기는 헤더 ⋯로 옮김
  menuLabel: '번들 메뉴',
  menuOpenLabel: '더보기',
  leaveMenuItem: '번들 나가기',
  uploadEditingContinue: '계속하기',
  // Figma 공개 범위 화면(`5699:105991`·`106016`·`106041`)
  visibilityScreenTitle: '번들의 공개 범위를 설정해 주세요',
  visibilityAll: '전체 공개',
  visibilityAllDescription: '번치의 모든 사용자가 볼 수 있어요',
  visibilityPartial: '일부 공개',
  visibilityPartialDescription: '우리 번치의 팔로워도 볼 수 있어요',
  visibilityMembersDescription: COMMON_MESSAGES.visibilityMembersDescription,
  visibilityNotice: '* 업로드 이후에는 관리자만 수정하거나 삭제할 수 있어요.',
  uploading: '업로드 중',
  // 공개 범위 화면으로 넘어가는 동안 낭독용 안내
  moving: '불러오는 중',
  visibilityRequired: '공개 범위를 선택해 주세요.',
  uploadEditingTitle: '편집 중인 멤버가 있어요',
  uploadEditingDescription: '지금 업로드하면 작성 중인 내용 일부가 반영되지 않을 수 있어요.',
  cancel: '취소',
  // 발행 번들 수정 화면(기능 명세 6.2.12)
  editTitle: '번들 수정',
  // 불러오지 못했을 때의 안내와 버튼(사진함 오류 화면과 같은 문구)
  loadFailed: COMMON_MESSAGES.temporaryFailure,
  retry: '다시 시도',
  editSave: '저장',
  editSaveTitle: '수정한 내용을 저장할까요?',
  editSaveDescription: '변경된 내용이 기존 번들에 반영돼요.',
  editSaveConfirm: '저장',
  editSaved: '번들을 수정했어요',
  editPhotoMissing: '사진을 불러올 수 없어요.',
  editSaveFailed: COMMON_MESSAGES.temporaryFailure,
  editSaving: '번들을 수정하는 중이에요',
  editLeaveTitle: '수정을 그만둘까요?',
  editLeaveDescription: '수정한 내용은 저장되지 않아요.',
  editLeaveConfirm: '나가기',
  editLeaveStay: '계속 수정',
  commentLocked: '업로드된 코멘트는 수정 불가해요.',
  // 기능명세서 6.2.11: 화면을 연 뒤 역할이 바뀌어 수정할 수 없게 됨(피드 상세의 같은 안내와 같은 문구)
  editPermissionChanged: COMMON_MESSAGES.permissionChanged,
  // 멤버 내보내기 확인 창은 Figma 「멤버 삭제 프로토타입」 `2091:62913` 원문
  removeMemberTitle: (name: string) => `${name}님을 번들에서 내보낼까요?`,
  removeMemberDescription: (name: string) =>
    // 「삭제되며,」 뒤에서 줄이 바뀜
    `${name}님이 남긴 코멘트가 삭제되며,\n복구할 수 없어요.`,
  removeMemberConfirm: '내보내기',
  memberRemoved: (name: string) => `${name}님이 번들 참여 멤버에서 제외되었어요.`,
  memberAdded: (name: string) => `${name}님이 번들 참여 멤버에 추가되었어요.`,
  // 참여 멤버 관리 화면(기능 spec 4.3.2)
  addMembersTitle: '멤버 추가하기',
  addMemberButton: '추가하기',
  addMemberLabel: (name: string) => `${name} 추가하기`,
  removeMemberLabel: (name: string) => `${name} 내보내기`,
  leaveMemberLabel: '번들에서 나가기',
  selfSuffix: '(나)',
  // 초안 생성자가 나가면 작성 중인 번들이 삭제되어 알림(확인 창 문구는 일반 멤버와 같음)
  draftDeleted: COMMON_MESSAGES.draftDeleted,
  // 나가기를 서버에 보내지 못했을 때(기능명세 공통 오류 문구)
  leaveFailed: COMMON_MESSAGES.temporaryFailure,
  // 기획 원문 없는 접근성 이름(화면에는 안 보임): 위치·날짜 줄 이름에 붙임
  editingLabel: (name: string) => `${name}님이 편집 중`,
  // 기획 원문 없는 접근성 이름(화면에는 안 보임): 멤버 카드의 초록 점(지금 이 초안에 들어와 있는 멤버)
  viewingLabel: (name: string) => `${name}님이 보는 중`,
  roleLabel: { owner: '번치장', coOwner: '공동 번치장', draftAuthor: '초안 작성자' },
  // 위치 순서 바꾸기(햄버거 핸들을 잡고 끌기, Figma `5367:146358`)
  locationReorderLabel: (name: string) => `${name} 순서 바꾸기`,
  locationDragInstructions:
    '순서를 바꾸려면 Space로 잡고 위아래 방향키로 옮긴 뒤 Space로 놓으세요. Esc로 취소해요.',
  locationDragStart: (name: string) => `${name} 위치를 잡았어요.`,
  locationDragOver: (position: number, total: number) => `${total}곳 중 ${position}번째 자리예요.`,
  locationDragEnd: (position: number, total: number) => `${total}곳 중 ${position}번째로 옮겼어요.`,
  locationDragCancel: '순서 바꾸기를 취소했어요.',
  locationSheetTitle: '위치 검색',
  locationSearchLabel: '장소나 주소 검색',
  locationSearchPlaceholder: '장소나 주소를 검색해 주세요',
  locationGuideTitle: '태그한 위치는 함께 보여요',
  // Figma 줄바꿈 위치(「해당 게시글을」 뒤)를 \n으로 유지
  locationGuideDescription:
    '게시글에 태그한 위치는 해당 게시글을\n보는 다른 사람들에게도 표시돼요.',
  locationNoResult: '검색 결과가 없어요',
  locationResultCount: (count: number) => `검색 결과 ${count}건`,
  searchFailed: COMMON_MESSAGES.temporaryFailure,
  // 사진 상세(크게 보기, 기능 spec 4.3.4~4.3.6, Figma `2082:49108`·`2091:61896`)
  photoPosition: (current: number, total: number) => `${total}장 중 ${current}번째 사진`,
  photoOpenLabel: (current: number) => `${current}번째 사진 상세 보기`,
  photoViewerTitle: '사진 크게 보기',
  photoViewLabel: (current: number) => `${current}번째 사진 크게 보기`,
  removePhotoLabel: (current: number) => `${current}번째 사진 빼기`,
  photoRemoved: (left: number) => `사진을 뺐어요. ${left}장이 남았어요.`,
  photoRemovedByOther: '다른 멤버가 삭제한 사진이에요.',
  movePhotoBefore: '사진을 앞으로 옮기기',
  movePhotoAfter: '사진을 뒤로 옮기기',
  // 목록에서 어느 사진인지 알도록 접근성 이름에 몇 번째인지 붙임(`removePhotoLabel`과 같은 방식)
  movePhotoBeforeLabel: (current: number) => `${current}번째 사진을 앞으로 옮기기`,
  movePhotoAfterLabel: (current: number) => `${current}번째 사진을 뒤로 옮기기`,
  photoMoved: (position: number, total: number) => `${total}장 중 ${position}번째로 옮겼어요.`,
  photoDragStart: '사진을 끌고 있어요.',
  photoDragCancel: '끌기를 취소했어요.',
  removePhotoBlockedTitle: '사진을 삭제할 수 없어요',
  removePhotoBlockedDescription: '번들에는 최소 1장의 사진이 있어야 해요.',
  removePhotoBlockedConfirm: '확인',
  removeConfirmTitle: '사진을 삭제할까요?',
  removeConfirmDescription: '삭제한 사진은 복구할 수 없어요.',
  // 멤버가 픽한 사진을 지울 때(Figma `5699:104483`): 제목·설명을 바꾸고 버튼은 같음
  removePickedTitle: '멤버들이 픽한 사진이에요',
  removePickedDescription: '사진을 삭제하면 픽도 함께 삭제되며, 복구할 수 없어요.',
  removeConfirmConfirm: '삭제하기',
  photoDeleted: '사진함에서 삭제된 사진이에요.',
  // 사진 추가 화면(기능 spec 4.3.7, Figma `1782:33283`·`2060:38500`·`1782:32859`·`2091:62148`)
  photoAddTitle: '사진 추가',
  photoAddApply: '적용하기',
  photoAddApplied: '변경사항이 적용되었어요.',
  photoAddRemoveTitle: (count: number) => `사진 ${count}장이 번들에서 빠져요`,
  photoAddRemoveDescription: '빠진 사진의 픽도 함께 사라져요.',
  photoAddLeaveTitle: COMMON_MESSAGES.leaveWithoutSavingTitle,
  photoAddLeaveDescription: COMMON_MESSAGES.leaveWithoutSavingDescription,
  photoAddLeaveConfirm: '나가기',
} as const;

/** 위치를 담을 수 있는 최대 개수(Figma 수정 가이드: 3개가 차면 「추가」 행이 사라짐) */
export const MAX_LOCATIONS = 3;
export const TITLE_MAX_LENGTH = 40;
export const COMMENT_MAX_LENGTH = 400;
/** 번들 한 개에 담을 수 있는 사진 수(기능 spec 4.3.4·4.3.7) */
export const MAX_PHOTOS = 20;
