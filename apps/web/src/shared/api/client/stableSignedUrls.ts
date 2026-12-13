// 서버가 사진 주소를 요청마다 새로 서명해 같은 사진도 주소가 바뀜(다시 받을 때마다 깜빡이고 hero 사진이 빔, #573)
// 같은 파일이면 유효 시간이 절반 넘게 남은 이전 주소를 그대로 씀

// 서명 유효 시간 상한(S3 presigned 최대 7일). 넘는 값은 서명 주소로 보지 않음(사용자 입력의 가짜 주소가 오래 남지 않게)
const MAX_EXPIRES_S = 7 * 24 * 60 * 60;
// 가장 오래 쓰지 않은 것부터 지우는 상한(다시 쓰면 뒤로 옮김, 자주 다시 받는 사진함 첫 쪽이 밀려나지 않게)
const LIMIT = 1000;
// 받은 순간 기준 만료 시각(기기 시계가 서버와 달라도 어긋나지 않게)과 유효 시간
const kept = new Map<string, { url: string; expiresAt: number; lifetime: number }>();

// 서명 주소면 같은 파일을 가리키는 key와 유효 시간(초), 아니면 undefined
const parseSigned = (value: string) => {
  if (!value.includes('X-Amz-Signature')) return undefined;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return undefined;
  }
  const expires = Number(url.searchParams.get('X-Amz-Expires'));
  const date = url.searchParams.get('X-Amz-Date');
  if (!date || !(expires > 0) || expires > MAX_EXPIRES_S) return undefined;
  // 서명 값을 뺀 나머지 쿼리(크기·내려받기 이름 등)는 다른 파일로 구분
  const rest = [...url.searchParams].filter(([name]) => !name.startsWith('X-Amz-'));
  return {
    key: `${url.origin}${url.pathname}?${new URLSearchParams(rest).toString()}`,
    expires,
    date,
  };
};

// X-Amz-Date(20261125T140000Z, UTC)를 ms로. 모양이 다르면 NaN
const signedAtMs = (date: string) => {
  const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(date);
  if (!match) return Number.NaN;
  const [, year, month, day, hour, minute, second] = match.map(Number);
  return Date.UTC(year!, month! - 1, day, hour, minute, second);
};

const stableUrl = (value: string, now: number) => {
  const signed = parseSigned(value);
  if (!signed) return value;
  const { key, expires } = signed;
  const previous = kept.get(key);
  kept.delete(key);
  if (previous && previous.expiresAt - now > previous.lifetime / 2) {
    kept.set(key, previous);
    return previous.url;
  }
  if (kept.size >= LIMIT) kept.delete(kept.keys().next().value!);
  kept.set(key, { url: value, expiresAt: now + expires * 1000, lifetime: expires * 1000 });
  return value;
};

/**
 * 불러오지 못한 서명 주소를 재사용 목록에서 뺌(다시 받은 응답의 새 주소를 쓰게, #587)
 * 같은 파일을 가리키는 key를 돌려줌(서명 주소가 아니면 undefined)
 */
export const forgetSignedUrl = (value: string) => {
  const key = parseSigned(value)?.key;
  if (key && kept.get(key)?.url === value) kept.delete(key);
  return key;
};

// JSON 안의 문자열만 바꿈. 바뀐 값이 없으면 원래 참조를 그대로 돌려줌(바뀌었는지 참조로 판단)
const mapStrings = <T>(value: T, map: (text: string) => string): T => {
  if (typeof value === 'string') return map(value) as T;
  if (Array.isArray(value)) {
    const next = value.map((item: unknown) => mapStrings(item, map));
    return (next.some((item, index) => item !== value[index]) ? next : value) as T;
  }
  if (value && typeof value === 'object') {
    const entries = Object.entries(value);
    const next = entries.map(([key, item]) => [key, mapStrings(item, map)] as const);
    return (
      next.some(([, item], index) => item !== entries[index]![1]) ? Object.fromEntries(next) : value
    ) as T;
  }
  return value;
};

/** 응답 JSON 안의 서명 사진 주소를 같은 파일의 이전 주소로 맞춤(나머지 값은 그대로) */
export const stableSignedUrls = <T>(value: T, now = Date.now()): T =>
  mapStrings(value, (text) => stableUrl(text, now));

/** 만료된 서명 주소 끝에 붙이는 표시. globals.css가 첫 그림부터 투명하게 함(요청에는 안 실림) */
export const EXPIRED_SIGNED_URL_MARK = '#expired';
// 그리는 사이 만료되지 않게 남은 시간이 이보다 짧으면 만료로 봄
const EXPIRY_MARGIN_MS = 60 * 1000;

/**
 * 저장본에서 복원한 data의 만료된 서명 주소에 표시를 붙임(#770). 바뀐 주소가 없으면 같은 참조
 * WebKit은 실패한 이미지에 깨진 이미지 아이콘을 먼저 그려, error 이벤트로 숨기기 전 잠깐 보임
 */
export const markExpiredSignedUrls = <T>(value: T, now = Date.now()): T =>
  mapStrings(value, (text) => {
    const signed = parseSigned(text);
    if (!signed || text.includes('#')) return text;
    const expiresAt = signedAtMs(signed.date) + signed.expires * 1000;
    return expiresAt - now < EXPIRY_MARGIN_MS ? text + EXPIRED_SIGNED_URL_MARK : text;
  });
