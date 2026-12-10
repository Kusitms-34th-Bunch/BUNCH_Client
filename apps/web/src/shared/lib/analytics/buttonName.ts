/** 사진 메뉴 항목(사진함 선택·사진 상세·초안 메뉴). 새 항목은 여기에 먼저 추가 */
export type PhotoActionName = 'save' | 'bundle' | 'date' | 'delete' | 'leave';

/** 하단 탭 */
type TabName = 'feed' | 'photos' | 'bunch' | 'my';

/**
 * 분석 이름표(갈림길 버튼만). 글자를 수집하지 않아 이 이름으로 클릭을 나눔, 사용자 글자·ID는 넣지 않음
 * 로그인·약관·초대 진입은 동의 전이라 수집되지 않아 제외
 */
export type ButtonName =
  | 'signup_profile_submit'
  | 'bunch_start_create'
  | 'bunch_start_join'
  | 'bunch_create_submit'
  | 'bunch_created_invite'
  | 'bunch_created_home'
  | 'bunch_join_code_submit'
  | 'invite_copy'
  | 'invite_later'
  | 'bundle_create_empty'
  | 'bundle_create_fab'
  | 'bundle_select_create'
  | 'draft_upload'
  | 'draft_publish'
  | 'photo_upload_fab'
  | 'photo_menu_open'
  | `photo_action_${PhotoActionName}`
  | 'bunch_switch_open'
  | `tab_${TabName}`;

/** PostHog 자동 수집이 누른 요소·상위 요소의 이 속성을 `button` 속성으로 보냄 */
export const buttonName = (name: ButtonName) => ({ 'data-ph-capture-attribute-button': name });
