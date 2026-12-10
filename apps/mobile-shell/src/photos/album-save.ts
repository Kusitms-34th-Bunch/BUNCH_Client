import {
  MAX_SAVE_IMAGES,
  saveImagesToAlbumResultSchema,
  saveImageUrlsSchema,
  type SaveImagesToAlbumResult,
} from '@app/bridge';
import { randomUUID } from 'expo-crypto';
import { Directory, File, FileMode, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as MediaLibrary from 'expo-media-library/legacy';
import { Platform } from 'react-native';
import { imageExtension } from './album-extension';
import { deleteCacheFiles } from './cache-cleanup';

// 한 번에 내려받는 사진 수. 사진 한 장이 수 MB라 선택 모드 최대 50장을 한꺼번에 받지 않음
const SAVE_CONCURRENCY = 3;

// 이번 실행에서 폴더를 비웠는지
let cleared = false;

// 앨범에 저장하기 전에 사진을 잠깐 두는 앱 캐시 폴더
// 저장 도중 앱이 종료되면 지우지 못한 파일이 남아, 실행마다 처음 한 번 비움(같은 실행의 진행 중 저장은 건드리지 않게)
const getTempDirectory = (): Directory => {
  const directory = new Directory(Paths.cache, 'album-save');
  if (!cleared) {
    cleared = true;
    try {
      if (directory.exists) directory.delete();
    } catch {
      // 남아도 저장은 계속함
    }
  }
  directory.create({ idempotent: true, intermediates: true });
  return directory;
};

// 내려받은 파일의 실제 형식(앞 12바이트). 읽지 못하면 모름
const readExtension = (file: File) => {
  try {
    const handle = file.open(FileMode.ReadOnly);
    try {
      return imageExtension(handle.readBytesSync(12));
    } finally {
      handle.close();
    }
  } catch {
    return undefined;
  }
};

// iOS 앨범이 WebP 이미지를 받지 않아(ALAssetsLibraryErrorDomain -1, 시뮬레이터 재현) JPEG로 다시 인코딩한 파일 주소
const toJpeg = async (uri: string) => {
  const context = ImageManipulator.manipulate(uri);
  try {
    const image = await context.renderAsync();
    try {
      return (await image.saveAsync({ format: SaveFormat.JPEG, compress: 1 })).uri;
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
};

// 한 장을 내려받아 앨범에 저장하고, 성공·실패와 관계없이 임시 파일은 바로 지움
// 저장 API가 확장자로 형식을 판단해, jpg로 받은 뒤 내용이 다른 형식이면 그 확장자로 바꾸고 iOS의 WebP는 JPEG로 변환
const saveOne = async (url: string, directory: Directory): Promise<boolean> => {
  const name = randomUUID();
  let saved = new File(directory, `${name}.jpg`);
  let converted: string | undefined;
  try {
    saved = await File.downloadFileAsync(url, saved, { idempotent: true });
    const extension = readExtension(saved);
    if (extension && extension !== 'jpg') saved.rename(`${name}.${extension}`);
    if (extension === 'webp' && Platform.OS === 'ios') converted = await toJpeg(saved.uri);
    await MediaLibrary.saveToLibraryAsync(converted ?? saved.uri);
    return true;
  } catch (error) {
    if (__DEV__) console.warn('[album] 사진을 저장하지 못했어요', error);
    return false;
  } finally {
    await deleteCacheFiles(converted ? [saved.uri, converted] : [saved.uri]);
  }
};

/**
 * 이미지 주소들을 내려받아 휴대폰 앨범에 저장(기능명세서 3.3.3·3.5.2). 사진 데이터는 웹으로 넘기지 않고 쉘 안에서만 다룸
 * 저장 권한만 요청하고(iOS는 사진 추가 권한, 앨범 전체 읽기 권한이 아님) 거부되어 있으면 팝업 없이 `denied`
 * 결과는 요청한 주소 순서대로 사진별 성공 여부. 한 장이 실패해도 나머지는 계속 저장
 */
export async function saveImagesToAlbum(urls: string[]): Promise<SaveImagesToAlbumResult> {
  const parsed = saveImageUrlsSchema.parse(urls);
  const permission = await MediaLibrary.requestPermissionsAsync(true);
  if (!permission.granted) return { status: 'denied' };

  const directory = getTempDirectory();
  const results = new Array<boolean>(Math.min(parsed.length, MAX_SAVE_IMAGES));
  let next = 0;
  const run = async () => {
    while (next < parsed.length) {
      const index = next;
      next += 1;
      results[index] = await saveOne(parsed[index] as string, directory);
    }
  };
  await Promise.all(Array.from({ length: Math.min(SAVE_CONCURRENCY, parsed.length) }, run));
  return saveImagesToAlbumResultSchema.parse({ status: 'saved', results });
}
