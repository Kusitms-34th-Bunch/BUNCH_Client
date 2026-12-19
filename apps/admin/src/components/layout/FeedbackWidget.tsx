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

// BUNCH 얼굴(위젯 FAB·디스코드 봇 프로필과 같은 파란 원+눈). 버튼을 꽉 채움
const BUNCH_EYES =
  'M26.93 -21.77L27.00 -20.97L27.02 -20.17L26.98 -19.37L26.89 -18.58L26.76 -17.80L26.57 -17.03L26.33 -16.27L26.04 -15.54L25.71 -14.83L25.33 -14.14L24.91 -13.48L24.45 -12.85L23.95 -12.26L23.41 -11.70L22.84 -11.18L22.23 -10.70L21.60 -10.26L20.94 -9.86L20.25 -9.51L19.54 -9.21L18.82 -8.95L18.07 -8.74L17.32 -8.59L16.55 -8.48L15.78 -8.43L15.01 -8.42L14.23 -8.47L13.45 -8.56L12.68 -8.71L11.92 -8.91L11.17 -9.15L10.44 -9.45L9.72 -9.79L9.02 -10.18L8.34 -10.61L7.69 -11.08L7.07 -11.59L6.48 -12.15L5.92 -12.74L5.40 -13.36L4.92 -14.01L4.48 -14.69L4.09 -15.40L3.74 -16.13L3.43 -16.88L3.18 -17.65L2.98 -18.43L2.82 -19.22L-2.32 -49.47L-2.37 -50.18L-2.37 -50.88L-2.31 -51.58L-2.21 -52.27L-2.05 -52.96L-1.84 -53.63L-1.58 -54.28L-1.28 -54.91L-0.93 -55.52L-0.53 -56.11L-0.09 -56.67L0.38 -57.20L0.90 -57.70L1.46 -58.17L2.04 -58.60L2.66 -58.99L3.31 -59.35L3.98 -59.67L4.68 -59.94L5.40 -60.18L6.14 -60.37L6.89 -60.51L7.65 -60.62L8.43 -60.68L9.20 -60.69L9.99 -60.66L10.77 -60.59L11.55 -60.47L12.32 -60.30L13.09 -60.09L13.84 -59.84L14.58 -59.55L15.29 -59.22L15.99 -58.85L16.66 -58.44L17.31 -58.00L17.93 -57.52L18.51 -57.00L19.06 -56.46L19.56 -55.89L20.03 -55.29L20.46 -54.67L20.84 -54.03L21.18 -53.37L21.46 -52.69L21.70 -52.01ZM73.33 -19.22L73.34 -18.43L73.32 -17.65L73.25 -16.88L73.14 -16.13L73.00 -15.40L72.81 -14.69L72.59 -14.01L72.33 -13.36L72.04 -12.74L71.71 -12.15L71.35 -11.59L70.96 -11.08L70.54 -10.61L70.10 -10.18L69.63 -9.79L69.13 -9.45L68.62 -9.15L68.09 -8.91L67.54 -8.71L66.98 -8.56L66.40 -8.47L65.82 -8.42L65.22 -8.43L64.63 -8.48L64.03 -8.59L63.43 -8.74L62.83 -8.95L62.23 -9.21L61.65 -9.51L61.07 -9.86L60.50 -10.26L59.95 -10.70L59.41 -11.18L58.89 -11.70L58.39 -12.26L57.91 -12.85L57.45 -13.48L57.03 -14.14L56.63 -14.83L56.26 -15.54L55.92 -16.27L55.61 -17.03L55.34 -17.80L55.11 -18.58L54.91 -19.37L54.75 -20.17L54.63 -20.97L54.56 -21.77L49.33 -52.01L49.20 -52.69L49.11 -53.37L49.06 -54.03L49.05 -54.67L49.08 -55.29L49.15 -55.89L49.27 -56.46L49.43 -57.00L49.62 -57.52L49.85 -58.00L50.12 -58.44L50.43 -58.85L50.77 -59.22L51.15 -59.55L51.55 -59.84L51.99 -60.09L52.46 -60.30L52.95 -60.47L53.46 -60.59L54.00 -60.66L54.56 -60.69L55.13 -60.68L55.72 -60.62L56.33 -60.51L56.95 -60.37L57.57 -60.18L58.20 -59.94L58.84 -59.67L59.47 -59.35L60.11 -58.99L60.74 -58.60L61.37 -58.17L61.98 -57.70L62.59 -57.20L63.18 -56.67L63.75 -56.11L64.30 -55.52L64.84 -54.91L65.34 -54.28L65.83 -53.63L66.28 -52.96L66.70 -52.27L67.09 -51.58L67.45 -50.88L67.76 -50.18L68.05 -49.47Z';

function BunchIcon() {
  return (
    <svg viewBox="-100 -100 200 200" aria-hidden="true" className="absolute inset-0 size-full">
      <circle r="100" fill="#4285F4" />
      <path d={BUNCH_EYES} fill="#FFFFFF" />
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
