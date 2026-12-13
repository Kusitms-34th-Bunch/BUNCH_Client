import { describe, expect, it } from 'vitest';
import { forgetSignedUrl, markExpiredSignedUrls, stableSignedUrls } from './stableSignedUrls';

const signed = (path: string, signature: string, { expires = 1800, extra = '' } = {}) =>
  `https://r2.example.com/bunch-dev/photos/${path}?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Date=20261125T140000Z&X-Amz-Expires=${expires}&X-Amz-Signature=${signature}${extra}`;
const minutes = (value: number) => value * 60 * 1000;

describe('stableSignedUrls', () => {
  it('같은 사진을 다시 받으면 유효 시간이 절반 넘게 남은 이전 주소를 그대로 쓴다(#573)', () => {
    const first = signed('a/thumbnail.jpg', 'aaa');
    expect(stableSignedUrls({ photos: [{ src: first }] }, minutes(0))).toEqual({
      photos: [{ src: first }],
    });

    const again = signed('a/thumbnail.jpg', 'bbb');
    expect(stableSignedUrls({ photos: [{ src: again }], title: '제목' }, minutes(14))).toEqual({
      photos: [{ src: first }],
      title: '제목',
    });
  });

  it('절반 넘게 지났으면 새 주소로 바꾸고, 그 뒤로는 새 주소를 기준으로 쓴다', () => {
    stableSignedUrls(signed('b/thumbnail.jpg', 'aaa'), minutes(0));
    const fresh = signed('b/thumbnail.jpg', 'ccc');
    expect(stableSignedUrls(fresh, minutes(16))).toBe(fresh);
    expect(stableSignedUrls(signed('b/thumbnail.jpg', 'ddd'), minutes(20))).toBe(fresh);
  });

  it('다른 사진·서명 밖 쿼리가 다른 주소·서명 없는 주소·비정상 유효 시간은 그대로 둔다', () => {
    stableSignedUrls(signed('c/a.jpg', 'aaa'), minutes(0));
    const other = signed('d/a.jpg', 'bbb');
    expect(stableSignedUrls(other, minutes(1))).toBe(other);
    const resized = signed('c/a.jpg', 'ccc', { extra: '&w=400' });
    expect(stableSignedUrls(resized, minutes(1))).toBe(resized);
    expect(stableSignedUrls('https://cdn.example.com/a.jpg', minutes(1))).toBe(
      'https://cdn.example.com/a.jpg',
    );

    // 유효 시간이 상한(7일)을 넘는 가짜 주소는 기억하지 않아 진짜 주소를 덮지 않음
    stableSignedUrls(signed('e/a.jpg', 'fake', { expires: 999_999_999 }), minutes(0));
    const real = signed('e/a.jpg', 'real');
    expect(stableSignedUrls(real, minutes(1))).toBe(real);
  });

  it('불러오지 못한 주소를 빼면 유효 시간이 남아도 다음 응답의 새 주소를 쓴다(#587)', () => {
    const first = signed('e/thumbnail.jpg', 'aaa');
    stableSignedUrls(first, minutes(0));
    forgetSignedUrl(signed('e/thumbnail.jpg', 'other'));
    expect(stableSignedUrls(signed('e/thumbnail.jpg', 'bbb'), minutes(1))).toBe(first);

    forgetSignedUrl(first);
    const fresh = signed('e/thumbnail.jpg', 'ccc');
    expect(stableSignedUrls(fresh, minutes(2))).toBe(fresh);
  });

  it('상한(1,000개)이 차면 가장 오래 쓰지 않은 주소부터 빼고, 자주 다시 쓰는 주소는 남긴다(#755)', () => {
    const hot = signed('lru/hot.jpg', 'aaa');
    stableSignedUrls(hot, minutes(0));
    for (let index = 0; index < 1000; index += 1) {
      stableSignedUrls(signed(`lru/${index}.jpg`, 'aaa'), minutes(0));
      // 사진함 첫 쪽처럼 계속 다시 받음
      if (index % 100 === 0) stableSignedUrls(signed('lru/hot.jpg', 'bbb'), minutes(1));
    }

    expect(stableSignedUrls(signed('lru/hot.jpg', 'ccc'), minutes(2))).toBe(hot);
    const oldest = signed('lru/0.jpg', 'bbb');
    expect(stableSignedUrls(oldest, minutes(2))).toBe(oldest);
  });
});

describe('markExpiredSignedUrls', () => {
  // signed()의 서명 시각(2026-11-25 14:00 UTC)
  const signedAt = Date.UTC(2026, 10, 25, 14, 0, 0);

  it('만료됐거나 1분 안에 만료될 서명 주소에만 표시를 붙인다(#770)', () => {
    const expired = signed('m/a.jpg', 'aaa');
    const soon = signed('m/b.jpg', 'bbb');
    const valid = signed('m/c.jpg', 'ccc', { expires: 3600 });
    const data = {
      photos: [{ src: expired }, { src: soon }, { src: valid }],
      title: '제목',
      count: 3,
    };

    expect(markExpiredSignedUrls(data, signedAt + minutes(29.5))).toEqual({
      photos: [{ src: `${expired}#expired` }, { src: `${soon}#expired` }, { src: valid }],
      title: '제목',
      count: 3,
    });
  });

  it('서명 주소가 아니거나, 서명 시각 모양이 다르거나, 이미 표시가 붙은 값은 그대로 둔다', () => {
    const marked = `${signed('m/d.jpg', 'ddd')}#expired`;
    const badDate = signed('m/e.jpg', 'eee').replace('20261125T140000Z', '2026-11-25');
    const later = signedAt + minutes(60);

    expect(markExpiredSignedUrls('https://cdn.example.com/a.jpg', later)).toBe(
      'https://cdn.example.com/a.jpg',
    );
    expect(markExpiredSignedUrls(marked, later)).toBe(marked);
    expect(markExpiredSignedUrls(badDate, later)).toBe(badDate);
  });

  it('바뀐 주소가 없으면 같은 참조를 돌려준다(표시한 query 판단)', () => {
    const data = { photos: [{ src: signed('m/f.jpg', 'fff', { expires: 3600 }) }], title: '제목' };
    expect(markExpiredSignedUrls(data, signedAt + minutes(10))).toBe(data);
  });
});
