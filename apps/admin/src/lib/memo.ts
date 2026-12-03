// 사용자가 보는 글자(grapheme) 단위로 셈(이모지·결합 문자도 1자)
export const countGraphemes = (text: string) =>
  Array.from(new Intl.Segmenter().segment(text)).length;

export const isMemoOverLimit = (value: string, maxLength: number) =>
  countGraphemes(value) > maxLength;
