'use client';

import { ApiError } from '@app/api-core';
import { useQueries, useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PageLoading } from '@/shared/components/loading/PageLoading';
import { useBackOr } from '@/shared/hooks/useBackOr';
import { useCurrentYear } from '@/shared/hooks/useCurrentYear';
import { replaceUrl } from '@/shared/lib/navigation/replaceUrl';
import { toastAfterNavigation } from '@/shared/lib/navigation/toastAfterNavigation';
import { filterByMember } from '@/shared/lib/photos/photoDate';
import { getDetailOrder } from '@/shared/lib/photos/photoDetail';
import { ALL_MEMBERS } from '@/shared/lib/photos/types';
import { PHOTO_BOX_MESSAGES } from '../../constants/messages';
import { PHOTO_BOX_PATHS } from '../../constants/paths';
import { usePhotoBox } from '../../hooks/usePhotoBox';
import { photoDetailQueryOptions } from '../../queries/photoDetail';
import { useInvalidatePhotos } from '../../queries/photos';
import { PhotoDetailScreen } from './PhotoDetailScreen';

// 같은 결과면 같은 Map을 돌려주도록 모듈 상수 함수로 둠(렌더마다 새 Map이 생기지 않게)
const toOriginalSrcMap = (
  results: readonly { data?: { id: string; imageSrc: string } | undefined }[],
) =>
  new Map(
    results.flatMap((result) => (result.data ? [[result.data.id, result.data.imageSrc]] : [])),
  );

type PhotoDetailProps = {
  /** route에서 형식을 검증한 사진 id. 형식이 틀렸으면 undefined */
  photoId: string | undefined;
  /** 사진함에서 고른 멤버(`?member=`). 그 멤버가 올린 사진만 넘김 */
  memberId?: string | undefined;
  /** 사진함 위에 겹쳐 연 상세(@overlay). 나갈 때 뒤로 감 */
  inOverlay?: boolean | undefined;
};

/**
 * `/photos/[photoId]` 사진 상세: 사진 데이터와 동작을 가져와 화면에 연결
 * 없는 사진(삭제됨·잘못된 id)은 「삭제된 사진이에요」 토스트 뒤 사진함으로 이동
 */
export function PhotoDetail({ photoId, memberId, inOverlay = false }: PhotoDetailProps) {
  const router = useRouter();
  const backOr = useBackOr();
  // 겹쳐 연 상세에서는 사진함 주소로 replace·push해도 Next가 이동하지 않아(#664) 쌓인 사진함으로 뒤로 감
  // 뒤로 가기는 두 번 부르면 사진함보다 더 뒤로 가므로 한 번만(겹친 상세는 늘 push로 열려 돌아갈 기록이 있음)
  const left = useRef(false);
  const leave = useCallback(() => {
    if (left.current) return;
    left.current = true;
    if (inOverlay) router.back();
    else router.replace(PHOTO_BOX_PATHS.list);
  }, [inOverlay, router]);
  const { state, actions } = usePhotoBox();
  const data = state.kind === 'ready' ? state.data : undefined;
  const currentYear = useCurrentYear();
  // 넘길 범위는 들어올 때 한 번 정함(내 이름만 빠져 범위가 바뀌어도 넘기던 목록이 갑자기 늘지 않게)
  // 번치에 없는 멤버거나 처음 사진을 그 멤버가 올리지 않았으면(주소를 직접 고침 등) 전체
  const [scope, setScope] = useState<string>();
  if (data && scope === undefined) {
    const opened = data.photos.find((photo) => photo.id === photoId);
    const valid =
      memberId !== undefined &&
      data.members.some((member) => member.id === memberId) &&
      opened?.uploaderIds.includes(memberId) === true;
    setScope(valid ? memberId : ALL_MEMBERS);
  }
  const memberScope = scope ?? ALL_MEMBERS;
  const photos = useMemo(
    () => (data ? getDetailOrder(filterByMember(data.photos, memberScope), currentYear) : []),
    [data, memberScope, currentYear],
  );
  const present = photos.some((photo) => photo.id === photoId);
  // 지금 보는 사진과 양옆 사진의 원본만 받아 쓰고, 받기 전에는 목록의 썸네일을 그대로 보여 줌
  const [currentId, setCurrentId] = useState(photoId);
  const currentIndex = photos.findIndex((photo) => photo.id === currentId);
  const nearIds = photos.slice(Math.max(currentIndex - 1, 0), currentIndex + 2).map((p) => p.id);
  const originals = useQueries({
    queries: (currentIndex < 0 ? [] : nearIds).map((id) =>
      photoDetailQueryOptions(data?.bunch.id, id),
    ),
    combine: toOriginalSrcMap,
  });
  // 목록에는 있는데 보는 사진의 상세가 없다고 오면 다른 곳에서 막 지운 사진(RESOURCE_001)
  const currentDetail = useQuery(
    photoDetailQueryOptions(currentIndex < 0 ? undefined : data?.bunch.id, currentId ?? ''),
  );
  const goneOnServer =
    currentDetail.error instanceof ApiError && currentDetail.error.code === 'RESOURCE_001';
  const invalidatePhotos = useInvalidatePhotos(data?.bunch.id);
  const photosWithOriginal = useMemo(
    () =>
      photos.map((photo) => ({
        ...photo,
        src: originals.get(photo.id) ?? photo.src,
        thumbnailSrc: photo.src,
      })),
    [photos, originals],
  );
  // 화면에 들어온 뒤 삭제로 사진이 사라진 것은 없는 사진 안내 대상이 아니라 화면의 이탈 흐름이 처리
  const [entered, setEntered] = useState(false);
  if (data !== undefined && present && !entered) setEntered(true);
  const missing = data !== undefined && !present && !entered;
  // 들어온 뒤 다른 곳에서 지워져 지금 보는 사진이 목록에서 사라진 경우(내가 지우거나 날짜를 바꾸는 동안은 그 흐름이 처리)
  const ownChange = useRef(false);
  const vanished = entered && data !== undefined && currentIndex < 0;
  // 오류·번치 없음은 상세에서 보여 줄 화면이 없어 사진함으로 보냄(사진함이 오류 화면과 다시 시도를 가짐)
  const unavailable = state.kind === 'error' || state.kind === 'no-bunch';

  useEffect(() => {
    if (unavailable) leave();
  }, [unavailable, leave]);

  useEffect(() => {
    if (!goneOnServer) return;
    toastAfterNavigation(PHOTO_BOX_MESSAGES.deletedPhoto);
    void invalidatePhotos();
    leave();
  }, [goneOnServer, invalidatePhotos, leave]);

  useEffect(() => {
    // 이미 나가는 중이면(내 이름만 빠져 범위를 벗어남 등) 늦게 도착한 목록으로 다시 알리지 않음
    if (!vanished || ownChange.current || left.current) return;
    toastAfterNavigation(PHOTO_BOX_MESSAGES.deletedPhoto);
    leave();
  }, [vanished, leave]);

  useEffect(() => {
    if (!missing) return;
    toastAfterNavigation(PHOTO_BOX_MESSAGES.deletedPhoto);
    leave();
  }, [missing, leave]);

  // 삭제로 사진이 사라진 직후에는 마지막 화면을 유지해 로딩으로 바뀌는 깜빡임 없이 이탈 흐름(토스트·이동)이 이어지게 함
  const [lastPhotos, setLastPhotos] = useState(photosWithOriginal);
  if (present && lastPhotos !== photosWithOriginal) setLastPhotos(photosWithOriginal);

  // 내가 사진을 지우거나 날짜를 바꾸는 동안에는 목록에서 사라져도 별도 안내 없이 화면의 이탈 흐름(토스트·이동)에 맡김
  // (날짜 바꾸기가 사라진 사진으로 거절되면 목록을 다시 받아 사진이 빠진 뒤에 화면이 같은 안내로 이동하므로 안내가 두 번 실행되지 않게 함)
  const whileOwnChange = async <T,>(run: () => Promise<T>) => {
    ownChange.current = true;
    try {
      return await run();
    } finally {
      ownChange.current = false;
    }
  };
  const guardedActions = {
    ...actions,
    deletePhotos: (ids: readonly string[]) =>
      whileOwnChange(async () => {
        const result = await actions.deletePhotos(ids);
        // 내 사진만 보는 중 함께 올린 사진에서 내 이름만 빠지면 범위에서 사라지므로 사진함으로 돌아감(사진은 남아 삭제 토스트 없음)
        if (result.removedCount === 0 && memberScope === data?.viewer.memberId) leave();
        return result;
      }),
    changePhotoDates: (ids: readonly string[], date: Date | null) =>
      whileOwnChange(() => actions.changePhotoDates(ids, date)),
  };

  if (!data || photoId === undefined || (!present && !entered)) return <PageLoading />;

  return (
    <PhotoDetailScreen
      photos={present ? photosWithOriginal : lastPhotos}
      members={data.members}
      viewer={data.viewer}
      initialPhotoId={photoId}
      actions={guardedActions}
      // 직접 주소로 들어와 돌아갈 기록이 없으면 사진함으로 이동
      onBack={() => backOr(PHOTO_BOX_PATHS.list)}
      onLeave={leave}
      // 넘길 때마다 Next 이동 없이 주소만 맞춰 새로고침·공유가 현재 사진을 가리키게 함
      onPhotoChange={(id) => {
        setCurrentId(id);
        replaceUrl(PHOTO_BOX_PATHS.detail(id, memberScope));
      }}
    />
  );
}
