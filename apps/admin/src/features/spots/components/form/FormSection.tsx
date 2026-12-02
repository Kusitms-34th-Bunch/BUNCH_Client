import type { ReactNode } from 'react';

type FormSectionProps = {
  /** 묶음 번호(「1. 사진」의 1). 앱 미리보기처럼 번호가 없으면 생략 */
  index?: number | undefined;
  /** 「1. 사진」의 제목 부분 */
  title: string;
  description: string;
  children: ReactNode;
  className?: string | undefined;
};

/** 등록 폼 한 묶음: 제목(Heading 2)·설명 아래 16에 입력 항목(Figma 8377:126824) */
export function FormSection({ index, title, description, children, className }: FormSectionProps) {
  return (
    <section className={className ?? 'gap-s8 flex flex-col'}>
      <div className="gap-s1 flex flex-col">
        {/* Figma 번호 목록의 들여쓰기는 맞추지 않고 글자로 「1. 사진」(2026-12-02 사용자 결정) */}
        <h2 className="typography-heading-2-semibold text-text-primary">
          {index !== undefined ? `${index}. ${title}` : title}
        </h2>
        <p className="typography-body-4-regular text-text-tertiary">{description}</p>
      </div>
      {children}
    </section>
  );
}

/** 필수 표시 별표. 입력칸 라벨(LabeledTextField)과 같은 검정 글자 「*」로 통일(2026-12-02 사용자 결정). 입력칸의 aria-required가 낭독을 맡아 장식으로 둠 */
export function RequiredMark() {
  return (
    <span aria-hidden="true" className="typography-body-1-semi-bold text-icon-secondary shrink-0">
      *
    </span>
  );
}
