// 서버 렌더 컴파일에서 msw/browser(node 조건 export 없음)를 대신하는 빈 모듈(next.config.mjs turbopack.resolveAlias)
// 가짜 서버는 브라우저 useEffect 안에서만 시작돼 서버에서는 실행되지 않음
export const setupWorker = () => {
  throw new Error('msw/browser는 브라우저에서만 씀');
};
