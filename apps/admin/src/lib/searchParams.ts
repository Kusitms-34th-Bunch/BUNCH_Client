/**
 * 주소로 들어올 때 열 상세의 ID(관리 목록 search params 공통)
 * 라우터가 숫자만 있는 값을 숫자로 줘서 문자열로 맞추고, 영문·숫자·밑줄이 아니면 버림
 */
export const pickSearchId = (value: unknown) => {
  const id = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  return /^\w+$/.test(id) ? id : undefined;
};

/**
 * 주소의 페이지 번호(관리 목록 search params 공통). 2 이상 정수만 남기고 1·잘못된 값은 빠짐(기본 1페이지)
 * 라우터가 값을 JSON으로 읽어 객체가 올 수 있어 문자열·숫자만 숫자로 바꿈(객체를 Number로 바꾸면 오류가 날 수 있음)
 */
export const pickSearchPage = (value: unknown) => {
  const page = typeof value === 'string' || typeof value === 'number' ? Number(value) : NaN;
  return Number.isSafeInteger(page) && page > 1 ? page : undefined;
};
