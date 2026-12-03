import type { ReportAction, ReportDetail } from '@/api/reports/types';
import type { SuspensionPeriod } from '@/api/types';
import { formatDateTimeParts } from '@/lib/format';
import { suspensionPeriodLabel } from '@/lib/reportLabels';

/** 상세 Header 제목(기능명세 9.3.4·9.3.8·9.3.11) */
export const detailTitle = (detail: Pick<ReportDetail, 'target'>) =>
  detail.target === 'bundle'
    ? '번들 신고'
    : detail.target === 'bunch'
      ? '번치 신고'
      : '댓글・답글 신고';

/** 탈퇴한 작성자 표기 「탈퇴한 회원 {회원 ID}」, ID가 없으면 「탈퇴한 회원」(기능명세 9.3.3 로직 5) */
export const withdrawnAuthor = (id: string) => (id ? `탈퇴한 회원 ${id}` : '탈퇴한 회원');

/** 신고 ID 표시(「#R-1029」) */
export const reportCode = (id: string) => `#R-${id}`;

const contentWord = (detail: ReportDetail) =>
  detail.target === 'bundle'
    ? '번들'
    : detail.target === 'bunch'
      ? '번치'
      : detail.target === 'reply'
        ? '답글'
        : '댓글';

/** 신고 처리 영역 제목(「동일 번들에 접수된 신고 3건」) */
export const processTitle = (detail: ReportDetail) =>
  `동일 ${contentWord(detail)}에 접수된 신고 ${detail.reports.length}건`;

type ProcessOption = { action: ReportAction; title: string; description: string };

/**
 * 처리 방법 카드(기능명세 9.3.5·9.3.9·9.3.12). 이미 정지 중이면 이용 정지 카드는 빠짐(9.3.20 로직 2)
 * 영구정지를 고르면 자동 해제 안내 문장은 빼고 보임(풀리지 않는 정지라)
 */
export const processOptions = (
  detail: ReportDetail,
  period: SuspensionPeriod | null = null,
): ProcessOption[] => {
  const release = (sentence: string) => (period === 'permanent' ? '' : ` ${sentence}`);
  const dismiss: ProcessOption = {
    action: 'dismiss',
    title: '기각',
    description: '문제없음으로 처리하고 그대로 유지해요.',
  };
  if (detail.target === 'bunch') {
    if (detail.bunch.suspended) return [dismiss];
    return [
      {
        action: 'suspend',
        title: '이용 정지',
        description:
          '피드와 검색에서 보이지 않고, 멤버도 번치를 이용할 수 없어요.' +
          release('정지 기간이 끝나면 자동으로 풀려요.'),
      },
      dismiss,
    ];
  }
  const remove: ProcessOption = {
    action: 'delete',
    title: '삭제',
    description: '누구도 볼 수 없게 영구 삭제해요. 되돌릴 수 없어요.',
  };
  if (detail.target === 'bundle') {
    const options: ProcessOption[] = [
      {
        action: 'hide',
        title: '숨김',
        description:
          '번치 멤버만 보이고 피드와 다른 번치에서는 안 보여요. 나중에 다시 보이게 할 수 있어요.',
      },
      remove,
    ];
    if (!detail.bunch.suspended) {
      options.push({
        action: 'suspend',
        title: '번치 이용 정지',
        description:
          '선택 기간 동안 번치가 피드와 검색에서 사라지고, 멤버도 번치를 이용할 수 없어요.' +
          release('기간이 끝나면 자동으로 풀려요.'),
      });
    }
    return [...options, dismiss];
  }
  const word = contentWord(detail);
  const options: ProcessOption[] = [
    {
      action: 'hide',
      title: '숨김',
      description: `이 ${word}만 '운영 정책에 따라 숨겨진 ${word}이에요.'로 바뀌어요. 나중에 다시 보이게 할 수 있어요.`,
    },
    remove,
  ];
  if (!detail.author.suspended) {
    options.push({
      action: 'suspend',
      title: '회원 이용 정지',
      description: `이 ${word}은 숨김 처리되고, 작성자는 정지 기간 동안 앱 이용이 제한돼요.${release('기간이 끝나면 자동으로 풀려요.')}`,
    });
  }
  return [...options, dismiss];
};

/** 처리 방법을 고르지 않았을 때 버튼 문구(기능명세 9.3.12 상세 동작 3, 번들·댓글도 같은 문구로) */
const UNSELECTED_BUTTON = '신고 처리 조건을 선택해 주세요.';

/** 하단 버튼 문구(기능명세 9.3.5 상세 동작 4, 9.3.9 상세 동작 5, 9.3.12 상세 동작 5·6) */
export const processButtonLabel = (
  detail: ReportDetail,
  action: ReportAction | null,
  period: SuspensionPeriod,
) => {
  if (action === null) return UNSELECTED_BUTTON;
  if (action === 'hide') return '숨김으로 처리';
  if (action === 'delete') return '삭제로 처리';
  if (action === 'dismiss') return '기각으로 처리';
  if (detail.target === 'bunch') return `${suspensionPeriodLabel(period)} 정지하기`;
  if (detail.target === 'bundle') return `번치 ${suspensionPeriodLabel(period)} 정지하기`;
  return `회원 ${suspensionPeriodLabel(period)} 정지하기`;
};

/** 확인창이 필요한 처리(번들 삭제 9.3.7, 번치·회원 이용 정지 9.3.18·9.3.19). 번치 신고 정지와 댓글 삭제는 바로 요청 */
export const needsConfirm = (detail: ReportDetail, action: ReportAction | null) =>
  (action === 'delete' && detail.target === 'bundle') ||
  (action === 'suspend' && detail.target !== 'bunch');

export type ConfirmText = { title: string; description: string; confirm: string };

/** 확인창 문구. 일괄 처리할 신고가 0건이면 그 문장을 뺌(9.3.18·9.3.19 예외) */
export const confirmText = (
  detail: ReportDetail,
  action: ReportAction,
  period: SuspensionPeriod,
  authorName: string,
): ConfirmText => {
  if (action === 'delete') {
    return {
      title: '이 번들을 삭제할까요?',
      description: `삭제하면 누구도 볼 수 없고 되돌릴 수도 없어요. 이 번들에 접수된 신고 ${detail.reports.length}건은 모두 ‘조치’ 상태로 변경돼요.`,
      confirm: '삭제하기',
    };
  }
  const count = detail.pendingRelatedCount;
  if (detail.target === 'bundle') {
    return {
      title: `${detail.bunch.name} 번치를 ${suspensionPeriodLabel(period)} 정지할까요?`,
      description:
        count > 0
          ? `정지 기간 동안 번치가 피드와 검색에서 보이지 않고, 멤버도 번치를 이용할 수 없어요. 이 번들은 삭제되고, 이 번치에 남은 검토 중 신고 ${count}건도 함께 ‘조치’ 처리돼요.`
          : '정지 기간 동안 번치가 피드와 검색에서 보이지 않고, 멤버도 번치를 이용할 수 없어요. 이 번들은 삭제돼요.',
      confirm: '정지하기',
    };
  }
  const word = contentWord(detail);
  return {
    title: `${authorName} 님을 ${suspensionPeriodLabel(period)} 이용 정지할까요?`,
    description:
      count > 0
        ? `정지 기간 동안 앱 이용이 제한돼요. 이 ${word}은 숨김 처리되고, 이 회원에게 남은 검토 중 신고 ${count}건도 함께 ‘조치’ 처리돼요.`
        : `정지 기간 동안 앱 이용이 제한돼요. 이 ${word}은 숨김 처리돼요.`,
    confirm: '정지하기',
  };
};

/** 이름 옆 정지 표시: 정지 중이면 「정지 중 ・ MM.DD까지」(영구 「영구 정지 중」), 이력만 있으면 「・ 정지 이력 N회」(9.3.17) */
export const suspensionNote = (state: {
  suspended: { endAt: string | null } | null;
  suspensionCount: number;
}) => {
  if (state.suspended) {
    return state.suspended.endAt === null
      ? '영구 정지 중'
      : `정지 중 ・ ${formatDateTimeParts(state.suspended.endAt).date}까지`;
  }
  return state.suspensionCount > 0 ? `・ 정지 이력 ${state.suspensionCount}회` : null;
};
