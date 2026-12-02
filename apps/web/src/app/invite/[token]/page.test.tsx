import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readInvitationBunchName } from '@/shared/api/server/invitationPreview';
import { generateMetadata } from './page';

vi.mock('@/shared/api/server/invitationPreview', () => ({
  readInvitationBunchName: vi.fn(() => Promise.resolve('산책 모임')),
}));

const params = (token: string) => ({ params: Promise.resolve({ token }) });

describe('/invite/[token] generateMetadata', () => {
  beforeEach(() => vi.mocked(readInvitationBunchName).mockClear());

  it('초대 형식 토큰이면 번치 이름으로 미리보기 제목을 만든다', async () => {
    const metadata = await generateMetadata(params('abcd1234'));
    expect(readInvitationBunchName).toHaveBeenCalledWith('abcd1234');
    expect(metadata.openGraph?.title).toBe('산책 모임에 초대받았어요');
  });

  it.each(['a.b', 'abc1234', '%2e%2e'])(
    '형식이 아닌 토큰(%s)은 백엔드에 묻지 않고 기본 제목을 쓴다',
    async (token) => {
      const metadata = await generateMetadata(params(token));
      expect(readInvitationBunchName).not.toHaveBeenCalled();
      expect(metadata.openGraph?.title).toBe('BUNCH 초대장');
    },
  );
});
