import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Drawer } from './Drawer';

afterEach(cleanup);

const Example = ({
  onOpenChange = () => {},
  closeOnClick,
}: {
  onOpenChange?: (_open: boolean) => void;
  closeOnClick?: () => void;
}) => {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<'detail' | 'reports'>('detail');
  return (
    <>
      <button onClick={() => setOpen(true)}>경진 행</button>
      <Drawer.Root
        open={open}
        onOpenChange={(next) => {
          onOpenChange(next);
          setOpen(next);
        }}
      >
        <Drawer.Content data-testid="drawer">
          {view === 'detail' ? (
            <Drawer.Header
              key="detail"
              title="경진"
              close={{ label: '닫기', onClick: closeOnClick }}
            />
          ) : (
            <Drawer.Header
              key="reports"
              title="신고 내역"
              back={{ label: '회원 상세로', onClick: () => setView('detail') }}
              close={{ label: '닫기' }}
            />
          )}
          <Drawer.Body>
            {view === 'detail' ? (
              <button onClick={() => setView('reports')}>신고 목록 보기</button>
            ) : (
              <p>신고 3건</p>
            )}
          </Drawer.Body>
          <Drawer.Footer>
            <button>30일 정지하기</button>
          </Drawer.Footer>
        </Drawer.Content>
      </Drawer.Root>
    </>
  );
};

describe('Drawer', () => {
  it('열면 제목을 이름으로 가진 모달 dialog를 그리고 첫 초점을 제목에 둔다', async () => {
    render(<Example />);
    fireEvent.click(screen.getByRole('button', { name: '경진 행' }));

    const dialog = await screen.findByRole('dialog', { name: '경진' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: '경진' })),
    );
    expect(screen.getByRole('button', { name: '30일 정지하기' })).toBeTruthy();
  });

  it('스크롤 내용 영역은 키보드로 스크롤할 수 있게 초점을 받고, 패널 이름과 겹치는 이름은 두지 않는다', async () => {
    render(<Example />);
    fireEvent.click(screen.getByRole('button', { name: '경진 행' }));

    const body = (await screen.findByRole('button', { name: '신고 목록 보기' })).parentElement;
    expect(body?.tabIndex).toBe(0);
    expect(body?.getAttribute('role')).toBeNull();
    expect(body?.hasAttribute('aria-labelledby')).toBe(false);
  });

  it('닫기 버튼에 동작을 넘기지 않으면 패널을 닫는다', async () => {
    const onOpenChange = vi.fn();
    render(<Example onOpenChange={onOpenChange} />);
    fireEvent.click(screen.getByRole('button', { name: '경진 행' }));

    fireEvent.click(await screen.findByRole('button', { name: '닫기' }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('닫기 버튼에 동작을 넘기면 그 동작만 부른다', async () => {
    const onOpenChange = vi.fn();
    const closeOnClick = vi.fn();
    render(<Example onOpenChange={onOpenChange} closeOnClick={closeOnClick} />);
    fireEvent.click(screen.getByRole('button', { name: '경진 행' }));

    fireEvent.click(await screen.findByRole('button', { name: '닫기' }));

    expect(closeOnClick).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('Esc를 누르면 닫는다', async () => {
    const onOpenChange = vi.fn();
    render(<Example onOpenChange={onOpenChange} />);
    fireEvent.click(screen.getByRole('button', { name: '경진 행' }));
    const dialog = await screen.findByRole('dialog');

    fireEvent.keyDown(dialog, { key: 'Escape' });

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('Scrim을 눌러도 닫지 않는다', async () => {
    const onOpenChange = vi.fn();
    render(<Example onOpenChange={onOpenChange} />);
    fireEvent.click(screen.getByRole('button', { name: '경진 행' }));
    await screen.findByRole('dialog');

    const scrim = document.querySelector('[data-drawer-scrim]');
    if (!scrim) throw new Error('Scrim 없음');
    fireEvent.pointerDown(scrim);
    fireEvent.mouseDown(scrim);
    fireEvent.click(scrim);

    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it('패널 안 화면을 바꾸면 새 제목으로 초점을 옮기고 이름도 바뀐다', async () => {
    render(<Example />);
    fireEvent.click(screen.getByRole('button', { name: '경진 행' }));

    fireEvent.click(await screen.findByRole('button', { name: '신고 목록 보기' }));

    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: '신고 내역' })),
    );
    expect(screen.getByRole('dialog', { name: '신고 내역' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '회원 상세로' }));

    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: '경진' })),
    );
  });

  it('닫으면 패널을 열기 전 초점이 있던 곳으로 돌아간다', async () => {
    render(<Example />);
    const row = screen.getByRole('button', { name: '경진 행' });
    row.focus();
    fireEvent.click(row);
    await screen.findByRole('dialog');

    fireEvent.click(screen.getByRole('button', { name: '닫기' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(row));
  });

  it('다시 열어도 첫 초점은 제목이다', async () => {
    render(<Example />);
    const row = screen.getByRole('button', { name: '경진 행' });
    fireEvent.click(row);
    fireEvent.click(await screen.findByRole('button', { name: '닫기' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    fireEvent.click(row);

    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: '경진' })),
    );
  });

  it('finalFocus를 주면 닫힌 뒤 그 요소로 초점을 보낸다', async () => {
    const Focus = () => {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button onClick={() => setOpen(true)}>행</button>
          <p tabIndex={-1}>전체 3개</p>
          <Drawer.Root open={open} onOpenChange={setOpen}>
            <Drawer.Content
              finalFocus={() => document.querySelector<HTMLElement>('p[tabindex="-1"]')}
            >
              <Drawer.Header title="상세" close={{ label: '닫기' }} />
            </Drawer.Content>
          </Drawer.Root>
        </>
      );
    };
    render(<Focus />);
    const row = screen.getByRole('button', { name: '행' });
    row.focus();
    fireEvent.click(row);
    await screen.findByRole('dialog');

    fireEvent.click(screen.getByRole('button', { name: '닫기' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(screen.getByText('전체 3개')));
  });
});
