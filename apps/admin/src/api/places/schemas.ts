// 장소 검색 응답 스키마. 어드민 BFF(`server/bff.ts` 장소 검색)가 만드는 모양이라 생성 타입이 없음(계약 미연결)
import { z } from 'zod';

export const placeSearchSchema = z.object({
  places: z.array(
    z.object({
      provider: z.string(),
      externalId: z.string(),
      name: z.string(),
      category: z.string().nullish(),
      address: z.string(),
    }),
  ),
});
