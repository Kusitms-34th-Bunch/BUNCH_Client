// 카카오 키워드 검색 결과 스키마(백엔드 API가 아니라 생성 타입 없음)
import { z } from 'zod';

// 값이 빠진 결과 하나 때문에 목록 전체가 실패하지 않게 빈 글자로 두고, 고를 수 없는 결과는 변환에서 제외
const text = z.string().trim().catch('');

export const kakaoPlacesSchema = z.array(
  z.object({
    id: text,
    place_name: text,
    category_name: text,
    address_name: text,
    road_address_name: text,
  }),
);
