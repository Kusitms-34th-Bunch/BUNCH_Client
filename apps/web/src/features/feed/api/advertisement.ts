import { z } from 'zod';
import { bffApi, requestData } from '@/shared/api/client/bffApi';
import { requireWireId } from '@/shared/api/client/ids';
import { kokSchema } from '../model/kok';

/** 광고 장소 콕하기(명세 022). 이미 콕한 장소면 그 콕을 돌려줌. 취소는 번들 장소와 같은 콕 취소(명세 009) */
export const pinAd = (adId: string) =>
  requestData(
    bffApi.put(`feed/advertisements/${requireWireId(adId, 'invalid advertisement')}/pin`),
    kokSchema,
    'pin advertisement',
  );

/** 광고 숨기기(명세 023, 사용자 단위). 숨긴 광고는 서버가 피드에서 뺌 */
export const hideAd = async (adId: string) => {
  await requestData(
    bffApi.put(`feed/advertisements/${requireWireId(adId, 'invalid advertisement')}/hide`),
    z.null().optional(),
    'hide advertisement',
  );
};

const recordAd = async (adId: string, kind: 'impressions' | 'clicks') => {
  await requestData(
    // 클릭은 바로 앱 밖으로 나가고 노출도 화면을 떠나는 순간 보낼 수 있어, 페이지를 떠나도 요청이 끊기지 않게(keepalive)
    bffApi.post(`feed/advertisements/${requireWireId(adId, 'invalid advertisement')}/${kind}`, {
      keepalive: true,
    }),
    z.null().optional(),
    `record advertisement ${kind}`,
  );
};

/** 번치 스팟 노출 1회 기록(API 명세 「번치 스팟 노출 기록」, 서버는 호출마다 1회로 셈) */
export const recordAdImpression = (adId: string) => recordAd(adId, 'impressions');

/** 번치 스팟 사진 클릭 1회 기록(API 명세 「번치 스팟 사진 클릭 기록」, 외부 링크를 열 때) */
export const recordAdClick = (adId: string) => recordAd(adId, 'clicks');
