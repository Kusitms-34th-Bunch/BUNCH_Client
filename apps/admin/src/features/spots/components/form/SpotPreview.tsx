import { AdPhotoCard, LineBellLargeIcon, LinePhotoLargeIcon } from '@app/design-system';
import wordmark from '@/assets/images/logo/wordmark-dark.svg';
import bunchSpotLogo from '@/assets/images/spot-preview/bunch-spot-logo.svg';
import headerProfile from '@/assets/images/spot-preview/header-profile.png';
import battery from '@/assets/images/spot-preview/status-battery.svg';
import cellular from '@/assets/images/spot-preview/status-cellular.svg';
import wifi from '@/assets/images/spot-preview/status-wifi.svg';
import type { SpotFormValues } from '../../lib/spotForm';
import { FormSection } from './FormSection';

// 기능명세 9.4.10 문구. 빈 값 자리 글자는 Figma 빈 카드(9023:71570)
const text = {
  title: '앱 미리보기',
  description: '피드에서는 이렇게 보여요. 해당사항을 입력하면 바로 반영돼요.',
  tagline: '여기서 모여봐요!',
  noPhoto: '사진을 올리면 여기에 보여요',
  name: '장소명',
  intro: '한 줄 소개',
  location: '위치 안내',
  tags: ['태그 1', '태그 2', '태그 3', '태그 4'],
} as const;

const noop = () => {};

const STATUS_TIME = {
  fontFamily: "'SF Pro', -apple-system, BlinkMacSystemFont, system-ui, sans-serif",
  fontWeight: 590,
  fontSize: 17,
  lineHeight: '22px',
} as const;

type SpotPreviewProps = {
  values: Pick<SpotFormValues, 'photoUrl' | 'name' | 'intro' | 'locationGuide' | 'tags'>;
};

/**
 * 앱 미리보기(기능명세 9.4.10, Figma 8377:126879): 휴대폰 틀 안에 상태바·로고 헤더, 이전·다음 번들 자리와 BUNCH SPOT 카드
 * 입력값을 바로 반영하고, 빈 값은 Figma 빈 카드 글자로. 보여 주기만 하는 그림이라 안의 버튼은 누를 수 없고 낭독하지 않음(inert)
 */
export function SpotPreview({ values }: SpotPreviewProps) {
  const { photoUrl, name, intro, locationGuide, tags } = values;
  return (
    <FormSection
      title={text.title}
      description={text.description}
      className="gap-s8 flex w-93.75 shrink-0 flex-col"
    >
      <div
        inert
        className="rounded-r10 border-border-secondary bg-surface-primary gap-s6 flex h-176.75 flex-col items-center overflow-clip border"
      >
        <div className="w-full">
          {/* iPhone 상태바(Figma 그대로) */}
          {/* 좌우 16, 두 칸 사이 154, 시간은 iOS 시스템 글꼴(SF Pro Semibold 17/22, 토큰 없음) */}
          <div className="px-s8 flex w-full items-center gap-38.5 pt-5.25 pb-4.75">
            <p
              className="flex h-5.5 flex-1 items-center justify-center pt-0.5 text-black"
              style={STATUS_TIME}
            >
              9:41
            </p>
            <div className="flex h-5.5 flex-1 items-center justify-center gap-1.75 pt-px">
              <img src={cellular} alt="" width={19.2} height={12.226} />
              <img src={wifi} alt="" width={17.142} height={12.328} />
              <img src={battery} alt="" width={27.328} height={13} />
            </div>
          </div>
          <div className="px-padding-p8 py-s4 flex h-12 items-center">
            <img src={wordmark} alt="" width={76} height={19} className="mr-auto" />
            <div className="gap-s6 flex items-center">
              <LineBellLargeIcon aria-hidden className="text-icon-primary size-6" />
              <img src={headerProfile} alt="" width={28} height={28} className="rounded-full" />
            </div>
          </div>
        </div>
        <div className="relative h-161.75 w-85.75 shrink-0 overflow-clip">
          <div className="bg-surface-secondary rounded-r10 absolute inset-x-0 -top-15.5 h-22" />
          <div className="absolute inset-x-0 top-9.5">
            <AdPhotoCard
              title={name.trim() || text.name}
              imageSrc={photoUrl ?? undefined}
              logoSrc={bunchSpotLogo}
              tagline={text.tagline}
              description={intro.trim() || text.intro}
              location={locationGuide.trim() || text.location}
              tags={tags.length > 0 ? tags : text.tags}
              picked={false}
              onPick={noop}
              onMore={noop}
              // 카드 비율은 휴대폰 화면 기준(터치 화면 PC에서도 태블릿 비율로 바뀌지 않게)
              className="tablet:aspect-4/5"
            />
            {photoUrl ? null : (
              <div className="gap-s2 pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                <LinePhotoLargeIcon aria-hidden className="text-icon-quaternary size-6" />
                <p className="typography-body-2-medium text-text-quaternary">{text.noPhoto}</p>
              </div>
            )}
          </div>
          <div className="bg-surface-secondary rounded-r10 absolute inset-x-0 top-120 h-22" />
        </div>
      </div>
    </FormSection>
  );
}
