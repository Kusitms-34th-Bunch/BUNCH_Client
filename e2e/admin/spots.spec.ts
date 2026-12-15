import { expect, ok, test } from './adminApi';

const SPOTS = '/api/v1/admin/spots';
const SPOT_ID = 101;
const NAME = '새 공방';
// 1×1 투명 PNG(브라우저가 이미지로 읽을 수 있는 가장 작은 사진)
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);
const PLACE = { externalId: '12345', name: '플로디스튜디오 연남점' };
// 카카오 SDK 흉내(화면이 쓰는 부분만). 외부 스크립트를 받지 않고 실제 결과 모양을 돌려줌
const KAKAO_SDK = `window.kakao = { maps: { load: (ready) => ready(), services: { Places: class {
  keywordSearch(keyword, callback) {
    callback([{ id: '${PLACE.externalId}', place_name: '${PLACE.name}', category_name: '문화,예술 > 공방',
      address_name: '서울 마포구 연남동 1', road_address_name: '' }], 'OK');
  }
} } } };`;

type SavedSpot = { contentType: string; spot: unknown; hasPhoto: boolean };

test('번치 스팟 등록 화면에서 필수 항목을 채워 등록하면 multipart로 저장하고 목록으로 간다', async ({
  page,
  adminApi,
}) => {
  const saved: SavedSpot[] = [];
  let registered = false;

  await page.route('https://dapi.kakao.com/**', (route) =>
    route.fulfill({ contentType: 'text/javascript', body: KAKAO_SDK }),
  );
  adminApi.on('POST', SPOTS, async (request) => {
    const contentType = request.headers()['content-type'] ?? '';
    // 받은 본문을 브라우저와 같은 방식으로 다시 풀어 파트 확인
    const form = await new Response(new Uint8Array(request.postDataBuffer() ?? []), {
      headers: { 'content-type': contentType },
    }).formData();
    const spot = form.get('spot');
    const spotText = typeof spot === 'string' ? spot : await (spot?.text() ?? '{}');
    saved.push({ contentType, spot: JSON.parse(spotText), hasPhoto: form.get('photo') !== null });
    registered = true;
    return ok({ id: SPOT_ID });
  });
  adminApi.on('GET', SPOTS, () => {
    const today = new Date().toISOString().slice(0, 10);
    const items = registered
      ? [
          {
            id: SPOT_ID,
            status: 'LIVE',
            name: NAME,
            introduction: '원데이 클래스',
            photoUrl: null,
            locationGuide: '합정역 도보 3분',
            startDate: today,
            endDate: today,
            createdAt: new Date().toISOString(),
            kokBunches: null,
            hiddenBunches: null,
          },
        ]
      : [];
    return ok({
      items,
      totalCount: items.length,
      tabCounts: { all: items.length, live: items.length, scheduled: 0, draft: 0, ended: 0 },
      page: 1,
      size: 10,
    });
  });

  await page.goto('/spots/new');
  await expect(page.getByRole('heading', { level: 1, name: '번치 스팟 등록' })).toBeVisible();

  // 사진 입력은 숨긴 file input이라 role 대신 type으로
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: 'spot.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByRole('img', { name: '올린 대표 사진' })).toBeVisible();
  await page.getByRole('textbox', { name: '장소명', exact: true }).fill(NAME);
  await page.getByRole('textbox', { name: '한 줄 소개', exact: true }).fill('원데이 클래스');
  await page.getByRole('combobox', { name: '장소검색' }).fill('플로디');
  await page.getByRole('option').filter({ hasText: PLACE.name }).click();
  await page.getByRole('textbox', { name: '위치 안내', exact: true }).fill('합정역 도보 3분');
  await page.getByRole('button', { name: '1주', exact: true }).click();

  await page.getByRole('button', { name: '등록하기', exact: true }).click();
  const confirm = page.getByRole('alertdialog', { name: '번치 스팟을 등록할까요?' });
  await confirm.getByRole('button', { name: '예', exact: true }).click();

  await expect(page).toHaveURL(/\/spots$/);
  await expect(page.getByRole('button', { name: NAME, exact: true })).toBeVisible();
  expect(saved).toHaveLength(1);
  expect(saved[0]?.contentType).toMatch(/^multipart\/form-data; boundary=/);
  expect(saved[0]?.hasPhoto).toBe(true);
  expect(saved[0]?.spot).toMatchObject({
    mode: 'REGISTER',
    name: NAME,
    introduction: '원데이 클래스',
    place: { provider: 'kakao', externalId: PLACE.externalId, name: PLACE.name },
    locationGuide: '합정역 도보 3분',
    removePhoto: false,
  });
});
