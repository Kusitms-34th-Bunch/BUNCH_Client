import { expect, ok, test } from './adminApi';

const MEMBER_ID = 10293;
const MEMBERS = '/api/v1/admin/members';
const NICKNAME = '야르렁';

const suspension = {
  startedAt: '2026-11-01T09:00:00',
  endsAt: '2026-11-30T23:59:59',
  period: 'DAYS_30',
  reason: 'HARASSMENT',
};

test('정지 회원 상세에서 이용 정지를 해제하면 해제 요청을 보내고 정지 중 목록에서 뺀다', async ({
  page,
  adminApi,
}) => {
  let released = false;
  const releaseRequests: string[] = [];

  // 목록과 탭 건수(1행만 받는 같은 목록 요청)를 함께 흉내
  adminApi.on('GET', MEMBERS, () => {
    const items = released
      ? []
      : [
          {
            memberId: MEMBER_ID,
            nickname: NICKNAME,
            bunchName: '빵순이들',
            otherBunchCount: 0,
            accountStatus: 'SUSPENDED',
            ...suspension,
            releasedAt: null,
          },
        ];
    return ok({
      items,
      totalCount: items.length,
      tabCounts: { members: items.length, bunches: 0 },
      page: 1,
      size: 10,
    });
  });
  adminApi.on('GET', `${MEMBERS}/${MEMBER_ID}`, () =>
    ok({
      memberId: MEMBER_ID,
      nickname: NICKNAME,
      profileImageUrl: null,
      provider: 'KAKAO',
      accountStatus: released ? 'NORMAL' : 'SUSPENDED',
      lastSuspension: {
        ...suspension,
        releasedAt: null,
        releaseType: released ? 'ADMIN' : null,
      },
      suspensionCount: 1,
      reportCounts: { total: 1, actioned: 1, dismissed: 0, duplicate: 0, selfDeleted: 0 },
      bunches: [{ bunchId: 1, name: '빵순이들', role: 'OWNER' }],
      latestReport: null,
      history: [],
    }),
  );
  adminApi.on('POST', `${MEMBERS}/${MEMBER_ID}/suspension/release`, (request) => {
    releaseRequests.push(new URL(request.url()).pathname);
    released = true;
    return ok();
  });

  await page.goto('/members?status=suspended');
  await page.getByRole('button', { name: NICKNAME, exact: true }).click();

  const drawer = page.getByRole('dialog', { name: NICKNAME });
  await drawer.getByRole('button', { name: '이용 정지 해제', exact: true }).click();
  const confirm = page.getByRole('alertdialog', {
    name: `${NICKNAME} 님의 이용 정지를 해제할까요?`,
  });
  await confirm.getByRole('button', { name: '해제하기', exact: true }).click();

  await expect.poll(() => releaseRequests).toEqual([`${MEMBERS}/${MEMBER_ID}/suspension/release`]);
  // 성공하면 확인창과 상세를 닫고, 다시 받은 정지 중 목록에서 빠짐
  await expect(confirm).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: NICKNAME, exact: true })).toHaveCount(0);
});
