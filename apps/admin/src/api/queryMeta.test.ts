import { describe, expect, it } from 'vitest';
import { TEMPORARY_ERROR } from '@/lib/messages';
import { placeSearchQueryOptions } from './places/queries';
import { reportDetailQueryOptions, reportsQueryOptions } from './reports/queries';
import { spotDetailQueryOptions, spotsQueryOptions } from './spots/queries';
import {
  bunchDetailQueryOptions,
  bunchesQueryOptions,
  memberDetailQueryOptions,
  membersQueryOptions,
  suspensionCountsQueryOptions,
} from './suspensions/queries';

const SUSPENSION_PARAMS = { status: 'all', q: '', sort: 'latest', page: 1, size: 10 } as const;

// 화면은 조회 실패 토스트를 직접 띄우지 않고 QueryClient 공통 처리에 맡김(app-structure.md admin 「queries.ts」)
// 실패를 알려야 하는 조회가 meta를 잃으면 안내가 사라지므로 목록으로 고정
describe('조회 실패 안내(meta.errorMessage)', () => {
  it.each([
    [
      '신고 목록',
      reportsQueryOptions({
        tab: 'received',
        target: 'all',
        reason: 'all',
        result: 'all',
        q: '',
        sort: 'latest',
        page: 1,
        size: 10,
      }),
    ],
    ['신고 상세', reportDetailQueryOptions('1')],
    [
      '번치 스팟 목록',
      spotsQueryOptions({ tab: 'all', field: 'all', q: '', sort: 'latest', page: 1, size: 10 }),
    ],
    ['번치 스팟 상세', spotDetailQueryOptions('1')],
    ['정지 회원 목록', membersQueryOptions(SUSPENSION_PARAMS)],
    ['정지 번치 목록', bunchesQueryOptions(SUSPENSION_PARAMS)],
    ['정지 회원 상세', memberDetailQueryOptions('1')],
    ['회원・번치 탭 건수', suspensionCountsQueryOptions('all')],
    ['정지 번치 상세', bunchDetailQueryOptions('1')],
    ['장소 검색', placeSearchQueryOptions('성수')],
  ])('%s 조회는 실패하면 공통 오류 토스트를 띄운다', (_name, options) => {
    expect(options.meta?.errorMessage).toBe(TEMPORARY_ERROR);
  });
});
