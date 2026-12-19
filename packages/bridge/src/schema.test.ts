import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  MAX_PICKED_PHOTOS,
  MAX_UPLOAD_IMAGE_DATA_URL,
  appleAuthorizationResultSchema,
  nativeTabBarVisibilitySchema,
  clipboardTextSchema,
  galleryImageSchema,
  isSavableImageUrl,
  nativeKeyboardSchema,
  nativeTabEventSchema,
  nativeTabLongPressSchema,
  pushOpenSchema,
  pickGalleryImageOptionsSchema,
  pickGalleryImagesOptionsSchema,
  pickPhotosResultSchema,
  pickedPhotoIdSchema,
  pickedPhotoIdsSchema,
  pickedPhotoSchema,
  pickedPhotoUploadSchema,
  pushDeviceRegistrationSchema,
  pushDeviceTokenSchema,
  saveImageUrlsSchema,
  saveImagesToAlbumResultSchema,
  setNativeFloatingButtonParamsSchema,
  showNativeToastParamsSchema,
  nativeToastActionSchema,
  setNativeTabBarParamsSchema,
  socialLoginResultSchema,
  socialProviderSchema,
  uploadImageSchema,
} from './schema.ts';

void test('소셜 서비스는 카카오·Google·Apple만 허용한다', () => {
  for (const provider of ['kakao', 'google', 'apple']) {
    assert.equal(socialProviderSchema.safeParse(provider).success, true, provider);
  }
  assert.equal(socialProviderSchema.safeParse('naver').success, false);
});

void test('소셜 로그인 성공은 ID 토큰이 필요하고 카카오·Apple은 nonce도 필요하다', () => {
  const parse = (value: unknown) => socialLoginResultSchema.safeParse(value).success;
  assert.equal(parse({ status: 'success', provider: 'google', idToken: 'token' }), true);
  assert.equal(
    parse({ status: 'success', provider: 'kakao', idToken: 'token', nonce: 'nonce' }),
    true,
  );
  assert.equal(parse({ status: 'success', provider: 'kakao', idToken: 'token' }), false);
  assert.equal(parse({ status: 'success', provider: 'apple', idToken: 'token' }), false);
  assert.equal(parse({ status: 'success', provider: 'google', idToken: '' }), false);
  assert.equal(parse({ status: 'success', provider: 'naver', idToken: 'token' }), false);
});

void test('소셜 로그인 취소는 별도 결과이며 토큰을 싣지 않는다', () => {
  assert.equal(socialLoginResultSchema.safeParse({ status: 'cancelled' }).success, true);
  assert.equal(socialLoginResultSchema.safeParse({ status: 'failed' }).success, false);
});

void test('네이티브 탭 ID는 서로 달라야 한다', () => {
  const items = [
    { id: 'home', label: '홈', path: '/home' },
    { id: 'search', label: '검색', path: '/search' },
  ];
  assert.equal(setNativeTabBarParamsSchema.safeParse({ items, selectedId: 'home' }).success, true);
  assert.equal(
    setNativeTabBarParamsSchema.safeParse({
      items: [items[0], { ...items[1], id: 'home' }],
      selectedId: 'home',
    }).success,
    false,
  );
});

void test('탭 경로는 같은 출처의 절대 경로만 허용한다', () => {
  const tab = (path: string) => ({
    items: [
      { id: 'home', label: '홈', path },
      { id: 'search', label: '검색', path: '/search' },
    ],
    selectedId: 'home',
  });
  assert.equal(setNativeTabBarParamsSchema.safeParse(tab('/feed')).success, true);
  for (const path of [
    'feed',
    '//evil.test',
    '/\\evil.test',
    'https://evil.test/feed',
    '/\t/evil.test',
    '/\n/evil.test',
  ]) {
    assert.equal(setNativeTabBarParamsSchema.safeParse(tab(path)).success, false, path);
  }
});

void test('갤러리 미리보기는 크기가 제한된 JPEG data URL만 허용한다', () => {
  assert.equal(
    galleryImageSchema.safeParse({ dataUrl: 'data:image/jpeg;base64,YWJj' }).success,
    true,
  );
  for (const dataUrl of [
    'file:///photo.jpg',
    'javascript:alert(1)',
    'data:image/svg+xml;base64,YWJj',
    'data:image/jpeg;base64,',
    `data:image/jpeg;base64,${'A'.repeat(4 * 1024 * 1024)}`,
  ]) {
    assert.equal(galleryImageSchema.safeParse({ dataUrl }).success, false);
  }
});

void test('갤러리 선택 옵션은 edit 불리언만 허용하고 생략할 수 있다', () => {
  assert.equal(pickGalleryImageOptionsSchema.safeParse(undefined).success, true);
  assert.equal(pickGalleryImageOptionsSchema.safeParse({}).success, true);
  assert.equal(pickGalleryImageOptionsSchema.safeParse({ edit: false }).success, true);
  assert.equal(pickGalleryImageOptionsSchema.safeParse({ edit: 'no' }).success, false);
  assert.equal(pickGalleryImageOptionsSchema.safeParse({ edit: false, extra: 1 }).success, false);
});

void test('클립보드 텍스트는 1~2048자 문자열만 허용한다', () => {
  const parse = (value: unknown) => clipboardTextSchema.safeParse(value).success;
  assert.equal(parse('https://app.bunch.kr/invite/abc'), true);
  assert.equal(parse('a'.repeat(2048)), true);
  assert.equal(parse(''), false);
  assert.equal(parse('a'.repeat(2049)), false);
  assert.equal(parse(123), false);
  assert.equal(parse(null), false);
});

void test('고른 사진 정보는 촬영 날짜·시각이 형식에 맞을 때만 받는다', () => {
  const parse = (value: unknown) => pickedPhotoSchema.safeParse(value).success;
  assert.equal(parse({ id: 'p1' }), true);
  assert.equal(parse({ id: 'p1', capturedDate: '2026-10-19' }), true);
  assert.equal(parse({ id: 'p1', capturedDate: '2026-10-19', capturedTime: '19:30:05' }), true);
  assert.equal(parse({ id: 'p1', capturedDate: '2026-13-01' }), false);
  assert.equal(parse({ id: 'p1', capturedDate: '2026-10-19', capturedTime: '24:00:00' }), false);
  assert.equal(parse({ id: 'p1', capturedDate: '2026-10-19', capturedTime: '19:30' }), false);
  assert.equal(parse({ id: '' }), false);
});

void test('촬영 시각은 촬영 날짜 없이 보낼 수 없다(서버 규칙)', () => {
  assert.equal(pickedPhotoSchema.safeParse({ id: 'p1', capturedTime: '19:30:05' }).success, false);
});

void test('고른 사진 정보에는 위치 같은 다른 값이 섞여 들어올 수 없다', () => {
  const parse = (value: unknown) => pickedPhotoSchema.safeParse(value).success;
  assert.equal(parse({ id: 'p1', gps: { latitude: 37.5, longitude: 127 } }), false);
  assert.equal(parse({ id: 'p1', exif: { GPSLatitude: 37.5 } }), false);
  assert.equal(parse({ id: 'p1', uri: 'file:///photo.jpg' }), false);
});

void test('선택·촬영 결과는 picked(1~50장)·canceled·denied만 허용한다', () => {
  const parse = (value: unknown) => pickPhotosResultSchema.safeParse(value).success;
  const photos = (count: number) =>
    Array.from({ length: count }, (_, index) => ({ id: `p${index}` }));
  assert.equal(parse({ status: 'picked', photos: photos(1) }), true);
  assert.equal(parse({ status: 'picked', photos: photos(MAX_PICKED_PHOTOS) }), true);
  assert.equal(parse({ status: 'picked', photos: photos(MAX_PICKED_PHOTOS + 1) }), false);
  assert.equal(parse({ status: 'picked', photos: [] }), false);
  assert.equal(parse({ status: 'canceled' }), true);
  assert.equal(parse({ status: 'denied' }), true);
  assert.equal(parse({ status: 'failed' }), false);
});

void test('여러 장 선택 옵션의 limit은 1~50장 정수만 허용한다', () => {
  const parse = (value: unknown) => pickGalleryImagesOptionsSchema.safeParse(value).success;
  assert.equal(parse(undefined), true);
  assert.equal(parse({}), true);
  assert.equal(parse({ limit: 1 }), true);
  assert.equal(parse({ limit: 50 }), true);
  assert.equal(parse({ limit: 0 }), false);
  assert.equal(parse({ limit: 51 }), false);
  assert.equal(parse({ limit: 1.5 }), false);
  assert.equal(parse({ limit: 5, extra: true }), false);
});

void test('업로드용 사진은 상한 안의 JPEG data URL만 허용한다', () => {
  const parse = (value: unknown) => uploadImageSchema.safeParse(value).success;
  assert.equal(parse({ dataUrl: 'data:image/jpeg;base64,AAAA' }), true);
  assert.equal(parse({ dataUrl: 'data:image/png;base64,AAAA' }), false);
  assert.equal(parse({ dataUrl: 'data:image/jpeg;base64,' }), false);
  const prefix = 'data:image/jpeg;base64,';
  assert.equal(
    parse({ dataUrl: prefix + 'A'.repeat(MAX_UPLOAD_IMAGE_DATA_URL - prefix.length) }),
    true,
  );
  assert.equal(
    parse({ dataUrl: prefix + 'A'.repeat(MAX_UPLOAD_IMAGE_DATA_URL - prefix.length + 4) }),
    false,
  );
});

void test('존재하지 않는 날짜는 형식이 맞아도 거절한다', () => {
  const parse = (capturedDate: string) =>
    pickedPhotoSchema.safeParse({ id: 'p1', capturedDate }).success;
  assert.equal(parse('2026-02-31'), false);
  assert.equal(parse('2026-04-31'), false);
  assert.equal(parse('2026-02-29'), false);
  assert.equal(parse('2024-02-29'), true);
});

void test('사진 id는 비어 있거나 너무 길면 거절한다', () => {
  assert.equal(pickedPhotoIdSchema.safeParse('photo-abc123-1').success, true);
  assert.equal(pickedPhotoIdSchema.safeParse('').success, false);
  assert.equal(pickedPhotoIdSchema.safeParse('p'.repeat(65)).success, false);
  assert.equal(pickedPhotoIdSchema.safeParse(1).success, false);
});

void test('놓아 줄 사진 id 목록은 문자열 배열만 받고 500개까지 허용한다', () => {
  assert.equal(pickedPhotoIdsSchema.safeParse(['a', 'b']).success, true);
  assert.equal(pickedPhotoIdsSchema.safeParse([]).success, true);
  assert.equal(pickedPhotoIdsSchema.safeParse(['a', '']).success, false);
  assert.equal(pickedPhotoIdsSchema.safeParse('a').success, false);
  assert.equal(pickedPhotoIdsSchema.safeParse(Array(501).fill('a')).success, false);
});

void test('앨범에 저장할 주소는 https 주소 1~50개만 받는다', () => {
  assert.equal(saveImageUrlsSchema.safeParse(['https://cdn.example.com/a.jpg']).success, true);
  assert.equal(saveImageUrlsSchema.safeParse([]).success, false);
  assert.equal(saveImageUrlsSchema.safeParse(['http://cdn.example.com/a.jpg']).success, false);
  assert.equal(saveImageUrlsSchema.safeParse(['file:///private/a.jpg']).success, false);
  assert.equal(saveImageUrlsSchema.safeParse(['/relative/a.jpg']).success, false);
  assert.equal(saveImageUrlsSchema.safeParse(Array(50).fill('https://a.test/a.jpg')).success, true);
  assert.equal(
    saveImageUrlsSchema.safeParse(Array(51).fill('https://a.test/a.jpg')).success,
    false,
  );
});

void test('앨범 저장 결과는 saved(사진별 성공 여부)와 denied만 받는다', () => {
  assert.equal(
    saveImagesToAlbumResultSchema.safeParse({ status: 'saved', results: [true, false] }).success,
    true,
  );
  assert.equal(saveImagesToAlbumResultSchema.safeParse({ status: 'denied' }).success, true);
  assert.equal(saveImagesToAlbumResultSchema.safeParse({ status: 'saved' }).success, false);
  assert.equal(saveImagesToAlbumResultSchema.safeParse({ status: 'other' }).success, false);
});

void test('앨범에 저장할 주소는 IP 주소·계정 정보·내부 호스트를 거절한다', () => {
  assert.equal(isSavableImageUrl('https://cdn.example.com/a.jpg?sig=1'), true);
  assert.equal(isSavableImageUrl('https://192.168.0.1/a.jpg'), false);
  assert.equal(isSavableImageUrl('https://169.254.169.254/latest'), false);
  assert.equal(isSavableImageUrl('https://[::1]/a.jpg'), false);
  assert.equal(isSavableImageUrl('https://localhost/a.jpg'), false);
  assert.equal(isSavableImageUrl('https://intranet/a.jpg'), false);
  assert.equal(isSavableImageUrl('https://printer.local/a.jpg'), false);
  assert.equal(isSavableImageUrl('https://user:pass@cdn.example.com/a.jpg'), false);
  assert.equal(isSavableImageUrl('http://cdn.example.com/a.jpg'), false);
});

void test('업로드용 사진의 원본 해시는 소문자 hex 64자만 허용하고 없어도 된다', () => {
  const dataUrl = 'data:image/jpeg;base64,AAAA';
  const parse = (originalFileHash?: unknown) =>
    uploadImageSchema.safeParse({ dataUrl, originalFileHash }).success;
  assert.equal(parse(undefined), true);
  assert.equal(parse('a'.repeat(64)), true);
  assert.equal(parse('A'.repeat(64)), false);
  assert.equal(parse('a'.repeat(63)), false);
  assert.equal(parse('g'.repeat(64)), false);
});

const UUID = 'b37d231c-5a60-4cf8-a83c-ae4b704154b7';

void test('푸시 토큰은 16진수 짝수 길이 2~4096자만 허용한다(서버 계약과 같은 규칙)', () => {
  for (const token of ['aa', 'AABBCCDD', 'a'.repeat(4096)]) {
    assert.equal(pushDeviceTokenSchema.safeParse(token).success, true, token.slice(0, 8));
  }
  for (const token of ['', 'a', 'abc', 'zz', 'aabbccd', 'aa bb', 'a'.repeat(4098), '0xaabb']) {
    assert.equal(pushDeviceTokenSchema.safeParse(token).success, false, token.slice(0, 8));
  }
});

void test('푸시 기기 등록 정보는 설치 UUID·토큰·환경·권한 상태가 모두 맞아야 한다', () => {
  const valid = {
    installationId: UUID,
    deviceToken: 'aabbccdd',
    environment: 'SANDBOX',
    authorizationStatus: 'AUTHORIZED',
  };
  assert.equal(pushDeviceRegistrationSchema.safeParse(valid).success, true);
  for (const authorizationStatus of ['NOT_DETERMINED', 'DENIED', 'PROVISIONAL']) {
    assert.equal(
      pushDeviceRegistrationSchema.safeParse({ ...valid, authorizationStatus }).success,
      true,
      authorizationStatus,
    );
  }
  assert.equal(
    pushDeviceRegistrationSchema.safeParse({ ...valid, environment: 'PRODUCTION' }).success,
    true,
  );

  for (const invalid of [
    { ...valid, installationId: 'not-a-uuid' },
    { ...valid, deviceToken: 'xyz' },
    { ...valid, environment: 'STAGING' },
    { ...valid, authorizationStatus: 'GRANTED' },
    { installationId: UUID, deviceToken: 'aabbccdd', environment: 'SANDBOX' },
  ]) {
    assert.equal(pushDeviceRegistrationSchema.safeParse(invalid).success, false);
  }
});

void test('플로팅 버튼은 정해진 아이콘과 이름만 받고, null로 지울 수 있다', () => {
  const valid = { tab: 'bunch', button: { icon: 'add', label: '번들 만들기' } };
  assert.equal(setNativeFloatingButtonParamsSchema.safeParse(valid).success, true);
  assert.equal(
    setNativeFloatingButtonParamsSchema.safeParse({ tab: 'bunch', button: null }).success,
    true,
  );
  assert.equal(
    setNativeFloatingButtonParamsSchema.safeParse({
      tab: 'photos',
      button: { icon: 'more', label: '메뉴 열기', disabled: true, expanded: false },
    }).success,
    true,
  );
  for (const invalid of [
    { tab: '', button: null },
    { tab: 'bunch', button: { icon: 'share', label: '공유' } },
    { tab: 'bunch', button: { icon: 'add', label: '' } },
    { tab: 'bunch', button: { icon: 'add', label: '번들 만들기', color: 'red' } },
  ]) {
    assert.equal(setNativeFloatingButtonParamsSchema.safeParse(invalid).success, false);
  }
});

void test('고른 사진 정보는 UTC 오프셋(-12:00~+14:00)과 원본 유형이 맞을 때만 받는다', () => {
  const parse = (value: unknown) => pickedPhotoSchema.safeParse(value).success;
  assert.equal(parse({ id: 'p1', capturedUtcOffset: '+09:00', sourceType: 'CAMERA' }), true);
  assert.equal(parse({ id: 'p1', capturedUtcOffset: '-12:00', sourceType: 'UNKNOWN' }), true);
  assert.equal(parse({ id: 'p1', capturedUtcOffset: '+14:00', sourceType: 'SAVED_IMAGE' }), true);
  assert.equal(parse({ id: 'p1', sourceType: 'SCREENSHOT' }), true);
  // 이전 쉘은 두 값을 보내지 않음
  assert.equal(parse({ id: 'p1' }), true);
  assert.equal(parse({ id: 'p1', capturedUtcOffset: '+14:30' }), false);
  assert.equal(parse({ id: 'p1', capturedUtcOffset: '-12:30' }), false);
  assert.equal(parse({ id: 'p1', capturedUtcOffset: '+9:00' }), false);
  assert.equal(parse({ id: 'p1', capturedUtcOffset: '+09:60' }), false);
  assert.equal(parse({ id: 'p1', sourceType: 'GALLERY' }), false);
});

void test('탭 알림은 정해진 종류와 보낸 탭만 받는다', () => {
  const parse = (value: unknown) => nativeTabEventSchema.safeParse(value).success;
  assert.equal(parse({ type: 'meChanged', from: 'bunch' }), true);
  assert.equal(parse({ type: 'loggedOut', from: 'bunch' }), false);
  assert.equal(parse({ type: 'meChanged', from: '' }), false);
  assert.equal(parse({ type: 'meChanged', from: 'bunch', extra: 1 }), false);
});

void test('Apple 재인증 결과는 비지 않은 4096자 이하 인증 코드이거나 cancelled다', () => {
  const ok = (value: unknown) => appleAuthorizationResultSchema.safeParse(value).success;
  assert.equal(ok({ status: 'success', authorizationCode: 'code' }), true);
  assert.equal(ok({ status: 'cancelled' }), true);
  assert.equal(ok({ status: 'success', authorizationCode: '' }), false);
  assert.equal(ok({ status: 'success', authorizationCode: 'a'.repeat(4097) }), false);
  assert.equal(ok({ status: 'success' }), false);
});

void test('탭 바 표시 알림은 탭 ID와 표시 여부가 있어야 한다', () => {
  const ok = (value: unknown) => nativeTabBarVisibilitySchema.safeParse(value).success;
  assert.equal(ok({ tab: 'feed', visible: true }), true);
  assert.equal(ok({ tab: '', visible: true }), false);
  assert.equal(ok({ tab: 'feed' }), false);
  assert.equal(ok({ tab: 'feed', visible: 'true' }), false);
});

void test('네이티브 토스트는 정해진 형태만 받는다', () => {
  const valid = {
    tab: 'bunch',
    id: 't1',
    message: '번치로 전환했어요.',
    duration: 3000,
    fullWidth: true,
  };
  assert.equal(showNativeToastParamsSchema.safeParse(valid).success, true);
  assert.equal(
    showNativeToastParamsSchema.safeParse({
      ...valid,
      icon: 'success',
      action: { label: '되돌리기' },
      duration: null,
    }).success,
    true,
  );
  for (const invalid of [
    { ...valid, message: '' },
    { ...valid, message: '가'.repeat(201) },
    { ...valid, icon: 'error' },
    { ...valid, action: { label: '되돌리기', href: 'javascript:alert(1)' } },
    { ...valid, duration: 0 },
    { ...valid, duration: 1.5 },
    { ...valid, color: 'red' },
  ]) {
    assert.equal(showNativeToastParamsSchema.safeParse(invalid).success, false);
  }
  assert.equal(nativeToastActionSchema.safeParse({ tab: 'bunch', id: 't1' }).success, true);
  assert.equal(nativeToastActionSchema.safeParse({ tab: 'bunch' }).success, false);
});

void test('푸시 알림은 종류·수신함 번치와 양의 정수 ID만 받고 알림 ID는 없으면 null이다', () => {
  const parse = (value: unknown) => pushOpenSchema.safeParse(value).success;
  const target = {
    kind: 'BUNDLE_COMMENTS',
    bunchId: 42,
    bundleId: 305,
    targetBunchId: 77,
    commentId: 912,
  };
  assert.equal(parse({ target, notificationId: 801 }), true);
  assert.equal(parse({ target: { kind: 'MEMBERS', bunchId: 42 }, notificationId: null }), true);
  assert.equal(parse({ target: { ...target, bunchId: 0 }, notificationId: 801 }), false);
  assert.equal(parse({ target: { ...target, commentId: '912' }, notificationId: 801 }), false);
  assert.equal(parse({ target: { ...target, kind: '' }, notificationId: 801 }), false);
  // 쉘이 아는 필드만 골라 보내므로 모르는 필드는 거절
  assert.equal(parse({ target: { ...target, parentCommentId: null }, notificationId: 801 }), false);
  assert.equal(parse({ target, notificationId: 801, extra: 1 }), false);
});

void test('탭 꾹 누르기는 탭 ID(1~32자)만 받는다', () => {
  const parse = (value: unknown) => nativeTabLongPressSchema.safeParse(value).success;
  assert.equal(parse({ tab: 'bunch' }), true);
  assert.equal(parse({ tab: '' }), false);
  assert.equal(parse({ tab: 'x'.repeat(33) }), false);
  assert.equal(parse({ tab: 'bunch', index: 2 }), false);
});

void test('키보드 알림은 덮는 높이와 시간만 받음', () => {
  const parse = (value: unknown) => nativeKeyboardSchema.safeParse(value).success;
  assert.equal(parse({ height: 336, duration: 250 }), true);
  assert.equal(parse({ height: 0, duration: 250 }), true);
  assert.equal(parse({ height: -1, duration: 250 }), false);
  assert.equal(parse({ height: 336, duration: 5000 }), false);
  assert.equal(parse({ height: 336, duration: 250, screenY: 500 }), false);
});

void test('쉘 업로드 stored 이벤트는 사진 상태만 받고 저장소 주소·서명 헤더는 받지 않는다', () => {
  const base = {
    type: 'stored',
    uploadBatchId: '0f8fad5b-d9cb-469f-a165-70867728950e',
    id: 'photo-a-1',
  };
  const uploadId = '6f1c2b8e-1d2a-4c3b-9e4f-5a6b7c8d9e0f';
  assert.equal(
    pickedPhotoUploadSchema.safeParse({ ...base, upload: { status: 'PRESIGNED', uploadId } })
      .success,
    true,
  );
  assert.equal(
    pickedPhotoUploadSchema.safeParse({
      ...base,
      upload: { status: 'READY', photoId: 7, result: 'ALREADY_UPLOADED' },
    }).success,
    true,
  );
  assert.equal(
    pickedPhotoUploadSchema.safeParse({
      ...base,
      upload: { status: 'PRESIGNED', uploadId, presignedUrl: 'https://r2.example/x' },
    }).success,
    false,
  );
  assert.equal(
    pickedPhotoUploadSchema.safeParse({ ...base, upload: { status: 'DONE' } }).success,
    false,
  );
});
