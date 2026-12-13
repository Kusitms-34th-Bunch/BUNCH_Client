import { Button, ConfirmDialog, LabeledTextField } from '@app/design-system';
import { useNavigate } from '@tanstack/react-router';
import { useRef, useState } from 'react';
import {
  useRegisterSpotMutation,
  useSaveSpotDraftMutation,
  useUpdateSpotMutation,
} from '@/api/spots/queries';
import type { SpotsSearch } from '../../search';
import {
  formToInput,
  hasAnyValue,
  isRegisterReady,
  isValidLink,
  registerConfirmText,
  SPOT_LIMITS,
  type SpotFormValues,
} from '../../lib/spotForm';
import { FormSection } from './FormSection';
import { PeriodField } from './PeriodField';
import { PhotoField } from './PhotoField';
import { PlaceField } from './PlaceField';
import { SpotPreview } from './SpotPreview';
import { TagField } from './TagField';

// 기능명세 9.4.6~9.4.12 문구
const text = {
  photo: { index: 1, title: '사진', description: '피드 카드에 보이는 대표 사진 1장만 올려요.' },
  card: {
    index: 2,
    title: '카드문구',
    description: '피드 카드 위・아래에 보이는 문구예요. 카드에서 넘치지 않도록 글자 수를 제한해요.',
  },
  place: {
    index: 3,
    title: '장소 정보',
    description: "'콕하기'를 누르면 이 장소가 번치의 콕한 장소에 저장돼요.",
  },
  period: {
    index: 4,
    title: '노출 설정',
    description: '기간에 맞춰 자동으로 노출되고 끝나요. 피드에서는 번들 6개마다 1번씩 보여요.',
  },
  name: { label: '장소명', placeholder: 'EX) 플로디스튜디오' },
  intro: { label: '한 줄 소개', placeholder: 'EX) 도자기 원데이 클래스' },
  locationGuide: { label: '위치 안내', placeholder: 'EX) 서울숲역 도보 7분, 뚝섬역 도보 9분' },
  link: { label: '연결링크', placeholder: 'https://' },
  draft: '임시저장',
  register: '등록하기',
  update: '수정하기',
  confirm: { title: '번치 스팟을 등록할까요?', cancel: '아니요', ok: '예' },
} as const;

export type SpotFormMode =
  | { kind: 'register'; draftId: string | null }
  | {
      kind: 'edit';
      spotId: string;
      startLocked: boolean;
    };

type SpotFormProps = {
  mode: SpotFormMode;
  initialValues: SpotFormValues;
  /** 오늘(테스트에서 고정) */
  today: Date;
  /** 수정을 마치면 돌아갈 목록 조건(spots.spec.md 「사용자 흐름과 route」) */
  listSearch: SpotsSearch;
  /** 새 폼에서 처음 임시 저장해 ID를 받았을 때(주소에 남겨 새로고침해도 이어서 쓰게) */
  onDraftCreated?: ((_id: string) => void) | undefined;
};

/**
 * 번치 스팟 등록·수정 폼(기능명세 9.4.5~9.4.12): 왼쪽 입력 4묶음, 오른쪽 앱 미리보기, 아래 버튼
 * 등록: 「임시저장」(입력값이 하나라도 있으면)·「등록하기」(필수 항목이 모두 있고 링크가 맞으면 → 확인창)
 * 수정: 「수정하기」 하나(9.4.13 상세 동작 3), 노출 중이면 시작일을 바꿀 수 없음
 */
export function SpotForm({
  mode,
  initialValues,
  listSearch,
  today,
  onDraftCreated,
}: SpotFormProps) {
  const navigate = useNavigate();
  const [values, setValues] = useState(initialValues);
  // 처음 임시 저장한 뒤로는 같은 임시 저장을 고침
  const [draftId, setDraftId] = useState(mode.kind === 'register' ? mode.draftId : null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  // 고른 사진을 읽는 중에는 이전 사진으로 등록되지 않게 막음
  const [photoBusy, setPhotoBusy] = useState(false);
  // 같은 틱의 두 번째 클릭 방지(isPending 반영 전, 기능명세 9.4.12 로직 2)
  const requestingRef = useRef(false);
  const saveDraft = useSaveSpotDraftMutation();
  const register = useRegisterSpotMutation();
  const update = useUpdateSpotMutation();
  const pending = saveDraft.isPending || register.isPending || update.isPending || photoBusy;

  const set = <K extends keyof SpotFormValues>(key: K, value: SpotFormValues[K]) =>
    setValues((prev) => ({ ...prev, [key]: value }));

  const ready = isRegisterReady(values);
  const linkInvalid = !isValidLink(values.linkUrl);

  const run = (request: () => Promise<unknown>) => {
    if (requestingRef.current) return;
    requestingRef.current = true;
    void request()
      .catch(() => undefined)
      .finally(() => {
        requestingRef.current = false;
      });
  };

  const onSaveDraft = () =>
    run(async () => {
      const input = formToInput(values);
      const id = await saveDraft.mutateAsync({ input, draftId });
      if (draftId === null) onDraftCreated?.(id);
      setDraftId(id);
      // 올린 사진은 서버에 남았으니 다음 저장 때 다시 보내지 않음(저장 중에 다른 사진을 골랐으면 그대로 둠)
      setValues((prev) =>
        prev.photoFile !== null && prev.photoFile === input.photoFile
          ? { ...prev, photoFile: null }
          : prev,
      );
    });

  // 등록에 성공하면 새 스팟이 맨 위에 보이는 「전체」 탭 1페이지 최신순(기능명세 9.4.12 로직 1, 받는 동안 표는 Skeleton)
  // 실패하면 확인창과 입력값 유지
  const onRegister = () =>
    run(async () => {
      await register.mutateAsync({ input: formToInput(values), draftId });
      setConfirmOpen(false);
      await navigate({ to: '/spots' });
    });

  // 수정에 성공하면 수정 화면을 연 목록 탭·페이지 그대로
  const onUpdate = () => {
    if (mode.kind !== 'edit') return;
    run(async () => {
      await update.mutateAsync({ id: mode.spotId, input: formToInput(values) });
      await navigate({ to: '/spots', search: listSearch });
    });
  };

  return (
    <div className="gap-s14 flex flex-col items-end">
      <div className="gap-s16 flex w-full items-start">
        <div className="gap-s13 flex w-170 shrink-0 flex-col">
          <FormSection {...text.photo}>
            <PhotoField
              value={values.photoUrl}
              onChange={(photo) =>
                setValues((prev) => ({
                  ...prev,
                  photoUrl: photo?.url ?? null,
                  photoFile: photo?.file ?? null,
                }))
              }
              onBusyChange={setPhotoBusy}
            />
          </FormSection>
          <FormSection {...text.card}>
            <div className="gap-s6 flex flex-col">
              <LabeledTextField
                label={text.name.label}
                option="required"
                maxLength={SPOT_LIMITS.name}
                placeholder={text.name.placeholder}
                value={values.name}
                onChange={(event) => set('name', event.target.value)}
              />
              <LabeledTextField
                label={text.intro.label}
                option="required"
                maxLength={SPOT_LIMITS.intro}
                placeholder={text.intro.placeholder}
                value={values.intro}
                onChange={(event) => set('intro', event.target.value)}
              />
              <TagField value={values.tags} onChange={(tags) => set('tags', tags)} />
            </div>
          </FormSection>
          <FormSection {...text.place}>
            <div className="gap-s6 flex flex-col">
              <PlaceField value={values.place} onChange={(place) => set('place', place)} />
              <LabeledTextField
                label={text.locationGuide.label}
                option="required"
                maxLength={SPOT_LIMITS.locationGuide}
                placeholder={text.locationGuide.placeholder}
                value={values.locationGuide}
                onChange={(event) => set('locationGuide', event.target.value)}
              />
              {/* 형식이 틀리면 「등록하기」만 막음(기능명세 9.4.8 예외, 안내 문구 없음) */}
              <LabeledTextField
                label={text.link.label}
                placeholder={text.link.placeholder}
                inputMode="url"
                aria-invalid={linkInvalid}
                value={values.linkUrl}
                onChange={(event) => set('linkUrl', event.target.value)}
              />
            </div>
          </FormSection>
          <FormSection {...text.period}>
            <PeriodField
              start={values.start}
              end={values.end}
              onChange={({ start, end }) => setValues((prev) => ({ ...prev, start, end }))}
              startLocked={mode.kind === 'edit' && mode.startLocked}
              today={today}
            />
          </FormSection>
        </div>
        <SpotPreview values={values} />
      </div>
      <div className="gap-s6 flex items-center">
        {mode.kind === 'register' ? (
          <>
            <Button
              variant="tertiary"
              disabled={!hasAnyValue(values) || pending}
              onClick={onSaveDraft}
              className="w-33"
            >
              {text.draft}
            </Button>
            <Button
              disabled={!ready || pending}
              onClick={() => setConfirmOpen(true)}
              className="w-50"
            >
              {text.register}
            </Button>
          </>
        ) : (
          <Button disabled={!ready || pending} onClick={onUpdate} className="w-50">
            {text.update}
          </Button>
        )}
      </div>
      {values.start && values.end ? (
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={(next) => {
            // 요청 중에는 「아니요」·Esc로 닫지 않음
            if (!next && (register.isPending || requestingRef.current)) return;
            setConfirmOpen(next);
          }}
          title={text.confirm.title}
          description={registerConfirmText(values.start, values.end)}
          cancelLabel={text.confirm.cancel}
          confirmLabel={text.confirm.ok}
          onConfirm={onRegister}
          confirmDisabled={pending}
          cancelDisabled={register.isPending}
          backdropClassName="bg-overlay-scrim"
        />
      ) : null}
    </div>
  );
}
