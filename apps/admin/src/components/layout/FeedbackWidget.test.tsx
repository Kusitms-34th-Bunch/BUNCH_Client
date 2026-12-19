import type * as designSystem from '@app/design-system';
import { toast } from '@app/design-system';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearFeedbackSession, WIDGET_SHA256 } from './feedbackWidgetLoader';

vi.mock('@app/design-system', async (importOriginal) => ({
  ...(await importOriginal<typeof designSystem>()),
  toast: vi.fn(),
}));

const ENDPOINT = 'https://feedback.test/feedback';
const SESSION = {
  token: 'joined-token',
  user: { id: 'u1', name: '팀원', email: '' },
  services: [{ serviceId: 'admin', serviceName: 'BUNCH 어드민', role: 'member' }],
  expiresAt: '2999-01-01T00:00:00Z',
};
type MountOptions = { endpoint: string; session: unknown; onClose: (reason: string) => void };
type Probe = { mounts: MountOptions[]; unmounts: number };
// 위젯 대신 불러올 모듈: mount 호출을 기록
// 실제 위젯처럼 버튼을 body에 따로, 다음 틱에 그림
const WIDGET_SOURCE = `export const mount = (options) => {
  globalThis.feedbackProbe.mounts.push(options);
  const fab = document.createElement('button');
  fab.type = 'button';
  fab.dataset.impakersFab = '';
  fab.textContent = '피드백 메뉴';
  setTimeout(() => document.body.appendChild(fab));
  return () => { fab.remove(); globalThis.feedbackProbe.unmounts += 1; };
};`;

const probe = () => (globalThis as unknown as { feedbackProbe: Probe }).feedbackProbe;
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const widgetResponse = () => new Response(WIDGET_SOURCE, { status: 200 });
const hexBytes = (hex: string) =>
  new Uint8Array(hex.match(/../g)?.map((byte) => Number.parseInt(byte, 16)) ?? []).buffer;

// 주소는 모듈을 불러올 때 읽으므로 env를 바꾼 뒤 새로 불러옴(받아 둔 위젯 모듈도 비움)
async function renderWidget(endpoint = ENDPOINT) {
  vi.stubEnv('VITE_FEEDBACK_ENDPOINT', endpoint);
  vi.resetModules();
  const { FeedbackWidget } = await import('./FeedbackWidget');
  return render(<FeedbackWidget />);
}

const fill = (name: string, code: string) => {
  fireEvent.change(screen.getByLabelText('이름'), { target: { value: name } });
  fireEvent.change(screen.getByLabelText('서비스 코드'), { target: { value: code } });
};
const trustWidget = () =>
  vi.spyOn(crypto.subtle, 'digest').mockResolvedValue(hexBytes(WIDGET_SHA256));

beforeEach(() => {
  localStorage.clear();
  (globalThis as unknown as { feedbackProbe: Probe }).feedbackProbe = { mounts: [], unmounts: 0 };
  URL.createObjectURL = vi.fn(() => `data:text/javascript,${encodeURIComponent(WIDGET_SOURCE)}`);
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.mocked(toast).mockClear();
});

describe('FeedbackWidget', () => {
  it('주소가 없는 빌드는 아무것도 그리지 않는다', async () => {
    const { container } = await renderWidget('');
    expect(container).toBeEmptyDOMElement();
  });

  it('코드가 틀리면 코드 칸에, 연결 실패는 폼에 알리고 다시 보낼 수 있다', async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json(403, { message: '서비스 코드가 맞지 않아요' }))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', fetchMock);
    await renderWidget();

    fireEvent.click(screen.getByRole('button', { name: '피드백 참여' }));
    expect(screen.getByLabelText('이름')).toHaveFocus();
    const submit = screen.getByRole('button', { name: '참여하기' });
    expect(submit).toBeDisabled();
    fill(' 팀원 ', 'wrong');
    fireEvent.click(submit);
    expect(await screen.findByText('서비스 코드가 맞지 않아요')).toBeInTheDocument();
    expect(screen.getByLabelText('서비스 코드')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('서비스 코드')).toHaveFocus();
    expect(JSON.parse(fetchMock.mock.calls[0]?.[1]?.body as string)).toEqual({
      name: '팀원',
      code: 'wrong',
    });

    fireEvent.click(screen.getByRole('button', { name: '참여하기' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('잠시 후 다시 시도해 주세요');
    expect(screen.getByLabelText('서비스 코드')).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: '참여하기' })).toBeEnabled();
  });

  it('참여 요청 중에 화면이 사라지면(로그아웃) 늦게 온 응답을 저장하지 않는다', async () => {
    let respond: (response: Response) => void = () => {};
    const fetchMock = vi.fn<typeof fetch>(
      () => new Promise<Response>((resolve) => (respond = resolve)),
    );
    vi.stubGlobal('fetch', fetchMock);
    const { unmount } = await renderWidget();
    fireEvent.click(screen.getByRole('button', { name: '피드백 참여' }));
    fill('팀원', 'right-code');
    fireEvent.click(screen.getByRole('button', { name: '참여하기' }));

    unmount();
    expect(fetchMock.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    respond(json(200, SESSION));
    // 응답 처리(json 읽기)가 끝날 때까지 한 틱 기다림
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(localStorage.getItem('bunch-feedback-session')).toBeNull();
  });

  it('참여 요청 중에 로그아웃·만료로 지워지면 화면이 남아 있어도 응답을 저장하지 않는다', async () => {
    let respond: (response: Response) => void = () => {};
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(() => new Promise<Response>((resolve) => (respond = resolve))),
    );
    await renderWidget();
    // 위젯과 같은 모듈(renderWidget이 새로 불러온 것)의 지우기
    const loader = await import('./feedbackWidgetLoader');
    fireEvent.click(screen.getByRole('button', { name: '피드백 참여' }));
    fill('팀원', 'right-code');
    fireEvent.click(screen.getByRole('button', { name: '참여하기' }));

    loader.clearFeedbackSession();
    respond(json(200, SESSION));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(localStorage.getItem('bunch-feedback-session')).toBeNull();
  });

  it('저장소 접근이 막혀도 참여 지우기는 오류를 내지 않는다(로그아웃 이동 보장)', () => {
    const denied = () => {
      throw new DOMException('denied', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: denied, setItem: denied, removeItem: denied });
    expect(() => clearFeedbackSession()).not.toThrow();
  });

  it('Esc로 폼을 닫으면 참여 버튼으로 초점이 돌아간다', async () => {
    await renderWidget();
    fireEvent.click(screen.getByRole('button', { name: '피드백 참여' }));
    // 한글 조합을 취소하는 Esc로는 닫지 않음
    fireEvent.keyDown(document, { key: 'Escape', isComposing: true });
    expect(screen.getByRole('form', { name: '화면 피드백 참여' })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(await screen.findByRole('button', { name: '피드백 참여' })).toHaveFocus();
  });

  it('참여하면 확인한 위젯을 붙이고, 숨기면 다시 열고, 로그아웃하면 참여를 지운다', async () => {
    trustWidget();
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(json(200, SESSION))
      .mockImplementation(() => Promise.resolve(widgetResponse()));
    vi.stubGlobal('fetch', fetchMock);
    await renderWidget();

    fireEvent.click(screen.getByRole('button', { name: '피드백 참여' }));
    fill('팀원', 'right-code');
    fireEvent.click(screen.getByRole('button', { name: '참여하기' }));
    await waitFor(() => expect(probe().mounts).toHaveLength(1));
    expect(fetchMock.mock.calls[1]?.[0]).toBe(`${ENDPOINT}/widget.js`);
    expect(fetchMock.mock.calls[1]?.[1]?.headers).toEqual({
      Authorization: 'Bearer joined-token',
      'X-Service-Id': 'admin',
    });
    expect(probe().mounts[0]).toMatchObject({ endpoint: ENDPOINT, session: SESSION });
    // 로더 버튼은 사라지고 초점은 붙은 위젯 버튼으로
    await waitFor(() => expect(screen.getByRole('button', { name: '피드백 메뉴' })).toHaveFocus());
    expect(
      screen.queryByRole('button', { name: /피드백 (참여|열기|불러오는 중)/ }),
    ).not.toBeInTheDocument();

    act(() => probe().mounts[0]?.onClose('hide'));
    const reopen = await screen.findByRole('button', { name: '피드백 열기' });
    expect(reopen).toHaveFocus();
    expect(probe().unmounts).toBe(1);

    // 다시 열면 받아 둔 모듈의 mount만 다시 부름
    fireEvent.click(reopen);
    await waitFor(() => expect(probe().mounts).toHaveLength(2));
    expect(fetchMock).toHaveBeenCalledTimes(2);

    localStorage.setItem('impakers-debug-user-data', '{}');
    act(() => probe().mounts[1]?.onClose('logout'));
    expect(await screen.findByRole('button', { name: '피드백 참여' })).toBeInTheDocument();
    expect(localStorage.getItem('bunch-feedback-session')).toBeNull();
    expect(localStorage.getItem('impakers-debug-user-data')).toBeNull();
  });

  it('직접 연 위젯을 불러오지 못하면 알리고 「피드백 열기」로 초점을 되돌린다', async () => {
    localStorage.setItem('bunch-feedback-session', JSON.stringify(SESSION));
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(new Response('', { status: 503 })),
    );
    await renderWidget();
    fireEvent.click(await screen.findByRole('button', { name: '피드백 열기' }));
    expect(screen.getByRole('status')).toHaveTextContent('피드백 불러오는 중');

    await waitFor(() => expect(screen.getByRole('button', { name: '피드백 열기' })).toHaveFocus());
    expect(screen.getByRole('status')).toHaveTextContent('');
    expect(toast).toHaveBeenCalledWith('피드백 위젯을 불러오지 못했어요.');
  });

  it('받은 위젯이 고정한 해시와 다르면 실행하지 않고 알린다', async () => {
    localStorage.setItem('bunch-feedback-session', JSON.stringify(SESSION));
    vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(widgetResponse()));
    await renderWidget();

    expect(await screen.findByRole('button', { name: '피드백 열기' })).toBeInTheDocument();
    expect(toast).toHaveBeenCalledWith('피드백 위젯을 불러오지 못했어요.');
    expect(probe().mounts).toHaveLength(0);
  });

  it.each([401, 403])(
    '참여가 만료됐으면(%i) 참여를 지우고 알림·초점 이동 없이 참여 버튼으로 돌아간다',
    async (status) => {
      localStorage.setItem('bunch-feedback-session', JSON.stringify(SESSION));
      vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockResolvedValue(new Response('', { status })));
      await renderWidget();

      expect(screen.getByRole('status')).toHaveTextContent('피드백 불러오는 중');
      const button = await screen.findByRole('button', { name: '피드백 참여' });
      expect(button).not.toHaveFocus();
      expect(localStorage.getItem('bunch-feedback-session')).toBeNull();
      expect(toast).not.toHaveBeenCalled();
    },
  );

  it('저장한 참여의 기한이 지났으면 요청 없이 참여 버튼을 그린다', async () => {
    localStorage.setItem(
      'bunch-feedback-session',
      JSON.stringify({ ...SESSION, expiresAt: '2000-01-01T00:00:00Z' }),
    );
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal('fetch', fetchMock);
    await renderWidget();

    expect(screen.getByRole('button', { name: '피드백 참여' })).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
