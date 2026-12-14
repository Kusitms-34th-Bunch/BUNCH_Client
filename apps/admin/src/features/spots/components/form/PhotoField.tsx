import { cn } from '@app/design-system';
import { CloseButton } from '@app/design-system/admin';
import { useEffect, useId, useRef, useState, type DragEvent } from 'react';
import uploadIcon from '@/assets/images/spot-preview/upload.svg';
import { isAllowedPhoto, PHOTO_TYPES } from '../../lib/spotForm';
import { DashedBorder } from '../DashedBorder';
import { RequiredMark } from './FormSection';

// 기능명세 9.4.6 문구
const text = {
  label: '대표사진',
  drop: '사진을 끌어다 놓거나 클릭해서 올려요.',
  rule: 'JPG・PNG / 1장 / 10MB 이하 / 4:5 비율 권장 (1080*1350 이상)',
  error: 'JPG・PNG 형식, 10MB 이하 사진만 올릴 수 있어요.',
  // 낭독용(화면에 보이지 않음)
  uploading: '사진을 올리는 중',
  thumbnail: '올린 대표 사진',
  remove: '대표 사진 지우기',
  required: '필수',
} as const;

type PhotoFieldProps = {
  /** 보이는 사진 주소(저장된 사진 또는 고른 파일의 data URL) */
  value: string | null;
  /** 고른 사진(파일과 미리보기 주소), 지우면 null. 파일은 저장할 때 요청에 같이 보냄 */
  onChange: (_photo: { url: string; file: File } | null) => void;
  /** 고른 파일을 읽는 중 여부(읽는 동안 등록·수정을 막음) */
  onBusyChange: (_busy: boolean) => void;
};

// 미리보기·썸네일용 주소(파일은 저장할 때 따로 보냄)
const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('read'));
    reader.onerror = () => reject(reader.error ?? new Error('read'));
    reader.readAsDataURL(file);
  });

// 끌고 온 것 중 파일이 있는지(글자만 있으면 표시 없음, 글자와 파일이 섞이면 놓을 때 파일을 받으니 표시)
// 형식·크기는 놓을 때 확인하고 맞지 않으면 기존 형식 안내 문구로 알림
const isFileDrag = (event: DragEvent) =>
  Array.from(event.dataTransfer.items).some((item) => item.kind === 'file');

/**
 * 대표 사진 1장(기능명세 9.4.6): 눌러서 고르거나 끌어다 놓기. JPG·PNG 10MB 이하만 받고, 받으면 썸네일과 지우기
 * 여러 장을 놓으면 첫 장만. 사진이 있을 때 다시 놓으면 바꿈. 서버에는 저장할 때 같이 올라감
 */
export function PhotoField({ value, onChange, onBusyChange }: PhotoFieldProps) {
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const dropButtonRef = useRef<HTMLButtonElement>(null);
  const removeButtonRef = useRef<HTMLButtonElement>(null);
  const focusRemoveRef = useRef(false);
  // 읽기 차례 번호. 읽는 동안 지우거나 다른 파일을 고르면 늦게 끝난 이전 결과를 버림
  const readSeqRef = useRef(0);
  const [invalid, setInvalid] = useState(false);
  const [reading, setReading] = useState(false);
  // 끌고 오는 동안 칸 강조. 안쪽 요소를 지날 때도 dragenter·dragleave가 나서 들어온 깊이로 칸을 벗어났는지 판단
  const [dragging, setDragging] = useState(false);
  const dragDepthRef = useRef(0);

  useEffect(() => {
    onBusyChange(reading);
  }, [onBusyChange, reading]);

  useEffect(() => {
    if (!value || !focusRemoveRef.current) return;
    focusRemoveRef.current = false;
    removeButtonRef.current?.focus();
  }, [value]);

  const accept = (file: File | undefined) => {
    if (!file || reading) return;
    if (!isAllowedPhoto(file)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setReading(true);
    // 같은 사진을 다시 놓아 주소가 그대로면 초점 effect가 돌지 않으므로 남은 표시를 지움
    focusRemoveRef.current = false;
    const seq = ++readSeqRef.current;
    readAsDataUrl(file)
      .then((url) => {
        if (seq !== readSeqRef.current) return;
        // 눌러 고르던 버튼이 썸네일로 바뀌어 초점이 사라지므로, 썸네일을 그린 뒤 지우기 버튼으로
        focusRemoveRef.current = url !== value;
        onChange({ url, file });
      })
      // 읽지 못한 파일은 받지 않은 것과 같게 형식 안내(기능명세 9.4.6 예외 문구)
      .catch(() => {
        if (seq === readSeqRef.current) setInvalid(true);
      })
      .finally(() => {
        if (seq === readSeqRef.current) setReading(false);
      });
  };

  const onDragEnter = (event: DragEvent) => {
    event.preventDefault();
    dragDepthRef.current += 1;
    if (dragDepthRef.current === 1) setDragging(isFileDrag(event));
  };

  const onDragLeave = () => {
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) setDragging(false);
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    dragDepthRef.current = 0;
    setDragging(false);
    accept(event.dataTransfer.files[0]);
  };

  const remove = () => {
    // 읽는 중이던 사진이 끝난 뒤 되살아나지 않게 그 결과를 버림
    readSeqRef.current += 1;
    setReading(false);
    focusRemoveRef.current = false;
    onChange(null);
    // 지우기 버튼이 사라지므로 다시 올리는 버튼으로 초점
    requestAnimationFrame(() => dropButtonRef.current?.focus());
  };

  return (
    <div className="gap-s3 flex flex-col">
      <p id={`${id}-label`} className="gap-s2 flex items-center">
        <span className="typography-body-1-medium text-text-primary">{text.label}</span>
        <RequiredMark />
        {/* 버튼은 aria-required를 못 써서 이름에 낭독용 「필수」 */}
        <span className="sr-only">{text.required}</span>
      </p>
      <div
        // 끌어다 놓기는 마우스 보조 동작이고, 키보드는 아래 버튼으로 같은 일을 함
        onDragEnter={onDragEnter}
        onDragOver={(event) => event.preventDefault()}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        data-dragging={dragging || undefined}
        className={cn(
          'bg-surface-secondary rounded-r4 relative isolate',
          // Hover: 올리기 버튼에 마우스를 올리면 칸 배경이 한 단계 진한 회색으로 200ms ease(2026-12-14 사용자 결정, 읽는 중 제외)
          // 버튼에 배경을 깔면 아래 점선이 가려져 칸 배경을 바꿈
          'transition-colors duration-200 ease-[ease] motion-reduce:transition-none',
          'has-[>button:not([aria-disabled=true]):hover]:bg-surface-tertiary',
        )}
      >
        <DashedBorder />
        {/* 파일을 끌고 오는 동안 칸에 깔리는 브랜드 연한 배경·브랜드 점선. 내용 뒤에서 투명도로만 나타남 */}
        <div
          aria-hidden="true"
          className={cn(
            'rounded-r4 pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-150 ease-out motion-reduce:transition-none',
            'bg-surface-brand-subtle-1',
            dragging && 'opacity-100',
          )}
        >
          <DashedBorder colorClassName="text-border-brand" />
        </div>
        {value ? (
          <div className="p-padding-p5 relative">
            <div className="rounded-r4 relative h-40 w-32 overflow-hidden">
              <img src={value} alt={text.thumbnail} className="size-full object-cover" />
              <CloseButton
                ref={removeButtonRef}
                aria-label={text.remove}
                onClick={remove}
                className="top-padding-p4 right-padding-p4 absolute"
              />
            </div>
          </div>
        ) : (
          <button
            ref={dropButtonRef}
            type="button"
            aria-labelledby={`${id}-label ${id}-drop`}
            aria-describedby={cn(`${id}-rule`, invalid && `${id}-error`)}
            aria-busy={reading}
            // 사진을 읽는 중에도 초점을 잃지 않게 disabled 대신 aria-disabled
            aria-disabled={reading}
            onClick={() => {
              if (!reading) inputRef.current?.click();
            }}
            className="gap-s8 focus-visible:outline-border-brand rounded-r4 relative flex h-45 w-full cursor-pointer flex-col items-center justify-center focus-visible:outline-2 aria-disabled:cursor-progress"
          >
            <img src={uploadIcon} alt="" width={24} height={24} />
            <span className="gap-s2 flex flex-col items-center text-center">
              <span id={`${id}-drop`} className="typography-body-2-medium text-text-secondary">
                {text.drop}
              </span>
              <span id={`${id}-rule`} className="typography-caption-1-medium text-text-quaternary">
                {text.rule}
              </span>
            </span>
          </button>
        )}
        <input
          ref={inputRef}
          type="file"
          accept={PHOTO_TYPES.join(',')}
          className="hidden"
          onChange={(event) => {
            accept(event.target.files?.[0]);
            // 같은 파일을 다시 골라도 change가 나게 비움
            event.target.value = '';
          }}
        />
      </div>
      {invalid ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="typography-body-4-semi-bold text-system-fail-text"
        >
          {text.error}
        </p>
      ) : null}
      <p role="status" className="sr-only">
        {reading ? text.uploading : ''}
      </p>
    </div>
  );
}
