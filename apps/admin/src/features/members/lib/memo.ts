// 사용자가 보는 글자(grapheme) 단위로 셈(이모지·결합 문자도 1자)
export const countGraphemes = (text: string) =>
  Array.from(new Intl.Segmenter().segment(text)).length;

/** 내부 메모 길이가 최대를 넘었는지(제출 버튼 Disabled 판단용) */
export const isMemoOverLimit = (value: string, maxLength: number) =>
  countGraphemes(value) > maxLength;
