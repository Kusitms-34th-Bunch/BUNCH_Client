/** 같은 장소인지는 제공자 + 외부 ID로 판단(9.4.8 로직 2) */
export type Place = {
  /** 장소 제공자(지금은 kakao) */
  provider: string;
  id: string;
  name: string;
  category?: string | undefined;
  address: string;
};
