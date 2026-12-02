import type { Meta, StoryObj } from '@storybook/react-vite';
import { Toggle } from './Toggle';

const meta = {
  title: 'Components/Toggle',
  component: Toggle,
  args: { 'aria-label': '앱 푸시 알림' },
} satisfies Meta<typeof Toggle>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Off: Story = {};

export const On: Story = { args: { defaultChecked: true } };

/** Figma 2상태(꺼짐·켜짐). 비활성은 `ToggleListItem`의 Disabled */
export const States: Story = {
  render: () => (
    <div className="gap-s6 flex flex-col items-start">
      <Toggle aria-label="꺼짐" />
      <Toggle aria-label="켜짐" defaultChecked />
    </div>
  ),
};
