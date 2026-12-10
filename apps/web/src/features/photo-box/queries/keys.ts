// 응답을 바꾸는 입력은 모두 key에 포함(docs/architecture/data-layer.md)
export const photoBoxKeys = {
  all: ['photo-box'] as const,
  // 사진 목록(날짜별·날짜 없음)·상세는 모두 이 아래에 두어 삭제 뒤 한 번에 무효화
  photos: (bunchId: string | undefined) => [...photoBoxKeys.all, 'photos', bunchId] as const,
  // 삭제 뒤 한 번에 무효화되도록 photos 아래에 둠
  photoDetail: (bunchId: string | undefined, photoId: string) =>
    [...photoBoxKeys.photos(bunchId), 'detail', photoId] as const,
  datedPhotos: (bunchId: string | undefined) => [...photoBoxKeys.photos(bunchId), 'dated'] as const,
  undatedPhotos: (bunchId: string | undefined) =>
    [...photoBoxKeys.photos(bunchId), 'undated'] as const,
  // 삭제 mutation(진행 중 여부를 첫 쪽 확인이 봄)
  deletePhotos: (bunchId: string | undefined) =>
    [...photoBoxKeys.photos(bunchId), 'delete'] as const,
  // 첫 쪽 확인(usePhotoListPoll). 삭제 뒤 무효화에 휩쓸려 바로 확인하지 않게 photos 밖에 둠
  listPoll: (bunchId: string | undefined) => [...photoBoxKeys.all, 'list-poll', bunchId] as const,
};
