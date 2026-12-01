import { Button, LabeledTextField, toast } from '@app/design-system';
import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react';
import { AdminLogo } from '@/components/common/AdminLogo';
import { TEMPORARY_ERROR } from '@/lib/messages';
import { useLoginMutation } from '../queries/session';

const text = {
  heading: '로그인',
  username: '사용자 이름',
  usernamePlaceholder: '사용자 이름을 입력해주세요.',
  usernameError: '사용자 이름을 다시 한 번 확인해주세요.',
  password: '비밀번호',
  passwordPlaceholder: '비밀번호를 입력해주세요.',
  passwordError: '비밀번호를 다시 한 번 확인해주세요.',
  submit: '로그인 하기',
} as const;

// Figma Labled_Text_Field: 아래 안내 줄 18px을 늘 비워 둬 한 칸 96px. 오류 문구가 생겨도 칸 높이가 그대로라 아래 칸이 움직이지 않음
const FIELD_ROW_CLASS = 'min-h-24';

// 공백만 입력하면 빈 값(기능명세 9.1.2)
const isBlank = (value: string) => value.trim().length === 0;

export type LoginFormProps = {
  /** 인증에 성공하면 부름(첫 화면 이동은 호출자) */
  onSuccess: () => void;
};

/** 어드민 로그인 카드(Figma `로그인` 8273:145753, 기능명세 9.1): 로고 · 사용자 이름 · 비밀번호 · 로그인 하기 */
export function LoginForm({ onSuccess }: LoginFormProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState({ username: false, password: false });
  const usernameId = useId();
  const login = useLoginMutation();
  // 같은 틱의 두 번째 제출은 state가 반영되기 전이라 ref로 막음(9.1.3 연타 방지)
  const submittingRef = useRef(false);
  // 요청 중에 입력을 고쳤으면 이전 요청의 불일치 결과를 고친 값에 붙이지 않게 지금 입력값 기억
  const valuesRef = useRef({ username, password });
  useEffect(() => {
    valuesRef.current = { username, password };
  }, [username, password]);

  // 오류 상태에서는 고치기 전까지 누를 수 없음(9.1.4), 요청 중 중복 요청 방지(9.1.3)
  const disabled =
    isBlank(username) || isBlank(password) || errors.username || errors.password || login.isPending;

  const handleSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled || submittingRef.current) return;
    submittingRef.current = true;
    login.mutate(
      { username, password },
      {
        onSuccess: (result) => {
          if (result === 'success') {
            onSuccess();
            return;
          }
          const current = valuesRef.current;
          if (current.username !== username || current.password !== password) return;
          // 입력값은 그대로 두고 두 입력란 아래에 오류 문구. 버튼이 꺼져 초점이 사라지지 않게 첫 입력란으로
          setErrors({ username: true, password: true });
          document.getElementById(usernameId)?.focus();
        },
        // 네트워크·서버 오류는 입력값을 유지하고 토스트(9.1.3 예외 처리). 꺼졌던 버튼에서 초점이 사라지지 않게 첫 입력란으로
        onError: () => {
          toast(TEMPORARY_ERROR);
          // 요청 중에 입력을 고치던 중이면 초점을 빼앗지 않음
          const current = valuesRef.current;
          if (current.username !== username || current.password !== password) return;
          document.getElementById(usernameId)?.focus();
        },
        onSettled: () => {
          submittingRef.current = false;
        },
      },
    );
  };

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      // Figma 카드 그림자 4 5 10 검정 14%(토큰 없음)
      className="bg-surface-primary rounded-r5 px-padding-p8 py-padding-p7 gap-s13 flex w-93.75 flex-col shadow-[4px_5px_10px_rgba(0,0,0,0.14)]"
    >
      {/* 보이는 제목은 Figma대로 로고, 화면 읽기용 제목만 둠(auth.spec.md) */}
      <h1 className="sr-only">{text.heading}</h1>
      <AdminLogo size="lg" />
      <div className="gap-s6 flex flex-col">
        {/* 입력란 두 개 영역은 Figma 196px 고정이라 오류가 나도 버튼 위치가 그대로 */}
        <div className="gap-s2 flex h-49 flex-col">
          <LabeledTextField
            id={usernameId}
            label={text.username}
            name="username"
            autoComplete="username"
            placeholder={text.usernamePlaceholder}
            value={username}
            error={errors.username ? text.usernameError : undefined}
            className={FIELD_ROW_CLASS}
            onChange={(event) => {
              setUsername(event.target.value);
              setErrors((prev) => ({ ...prev, username: false }));
            }}
          />
          <LabeledTextField
            label={text.password}
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder={text.passwordPlaceholder}
            value={password}
            error={errors.password ? text.passwordError : undefined}
            className={FIELD_ROW_CLASS}
            onChange={(event) => {
              setPassword(event.target.value);
              setErrors((prev) => ({ ...prev, password: false }));
            }}
          />
        </div>
        <Button type="submit" disabled={disabled} className="w-full">
          {text.submit}
        </Button>
      </div>
    </form>
  );
}
