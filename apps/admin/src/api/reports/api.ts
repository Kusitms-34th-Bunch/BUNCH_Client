// 신고 요청 함수(React·TanStack Query와 무관). API가 나오면 이 파일에 실제 요청을 쓰고 fakeReports.ts를 지움
// 지금은 가짜 요청(fakeReports.ts)이 구현을 맡음
export {
  getPendingReportCount,
  getReportDetail,
  getReports,
  processReport,
  unhideReport,
} from './fakeReports';
