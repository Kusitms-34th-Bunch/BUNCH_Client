import { toast } from '@app/design-system';
import { MutationCache, QueryClient, type DefaultOptions } from '@tanstack/react-query';

declare module '@tanstack/react-query' {
  // 모듈 보강이라 사용처가 없음(TanStack Query가 meta 타입으로 읽음)
  // eslint-disable-next-line unused-imports/no-unused-vars
  interface Register {
    mutationMeta: {
      /** 실패하면 띄울 토스트 문구(오류에 따라 다르면 함수). 없으면 공통 알림 없이 화면이 직접 처리 */
      errorMessage?: string | ((_error: Error) => string);
    };
  }
}

/**
 * 어드민 QueryClient. mutation 실패는 `meta.errorMessage`가 있을 때만 토스트
 * 화면 콜백이 아니라 여기서 띄워, 요청 중 다른 메뉴로 가도 안내가 사라지지 않고 다시 받기를 기다리지 않음
 * 테스트도 같은 공통 처리를 쓰도록 기본 옵션(예: 재시도 끄기)만 받음
 */
export const createQueryClient = (defaultOptions?: DefaultOptions) =>
  new QueryClient({
    ...(defaultOptions && { defaultOptions }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        const message = mutation.meta?.errorMessage;
        const text = typeof message === 'function' ? message(error) : message;
        if (text) toast(text);
      },
    }),
  });
