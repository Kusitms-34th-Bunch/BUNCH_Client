// 장소 검색 화면 타입. 번들 위치(기능명세 4.3.10)와 같은 카카오 장소 검색을 어드민 BFF가 대신 부름(9.4.8 로직 1)

/** 검색 결과 한 곳. 같은 장소인지는 제공자 + 외부 ID로 판단(9.4.8 로직 2) */
export type Place = {
  /** 장소 제공자(지금은 kakao) */
  provider: string;
  /** 제공자의 장소 ID */
  id: string;
  name: string;
  category?: string | undefined;
  address: string;
};
