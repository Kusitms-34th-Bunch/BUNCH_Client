import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { SearchBar, type SearchBarProps } from './SearchBar';

const meta = {
  title: 'Admin/Input/SearchBar',
  component: SearchBar,
  args: { 'aria-label': '장소명 검색', placeholder: '장소명을 검색해주세요.' },
  // Figma 폭 320px
  decorators: [
    (Story) => (
      <div className="bg-surface-secondary p-padding-p8 w-90">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof SearchBar>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Default(누르면 Focused) */
export const Default: Story = {};

// 검색어는 호출자가 보관(지우기 버튼은 controlled 값일 때만)
const ControlledSearchBar = ({ error, ...args }: SearchBarProps) => {
  const [value, setValue] = useState('플로디');
  return (
    <SearchBar
      {...args}
      value={value}
      onChange={(event) => setValue(event.target.value)}
      onClear={() => setValue('')}
      error={error}
    />
  );
};

/** Filled: 검색어가 있으면 지우기 버튼 */
export const Filled: Story = { render: (args) => <ControlledSearchBar {...args} /> };

/** Error: 검색 결과 없음 문구 */
export const Error: Story = {
  render: (args) => (
    <ControlledSearchBar {...args} error="검색 결과가 없어요. 다시 확인해 주세요." />
  ),
};

export const Disabled: Story = { args: { disabled: true } };
