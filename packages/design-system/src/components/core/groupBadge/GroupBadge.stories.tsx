import type { Meta, StoryObj } from '@storybook/react-vite';
import { GroupBadge, type GroupBadgeColor } from './GroupBadge';

const meta = {
  title: 'Components/GroupBadge',
  component: GroupBadge,
  args: { children: '뱃지' },
} satisfies Meta<typeof GroupBadge>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

const COLORS: GroupBadgeColor[] = ['gray', 'brand', 'pink', 'green', 'orange'];

/** Figma Badge 30종: 크기 3 × 색 5 × Weak·Fill */
export const Matrix: Story = {
  render: () => (
    <div className="gap-s4 flex flex-col">
      {(['lg', 'md', 'sm'] as const).map((size) =>
        (['weak', 'fill'] as const).map((variant) => (
          <div key={`${size}-${variant}`} className="gap-s4 flex items-center">
            {COLORS.map((color) => (
              <GroupBadge key={color} size={size} variant={variant} color={color}>
                뱃지
              </GroupBadge>
            ))}
          </div>
        )),
      )}
    </div>
  ),
};

/** 긴 문구는 줄바꿈 없이 부모 너비에서 잘림 */
export const LongLabel: Story = {
  render: () => (
    <div className="w-24">
      <GroupBadge>아주 긴 뱃지 문구입니다</GroupBadge>
    </div>
  ),
};
