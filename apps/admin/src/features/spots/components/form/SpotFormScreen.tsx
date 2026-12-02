import { LineChevronRightSmallIcon, PageHeader, toast } from '@app/design-system';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import type { SpotDetail } from '@/api/spots/types';
import { spotDetailQueryOptions } from '@/api/spots/queries';
import { TEMPORARY_ERROR } from '@/lib/messages';
import { clearPastDates, EMPTY_SPOT_FORM, spotToForm } from '../../lib/spotForm';
import { SpotForm } from './SpotForm';

// 기능명세 9.4.5 문구. 수정 화면은 Figma·명세에 제목이 없어 「번치 스팟 수정」으로 둠(확인 필요)
const text = {
  list: '번치 스팟 관리',
  register: '번치 스팟 등록',
  edit: '번치 스팟 수정',
  description: '사진과 카드 문구를 입력하면 오른쪽 미리보기에 그대로 보여요.',
  // 낭독용(화면에 보이지 않음)
  breadcrumb: '경로',
  loading: '번치 스팟 정보를 불러오는 중',
} as const;

export type SpotFormScreenProps =
  | {
      kind: 'register';
      draftId: string | null;
      onDraftCreated?: ((_id: string) => void) | undefined;
    }
  | { kind: 'edit'; spotId: string };

/**
 * 번치 스팟 등록·수정 화면(기능명세 9.4.5): 경로, 페이지 헤더, 폼
 * 임시 저장을 이어서 쓰거나 수정할 때는 저장된 값을 받아 채운 뒤 폼을 그림
 */
export function SpotFormScreen(props: SpotFormScreenProps) {
  const navigate = useNavigate();
  const id = props.kind === 'register' ? props.draftId : props.spotId;
  // 열 때마다 최신 값을 다시 받아 채움(다른 관리자 수정·비활성 캐시로 낡은 값을 덮어쓰지 않게)
  const { data, isError, isFetching } = useQuery({
    ...spotDetailQueryOptions(id),
    refetchOnMount: 'always',
  });
  // 폼은 처음 받은 값으로 한 번만 채우고 판단함. 이어 쓴 임시 저장을 등록하면 상세를 다시 받아 상태가 바뀌는데,
  // 그때 맞지 않는 주소로 보고 폼을 내리거나 목록으로 돌리지 않게 함
  const [spot, setSpot] = useState<SpotDetail | undefined>(undefined);
  // 캐시가 있어도 다시 받은 값으로만 채움. 다시 받기에 실패하면 낡은 값으로 채우지 않고 실패 안내
  if (spot === undefined && data !== undefined && !isFetching && !isError) setSpot(data);
  // 폼을 여는 순간의 오늘(자정을 넘겨도 열린 폼의 기준은 그대로)
  const [today] = useState(() => new Date());
  // 임시 저장이 아닌 스팟을 이어서 쓰거나, 임시 저장을 수정하려 하면 맞지 않는 주소
  const mismatch =
    spot !== undefined &&
    // 수정은 노출 중·노출 예정만(종료는 수정하기가 없음, 9.4.13 로직 4)
    (props.kind === 'register'
      ? spot.status !== 'draft'
      : spot.status !== 'active' && spot.status !== 'scheduled');

  useEffect(() => {
    if (isError) toast(TEMPORARY_ERROR);
  }, [isError]);

  useEffect(() => {
    if (mismatch) void navigate({ to: '/spots', replace: true });
  }, [mismatch, navigate]);

  const title = props.kind === 'register' ? text.register : text.edit;
  const waiting = id !== null && (spot === undefined || mismatch);

  return (
    <div className="gap-s13 flex flex-col">
      <div className="gap-s6 flex flex-col">
        <nav aria-label={text.breadcrumb}>
          <ol className="gap-s3 flex items-center">
            <li>
              <Link
                to="/spots"
                className="py-padding-p1 rounded-r2 typography-body-2-regular text-text-tertiary focus-visible:outline-border-brand block focus-visible:outline-2"
              >
                {text.list}
              </Link>
            </li>
            <li aria-hidden="true" className="flex">
              <LineChevronRightSmallIcon className="text-icon-tertiary size-4" />
            </li>
            <li>
              <span
                aria-current="page"
                className="py-padding-p1 typography-body-2-semibold text-text-primary block"
              >
                {title}
              </span>
            </li>
          </ol>
        </nav>
        <PageHeader title={title} description={text.description} className="p-0" />
      </div>
      {waiting ? (
        // 받는 중은 낭독만(짧게 지나감). 실패는 토스트가 알리므로 자리 글자는 읽기 영역에 두지 않음(중복 낭독 방지)
        isError ? (
          <p className="typography-body-3-regular text-text-quaternary">{TEMPORARY_ERROR}</p>
        ) : (
          <p role="status" className="sr-only">
            {text.loading}
          </p>
        )
      ) : (
        <SpotForm
          mode={
            props.kind === 'register'
              ? { kind: 'register', draftId: props.draftId }
              : {
                  kind: 'edit',
                  spotId: props.spotId,
                  startLocked: spot?.status === 'active',
                  original: { startAt: spot?.startAt ?? null, endAt: spot?.endAt ?? null },
                }
          }
          initialValues={
            spot
              ? props.kind === 'register'
                ? clearPastDates(spotToForm(spot), today)
                : spotToForm(spot)
              : EMPTY_SPOT_FORM
          }
          today={today}
          onDraftCreated={props.kind === 'register' ? props.onDraftCreated : undefined}
        />
      )}
    </div>
  );
}
