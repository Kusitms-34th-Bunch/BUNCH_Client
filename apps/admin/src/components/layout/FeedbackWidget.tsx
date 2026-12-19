import { Button, LabeledTextField, toast } from '@app/design-system';
import { useEffect, useId, useRef, useState, type SyntheticEvent } from 'react';
import {
  clearFeedbackSession,
  FeedbackJoinError,
  FeedbackSessionExpiredError,
  JOIN_FAILED,
  feedbackClearCount,
  joinFeedback,
  loadFeedbackWidget,
  readFeedbackSession,
  saveFeedbackSession,
  type FeedbackSession,
} from './feedbackWidgetLoader';

// 팀원 화면 피드백(docs/workflows/admin-feedback.md). 위젯 코드는 피드백 서버가 참여한 팀원에게만 내려줌
const ENDPOINT = import.meta.env.VITE_FEEDBACK_ENDPOINT;

const text = {
  join: '피드백 참여',
  open: '피드백 열기',
  loading: '피드백 불러오는 중',
  heading: '화면 피드백 참여',
  name: '이름',
  namePlaceholder: '팀원에게 보일 이름',
  code: '서비스 코드',
  codePlaceholder: '팀 Discord에서 받은 코드',
  submit: '참여하기',
  submitting: '참여하는 중',
  close: '닫기',
  loadFailed: '피드백 위젯을 불러오지 못했어요.',
} as const;

// 위젯 밖 버튼(참여·열기·로딩)을 외부 위젯 FAB와 같은 자리·모양으로 그림. 위젯이 뜰 때 튀지 않게 값도 맞춤(bunch-team-tools fab-menu 스타일)
const FAB_CLASS =
  'fixed right-6 bottom-6 z-50 flex size-11 cursor-pointer items-center justify-center rounded-full bg-[rgba(20,20,23,0.95)] text-white shadow-[0_8px_24px_rgba(0,0,0,0.24)] backdrop-blur-md transition-transform duration-120 motion-safe:hover:scale-108 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-brand disabled:cursor-default disabled:opacity-60 disabled:hover:scale-100 md:size-12';

// BUNCH 픽셀 「b」(위젯 FAB 아이콘과 같은 칸)
const BUNCH_B_CELLS = [
  [0, 0],
  [0, 1],
  [0, 2],
  [1, 2],
  [2, 2],
  [0, 3],
  [3, 3],
  [0, 4],
  [3, 4],
  [1, 5],
  [2, 5],
] as const;

function BunchIcon() {
  return (
    <svg viewBox="-1 0 6 6" aria-hidden="true" className="size-5 md:size-7">
      {BUNCH_B_CELLS.map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="1.02" height="1.02" fill="currentColor" />
      ))}
    </svg>
  );
}

/** 위젯 버튼(외부 위젯의 FAB 표시 속성)으로 초점. 위젯이 body에 따로 비동기로 그려 생길 때까지 2초 기다림 */
function focusWidgetButton() {
  const find = () => document.querySelector<HTMLElement>('[data-impakers-fab]');
  const fab = find();
  if (fab) return fab.focus();
  const observer = new MutationObserver(() => {
    const found = find();
    if (!found) return;
    observer.disconnect();
    found.focus();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  setTimeout(() => observer.disconnect(), 2000);
}

export function FeedbackWidget() {
  if (!ENDPOINT) return null;
  return <FeedbackLoader endpoint={ENDPOINT} />;
}

function FeedbackLoader({ endpoint }: { endpoint: string }) {
  const [session, setSession] = useState(readFeedbackSession);
  // 참여한 브라우저는 들어오자마자 위젯을 띄움
  const [view, setView] = useState<'button' | 'form' | 'open'>(() => (session ? 'open' : 'button'));
  const [mounted, setMounted] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  // 사용자가 직접 열고 닫은 때만 초점을 옮김(들어오자마자 자동으로 열릴 때는 초점을 뺏지 않음)
  const userAction = useRef(false);

  const showButton = () => setView('button');
  const leave = () => {
    clearFeedbackSession();
    setSession(null);
    setView('button');
  };
  const byUser = (action: () => void) => () => {
    userAction.current = true;
    action();
  };

  useEffect(() => {
    if (view === 'button' && userAction.current) {
      userAction.current = false;
      buttonRef.current?.focus();
    }
  }, [view]);

  useEffect(() => {
    if (view !== 'open' || !session) return;
    let cancelled = false;
    let unmount: (() => void) | undefined;
    loadFeedbackWidget(endpoint, session)
      .then((mount) => {
        if (cancelled) return;
        unmount = mount({
          endpoint,
          session,
          onClose: (reason) => byUser(reason === 'logout' ? leave : showButton)(),
        });
        setMounted(true);
        if (userAction.current) {
          userAction.current = false;
          focusWidgetButton();
        }
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        if (error instanceof FeedbackSessionExpiredError) return leave();
        toast(text.loadFailed);
        setView('button');
      });
    return () => {
      cancelled = true;
      unmount?.();
      setMounted(false);
    };
  }, [view, session, endpoint]);

  return (
    <>
      {/* 항상 두고 문구만 바꿔 낭독(받는 중) */}
      <p role="status" className="sr-only">
        {view === 'open' && !mounted ? text.loading : ''}
      </p>
      {view === 'open' ? (
        mounted ? null : (
          // 낭독은 위 status가 맡아 버튼은 숨김(같은 문구 두 번 방지)
          <button type="button" className={FAB_CLASS} disabled aria-hidden>
            <BunchIcon />
          </button>
        )
      ) : view === 'form' ? (
        <JoinForm
          endpoint={endpoint}
          onCancel={byUser(showButton)}
          onJoined={(joined) => {
            saveFeedbackSession(joined);
            setSession(joined);
            userAction.current = true;
            setView('open');
          }}
        />
      ) : (
        <button
          ref={buttonRef}
          type="button"
          className={FAB_CLASS}
          aria-label={session ? text.open : text.join}
          title={session ? text.open : text.join}
          onClick={byUser(() => setView(session ? 'open' : 'form'))}
        >
          <BunchIcon />
        </button>
      )}
    </>
  );
}

interface JoinFormProps {
  endpoint: string;
  onCancel: () => void;
  onJoined: (session: FeedbackSession) => void;
}

function JoinForm({ endpoint, onCancel, onJoined }: JoinFormProps) {
  const headingId = useId();
  const nameId = useId();
  const codeId = useId();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState<string>();
  const [formError, setFormError] = useState<string>();
  const [pending, setPending] = useState(false);
  const disabled = !name.trim() || !code.trim() || pending;
  // 폼이 사라진 뒤(로그아웃·로그인 만료) 도착한 참여 응답은 버림
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  useEffect(() => {
    document.getElementById(nameId)?.focus();
  }, [nameId]);

  // Esc로 닫기. 한글 조합 취소·다른 레이어가 쓴 Esc·제출 중에는 닫지 않음
  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing || event.defaultPrevented || pending) return;
      onCancel();
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, [onCancel, pending]);

  const submit = async (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setCodeError(undefined);
    setFormError(undefined);
    const controller = new AbortController();
    request.current = controller;
    const clearsAtStart = feedbackClearCount();
    try {
      const joined = await joinFeedback(endpoint, name.trim(), code.trim(), controller.signal);
      if (controller.signal.aborted) return;
      // 요청 중 로그아웃·만료로 지워졌으면 화면이 사라지기 전이어도 저장하지 않음
      if (feedbackClearCount() === clearsAtStart) onJoined(joined);
    } catch (error) {
      if (controller.signal.aborted) return;
      const message = error instanceof FeedbackJoinError ? error.message : JOIN_FAILED;
      setPending(false);
      // 코드가 틀린 것만 칸 오류(초점도 코드 칸으로), 서버·연결 문제는 폼 아래에
      if (error instanceof FeedbackJoinError && error.codeRejected) {
        setCodeError(message);
        document.getElementById(codeId)?.focus();
      } else setFormError(message);
    }
  };

  return (
    <form
      aria-labelledby={headingId}
      onSubmit={(event) => void submit(event)}
      className="right-s12 bottom-s12 bg-surface-primary rounded-r5 p-s12 gap-s6 fixed z-50 flex w-80 flex-col shadow-[4px_5px_10px_rgba(0,0,0,0.14)]"
    >
      <h2 id={headingId} className="typography-body-1">
        {text.heading}
      </h2>
      <LabeledTextField
        id={nameId}
        label={text.name}
        option="required"
        name="feedback-name"
        autoComplete="off"
        maxLength={30}
        showCounter={false}
        placeholder={text.namePlaceholder}
        value={name}
        onChange={(event) => setName(event.target.value)}
      />
      <LabeledTextField
        id={codeId}
        label={text.code}
        option="required"
        name="feedback-code"
        type="password"
        autoComplete="off"
        placeholder={text.codePlaceholder}
        value={code}
        error={codeError}
        onChange={(event) => {
          setCode(event.target.value);
          setCodeError(undefined);
        }}
      />
      {formError ? (
        <p role="alert" className="typography-caption-1-medium text-system-fail-text">
          {formError}
        </p>
      ) : null}
      <p role="status" className="sr-only">
        {pending ? text.submitting : ''}
      </p>
      <div className="gap-s4 flex justify-end">
        <Button type="button" size="sm" variant="secondary" onClick={onCancel} disabled={pending}>
          {text.close}
        </Button>
        <Button type="submit" size="sm" disabled={disabled}>
          {pending ? text.submitting : text.submit}
        </Button>
      </div>
    </form>
  );
}
