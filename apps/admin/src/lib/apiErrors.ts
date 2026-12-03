// 서버 업무 오류 판정. 요청 함수(api)와 화면이 함께 씀

import { isApiError } from '@app/api-core';

/** 이미 처리됐거나 대상이 삭제된 신고, 이미 해제·정지된 대상(409 ADMIN_002, 2026-12-03 백엔드 답변) */
export const isAlreadyHandled = (error: unknown) =>
  isApiError(error) && error.status === 409 && error.code === 'ADMIN_002';

/** 이미 종료됐거나 임시 저장이라 노출 중지할 수 없는 번치 스팟(409 ADMIN_003, API 명세 「노출 중지」) */
export const isSpotNotStoppable = (error: unknown) =>
  isApiError(error) && error.status === 409 && error.code === 'ADMIN_003';
