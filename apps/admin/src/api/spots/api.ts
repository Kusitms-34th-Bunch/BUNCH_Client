// 번치 스팟 요청 함수(React·TanStack Query와 무관). API가 나오면 이 파일에 실제 요청을 쓰고 fakeSpots.ts를 지움
// 지금은 가짜 요청(fakeSpots.ts)이 구현을 맡음
export {
  getSpotDetail,
  getSpots,
  registerSpot,
  saveSpotDraft,
  stopSpot,
  updateSpot,
  uploadSpotPhoto,
} from './fakeSpots';
