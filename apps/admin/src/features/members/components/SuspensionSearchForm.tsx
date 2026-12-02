import { Button, toast } from '@app/design-system';
import { SearchBar } from '@app/design-system/admin';
import { useId, useLayoutEffect, useRef, useState, type SyntheticEvent } from 'react';
import { TEMPORARY_ERROR } from '@/lib/messages';

const text = {
  submit: '검색',
  // 기능명세 9.2.2 문구(붙여 씀)
  noResult: '검색 결과가 없어요. 다시 확인해주세요.',
} as const;

export type SuspensionSearchFormProps = {
  /** 화면 읽기용 이름(「닉네임 검색」·「번치 이름 검색」) */
  label: string;
  placeholder: string;
  /** URL에 반영된 검색어 */
  initialKeyword: string;
  /** 바뀌면 입력값을 `initialKeyword`로, 결과 없음 문구를 처음으로(URL 검색어·탭·사유) */
  resetKey: string;
  /** 검색어로 결과가 있는지 확인(있으면 true) */
  checkResult: (_keyword: string) => Promise<boolean>;
  onSearch: (_keyword: string) => void;
  onClear: () => void;
};

/**
 * 닉네임·번치 이름 검색(화면설계서 6-1·6-4, 동작은 기능명세 9.2.2): 「검색」을 눌러야 반영, 검색어가 없으면 Disabled
 * 결과가 없으면 목록은 그대로 두고 검색창 아래 문구, 검색어를 고치기 전까지 「검색」 Disabled
 */
export function SuspensionSearchForm({
  label,
  placeholder,
  initialKeyword,
  resetKey,
  checkResult,
  onSearch,
  onClear,
}: SuspensionSearchFormProps) {
  const inputId = useId();
  const [keyword, setKeyword] = useState(initialKeyword);
  const [noResult, setNoResult] = useState(false);
  const [checking, setChecking] = useState(false);
  // 폼을 새로 그리지 않고 값만 맞춰 검색·지우기 뒤에도 초점 유지(key로 새로 그리면 초점이 사라짐)
  const [syncedKey, setSyncedKey] = useState(resetKey);
  // 입력·지우기·조건 변경 때 올려, 그 전에 시작한 검색 결과는 버림
  const generationRef = useRef(0);
  if (syncedKey !== resetKey) {
    setSyncedKey(resetKey);
    setKeyword(initialKeyword);
    setNoResult(false);
  }
  // 같은 틱의 두 번째 제출 방지(state 반영 전)
  const checkingRef = useRef(false);
  // resetKey가 바뀐 렌더 직후 세대를 올림(렌더 중 ref 변경 금지, 화면 반영 전에 올려 틈을 없앰)
  useLayoutEffect(() => {
    generationRef.current += 1;
  }, [resetKey]);

  const handleSubmit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const term = keyword.trim();
    if (term === '' || noResult || checkingRef.current) return;
    checkingRef.current = true;
    setChecking(true);
    const generation = generationRef.current;
    try {
      const found = await checkResult(term);
      if (generation !== generationRef.current) return;
      if (found) {
        onSearch(term);
        return;
      }
      setNoResult(true);
      // 「검색」이 꺼져 초점이 사라지지 않게 입력창으로
      document.getElementById(inputId)?.focus();
    } catch {
      if (generation !== generationRef.current) return;
      toast(TEMPORARY_ERROR);
    } finally {
      checkingRef.current = false;
      setChecking(false);
    }
  };

  return (
    <form
      role="search"
      onSubmit={(event) => void handleSubmit(event)}
      className="gap-s3 flex items-start"
    >
      <SearchBar
        id={inputId}
        aria-label={label}
        placeholder={placeholder}
        value={keyword}
        error={noResult ? text.noResult : undefined}
        onChange={(event) => {
          generationRef.current += 1;
          setKeyword(event.target.value);
          setNoResult(false);
        }}
        onClear={() => {
          generationRef.current += 1;
          setKeyword('');
          setNoResult(false);
          onClear();
        }}
        className="w-80"
      />
      <Button
        type="submit"
        variant="secondary"
        disabled={keyword.trim() === '' || noResult || checking}
      >
        {text.submit}
      </Button>
    </form>
  );
}
