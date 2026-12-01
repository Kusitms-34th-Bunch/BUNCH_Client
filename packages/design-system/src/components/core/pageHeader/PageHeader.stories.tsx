import type { Meta, StoryObj } from '@storybook/react-vite';
import { PageHeader } from './PageHeader';

const title = '함께 기록할 멤버를 초대해보세요';
const description = '초대 링크를 보내면 친구가 번치에 참여할 수 있어요.';

// 진행 표시 자리: 실제로는 web `Stepper`를 넣지만 core는 web을 import할 수 없어 같은 모양의 자리표시만(#646)
const progress = (
  <div className="gap-s1 flex w-full">
    <span className="bg-surface-inversed h-1 flex-1 rounded-full" />
    <span className="bg-surface-disabled h-1 flex-1 rounded-full" />
    <span className="bg-surface-disabled h-1 flex-1 rounded-full" />
  </div>
);

const meta = {
  title: 'Components/PageHeader',
  component: PageHeader,
  args: { title, description, progress },
  decorators: [
    (Story) => (
      <div className="w-93.75">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof PageHeader>;

export default meta;

type Story = StoryObj<typeof meta>;

export const ProgressTitleDescription: Story = {};

export const ProgressTitle: Story = { args: { description: undefined } };

export const TitleDescription: Story = { args: { progress: undefined } };

export const TitleOnly: Story = { args: { progress: undefined, description: undefined } };

export const LongText: Story = {
  args: {
    title: '아주 긴 제목이 들어와도 줄바꿈되어 모두 보여야 하고 잘리지 않아야 합니다',
    description:
      '설명이 길어지면 여러 줄로 이어지고, 조사가 혼자 다음 줄로 넘어가는 모양이 없는지 확인합니다.',
  },
};

/** 어드민 화면: Figma 인스턴스는 여백을 0으로 덮어씀(본문 여백은 레이아웃이 줌) */
export const AdminPage: Story = {
  args: {
    title: '회원 조회・정지',
    description: '닉네임으로 회원을 찾아 상태를 확인하고 조치해요.',
    progress: undefined,
    className: 'p-0',
  },
};
