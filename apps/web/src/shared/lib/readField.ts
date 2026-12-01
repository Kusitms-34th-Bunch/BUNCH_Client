/**
 * 모양을 모르는 값(응답·오류 본문, history 상태, mutation 변수)에서 자기 키 하나를 꺼냄. 객체가 아니거나 없으면 undefined
 * 타입 캐스트 대신 이 값을 받아 쓰는 쪽이 `typeof` 등으로 확인(#647)
 */
export const readField = (value: unknown, key: string): unknown =>
  typeof value === 'object' && value !== null && Object.hasOwn(value, key)
    ? Reflect.get(value, key)
    : undefined;
