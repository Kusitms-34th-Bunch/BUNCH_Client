import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Tab } from '../tab';
import { TabList } from './TabList';

afterEach(cleanup);

const Example = ({ onValueChange }: { onValueChange?: (_value: string) => void }) => {
  const [value, setValue] = useState('received');
  return (
    <TabList
      aria-label="신고 상태"
      value={value}
      onValueChange={(next) => {
        setValue(next);
        onValueChange?.(next);
      }}
    >
      <Tab value="received" count={12}>
        접수
      </Tab>
      <Tab value="done" count={3}>
        조치
      </Tab>
      <Tab value="hidden" disabled>
        숨김
      </Tab>
    </TabList>
  );
};

describe('TabList', () => {
  it('이름이 있는 tablist로 탭을 묶는다', () => {
    render(<Example />);

    expect(screen.getByRole('tablist', { name: '신고 상태' })).toBeTruthy();
    expect(screen.getAllByRole('tab')).toHaveLength(3);
  });

  it('탭을 누르면 값을 알리고 선택이 바뀐다', () => {
    const onValueChange = vi.fn();
    render(<Example onValueChange={onValueChange} />);

    fireEvent.click(screen.getByRole('tab', { name: '조치 3' }));

    expect(onValueChange).toHaveBeenCalledWith('done');
    expect(screen.getByRole('tab', { name: '조치 3' }).getAttribute('aria-selected')).toBe('true');
  });

  // Enter·Space 선택은 버튼의 기본 클릭이라 실제 브라우저에서 확인(테스트 DOM은 keydown으로 click을 만들지 않음)
  it('방향키는 초점만 옮기고 선택은 바꾸지 않는다', async () => {
    render(<Example />);
    const first = screen.getByRole('tab', { name: '접수 12' });
    const second = screen.getByRole('tab', { name: '조치 3' });
    first.focus();

    fireEvent.keyDown(first, { key: 'ArrowRight' });

    await vi.waitFor(() => expect(document.activeElement).toBe(second));
    expect(first.getAttribute('aria-selected')).toBe('true');
  });

  it('선택된 탭만 Tab 키 순서에 들어간다', () => {
    render(<Example />);

    expect(screen.getByRole('tab', { name: '접수 12' }).getAttribute('tabindex')).toBe('0');
    expect(screen.getByRole('tab', { name: '조치 3' }).getAttribute('tabindex')).toBe('-1');
  });

  it('선택을 바꿀 때만 선이 미끄러지고, 선택은 그대로인데 탭 너비가 바뀌면(건수 도착) 바로 맞춘다', () => {
    vi.useFakeTimers();
    // 중간에 실패해도 가짜 타이머가 다음 테스트로 남지 않게 복원
    try {
      const sliding = () => document.querySelector('[data-sliding]');
      // 테스트 DOM은 실제 이동을 그리지 않아 선에 전환 클래스가 붙는지로 확인
      const transition = () => document.querySelector('[class*="transition-[left,width]"]');
      const Counted = ({ count }: { count?: number }) => (
        <TabList aria-label="신고 상태" value="received" onValueChange={() => undefined}>
          <Tab value="received" count={count}>
            접수
          </Tab>
          <Tab value="done">조치</Tab>
        </TabList>
      );
      const { rerender } = render(<Counted />);

      // 첫 그림과 늦게 온 건수는 미끄러지지 않음
      expect(sliding()).toBeNull();
      rerender(<Counted count={12} />);
      expect(sliding()).toBeNull();
      expect(transition()).toBeNull();
      cleanup();

      // 다른 탭을 고르면 전환 시간(250ms + 여유 50ms) 동안 미끄러진 뒤 다시 꺼짐
      render(<Example />);
      fireEvent.click(screen.getByRole('tab', { name: '조치 3' }));
      expect(sliding()).not.toBeNull();
      expect(transition()).toBe(sliding());
      act(() => {
        vi.advanceTimersByTime(300);
      });
      expect(sliding()).toBeNull();
      expect(transition()).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
