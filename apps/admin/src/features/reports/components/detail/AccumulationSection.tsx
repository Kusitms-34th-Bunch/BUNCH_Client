import { ColorBadge, LineChevronRightSmallIcon } from '@app/design-system';
import { Link } from '@tanstack/react-router';
import { useId } from 'react';
import type { Accumulation } from '@/api/reports/types';
import { formatDateTime } from '@/lib/format';

/** 이용 정지 기준(기능명세 9.3.14 상세 동작 3) */
export const SUSPENSION_THRESHOLD = 3;

const ACTION_LABEL = { hidden: '숨김', deleted: '삭제' } as const;

export type AccumulationSectionProps = {
  /** 번들 신고는 번치 누적, 댓글·답글 신고는 작성자 누적 */
  kind: 'bunch' | 'author';
  accumulation: Accumulation;
  /** 작성자 누적 카드 맨 위 「{닉네임} ・ 회원 ID {ID}」 */
  author?: { nickname: string; id: string } | undefined;
  /** 안내 문구의 「이 번들」·「이 답글」·「이 댓글」 */
  contentWord: '번들' | '댓글' | '답글';
  /** 「외 N건 더보기」로 열 회원・번치 관리 번치 ID(번치 누적만, 없으면 글자만) */
  moreBunchId?: string | null | undefined;
};

/**
 * 번치·작성자 누적 신고(기능명세 9.3.15·9.3.16, Figma 5-1·5-3)
 * 보일지(기준 이상·정지 중 아님·작성자 삭제 아님)는 호출자가 정함
 */
export function AccumulationSection({
  kind,
  accumulation,
  author,
  contentWord,
  moreBunchId,
}: AccumulationSectionProps) {
  const id = useId();
  const unit = kind === 'bunch' ? '번들' : '댓글・답글';
  return (
    <section aria-labelledby={id} className="gap-s3 flex flex-col">
      <h3
        id={id}
        className="gap-s3 typography-heading-2-semibold text-text-primary flex items-center"
      >
        {kind === 'bunch' ? '번치 누적 신고' : '작성자 누적 신고'}
        <ColorBadge variant="weak" color="pink">
          이용 정지 대상
        </ColorBadge>
      </h3>
      <div className="border-border-secondary rounded-r4 px-padding-p6 py-padding-p7 gap-s5 flex flex-col border">
        {author ? (
          <p className="gap-s3 typography-body-4-regular text-text-tertiary flex items-center">
            <span className="typography-body-2-semibold text-text-primary">{author.nickname}</span>
            <span aria-hidden="true">・</span>
            <span>회원 ID {author.id}</span>
          </p>
        ) : null}
        <div className="gap-s2 flex flex-col">
          <p className="gap-s3 typography-body-3-regular text-text-tertiary flex flex-wrap items-baseline">
            <span className="typography-title-1-semi-bold text-system-fail-text">
              {accumulation.count}회
            </span>
            <span>/ 이용 정지 기준 {SUSPENSION_THRESHOLD}회</span>
            {accumulation.selfDeletedCount > 0 ? (
              <span className="text-text-quaternary">
                ・ 신고 후 자진 삭제 {accumulation.selfDeletedCount}회
              </span>
            ) : null}
          </p>
          <p className="typography-caption-1-regular text-text-tertiary">
            최근 90일 동안 신고로 숨김・삭제된 {unit} 횟수예요. 같은{' '}
            {kind === 'bunch' ? '번들' : '글'}에 신고가 여러 건이어도 1회로 세요.
          </p>
        </div>
        <ul className="border-border-tertiary gap-s4 pt-s5 flex flex-col border-t">
          {accumulation.recent.map((item) => (
            <li key={`${item.at}-${item.label}`} className="flex flex-col">
              <p className="gap-s5 typography-body-3-regular text-text-secondary flex items-center">
                <span className="text-text-tertiary shrink-0">{formatDateTime(item.at)}</span>
                {item.kind ? (
                  <span className="text-text-tertiary shrink-0">
                    {item.kind === 'comment' ? '댓글' : '답글'}
                  </span>
                ) : null}
                <span className="typography-body-3-semibold min-w-0 truncate">
                  {item.kind ? `“${item.label}”` : `「${item.label}」`}
                </span>
                <span className="shrink-0">{ACTION_LABEL[item.action]}</span>
              </p>
              {/* 메모는 관리자 화면에서만, 한 줄 말줄임. 없으면 줄을 두지 않음(9.3.15 로직 2·3) */}
              {item.memo ? (
                <p className="typography-caption-1-regular text-text-quaternary truncate">
                  메모 {item.memo}
                </p>
              ) : null}
            </li>
          ))}
          {/* 「외 N건 더보기」는 번치 누적에만 있고(9.3.15, 작성자 누적 9.3.16에는 없음), 번치 ID가 와야 이동할 수 있어 그때까지 숨김 */}
          {kind === 'bunch' && moreBunchId && accumulation.moreCount > 0 ? (
            <li className="typography-caption-1-regular text-text-tertiary">
              {/* 3건을 넘으면 번치 번들 신고 내역으로(기능명세 9.3.15 상세 동작 2 → 9.2.9) */}
              <Link
                to="/members"
                search={{ tab: 'bunches', open: moreBunchId, view: 'reports' }}
                className="gap-s1 typography-body-4-semi-bold text-text-secondary focus-visible:outline-border-brand inline-flex items-center focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                외 {accumulation.moreCount}건 더보기
                <LineChevronRightSmallIcon aria-hidden="true" />
              </Link>
            </li>
          ) : null}
        </ul>
        <p className="bg-system-fail-bg rounded-r3 px-padding-p5 py-padding-p3 typography-caption-1-regular text-system-fail-text">
          누적 신고가 기준에 도달했어요. 이 {contentWord} 처리와 함께{' '}
          {kind === 'bunch' ? '번치' : '작성자'} 이용 정지를 검토해 주세요.
        </p>
      </div>
    </section>
  );
}
