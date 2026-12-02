import { ColorBadge } from '@app/design-system';
import { MetricCard } from '@app/design-system/admin';
import { useId, type ReactNode, type Ref } from 'react';
import type { SpotDetail } from '@/api/spots/types';
import { formatDateTimeParts } from '@/lib/format';
import {
  dailyAverage,
  formatCount,
  metricDays,
  performancePeriodText,
  ratioText,
  registeredPeriodText,
} from '../../lib/spotText';

const SECTION_TITLE = 'typography-heading-2-semibold text-text-primary outline-none';
const EMPTY = 'typography-body-3-regular text-text-quaternary';

/**
 * 점선 테두리(Figma 8377:126279: 1px `border-primary`, 점 4·간격 4, radius 8)
 * CSS `border-dashed`는 브라우저가 점 길이를 정해 Figma와 달라 SVG 점선으로 그림. 색은 토큰(currentColor)
 */
const DashedBorder = () => (
  <svg
    aria-hidden="true"
    className="text-border-primary pointer-events-none absolute inset-0 size-full overflow-visible"
  >
    <rect
      x="0.5"
      y="0.5"
      rx="7.5"
      fill="none"
      stroke="currentColor"
      strokeDasharray="4 4"
      style={{ width: 'calc(100% - 1px)', height: 'calc(100% - 1px)' }}
    />
  </svg>
);

/** 태그 표시(Figma ChipButton Outline S 모양). 누를 수 없는 표시라 버튼인 ChipButton 대신 글자 칩 */
const Tag = ({ children }: { children: string }) => (
  <li className="bg-surface-primary border-border-tertiary px-s5 typography-body-3-regular text-text-tertiary flex h-8 items-center rounded-full border">
    {children}
  </li>
);

/** 등록 정보 한 줄: 이름 55px, 이름·값 간격 60(Figma 8377:126315) */
const InfoRow = ({ label, value }: { label: string; value: ReactNode }) => (
  <div className="gap-s21 flex items-center">
    <dt className="text-text-tertiary w-13.75 shrink-0">{label}</dt>
    <dd className="text-text-secondary min-w-0 break-all">{value}</dd>
  </div>
);

export type SpotDetailViewProps = {
  spot: SpotDetail;
  now: Date;
  /** 노출 중지 뒤 중지 버튼이 사라지면 초점을 받을 「성과」 제목 */
  performanceTitleRef?: Ref<HTMLHeadingElement> | undefined;
};

/**
 * 번치 스팟 상세 내용(기능명세 9.4.13): 스팟 정보, 성과 지표 4개, 등록 정보, 변경 이력
 * 노출 예정은 성과 대신 안내 문구(9.4.13 예외)
 */
export function SpotDetailView({ spot, now, performanceTitleRef }: SpotDetailViewProps) {
  const period = performancePeriodText(spot, now);
  const registered = registeredPeriodText(spot, now);
  const metrics = spot.metrics;
  const days = metricDays(spot, now);
  const id = useId();

  return (
    <div className="gap-s13 flex flex-col">
      {/* 스팟 기본 정보(Figma 점선 카드 8377:126279) */}
      <section
        aria-label="스팟 정보"
        className="bg-surface-secondary rounded-r4 p-padding-p5 gap-s4 relative flex"
      >
        <DashedBorder />
        <span className="rounded-r3 bg-surface-tertiary h-30 w-24 shrink-0 overflow-hidden">
          {spot.thumbnailUrl ? (
            <img src={spot.thumbnailUrl} alt="" className="size-full object-cover" />
          ) : null}
        </span>
        <div className="gap-s3 flex min-w-0 flex-col">
          <div className="px-padding-p2 gap-s2 text-text-secondary flex flex-col">
            <p className="typography-heading-2-semibold">{spot.name}</p>
            <div className="typography-body-3-regular gap-s1 flex flex-col">
              <p>{spot.intro}</p>
              <p>{spot.locationGuide}</p>
            </div>
          </div>
          {spot.tags.length > 0 ? (
            <ul aria-label="태그" className="gap-s2 flex flex-wrap">
              {spot.tags.map((tag) => (
                <Tag key={tag}>{tag}</Tag>
              ))}
            </ul>
          ) : null}
        </div>
      </section>

      <section aria-labelledby={`${id}-performance`} className="gap-s8 flex flex-col">
        <div className="gap-s4 flex items-center">
          <h3
            id={`${id}-performance`}
            ref={performanceTitleRef}
            tabIndex={-1}
            className={SECTION_TITLE}
          >
            성과
          </h3>
          {period && metrics ? (
            <span className="typography-body-3-regular text-text-tertiary">{period}</span>
          ) : null}
        </div>
        {metrics ? (
          <div className="gap-s3 grid grid-cols-2">
            <MetricCard
              label="노출"
              value={formatCount(metrics.impressions)}
              unit="회"
              description={`하루평균 ${dailyAverage(metrics.impressions, days)}회`}
            />
            <MetricCard
              label="콕한 번치"
              value={formatCount(metrics.picks)}
              unit="곳"
              description={`노출 대비 ${ratioText(metrics.picks, metrics.impressions)}`}
            />
            <MetricCard
              label="사진 클릭 (링크 이동)"
              value={formatCount(metrics.clicks)}
              unit="회"
              description={`노출 대비 ${ratioText(metrics.clicks, metrics.impressions)}`}
            />
            <MetricCard
              label="숨김"
              value={formatCount(metrics.hides)}
              unit="곳"
              description={`노출 대비 ${ratioText(metrics.hides, metrics.impressions)}`}
            />
          </div>
        ) : (
          <p className={EMPTY}>노출이 시작되면 성과가 보여요.</p>
        )}
      </section>

      <section aria-labelledby={`${id}-registered`} className="gap-s8 flex flex-col">
        <h3 id={`${id}-registered`} className={SECTION_TITLE}>
          등록 정보
        </h3>
        <dl className="gap-s4 typography-body-2-medium flex flex-col">
          {registered ? <InfoRow label="노출 기간" value={registered} /> : null}
          <InfoRow label="장소" value={spot.address} />
          {spot.linkUrl ? (
            <InfoRow
              label="연결 링크"
              value={
                // 관리자가 링크를 바로 확인하게 새 탭으로(평소 모양은 Figma 글자 그대로, 2026-12-02 사용자 결정)
                <a
                  href={spot.linkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="focus-visible:outline-border-brand cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2"
                >
                  {spot.linkUrl}
                  <span className="sr-only"> (새 탭에서 열림)</span>
                </a>
              }
            />
          ) : null}
        </dl>
      </section>

      <section aria-labelledby={`${id}-history`} className="gap-s8 flex flex-col">
        <h3 id={`${id}-history`} className={SECTION_TITLE}>
          변경 이력
        </h3>
        {spot.history.length > 0 ? (
          <ul className="gap-s4 flex flex-col">
            {spot.history.map((item) => {
              const { date, time } = formatDateTimeParts(item.at);
              return (
                <li key={`${item.at}-${item.detail}`} className="gap-s6 flex items-center">
                  <span className="gap-s3 typography-body-2-medium text-text-tertiary flex whitespace-nowrap">
                    <span>{date}</span>
                    <span>{time}</span>
                  </span>
                  <span className="gap-s3 flex min-w-0 items-center">
                    <ColorBadge variant="weak" color="gray" size="sm">
                      {item.type}
                    </ColorBadge>
                    <span className="typography-body-2-medium text-text-secondary min-w-0">
                      {item.detail}
                    </span>
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className={EMPTY}>변경 이력이 없어요.</p>
        )}
      </section>
    </div>
  );
}
