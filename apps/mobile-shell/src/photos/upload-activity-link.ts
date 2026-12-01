/** 사진함 업로드 Live Activity를 누르면 여는 주소(앱 스킴 `kr.bunch.app`은 prebuild가 bundle ID로 넣음) */
export const UPLOAD_ACTIVITY_URL = 'kr.bunch.app://photos';

/**
 * Live Activity로 앱이 열렸을 때 갈 화면. 탭 화면이면 사진함 탭, 아니면(로그아웃 등 첫 화면) null로 지금 화면 유지
 * 이 주소가 아니면 undefined(다른 처리로 넘김)
 */
export const uploadActivityRedirect = (
  path: string,
  tabs: readonly { id: string }[] | undefined,
): '/photos' | null | undefined => {
  // 슬래시 수·끝 슬래시·쿼리가 달라도 같은 주소로 봄(기본 처리로 넘어가면 첫 화면에서 탭 화면이 열렸다 되돌아감)
  if (!/^kr\.bunch\.app:\/*photos\/?(?:[?#].*)?$/i.test(path)) return undefined;
  return tabs?.some((tab) => tab.id === 'photos') ? '/photos' : null;
};
