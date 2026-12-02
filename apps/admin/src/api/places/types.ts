// 장소 검색 서버 계약. 번들 위치(기능명세 4.3.10)와 같은 장소 검색 서비스를 씀(9.4.8 로직 1)

/** 검색 결과 한 곳 */
export type Place = {
  /** 장소 검색 서비스의 외부 ID */
  id: string;
  name: string;
  category?: string | undefined;
  address: string;
};
