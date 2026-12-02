import type { ReactNode } from 'react';
import { cn, ColorBadge, ProfileImage } from '@app/design-system';
import type {
  BunchReportDetail,
  BundleReportDetail,
  CommentReportDetail,
  ReportDetail,
  ThreadPost,
} from '@/api/reports/types';
import defaultProfile from '@/assets/images/profile/default-profile.svg';
import { formatDateTime, formatFullDate } from '@/lib/format';
import { suspensionNote } from '../../lib/reportText';

const WITHDRAWN = '탈퇴한 회원';
/** 번들 사진은 4장까지 보여 주고 넘치면 「+N」(기능명세 9.3.4 상세 동작 2) */
const PHOTO_SLOTS = 4;
// 사진 한 칸(실제 사진과 회색 빈 칸이 같은 크기·바탕). 받는 중·실패해도 회색으로 보임
const PHOTO_SLOT_CLASS = 'bg-surface-tertiary rounded-r2 block h-25 w-18.75';

const Dot = () => (
  <span aria-hidden="true" className="text-text-quaternary">
    ・
  </span>
);

const Note = ({ children }: { children: ReactNode }) => (
  <span className="typography-body-4-regular text-text-tertiary">{children}</span>
);

const Card = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div
    className={cn(
      'bg-surface-secondary rounded-r4 px-padding-p6 py-padding-p7 gap-s6 flex flex-col',
      className,
    )}
  >
    {children}
  </div>
);

/** 번들 신고 대상(Figma 8273:146589): 번치·발행일·참여 멤버, 제목, 사진 4장(+N) */
function BundleTarget({ detail }: { detail: BundleReportDetail }) {
  const { bunch, bundle } = detail;
  // 자동 조치된 신고는 처리할 수 없는 상태라 정지 표시를 붙이지 않음(기능명세 9.3.17 예외)
  const note = detail.autoClosed === null ? suspensionNote(bunch) : null;
  const extra = bundle.photoCount - PHOTO_SLOTS;
  return (
    <Card>
      <div className="gap-s5 flex items-center">
        <ProfileImage
          size="XS"
          src={bunch.profileImageUrl ?? defaultProfile}
          className="border-border-tertiary border"
        />
        <p className="gap-s5 flex min-w-0 flex-wrap items-center">
          <span className="typography-body-1-semi-bold text-text-primary">{bunch.name}</span>
          {note ? <Note>{note}</Note> : null}
          <span className="gap-s3 typography-body-4-regular text-text-tertiary flex items-center">
            <span>
              <span className="typography-body-4-semi-bold">
                {formatFullDate(new Date(bundle.publishedAt))}
              </span>{' '}
              발행
            </span>
            <Dot />
            <span>
              참여 멤버{' '}
              <span className="typography-body-4-semi-bold">{bundle.members.join(', ')}</span>
            </span>
          </span>
        </p>
      </div>
      <div className="gap-s3 flex flex-col">
        <p className="gap-s3 flex items-center">
          <span className="typography-heading-1-semibold text-text-primary">{bundle.title}</span>
          {bundle.deleted ? (
            <ColorBadge variant="weak" color="gray">
              삭제됨
            </ColorBadge>
          ) : null}
        </p>
        <div className="gap-s4 flex items-center">
          {/* 실제 사진은 신고 판단에 쓰여 화면 읽기에도 보임. 썸네일이 없는 자리(삭제된 번들은 사진을 보관하지 않음, 9.3.4 예외)는 회색 빈 칸이라 숨김 */}
          <div className="flex gap-1">
            {Array.from({ length: Math.min(PHOTO_SLOTS, bundle.photoCount) }, (_, index) => {
              const src = bundle.thumbnailUrls[index];
              return src ? (
                <img
                  key={index}
                  src={src}
                  alt={bundle.title ? `${bundle.title} 사진 ${index + 1}` : `사진 ${index + 1}`}
                  loading="lazy"
                  width={75}
                  height={100}
                  className={cn(PHOTO_SLOT_CLASS, 'object-cover')}
                />
              ) : (
                <span key={index} aria-hidden="true" className={PHOTO_SLOT_CLASS} />
              );
            })}
          </div>
          {bundle.deleted ? (
            <span className="typography-body-1-medium text-text-tertiary">
              사진 {bundle.photoCount}장
            </span>
          ) : extra > 0 ? (
            <span className="typography-body-1-medium text-text-tertiary">
              <span className="sr-only">사진 {bundle.photoCount}장 중 4장 표시, 나머지 </span>+
              {extra}
            </span>
          ) : (
            <span className="sr-only">사진 {bundle.photoCount}장</span>
          )}
        </div>
      </div>
    </Card>
  );
}

const authorName = (post: ThreadPost) => post.authorNickname ?? `${WITHDRAWN} ${post.authorId}`;

/** 댓글·답글 한 개(프로필·작성자·번치·일시·구분·내용) */
function ThreadItem({
  post,
  reported,
  note,
  deleted,
}: {
  post: ThreadPost;
  reported?: boolean;
  note?: string | null;
  deleted?: boolean;
}) {
  const withdrawn = post.authorNickname === null;
  return (
    <div
      className={cn(
        'gap-s5 flex items-start',
        reported &&
          'border-system-fail-border bg-surface-primary rounded-r4 px-padding-p5 py-padding-p4 border',
      )}
    >
      {/* 탈퇴한 작성자는 mapper가 이미지를 비워 기본 이미지(9.3.3 로직 5) */}
      <ProfileImage
        size="XS"
        src={post.authorImageUrl ?? defaultProfile}
        className="border-border-tertiary border"
      />
      <div className="gap-s1 flex min-w-0 flex-1 flex-col">
        <p className="gap-s3 typography-body-4-regular text-text-tertiary flex flex-wrap items-center">
          <span className="typography-body-2-semibold text-text-primary">{authorName(post)}</span>
          {note ? <span>{note}</span> : null}
          <span>{post.bunchName}</span>
          <Dot />
          <span>{formatDateTime(post.writtenAt)}</span>
          <Dot />
          <span>{post.kind === 'comment' ? '댓글' : '답글'}</span>
        </p>
        <p className="typography-body-3-regular text-text-secondary">{post.content}</p>
      </div>
      {reported ? (
        <span className="gap-s2 flex shrink-0">
          {deleted ? (
            <ColorBadge variant="weak" color="gray">
              삭제됨
            </ColorBadge>
          ) : null}
          {withdrawn ? (
            <ColorBadge variant="weak" color="gray">
              탈퇴
            </ColorBadge>
          ) : null}
          {/* Figma 「신고됨」: system-fail 바탕·글자, 작은 배지 */}
          <ColorBadge size="sm" className="bg-system-fail-bg text-system-fail-text">
            신고됨
          </ColorBadge>
        </span>
      ) : null}
    </div>
  );
}

/** 댓글·답글 신고 대상(Figma 8273:146156): 원본 번들 한 줄, 부모 댓글, 신고된 글(빨간 테두리), 신고되지 않은 답글 수 */
function ThreadTarget({ detail }: { detail: CommentReportDetail }) {
  const { origin, parent, reported, otherReplies } = detail;
  const reportedNote = detail.autoClosed === null ? suspensionNote(detail.author) : null;
  const reportedItem = (
    <ThreadItem post={reported} reported note={reportedNote} deleted={reported.deleted} />
  );
  return (
    <Card>
      <p className="gap-s3 typography-body-4-regular text-text-tertiary flex flex-wrap items-center">
        <span className="typography-body-3-semibold text-text-primary">{origin.bunchName}</span>
        <span>「{origin.bundleTitle}」</span>
        <Dot />
        <span>{formatFullDate(new Date(origin.publishedAt))} 발행</span>
      </p>
      {parent ? (
        <div className="gap-s4 flex flex-col">
          <ThreadItem post={parent} />
          {/* 답글은 부모 댓글 아래 들여 씀 */}
          <div className="ps-s10">{reportedItem}</div>
        </div>
      ) : (
        reportedItem
      )}
      {otherReplies > 0 ? (
        <p className="gap-s3 typography-body-4-regular text-text-tertiary flex items-center">
          <span>
            {parent ? `이 댓글의 다른 답글 ${otherReplies}개` : `이 댓글의 답글 ${otherReplies}개`}
          </span>
          <Dot />
          <span>신고되지 않음</span>
        </p>
      ) : null}
    </Card>
  );
}

/** 번치 신고 대상(Figma 8273:145670): 프로필·이름·공개 여부·소개·수치, 차단한 번치 수 카드 */
function BunchTarget({ detail }: { detail: BunchReportDetail }) {
  const { bunch } = detail;
  // 자동 조치된 신고는 처리할 수 없는 상태라 정지 표시를 붙이지 않음(기능명세 9.3.17 예외)
  const note = detail.autoClosed === null ? suspensionNote(bunch) : null;
  return (
    <div className="gap-s3 flex flex-col">
      <Card className="gap-s5 flex-row items-center">
        <ProfileImage
          size="M"
          src={bunch.deleted ? defaultProfile : (bunch.profileImageUrl ?? defaultProfile)}
          className="border-border-tertiary border"
        />
        <div className="gap-s1 flex min-w-0 flex-col">
          <p className="gap-s4 flex flex-wrap items-center">
            <span className="typography-heading-2-semibold text-text-primary">{bunch.name}</span>
            <span className="typography-body-4-semi-bold text-text-tertiary">
              {bunch.visibility === 'public' ? '공개' : '비공개'}
            </span>
            {note ? <Note>{note}</Note> : null}
            {bunch.deleted ? (
              <ColorBadge variant="weak" color="gray">
                삭제됨
              </ColorBadge>
            ) : null}
          </p>
          <p className="typography-body-3-regular text-text-secondary">{bunch.intro ?? '-'}</p>
          <p className="gap-s3 typography-body-4-regular text-text-tertiary flex flex-wrap items-center">
            <span>
              멤버 <b className="typography-body-4-semi-bold">{bunch.memberCount}</b> 번들{' '}
              <b className="typography-body-4-semi-bold">{bunch.bundleCount}</b> 팔로워{' '}
              <b className="typography-body-4-semi-bold">{bunch.followerCount}</b>
            </span>
            <Dot />
            <span>
              개설{' '}
              <b className="typography-body-4-semi-bold">
                {formatFullDate(new Date(bunch.createdAt))}
              </b>
            </span>
            <Dot />
            <span>
              관리자 <b className="typography-body-4-semi-bold">{bunch.adminNickname}</b>
            </span>
          </p>
        </div>
      </Card>
      <div className="border-border-secondary rounded-r4 px-padding-p6 py-padding-p4 flex flex-col border">
        <span className="typography-caption-1-regular text-text-tertiary">
          이 번치를 차단한 번치
        </span>
        <span className="typography-heading-1-semibold text-text-primary">
          {bunch.blockedByCount}곳
        </span>
      </div>
    </div>
  );
}

export type ReportTargetSectionProps = { detail: ReportDetail; titleId: string };

/** 「신고 대상」 영역(기능명세 9.3.4·9.3.8·9.3.11 상세 동작 2) */
export function ReportTargetSection({ detail, titleId }: ReportTargetSectionProps) {
  return (
    <section aria-labelledby={titleId} className="gap-s3 flex flex-col">
      <h3 id={titleId} className="typography-heading-2-semibold text-text-primary">
        신고 대상
      </h3>
      {detail.target === 'bundle' ? (
        <BundleTarget detail={detail} />
      ) : detail.target === 'bunch' ? (
        <BunchTarget detail={detail} />
      ) : (
        <ThreadTarget detail={detail} />
      )}
    </section>
  );
}
