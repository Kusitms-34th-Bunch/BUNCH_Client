import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SearchForm } from './SearchForm';

const checkResult = vi.fn<(_keyword: string) => Promise<boolean>>();
const onSearch = vi.fn<(_keyword: string) => void>();

const form = (tab = 'all') => (
  <SearchForm
    label="닉네임 검색"
    placeholder="닉네임을 검색해주세요."
    initialKeyword=""
    resetKey={`|${tab}`}
    checkResult={checkResult}
    onSearch={onSearch}
    onClear={() => {}}
  />
);

const input = () => screen.getByRole('searchbox', { name: '닉네임 검색' });
const submit = () => screen.getByRole('button', { name: '검색' });
const status = () => screen.getByRole('status');
const type = (value: string) => fireEvent.change(input(), { target: { value } });

/** 다음 확인 응답을 붙잡아 두고 나중에 답함 */
const holdAnswer = () => {
  let answer: (_found: boolean) => void = () => {};
  checkResult.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        answer = resolve;
      }),
  );
  return (found: boolean) =>
    act(async () => {
      answer(found);
      await Promise.resolve();
    });
};

describe('SearchForm', () => {
  beforeEach(() => {
    checkResult.mockReset().mockResolvedValue(true);
    onSearch.mockReset();
  });

  it('확인 중에도 「검색」의 초점을 지키고 다시 눌러도 요청은 한 번만 보낸다', async () => {
    const answer = holdAnswer();
    render(form());
    type('수아');
    submit().focus();
    fireEvent.click(submit());
    expect(submit()).toBeEnabled();
    expect(submit()).toHaveFocus();
    fireEvent.click(submit());
    await answer(true);

    expect(checkResult).toHaveBeenCalledTimes(1);
    expect(onSearch.mock.calls).toEqual([['수아']]);
  });

  it('확인 중에는 찾는 중임을 알리고 결과가 오면 지운다', async () => {
    const answer = holdAnswer();
    render(form());
    expect(status()).toBeEmptyDOMElement();
    type('수아');
    fireEvent.click(submit());
    expect(status()).toHaveTextContent('검색 결과를 찾는 중');
    expect(submit()).toHaveAttribute('aria-busy', 'true');

    await answer(true);
    expect(status()).toBeEmptyDOMElement();
    expect(submit()).not.toHaveAttribute('aria-busy');
  });

  it('확인 중에 검색어를 고쳐 다시 검색하면 이전 결과는 버리고 새 검색어로 찾는다', async () => {
    const answerFirst = holdAnswer();
    const answerSecond = holdAnswer();
    render(form());
    type('수');
    fireEvent.click(submit());
    type('수아');
    // 검색어를 고치면 이전 검색의 안내를 거둠
    expect(status()).toBeEmptyDOMElement();
    fireEvent.click(submit());
    await answerFirst(true);
    expect(onSearch).not.toHaveBeenCalled();
    // 먼저 보낸 검색이 끝나도 지금 검색의 안내는 유지
    expect(status()).toHaveTextContent('검색 결과를 찾는 중');

    await answerSecond(true);
    expect(onSearch.mock.calls).toEqual([['수아']]);
  });

  it('확인 중에 탭을 바꾸면 늦게 온 결과를 반영하지 않는다', async () => {
    const answer = holdAnswer();
    const { rerender } = render(form());
    type('수아');
    fireEvent.click(submit());
    rerender(form('other'));
    await answer(true);
    expect(onSearch).not.toHaveBeenCalled();
  });

  it('확인 중에 화면을 떠나면 늦게 온 결과를 반영하지 않는다', async () => {
    const answer = holdAnswer();
    const { unmount } = render(form());
    type('수아');
    fireEvent.click(submit());
    unmount();
    await answer(true);
    expect(onSearch).not.toHaveBeenCalled();
  });
});
