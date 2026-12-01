import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { Button } from '../../core/button';
import { ColorBadge } from '../../core/colorBadge';
import { Drawer } from './Drawer';

const meta = {
  title: 'Admin/Overlay/Drawer',
  parameters: { layout: 'fullscreen' },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

// 내용 자리: 실제 배치는 앱 features가 그림. 길이만 Figma 회원 상세와 비슷하게
const Placeholder = ({ lines }: { lines: number }) => (
  <div className="gap-s13 flex flex-col">
    {Array.from({ length: lines }, (_, index) => (
      <section key={index} className="gap-s3 flex flex-col">
        <h3 className="typography-heading-2-semibold text-text-primary">섹션 {index + 1}</h3>
        <div className="bg-surface-secondary rounded-r4 h-24" />
      </section>
    ))}
  </div>
);

const OpenOnMount = ({ footer, lines }: { footer: boolean; lines: number }) => {
  const [open, setOpen] = useState(true);
  return (
    <div className="p-s14">
      <Button size="sm" variant="tertiary" onClick={() => setOpen(true)}>
        다시 열기
      </Button>
      <Drawer.Root open={open} onOpenChange={setOpen}>
        <Drawer.Content>
          <Drawer.Header
            title="플로디스튜디오"
            code="#S-0012"
            badge={
              <ColorBadge variant="weak" color="brand">
                노출중
              </ColorBadge>
            }
            close={{ label: '닫기' }}
          />
          <Drawer.Body>
            <Placeholder lines={lines} />
          </Drawer.Body>
          {footer ? (
            <Drawer.Footer>
              <Button variant="tertiary" className="flex-1">
                노출 중지하기
              </Button>
              <Button className="flex-1">수정하기</Button>
            </Drawer.Footer>
          ) : null}
        </Drawer.Content>
      </Drawer.Root>
    </div>
  );
};

/** 내용이 길어 본문만 스크롤, 하단 버튼 고정 */
export const LongWithFooter: Story = { render: () => <OpenOnMount footer lines={8} /> };

/** 하단 버튼 없는 패널(예: 신고 내역) */
export const WithoutFooter: Story = { render: () => <OpenOnMount footer={false} lines={2} /> };

const SwitchViews = () => {
  const [open, setOpen] = useState(true);
  const [view, setView] = useState<'detail' | 'reports'>('detail');
  return (
    <div className="p-s14">
      <Button size="sm" variant="tertiary" onClick={() => setOpen(true)}>
        다시 열기
      </Button>
      <Drawer.Root
        open={open}
        onOpenChange={setOpen}
        onOpenChangeComplete={(next) => {
          if (!next) setView('detail');
        }}
      >
        <Drawer.Content>
          {view === 'detail' ? (
            <Drawer.Header key="detail" title="경진" close={{ label: '닫기' }} />
          ) : (
            <Drawer.Header
              key="reports"
              title="신고 내역"
              back={{ label: '회원 상세로', onClick: () => setView('detail') }}
              close={{ label: '닫기' }}
            />
          )}
          <Drawer.Body>
            {view === 'detail' ? (
              <Button size="sm" variant="tertiary" onClick={() => setView('reports')}>
                신고 목록 보기
              </Button>
            ) : (
              <Placeholder lines={3} />
            )}
          </Drawer.Body>
          {view === 'detail' ? (
            <Drawer.Footer>
              <Button className="flex-1">30일 정지하기</Button>
            </Drawer.Footer>
          ) : null}
        </Drawer.Content>
      </Drawer.Root>
    </div>
  );
};

/** 상세 ↔ 신고 내역: 패널은 열린 채 제목줄·내용만 바뀌고 초점은 새 제목으로 */
export const SwitchingViews: Story = { render: () => <SwitchViews /> };
