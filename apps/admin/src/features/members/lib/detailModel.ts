import type { ColorBadgeColor } from '@app/design-system';
import type { BunchDetail, MemberDetail } from '@/api/suspensions/types';
import type {
  PastSuspension,
  ReceivedBunch,
  ReportCounts,
  ReportItem,
  Suspension,
} from '@/api/types';
import { formatDateTimeParts, formatFullDate } from '@/lib/format';
import {
  BUNCH_STATUS_COLOR,
  BUNCH_STATUS_LABEL,
  MEMBER_STATUS_COLOR,
  MEMBER_STATUS_LABEL,
  PROVIDER_LABEL,
  REPORT_REASON_LABEL,
  ROLE_LABEL,
} from '../model';

/** 「빵순이들 (관리자)」처럼 이름 뒤에 흐린 글씨가 붙는 한 덩어리 */
type InfoChip = { text: string; note?: string | undefined };

/** 회원·번치 상세가 함께 쓰는 표시용 모델(화면설계서 6-2·6-5·6-7) */
export type SuspensionDetailModel = {
  title: string;
  profileImageUrl?: string | undefined;
  badge: { label: string; color: ColorBadgeColor };
  /** 「회원 ID u_1 ・ 카카오 가입」 / 「번치 ID b_1 ・ 2026.03.12 개설」 */
  idLine: string;
  statusLabel: string;
  /** 상태 칸 두 줄(정지 기간·사유 또는 정지 이력·마지막 정지) */
  statusLines: [string, string];
  reportCountLabel: string;
  /** 최근 신고(없으면 null)와 받은 신고 수 */
  latestReport: ReportItem | null;
  reportCounts: ReportCounts;
  affiliationLabel: string;
  affiliation: InfoChip[];
  reportsTitle: string;
  /** 신고 내역 화면 맨 위 요약 줄 */
  reportsSummary: string;
  history: MemberDetail['history'];
  /** 정지 중이면 해제 버튼·확인창 문구 */
  unsuspend: { button: string; title: string; description: string } | null;
};

const shortDate = (iso: string) => formatDateTimeParts(iso).date;

const suspendedLines = (suspension: Suspension, reasonSuffix = ''): [string, string] => {
  const period =
    suspension.endAt === null
      ? '영구'
      : `${formatFullDate(new Date(suspension.startAt))} - ${formatFullDate(new Date(suspension.endAt))} (${suspension.days}일)`;
  return [
    `정지・${period}`,
    `사유 | ${suspension.reason ? REPORT_REASON_LABEL[suspension.reason] : '-'}${reasonSuffix}`,
  ];
};

const releasedLines = (
  count: number,
  last: PastSuspension | null,
  statusLabel = '정상',
): [string, string] => {
  const method = last?.releaseMethod === 'admin' ? '관리자 해제' : '기간 만료';
  return [
    `${statusLabel}・이용 정지 이력 ${count}회`,
    last
      ? `마지막 정지 | ${shortDate(last.startAt)} - ${shortDate(last.releasedAt)} | ${method}`
      : '마지막 정지 | -',
  ];
};

/** 해제 뒤 탈퇴한 회원은 닉네임 대신 「탈퇴한 회원」(기능명세 9.2.11 예외) */
export const WITHDRAWN_NAME = '탈퇴한 회원';

/** 탈퇴는 계정 상태로 판단(서버가 닉네임을 함께 줘도 「탈퇴한 회원」). 목록·상세가 함께 씀 */
export const isWithdrawn = (member: {
  memberStatus: MemberDetail['memberStatus'];
  nickname: string | null;
}) => member.memberStatus === 'withdrawn' || member.nickname === null;

export const memberDetailModel = (member: MemberDetail): SuspensionDetailModel => {
  const withdrawn = isWithdrawn(member);
  const nickname = withdrawn ? WITHDRAWN_NAME : (member.nickname ?? WITHDRAWN_NAME);
  // 가입 방식을 모르면 「가입」 줄을 뺌
  const idLine = member.provider
    ? `회원 ID ${member.id} ・ ${PROVIDER_LABEL[member.provider]} 가입`
    : `회원 ID ${member.id}`;
  const affiliation = member.bunches.map((bunch) => ({
    text: bunch.name,
    note: ROLE_LABEL[bunch.role],
  }));
  const bunchText = affiliation.map((item) => `${item.text}(${item.note})`).join(', ');
  return {
    title: nickname,
    // 탈퇴한 회원은 기본 이미지
    profileImageUrl: withdrawn ? undefined : member.profileImageUrl,
    badge: {
      label: MEMBER_STATUS_LABEL[member.memberStatus],
      color: MEMBER_STATUS_COLOR[member.memberStatus],
    },
    idLine,
    statusLabel: '가입상태',
    statusLines: member.suspension
      ? suspendedLines(member.suspension)
      : // 해제 뒤 탈퇴한 회원은 배지와 같게 「탈퇴・이용 정지 이력 N회」
        releasedLines(
          member.suspensionCount,
          member.lastSuspension,
          MEMBER_STATUS_LABEL[member.memberStatus],
        ),
    reportCountLabel: '받은 신고 수',
    latestReport: member.latestReport,
    reportCounts: member.reportCounts,
    affiliationLabel: '소속 번치',
    affiliation,
    reportsTitle: '신고 내역',
    reportsSummary: bunchText ? `${idLine} ・ ${bunchText}` : idLine,
    history: member.history,
    unsuspend: member.suspension
      ? {
          button: '이용 정지 해제',
          title: `${nickname} 님의 이용 정지를 해제할까요?`,
          description:
            '해제하면 바로 앱을 정상적으로 이용할 수 있어요. 처리 이력에 ‘이용 정지 해제’가 기록돼요.',
        }
      : null,
  };
};

/** 그사이 삭제된 번치는 이름 대신 「삭제된 번치」 + 번치 ID(회원의 「탈퇴한 회원」과 같은 방식) */
const DELETED_BUNCH_NAME = '삭제된 번치';
export const bunchName = (bunch: { id: string; name: string | null; deleted: boolean }) =>
  bunch.deleted || bunch.name === null ? `${DELETED_BUNCH_NAME} ${bunch.id}` : bunch.name;

/** 신고 내역 화면 맨 위 요약(이름·상태 Badge·요약 줄) */
export type ReportsHeader = Pick<SuspensionDetailModel, 'title' | 'badge' | 'reportsSummary'>;

const bunchReportsSummary = (bunch: Pick<ReceivedBunch, 'id' | 'adminNickname' | 'memberCount'>) =>
  `번치 ID ${bunch.id} ・ 관리자 ${bunch.adminNickname ?? '-'} ・ 멤버 ${bunch.memberCount}명`;

/** 번치 상세 없이 신고 내역 응답의 번치 요약으로 만든 머리말(정지 이력이 없는 번치, 신고 상세에서 옴) */
export const bunchReportsHeader = (bunch: ReceivedBunch): ReportsHeader => ({
  title: bunchName(bunch),
  badge: {
    label: BUNCH_STATUS_LABEL[bunch.bunchStatus],
    color: BUNCH_STATUS_COLOR[bunch.bunchStatus],
  },
  reportsSummary: bunchReportsSummary(bunch),
});

export const bunchDetailModel = (bunch: BunchDetail): SuspensionDetailModel => ({
  title: bunchName(bunch),
  profileImageUrl: bunch.profileImageUrl,
  badge: {
    label: BUNCH_STATUS_LABEL[bunch.bunchStatus],
    color: BUNCH_STATUS_COLOR[bunch.bunchStatus],
  },
  // 삭제된 번치는 개설일이 없어 뺌
  idLine: bunch.createdAt
    ? `번치 ID ${bunch.id} ・ ${formatFullDate(new Date(bunch.createdAt))} 개설`
    : `번치 ID ${bunch.id}`,
  statusLabel: '번치 상태',
  statusLines: bunch.suspension
    ? suspendedLines(
        bunch.suspension,
        // 이 기능 이전 정지는 누적 횟수가 없어 뺌
        bunch.accumulatedCount === null ? '' : ` (번들 누적 신고 ${bunch.accumulatedCount}회)`,
      )
    : releasedLines(bunch.suspensionCount, bunch.lastSuspension),
  reportCountLabel: '받은 번들 신고',
  latestReport: bunch.latestReport,
  reportCounts: bunch.reportCounts,
  affiliationLabel: '관리자・멤버',
  affiliation: [
    { text: bunch.adminNickname ?? '-', note: '관리자' },
    { text: `멤버 ${bunch.memberCount}명` },
  ],
  reportsTitle: '번들 신고 내역',
  reportsSummary: bunchReportsSummary(bunch),
  history: bunch.history,
  unsuspend: bunch.suspension
    ? {
        button: '번치 이용 정지 해제',
        title: `${bunchName(bunch)} 번치의 이용 정지를 해제할까요?`,
        description:
          '해제하면 번치가 피드와 검색에 다시 노출되고, 멤버가 다시 이용할 수 있어요. 정지 중 삭제된 번들은 복구되지 않아요.',
      }
    : null,
});
