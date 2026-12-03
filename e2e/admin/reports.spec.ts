import { expect, ok, test } from './adminApi';

const REPORT_NO = 1030;
const REPORTS = '/api/v1/admin/reports';
const DETAIL = `${REPORTS}/${REPORT_NO}`;
const BUNDLE_PREVIEW = '「성수 빵지순례」 사진 12장';
const REPORTED_AT = '2026-12-01T10:00:00';

const latestReport = {
  reportNo: REPORT_NO,
  reason: 'SPAM',
  detail: '광고 사진이에요.',
  reporterBunchName: '이웃번치',
  reporterNickname: '신고자',
  reporterWithdrawn: false,
  reportedAt: REPORTED_AT,
  status: 'REVIEWING',
  reviewedAt: null,
};

/** 번들 신고 상세. 숨김 처리 뒤에는 조치·숨김 상태와 처리 이력 한 줄 */
const detailOf = (hidden: boolean) => ({
  reportNo: REPORT_NO,
  type: 'BUNDLE',
  status: hidden ? 'ACTIONED' : 'REVIEWING',
  reportCount: 1,
  receivedCount: 0,
  unhandledCount: hidden ? 0 : 1,
  deleted: false,
  latestReport,
  actions: hidden ? [{ action: 'HIDE', reason: 'SPAM', memo: null, createdAt: REPORTED_AT }] : [],
  bundle: {
    title: '성수 빵지순례',
    bunchName: '빵순이들',
    bunchImageUrl: null,
    publishedAt: '2026-11-30T09:00:00',
    participantNicknames: ['빵순이'],
    photoCount: 12,
    thumbnailUrls: [],
    hidden,
    suspension: null,
  },
  suspensionCount: 0,
  accumulation: null,
});

test('신고 목록에서 번들 신고를 열어 숨김으로 처리하면 처리 요청을 보내고 상세·목록을 다시 받는다', async ({
  page,
  adminApi,
}) => {
  let hidden = false;
  let listCalls = 0;
  let detailCalls = 0;
  const actionBodies: unknown[] = [];

  adminApi.on('GET', REPORTS, () => {
    listCalls += 1;
    const items = hidden
      ? []
      : [
          {
            reportNo: REPORT_NO,
            type: 'BUNDLE',
            preview: { bundleTitle: '성수 빵지순례', photoCount: 12 },
            authorMemberId: null,
            authorNickname: null,
            authorWithdrawn: false,
            bunchName: '빵순이들',
            reason: 'SPAM',
            reportCount: 1,
            status: 'RECEIVED',
            latestReportedAt: REPORTED_AT,
            deleted: false,
          },
        ];
    return ok({
      items,
      totalCount: items.length,
      statusCounts: { RECEIVED: items.length, ACTIONED: hidden ? 1 : 0 },
      page: 1,
      size: 10,
    });
  });
  adminApi.on('GET', DETAIL, () => {
    detailCalls += 1;
    return ok(detailOf(hidden));
  });
  adminApi.on('GET', `${DETAIL}/history`, () => ok({ reports: [latestReport] }));
  adminApi.on('GET', `${DETAIL}/suspension-preview`, () => ok({ bulkCount: 0 }));
  adminApi.on('POST', `${DETAIL}/actions`, (request) => {
    actionBodies.push(request.postDataJSON());
    hidden = true;
    return ok();
  });

  await page.goto('/reports');
  await page.getByRole('button', { name: BUNDLE_PREVIEW, exact: true }).click();

  const drawer = page.getByRole('dialog', { name: '번들 신고' });
  await expect(drawer.getByText('#R-1030')).toBeVisible();
  await drawer.getByRole('radio', { name: '숨김', exact: true }).check();
  const listCallsBefore = listCalls;
  const detailCallsBefore = detailCalls;
  // 숨김은 확인창 없이 바로 요청
  await drawer.getByRole('button', { name: '숨김으로 처리', exact: true }).click();

  // 메모가 비면 action만 보냄
  await expect.poll(() => actionBodies).toEqual([{ action: 'HIDE' }]);
  // 다시 받은 상세가 숨김 상태라 처리 영역 대신 「숨김 해제」
  await expect(drawer.getByRole('button', { name: '숨김 해제', exact: true })).toBeVisible();
  await expect(drawer.getByRole('radio')).toHaveCount(0);
  expect(detailCalls).toBeGreaterThan(detailCallsBefore);
  await expect.poll(() => listCalls).toBeGreaterThan(listCallsBefore);
});
