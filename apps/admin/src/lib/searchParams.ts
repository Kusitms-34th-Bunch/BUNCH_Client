/** 주소로 열 상세 ID. 라우터가 숫자만 있는 값을 숫자로 줘서 문자열로 맞춤 */
export const pickSearchId = (value: unknown) => {
  const id = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  return /^\w+$/.test(id) ? id : undefined;
};

/**
 * 주소의 페이지 번호. 1·잘못된 값은 제외(기본 1페이지)
 * 라우터가 JSON으로 읽어 객체가 올 수 있어 문자열·숫자만 변환
 */
export const pickSearchPage = (value: unknown) => {
  const page = typeof value === 'string' || typeof value === 'number' ? Number(value) : NaN;
  return Number.isSafeInteger(page) && page > 1 ? page : undefined;
};
