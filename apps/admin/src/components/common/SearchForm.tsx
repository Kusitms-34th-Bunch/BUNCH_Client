import { Button } from '@app/design-system';
import { SearchBar } from '@app/design-system/admin';
import { useId, useLayoutEffect, useRef, useState, type SyntheticEvent } from 'react';

const text = {
  submit: '검색',
  checking: '검색 결과를 찾는 중',
  // 기능명세 9.2.2 문구(붙여 씀)
  noResult: '검색 결과가 없어요. 다시 확인해주세요.',
} as const;

export type SearchFormProps = {
  /** 화면 읽기용 이름(「닉네임 검색」·「번치 이름 검색」) */
  label: string;
  placeholder: string;
  /** URL에 반영된 검색어 */
  initialKeyword: string;
  /** 바뀌면 입력값을 `initialKeyword`로, 결과 없음 문구를 처음으로(URL 검색어·탭·사유) */
  resetKey: string;
  /** 결과가 있으면 true. 실패 안내는 쿼리 공통 처리(`meta.errorMessage`) 담당 */
  checkResult: (_keyword: string) => Promise<boolean>;
  onSearch: (_keyword: string) => void;
  onClear: () => void;
};

/**
 * 관리 목록 검색(기능명세 9.2.2·9.3.2): 「검색」을 눌러야 반영, 검색어가 없으면 Disabled
 * 결과가 없으면 목록은 그대로 두고 검색창 아래 문구, 검색어를 고치기 전까지 「검색」 Disabled
 */
export function SearchForm({
  label,
  placeholder,
  initialKeyword,
  resetKey,
  checkResult,
  onSearch,
  onClear,
}: SearchFormProps) {
  const inputId = useId();
  const [keyword, setKeyword] = useState(initialKeyword);
  const [noResult, setNoResult] = useState(false);
  // 확인 중 표시(버튼 모양·화면 읽기). 중복 요청은 아래 checkingRef가 막음
  const [checking, setChecking] = useState(false);
  // 폼을 새로 그리지 않고 값만 맞춰 검색·지우기 뒤에도 초점 유지(key로 새로 그리면 초점이 사라짐)
  const [syncedKey, setSyncedKey] = useState(resetKey);
  // 입력·지우기·조건 변경 때 올려, 그 전에 시작한 검색 결과는 버림
  const generationRef = useRef(0);
  if (syncedKey !== resetKey) {
    setSyncedKey(resetKey);
    setKeyword(initialKeyword);
    setNoResult(false);
    setChecking(false);
  }
  // 확인 중인 세대. 같은 검색어를 두 번 보내지 않고, 검색어를 고쳤으면 새 검색은 막지 않음
  // 확인 중에 「검색」을 끄면 눌렀던 초점이 사라져 버튼은 그대로 두고 여기서 막음
  const checkingRef = useRef<number | null>(null);
  // resetKey가 바뀐 렌더 직후 세대를 올림(렌더 중 ref 변경 금지, 화면 반영 전에 올려 틈을 없앰)
  useLayoutEffect(() => {
    generationRef.current += 1;
    // 화면을 떠난 뒤 끝난 검색이 목록 주소로 되돌리지 않게 버림
    return () => {
      generationRef.current += 1;
    };
  }, [resetKey]);

  const handleSubmit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const term = keyword.trim();
    const generation = generationRef.current;
    if (term === '' || noResult || checkingRef.current === generation) return;
    checkingRef.current = generation;
    setChecking(true);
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
      // 실패하면 검색어를 반영하지 않고 그대로 둠(안내 토스트는 쿼리 공통 처리)
    } finally {
      // 검색어를 고쳐 새로 시작한 검색의 표시는 지우지 않음
      if (checkingRef.current === generation) {
        checkingRef.current = null;
        setChecking(false);
      }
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
          setChecking(false);
        }}
        onClear={() => {
          generationRef.current += 1;
          setKeyword('');
          setNoResult(false);
          setChecking(false);
          onClear();
        }}
        className="w-80"
      />
      <Button
        type="submit"
        variant="secondary"
        disabled={keyword.trim() === '' || noResult}
        // 확인 중에는 초점을 지키려고 끄지 않고 Disabled 모양만 냄
        aria-busy={checking || undefined}
        className="aria-busy:bg-surface-disabled aria-busy:text-text-disabled"
      >
        {text.submit}
      </Button>
      {/* 늘 두고 글자만 바꿔 읽게(button의 aria-busy는 대부분 읽지 않음) */}
      <p role="status" className="sr-only">
        {checking ? text.checking : ''}
      </p>
    </form>
  );
}
