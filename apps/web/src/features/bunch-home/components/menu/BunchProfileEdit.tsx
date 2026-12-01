'use client';

import { isApiError } from '@app/api-core';
import { toast } from '@app/design-system';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { checkBunchNameAvailability } from '@/shared/api/bunchNameAvailability';
import { prohibitedFieldsOf } from '@/shared/api/prohibitedWord';
import { PageLoading } from '@/shared/components/loading/PageLoading';
import { useBackOr } from '@/shared/hooks/useBackOr';
import { toastAfterNavigation } from '@/shared/lib/navigation/toastAfterNavigation';
import { loadFailed } from '@/shared/query/loadFailed';
import { myProfileQueryOptions } from '@/shared/query/myProfile';
import type { BunchProfileDraft, ProhibitedValues } from '../../lib/profileEdit';
import { BUNCH_HOME_MESSAGES } from '../../constants/messages';
import { BUNCH_HOME_PATHS } from '../../constants/paths';
import { PERMISSION_DENIED_CODE } from '../../constants/roles';
import { toEditableBunchProfile } from '../../model/bunchHome';
import { bunchHomeQueryOptions, useUpdateBunchProfileMutation } from '../../queries/bunchHome';
import { BunchHomeError } from '../home/BunchHomeError';
import { BunchProfileEditScreen } from './BunchProfileEditScreen';

// 서버가 이름 중복으로 거절한 코드(번치 만들기와 같음)
const NAME_TAKEN_CODE = 'BUNCH_001';

/**
 * `/bunch/menu/profile` 번치 프로필 편집: 내 기본 번치(`members/me`)의 번치 홈 프로필이 초기값
 * 프로필을 바꿀 권한(`permissions.canEditProfile`)이 없으면 더보기 메뉴로, 번치가 없으면 번치 탭으로
 * 저장하면 바뀐 값을 다시 받은 뒤 번치 메인탭으로 이동하고 거기서 토스트(화면설계서 2145:39607 6, 사용자 결정)
 */
export function BunchProfileEdit() {
  const router = useRouter();
  const backOr = useBackOr();
  const me = useQuery(myProfileQueryOptions());
  const bunchId = me.data?.bunch?.id;
  // 저장해 둔 값이 있으면 폼을 바로 열고 뒤에서 서버 값을 다시 받음(손대기 전이면 폼이 새 버전으로 맞춤). 번치를 알게 돼 key가 바뀔 때도 받도록 staleTime 0
  const home = useQuery({ ...bunchHomeQueryOptions(bunchId), staleTime: 0 });
  const profile = home.data ? toEditableBunchProfile(home.data) : undefined;
  const update = useUpdateBunchProfileMutation(bunchId);
  const [takenName, setTakenName] = useState<string | null>(null);
  const [prohibited, setProhibited] = useState<ProhibitedValues>({});
  // 다른 곳에서 바뀐 걸 알게 되면 폼을 최신 값으로 다시 엶
  const [formRevision, setFormRevision] = useState(0);
  // 권한 변경 안내 뒤 더보기로 가는 중(이동이 끝날 때까지 나가기 확인·다시 저장을 막음)
  const [leaving, setLeaving] = useState(false);

  const hasNoBunch = me.isSuccess && bunchId === undefined;
  const cannotEdit = profile !== undefined && !profile.canEdit;
  // 저장해 둔 값으로 연 폼이 서버에서 권한 없음을 받으면 입력이 사라지므로 알림(저장 때 권한 거부와 같은 안내)
  // 저장본부터 권한이 없어 폼을 연 적이 없으면 알리지 않음
  const [openedFromCache] = useState(() =>
    home.data ? toEditableBunchProfile(home.data).canEdit : false,
  );
  const lostPermission = cannotEdit && openedFromCache && home.isFetchedAfterMount && !leaving;
  useEffect(() => {
    if (hasNoBunch) router.replace(BUNCH_HOME_PATHS.home);
    else if (cannotEdit) {
      if (lostPermission) toastAfterNavigation(BUNCH_HOME_MESSAGES.memberManagePermissionChanged);
      router.replace(BUNCH_HOME_PATHS.menu);
    }
  }, [hasNoBunch, cannotEdit, lostPermission, router]);

  // 받은 값이 하나도 없을 때만 오류 화면(다시 받기만 실패하면 입력 중인 폼을 지우지 않음)
  if (loadFailed(me) || loadFailed(home)) {
    return (
      <BunchHomeError
        onRetry={() => {
          // 실패한 쪽을 모두 다시 받음(me 다시 받기만 실패하고 번치 홈은 값 없이 실패한 경우 포함)
          if (me.isError) void me.refetch();
          if (home.isError) void home.refetch();
        }}
      />
    );
  }

  // 다른 화면으로 보내는 동안은 화면 이동이라 로딩
  if (hasNoBunch || cannotEdit) return <PageLoading />;
  // 값이 없을 때만 폼 자리에 스켈레톤(헤더는 실제라 바로 뒤로 갈 수 있음)
  if (!profile?.canEdit) {
    return (
      <>
        <p role="status" className="sr-only">
          번치 프로필을 불러오는 중이에요
        </p>
        <BunchProfileEditScreen
          initial={undefined}
          onBack={() => backOr(BUNCH_HOME_PATHS.menu)}
          onSave={() => {}}
        />
      </>
    );
  }
  // 버전이 없으면 저장할 수 없으므로 폼을 열지 않고 다시 받기를 권함(서버가 주지 않는 경우 대비)
  if (profile.profileVersion === undefined) {
    return <BunchHomeError onRetry={() => void home.refetch()} />;
  }

  const awaitingFresh = !home.isFetchedAfterMount && home.isFetching;

  const save = ({
    name,
    description,
    isPrivate,
    image,
    expectedProfileVersion,
  }: BunchProfileDraft) => {
    if (expectedProfileVersion === undefined || update.isPending) return;
    // 서버가 버전 불일치를 거절하는지 명세에 없어, 이미 받은 최신 버전과 다르면 보내지 않고 최신 값으로 다시 엶
    const latest = home.data?.profileVersion;
    if (home.isFetchedAfterMount && latest != null && latest !== expectedProfileVersion) {
      setFormRevision((revision) => revision + 1);
      setProhibited({});
      toast(BUNCH_HOME_MESSAGES.profileChangedElsewhere);
      return;
    }
    update.mutate(
      { name, introduction: description, isPrivate, image, expectedProfileVersion },
      {
        onSuccess: () => {
          router.replace(BUNCH_HOME_PATHS.home);
          // 저장하면 번치 탭으로 이동하므로 도착 화면의 전환·로딩이 끝난 뒤 탭 막대 위에 뜸
          toastAfterNavigation(BUNCH_HOME_MESSAGES.profileSaved, { icon: 'success' });
        },
        onError: (error) => {
          // 그 사이 메인 관리자가 아니게 됐으면 안내 뒤 더보기로(멤버 관리와 같음, 기능명세 5.4.1 예외)
          if (isApiError(error) && error.code === PERMISSION_DENIED_CODE) {
            setLeaving(true);
            void home.refetch();
            toastAfterNavigation(BUNCH_HOME_MESSAGES.memberManagePermissionChanged);
            // 기록과 관계없이 더보기로(직접 들어온 경우 이전 기록이 다른 탭일 수 있음)
            router.replace(BUNCH_HOME_PATHS.menu);
            return;
          }
          if (isApiError(error) && error.code === NAME_TAKEN_CODE) {
            setTakenName(name.normalize('NFC').trim());
            return;
          }
          // 이름·소개에 금칙어: 걸린 칸 아래에 안내(기능명세 5.5.5). 칸을 알 수 없으면 일반 실패로 안내
          const fields = prohibitedFieldsOf(error);
          const nameProhibited = fields?.includes('name') ?? false;
          const descriptionProhibited = fields?.includes('introduction') ?? false;
          if (nameProhibited || descriptionProhibited) {
            setProhibited({
              ...(nameProhibited ? { name } : {}),
              ...(descriptionProhibited ? { description } : {}),
            });
            return;
          }
          if (fields) {
            toast(BUNCH_HOME_MESSAGES.profileSaveFailed);
            return;
          }
          // 버전 충돌 코드는 Swagger에 없어, 다시 받은 버전이 폼을 연 때와 다르면 다른 곳에서 바뀐 것으로 봄
          void home.refetch().then(({ data }) => {
            const latest = data?.profileVersion;
            if (latest !== undefined && latest !== null && latest !== expectedProfileVersion) {
              setFormRevision((revision) => revision + 1);
              // 최신 값으로 새로 여는 폼에는 예전 금칙어 거부를 남기지 않음(남기면 다시 열 때 이유 없이 그 칸으로 초점이 감)
              setProhibited({});
              toast(BUNCH_HOME_MESSAGES.profileChangedElsewhere);
              return;
            }
            toast(BUNCH_HOME_MESSAGES.profileSaveFailed);
          });
        },
      },
    );
  };

  return (
    <BunchProfileEditScreen
      // 번치가 바뀌거나 다른 곳에서 바뀐 걸 알면 입력 상태를 새 초기값으로
      key={`${bunchId}:${formRevision}`}
      characterType={profile.characterType}
      initial={profile}
      onBack={() => backOr(BUNCH_HOME_PATHS.menu)}
      onSave={save}
      // 저장 성공 뒤 이동이 시작되기 전에도 나가기 확인·다시 저장을 막음
      saving={update.isPending || update.isSuccess || leaving}
      // 저장해 둔 값으로 연 뒤 서버 값을 처음 받는 동안은 저장하기만 막음(옛 버전으로 보내지 않게, 다시 받기 실패면 풀림)
      submitLocked={awaitingFresh}
      takenName={takenName}
      prohibited={prohibited}
      checkName={
        bunchId === undefined
          ? undefined
          : (name) => checkBunchNameAvailability(name, { excludeBunchId: bunchId })
      }
    />
  );
}
