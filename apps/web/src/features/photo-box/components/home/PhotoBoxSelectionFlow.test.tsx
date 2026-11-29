import type * as DesignSystem from '@app/design-system';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type {
  PhotoBoxActions,
  PhotoBoxData,
  PhotoBoxPhoto,
  PhotoBoxState,
  SaveResult,
} from '@/shared/lib/photos/types';
import { PHOTO_BOX_MESSAGES } from '../../constants/messages';
import { photoBoxFixture } from '../../fixtures/photoBox.fixture';
import { MissingPhotosError } from '../../lib/missingPhotos';
import { MAX_BUNDLE_PHOTOS } from '../../lib/photoActions';
import { PhotoBoxScreen } from './PhotoBoxScreen';

// 끌기 라이브러리의 알림 영역(aria-live=assertive)도 status role이라 사진함 상태 안내만 골라냄
const pageStatus = () =>
  screen
    .getAllByRole('status')
    .find((element) => element.getAttribute('aria-live') !== 'assertive')!;

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
// 로티 재생 라이브러리는 모양을 검증하지 않으므로 mock
vi.mock('@/shared/lib/lottieLight', () => ({ LottieLight: () => <span data-testid="lottie" /> }));

type ToastArgs = Parameters<typeof DesignSystem.toast>;
const toast = vi.fn<(..._args: ToastArgs) => void>();
// 토스트 표시는 DS의 `toast()` 담당이라 호출 인자만 확인
vi.mock('@app/design-system', async (importOriginal) => ({
  ...(await importOriginal<typeof DesignSystem>()),
  toast: (...args: ToastArgs) => toast(...args),
}));

// 사진 저장 권한 안내의 「설정으로 이동」이 쉘의 설정 열기를 부르는지만 확인
const openAppSettings = vi.hoisted(() => vi.fn<() => Promise<void>>());
vi.mock('@/shared/bridge/client', () => ({
  isNativeShell: () => false,
  photoUploadBridge: { openAppSettings },
}));

const savePhotos = vi.fn<PhotoBoxActions['savePhotos']>();
const deletePhotos = vi.fn<PhotoBoxActions['deletePhotos']>();
const refreshPhotos = vi.fn<PhotoBoxActions['refreshPhotos']>(() => Promise.resolve());
const actions: PhotoBoxActions = {
  savePhotos,
  deletePhotos,
  changePhotoDates: () => Promise.resolve(),
  refreshPhotos,
};

const ready = (data: PhotoBoxData = photoBoxFixture): PhotoBoxState => ({ kind: 'ready', data });

const photoButtons = () =>
  screen.queryAllByRole('button').filter((button) => button.hasAttribute('aria-pressed'));

const bulk = (count: number, uploaderIds: string[] = ['eunwoo']): PhotoBoxPhoto[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `bulk-${index}`,
    src: `/bulk-${index}.jpg`,
    alt: `사진 ${index}`,
    takenAt: '2026-09-27T10:00',
    uploadedAt: '2026-10-01T00:00:00',
    uploaderIds,
    usedInDraftBundle: false,
    status: 'ready',
  }));

const dataWith = (photos: PhotoBoxPhoto[], viewer = photoBoxFixture.viewer): PhotoBoxData => ({
  ...photoBoxFixture,
  viewer,
  photos,
});

const renderScreen = (state: PhotoBoxState, props = {}) =>
  render(<PhotoBoxScreen state={state} actions={actions} currentYear={2026} {...props} />);

const startSelecting = async (user: ReturnType<typeof userEvent.setup>, count: number) => {
  await user.click(screen.getByRole('button', { name: '선택' }));
  // 많이 고르는 시나리오가 있어 userEvent 대신 fireEvent로 빠르게 처리
  for (const button of photoButtons().slice(0, count)) fireEvent.click(button);
};

const runMenu = async (user: ReturnType<typeof userEvent.setup>, name: string) => {
  await user.click(screen.getByRole('button', { name: '메뉴 열기' }));
  await user.click(screen.getByRole('menuitem', { name }));
};

beforeEach(() => {
  toast.mockClear();
  openAppSettings.mockReset().mockResolvedValue(undefined);
  savePhotos.mockReset();
  deletePhotos.mockReset();
  savePhotos.mockImplementation((ids) => Promise.resolve({ savedIds: ids, failedIds: [] }));
  deletePhotos.mockResolvedValue({ removedCount: 0 });
});

describe('저장', () => {
  it('확인 없이 고른 순서대로 저장하고 끝나면 완료 토스트와 함께 선택 모드를 끝낸다', async () => {
    const user = userEvent.setup();
    renderScreen(ready(dataWith(bulk(3))));
    await startSelecting(user, 3);
    const order = photoButtons().map(
      (button) => button.getAttribute('aria-label') ?? button.textContent,
    );
    expect(order.length).toBe(3);

    await runMenu(user, '저장');

    expect(savePhotos).toHaveBeenCalledTimes(1);
    expect(savePhotos.mock.calls[0]?.[0]).toEqual(['bulk-0', 'bulk-1', 'bulk-2']);
    await waitFor(() => expect(toast).toHaveBeenCalledWith(PHOTO_BOX_MESSAGES.saveDone));
    expect(screen.getByRole('button', { name: '선택' })).toBeTruthy();
  });

  it('저장하는 동안 안내를 읽어 주고 「⋯」를 끄며 사진을 더 고를 수 없다', async () => {
    const user = userEvent.setup();
    let finish!: (_result: SaveResult) => void;
    savePhotos.mockReturnValue(new Promise<SaveResult>((resolve) => (finish = resolve)));
    renderScreen(ready(dataWith(bulk(3))));
    await startSelecting(user, 2);

    await runMenu(user, '저장');

    expect(pageStatus().textContent).toBe(PHOTO_BOX_MESSAGES.saving);
    // 저장 중 필터·사진은 inert라 키보드 선택도 불가
    expect(screen.getByRole('radiogroup', { name: '멤버 필터' }).closest('[inert]')).not.toBeNull();
    // 사진마다가 아닌 화면 전체 dim과 로딩(로티) 하나 표시
    await waitFor(() => expect(screen.getAllByTestId('lottie')).toHaveLength(1));
    expect(document.querySelector('.bg-overlay-dim-subtle')).not.toBeNull();
    // 포커스 유지를 위해 disabled 대신 aria-disabled로 차단
    expect(screen.getByRole('button', { name: '메뉴 열기' }).getAttribute('aria-disabled')).toBe(
      'true',
    );
    await user.click(photoButtons()[2]!);
    expect(photoButtons()[2]!.getAttribute('aria-pressed')).toBe('false');

    finish({ savedIds: ['bulk-0', 'bulk-1'], failedIds: [] });
    await waitFor(() => expect(pageStatus().textContent).not.toBe(PHOTO_BOX_MESSAGES.saving));
    expect(document.querySelector('.bg-overlay-dim-subtle')).toBeNull();
    expect(screen.getByRole('radiogroup', { name: '멤버 필터' }).closest('[inert]')).toBeNull();
  });

  it('일부만 저장하면 저장된 사진은 선택에서 빼고 실패한 사진만 남긴다', async () => {
    const user = userEvent.setup();
    savePhotos.mockResolvedValue({ savedIds: ['bulk-0'], failedIds: ['bulk-1', 'bulk-2'] });
    renderScreen(ready(dataWith(bulk(3))));
    await startSelecting(user, 3);

    await runMenu(user, '저장');

    await waitFor(() => expect(toast).toHaveBeenCalledWith(PHOTO_BOX_MESSAGES.saveFailedSome(2)));
    expect(screen.getByRole('button', { name: '취소' })).toBeTruthy();
    expect(photoButtons()[0]!.getAttribute('aria-pressed')).toBe('false');
    expect(photoButtons()[1]!.textContent).toContain('1번째 선택');
    expect(photoButtons()[2]!.textContent).toContain('2번째 선택');
  });

  it('전부 저장하지 못하면 오류 토스트를 띄우고 선택을 그대로 둔다', async () => {
    const user = userEvent.setup();
    savePhotos.mockResolvedValue({ savedIds: [], failedIds: ['bulk-0', 'bulk-1'] });
    renderScreen(ready(dataWith(bulk(3))));
    await startSelecting(user, 2);

    await runMenu(user, '저장');

    await waitFor(() => expect(toast).toHaveBeenCalledWith(PHOTO_BOX_MESSAGES.saveFailedAll));
    expect(screen.getByRole('radio', { name: '전체 (2)' })).toBeTruthy();
  });

  it('저장 요청이 예외로 끝나도 전부 실패로 다룬다', async () => {
    const user = userEvent.setup();
    savePhotos.mockRejectedValue(new Error('network'));
    renderScreen(ready(dataWith(bulk(3))));
    await startSelecting(user, 2);

    await runMenu(user, '저장');

    await waitFor(() => expect(toast).toHaveBeenCalledWith(PHOTO_BOX_MESSAGES.saveFailedAll));
    expect(screen.getByRole('radio', { name: '전체 (2)' })).toBeTruthy();
  });

  it('사진 저장 권한이 거부되어 있으면 실패 토스트 대신 설정 이동 창을 띄우고 선택을 유지한다', async () => {
    const user = userEvent.setup();
    savePhotos.mockResolvedValue({
      savedIds: [],
      failedIds: ['bulk-0', 'bulk-1'],
      blocked: 'denied',
    });
    renderScreen(ready(dataWith(bulk(3))));
    await startSelecting(user, 2);

    await runMenu(user, '저장');

    const dialog = await screen.findByRole('alertdialog');
    expect(within(dialog).getByText(PHOTO_BOX_MESSAGES.albumPermissionTitle)).toBeTruthy();
    expect(toast).not.toHaveBeenCalled();

    await user.click(within(dialog).getByRole('button', { name: '설정으로 이동' }));
    expect(openAppSettings).toHaveBeenCalledTimes(1);
    // 창이 닫히면 선택 모드와 고른 사진이 그대로 남아 있음
    await waitFor(() => expect(screen.getByRole('radio', { name: '전체 (2)' })).toBeTruthy());
  });

  it('앱이 아닌 브라우저에서는 저장할 수 없다는 토스트만 띄운다', async () => {
    const user = userEvent.setup();
    savePhotos.mockResolvedValue({
      savedIds: [],
      failedIds: ['bulk-0'],
      blocked: 'unavailable',
    });
    renderScreen(ready(dataWith(bulk(3))));
    await startSelecting(user, 1);

    await runMenu(user, '저장');

    await waitFor(() => expect(toast).toHaveBeenCalledWith(PHOTO_BOX_MESSAGES.saveUnavailable));
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });
});

describe('삭제 확인 창 문구(기능명세서 3.3.5)', () => {
  const admin = { memberId: 'eunwoo', isAdmin: true };
  const member = { memberId: 'eunwoo', isAdmin: false };
  // id가 겹치지 않게 접두사를 바꿔 사진 묶음을 만듦
  const group = (prefix: string, count: number, uploaderIds: string[]) =>
    bulk(count, uploaderIds).map((photo, index) => ({
      ...photo,
      id: `${prefix}-${index}`,
      uploadedAt: `2026-10-01T00:00:0${index}`,
    }));

  const IRREVERSIBLE = '삭제 이후에는 복구할 수 없어요.';
  const DRAFT_USED =
    '작성 중인 번들에 쓰인 사진도 있어요. 삭제하면 번들에서도 빠지고 복구할 수 없어요.';
  const inDraft = (photos: PhotoBoxPhoto[]) =>
    photos.map((photo) => ({ ...photo, usedInDraftBundle: true }));
  const cases: {
    name: string;
    viewer: typeof admin;
    photos: PhotoBoxPhoto[];
    title: string;
    lines: string[];
  }[] = [
    {
      name: '내가 올린 사진 한 장',
      viewer: member,
      photos: group('own', 1, ['eunwoo']),
      title: '이 사진을 삭제할까요?',
      lines: [IRREVERSIBLE],
    },
    {
      name: '내가 올린 사진 여러 장',
      viewer: member,
      photos: group('own', 3, ['eunwoo']),
      title: '선택한 사진 3장을 삭제할까요?',
      lines: [IRREVERSIBLE],
    },
    {
      name: '관리자가 다른 멤버가 올린 사진만',
      viewer: admin,
      photos: group('other', 2, ['gyeongjin']),
      title: '다른 멤버가 업로드한 사진이에요.',
      lines: [IRREVERSIBLE],
    },
    {
      name: '관리자가 내 사진과 다른 멤버 사진을 함께',
      viewer: admin,
      photos: [...group('own', 1, ['eunwoo']), ...group('other', 1, ['gyeongjin'])],
      title: '다른 멤버가 업로드한 사진이 포함되어 있어요.',
      lines: [IRREVERSIBLE],
    },
    {
      name: '함께 올린 사진만',
      viewer: member,
      photos: group('co', 2, ['eunwoo', 'gyeongjin']),
      title: '내가 올린 사진을 삭제할까요?',
      lines: ['사진은 그대로 유지되고, 업로더 목록에서 내 이름만 사라져요.'],
    },
    {
      name: '혼자 올린 사진과 함께 올린 사진이 섞임',
      viewer: member,
      photos: [...group('own', 3, ['eunwoo']), ...group('co', 2, ['eunwoo', 'gyeongjin'])],
      title: '선택한 사진 5장을 삭제할까요?',
      lines: [IRREVERSIBLE, '다른 멤버도 올린 사진 2장은 사진함에 남아요.'],
    },
    // 작성 중인 번들에 쓰인 사진이 사라지면 「복구할 수 없어요」 줄만 번들 안내로 바뀌고 줄은 덧붙지 않음(명세 3.3.5)
    {
      name: '작성 중인 번들에 쓰인 사진이 사라짐',
      viewer: member,
      photos: [...inDraft(group('own', 1, ['eunwoo'])), ...group('own2', 1, ['eunwoo'])],
      title: '선택한 사진 2장을 삭제할까요?',
      lines: [DRAFT_USED],
    },
    {
      name: '작성 중인 번들에 쓰인 사진과 함께 올린 사진이 섞임',
      viewer: member,
      photos: [...inDraft(group('own', 1, ['eunwoo'])), ...group('co', 1, ['eunwoo', 'gyeongjin'])],
      title: '선택한 사진 2장을 삭제할까요?',
      lines: [DRAFT_USED, '다른 멤버도 올린 사진 1장은 사진함에 남아요.'],
    },
    {
      name: '함께 올린 사진은 번들에 쓰여도 내 이름만 빠져 문구가 바뀌지 않음',
      viewer: member,
      photos: inDraft(group('co', 1, ['eunwoo', 'gyeongjin'])),
      title: '내가 올린 사진을 삭제할까요?',
      lines: ['사진은 그대로 유지되고, 업로더 목록에서 내 이름만 사라져요.'],
    },
  ];

  it.each(cases)('$name', async ({ viewer, photos, title, lines }) => {
    const user = userEvent.setup();
    renderScreen(ready(dataWith(photos, viewer)));
    await startSelecting(user, photos.length);

    await runMenu(user, '삭제');

    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText(title)).toBeTruthy();
    for (const line of lines) expect(dialog.textContent).toContain(line);
    expect(within(dialog).getByRole('button', { name: '삭제하기' })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: '취소' })).toBeTruthy();
  });
});

describe('삭제 중 사진이 사라진 경우', () => {
  it('서버가 아무것도 지우지 않고 사라진 사진을 알리면 그 사진만 선택에서 빼고 선택 모드를 유지한다', async () => {
    const user = userEvent.setup();
    deletePhotos.mockRejectedValue(new MissingPhotosError(['bulk-1']));
    renderScreen(ready(dataWith(bulk(3))));
    await startSelecting(user, 3);
    await runMenu(user, '삭제');

    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: '삭제하기' }),
    );

    await waitFor(() => expect(toast).toHaveBeenCalledWith(PHOTO_BOX_MESSAGES.selectionStale(1)));
    expect(toast).not.toHaveBeenCalledWith(PHOTO_BOX_MESSAGES.deleteFailed);
    // 3장 중 사라진 1장을 뺀 2장이 선택으로 남음
    expect(screen.getByRole('radio', { name: '전체 (2)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '취소' })).toBeTruthy();
    expect(photoButtons()[0]!.textContent).toContain('1번째 선택');
    expect(photoButtons()[1]!.getAttribute('aria-pressed')).toBe('false');
    expect(photoButtons()[2]!.textContent).toContain('2번째 선택');
  });

  it('고른 사진이 모두 사라졌으면 삭제 실패가 아니라 선택 해제를 알리고 선택 모드를 유지한다', async () => {
    const user = userEvent.setup();
    deletePhotos.mockRejectedValue(new MissingPhotosError(['bulk-0', 'bulk-1']));
    renderScreen(ready(dataWith(bulk(3))));
    await startSelecting(user, 2);
    await runMenu(user, '삭제');

    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: '삭제하기' }),
    );

    await waitFor(() => expect(toast).toHaveBeenCalledWith(PHOTO_BOX_MESSAGES.selectionStale(2)));
    expect(toast).not.toHaveBeenCalledWith(PHOTO_BOX_MESSAGES.deleteFailed);
    expect(screen.getByRole('button', { name: '취소' })).toBeTruthy();
  });

  it('서버가 사라진 사진을 알려 주지 않으면 일반 삭제 실패로 다루고 선택을 그대로 둔다', async () => {
    const user = userEvent.setup();
    deletePhotos.mockRejectedValue(new MissingPhotosError([]));
    renderScreen(ready(dataWith(bulk(3))));
    await startSelecting(user, 2);
    await runMenu(user, '삭제');

    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: '삭제하기' }),
    );

    await waitFor(() => expect(toast).toHaveBeenCalledWith(PHOTO_BOX_MESSAGES.deleteFailed));
    expect(screen.getByRole('radio', { name: '전체 (2)' })).toBeTruthy();
  });
});

describe('번들 만들기', () => {
  it('1~20장이면 확인 창 없이 고른 순서를 바로 넘긴다', async () => {
    const user = userEvent.setup();
    const onCreateBundle = vi.fn();
    renderScreen(ready(dataWith(bulk(3))), { onCreateBundle });
    await startSelecting(user, 2);

    await runMenu(user, '번들 만들기');

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(onCreateBundle).toHaveBeenCalledWith(['bulk-0', 'bulk-1']);
  });

  it('21장 이상이면 확인 창 없이 안내 토스트를 띄우고 선택을 유지한다', async () => {
    const user = userEvent.setup();
    renderScreen(ready(dataWith(bulk(MAX_BUNDLE_PHOTOS + 1))));
    await startSelecting(user, MAX_BUNDLE_PHOTOS + 1);

    await runMenu(user, '번들 만들기');

    expect(toast).toHaveBeenCalledWith(PHOTO_BOX_MESSAGES.bundleTooMany);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('radio', { name: `전체 (${MAX_BUNDLE_PHOTOS + 1})` })).toBeTruthy();
  });
});

describe('삭제', () => {
  it('확인 창에서 「취소」를 누르면 지우지 않는다', async () => {
    const user = userEvent.setup();
    renderScreen(ready(dataWith(bulk(3))));
    await startSelecting(user, 2);

    await runMenu(user, '삭제');
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText('선택한 사진 2장을 삭제할까요?')).toBeTruthy();
    expect(within(dialog).getByText('삭제 이후에는 복구할 수 없어요.')).toBeTruthy();
    // 되돌릴 수 없는 동작이라 처음 포커스는 「취소」(overlay가 다음 렌더에 열어 초점이 늦게 옮겨짐)
    await waitFor(() =>
      expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: '취소' })),
    );

    await user.click(within(dialog).getByRole('button', { name: '취소' }));

    expect(deletePhotos).not.toHaveBeenCalled();
    expect(screen.getByRole('radio', { name: '전체 (2)' })).toBeTruthy();
  });

  it('「삭제하기」를 누르면 지우고 사라진 장수를 알린 뒤 선택 모드를 끝낸다', async () => {
    const user = userEvent.setup();
    deletePhotos.mockResolvedValue({ removedCount: 2 });
    renderScreen(ready(dataWith(bulk(3))));
    await startSelecting(user, 2);
    await runMenu(user, '삭제');

    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: '삭제하기' }),
    );

    expect(deletePhotos).toHaveBeenCalledWith(['bulk-0', 'bulk-1']);
    await waitFor(() => expect(toast).toHaveBeenCalledWith(PHOTO_BOX_MESSAGES.deleteDone(2)));
    expect(screen.getByRole('button', { name: '선택' })).toBeTruthy();
    // 눌렀던 메뉴·선택 칸이 사라지므로 초점은 body가 아니라 화면 제목으로 감
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 })),
    );
  });

  it('사라진 사진이 0장이면 토스트를 띄우지 않는다', async () => {
    const user = userEvent.setup();
    deletePhotos.mockResolvedValue({ removedCount: 0 });
    renderScreen(ready(dataWith(bulk(3))));
    await startSelecting(user, 1);
    await runMenu(user, '삭제');

    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: '삭제하기' }),
    );

    await waitFor(() => expect(screen.getByRole('button', { name: '선택' })).toBeTruthy());
    expect(toast).not.toHaveBeenCalled();
    // 사라진 사진이 0장이어도 선택 모드는 끝나므로 초점은 화면 제목으로 감
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { level: 1 })),
    );
  });

  it('일반 멤버가 다른 멤버 사진을 섞어 고르면 지우지 않고 안내한다', async () => {
    const user = userEvent.setup();
    const data = dataWith(bulk(3, ['gyeongjin']), { memberId: 'hyochan', isAdmin: false });
    renderScreen(ready(data));
    await startSelecting(user, 2);

    await runMenu(user, '삭제');

    expect(toast).toHaveBeenCalledWith(PHOTO_BOX_MESSAGES.deleteForbidden);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(deletePhotos).not.toHaveBeenCalled();
  });

  it('일반 멤버도 내가 올린 사진은 확인 창으로 지울 수 있다', async () => {
    const user = userEvent.setup();
    const data = dataWith(bulk(3, ['hyochan']), { memberId: 'hyochan', isAdmin: false });
    renderScreen(ready(data));
    await startSelecting(user, 1);

    await runMenu(user, '삭제');

    expect(screen.getByRole('alertdialog')).toBeTruthy();
  });
});

describe('선택 중 사진이 사라진 경우', () => {
  it('실행하지 않고 선택에서 뺀 뒤 목록을 다시 받고 안내하며 선택 모드는 유지한다', async () => {
    const user = userEvent.setup();
    const { rerender } = renderScreen(ready(dataWith(bulk(3))));
    await startSelecting(user, 3);

    // 다른 멤버가 지워서 목록이 새로 불러와졌다고 가정
    rerender(
      <PhotoBoxScreen
        state={ready(dataWith(bulk(3).filter((photo) => photo.id !== 'bulk-1')))}
        actions={actions}
        currentYear={2026}
      />,
    );
    // 다시 받기가 끝나기 전에는 안내하지 않음
    let finishRefresh = () => {};
    refreshPhotos.mockImplementationOnce(
      () => new Promise<void>((resolve) => (finishRefresh = resolve)),
    );
    await runMenu(user, '저장');

    expect(savePhotos).not.toHaveBeenCalled();
    expect(refreshPhotos).toHaveBeenCalledTimes(1);
    expect(toast).not.toHaveBeenCalledWith(PHOTO_BOX_MESSAGES.selectionStale(1));
    finishRefresh();
    await waitFor(() => expect(toast).toHaveBeenCalledWith(PHOTO_BOX_MESSAGES.selectionStale(1)));
    expect(screen.getByRole('button', { name: '취소' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: '전체 (2)' })).toBeTruthy();
    expect(photoButtons()[0]!.textContent).toContain('1번째 선택');
    expect(photoButtons()[1]!.textContent).toContain('2번째 선택');
  });
});

describe('저장·삭제 중 안전장치', () => {
  it('저장 중 「취소」로 선택 모드를 끝내면 늦게 온 결과는 선택과 토스트에 반영하지 않는다', async () => {
    const user = userEvent.setup();
    let finish!: (_result: SaveResult) => void;
    savePhotos.mockReturnValue(new Promise<SaveResult>((resolve) => (finish = resolve)));
    renderScreen(ready(dataWith(bulk(3))));
    await startSelecting(user, 2);
    await runMenu(user, '저장');

    await user.click(screen.getByRole('button', { name: '취소' }));
    finish({ savedIds: ['bulk-0'], failedIds: ['bulk-1'] });

    await waitFor(() => expect(screen.getByRole('button', { name: '선택' })).toBeTruthy());
    expect(toast).not.toHaveBeenCalled();
    // 선택 모드 재진입 시 이전 선택 없이 바로 선택 가능
    await user.click(screen.getByRole('button', { name: '선택' }));
    expect(screen.getByRole('radio', { name: '전체' })).toBeTruthy();
    await user.click(photoButtons()[0]!);
    expect(photoButtons()[0]!.getAttribute('aria-pressed')).toBe('true');
  });

  it('삭제는 응답을 기다리지 않고 바로 선택 모드를 끝내며 화면을 덮지 않고, 끝나면 사라진 장수를 알린다', async () => {
    const user = userEvent.setup();
    let finish!: (_result: { removedCount: number }) => void;
    deletePhotos.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    renderScreen(ready(dataWith(bulk(3))));
    await startSelecting(user, 2);
    await runMenu(user, '삭제');

    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: '삭제하기' }),
    );

    expect(screen.queryByTestId('lottie')).toBeNull();
    expect(screen.getByRole('button', { name: '선택' })).toBeTruthy();
    expect(toast).not.toHaveBeenCalled();

    finish({ removedCount: 2 });
    await waitFor(() => expect(toast).toHaveBeenCalledWith(PHOTO_BOX_MESSAGES.deleteDone(2)));
  });

  it('삭제 요청이 실패하면 오류 토스트를 띄우고 고른 선택을 되살린다', async () => {
    const user = userEvent.setup();
    deletePhotos.mockRejectedValue(new Error('network'));
    renderScreen(ready(dataWith(bulk(3))));
    await startSelecting(user, 2);
    await runMenu(user, '삭제');

    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: '삭제하기' }),
    );

    await waitFor(() => expect(toast).toHaveBeenCalledWith(PHOTO_BOX_MESSAGES.deleteFailed));
    expect(screen.getByRole('button', { name: '취소' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: '전체 (2)' })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: '메뉴 열기' }).getAttribute('aria-disabled'),
    ).toBeNull();
  });

  it('삭제가 늦게 실패해도 그 사이 새로 시작한 선택은 덮지 않는다', async () => {
    const user = userEvent.setup();
    let fail!: (_error: Error) => void;
    deletePhotos.mockReturnValue(new Promise((_, reject) => (fail = reject)));
    renderScreen(ready(dataWith(bulk(3))));
    await startSelecting(user, 1);
    await runMenu(user, '삭제');
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: '삭제하기' }),
    );

    await startSelecting(user, 0);
    await user.click(photoButtons()[2]!);
    fail(new Error('network'));

    await waitFor(() => expect(toast).toHaveBeenCalledWith(PHOTO_BOX_MESSAGES.deleteFailed));
    expect(photoButtons()[2]!.getAttribute('aria-pressed')).toBe('true');
    expect(photoButtons()[0]!.getAttribute('aria-pressed')).toBe('false');
  });
});

describe('관리자 삭제와 확인 창 시점의 사라진 사진', () => {
  it('관리자는 다른 멤버가 올린 사진도 확인 창을 거쳐 지울 수 있다', async () => {
    const user = userEvent.setup();
    deletePhotos.mockResolvedValue({ removedCount: 2 });
    renderScreen(ready(dataWith(bulk(3, ['gyeongjin']), { memberId: 'eunwoo', isAdmin: true })));
    await startSelecting(user, 2);

    await runMenu(user, '삭제');
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: '삭제하기' }),
    );

    expect(deletePhotos).toHaveBeenCalledWith(['bulk-0', 'bulk-1']);
    expect(toast).not.toHaveBeenCalledWith(PHOTO_BOX_MESSAGES.deleteForbidden);
  });

  it('확인 창을 연 뒤 고른 사진이 사라졌으면 「삭제하기」를 눌러도 지우지 않고 안내한다', async () => {
    const user = userEvent.setup();
    const { rerender } = renderScreen(ready(dataWith(bulk(3))));
    await startSelecting(user, 2);
    await runMenu(user, '삭제');

    rerender(
      <PhotoBoxScreen
        state={ready(dataWith(bulk(3).filter((photo) => photo.id !== 'bulk-0')))}
        actions={actions}
        currentYear={2026}
      />,
    );
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: '삭제하기' }),
    );

    expect(deletePhotos).not.toHaveBeenCalled();
    await waitFor(() => expect(toast).toHaveBeenCalledWith(PHOTO_BOX_MESSAGES.selectionStale(1)));
    expect(screen.getByRole('button', { name: '취소' })).toBeTruthy();
  });
});
