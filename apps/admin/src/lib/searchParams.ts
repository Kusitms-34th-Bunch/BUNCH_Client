/**
 * 주소로 들어올 때 열 상세의 ID(관리 목록 search params 공통)
 * 라우터가 숫자만 있는 값을 숫자로 줘서 문자열로 맞추고, 영문·숫자·밑줄이 아니면 버림
 */
export const pickSearchId = (value: unknown) => {
  const id = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  return /^\w+$/.test(id) ? id : undefined;
};
