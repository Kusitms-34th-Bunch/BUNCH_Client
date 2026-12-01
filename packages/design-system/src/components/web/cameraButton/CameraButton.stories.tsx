import type { Meta, StoryObj } from '@storybook/react-vite';
import { ProfileImage } from '../../core/profileImage';
import { CameraButton } from './CameraButton';

const meta = {
  title: 'Web/Button/CameraButton',
  component: CameraButton,
  args: { 'aria-label': '프로필 사진 변경' },
  argTypes: { disabled: { control: 'boolean' } },
} satisfies Meta<typeof CameraButton>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Disabled: Story = { args: { disabled: true } };

export const States: Story = {
  render: (args) => (
    <div className="gap-s8 flex items-center">
      <CameraButton {...args} />
      <CameraButton {...args} disabled />
    </div>
  ),
};

// 설계서 구성: 프로필 이미지 오른쪽 아래에 카메라 버튼(95×90 영역에 67·62 위치). ProfileImage가 core로 옮겨져(#646) 조합 story는 여기에 둠
// 스토리용 자리표시 기본 프로필 이미지
const profileImage =
  "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 160'><rect width='160' height='160' fill='%23A7ADFF'/><ellipse cx='80' cy='120' rx='60' ry='36' fill='white'/><circle cx='80' cy='86' r='34' fill='white'/></svg>";

export const WithProfileImage: Story = {
  render: (args) => (
    <div className="relative h-22.5 w-23.75">
      <ProfileImage src={profileImage} className="absolute top-0 left-0.75" />
      <CameraButton {...args} className="absolute top-15.5 left-16.75" />
    </div>
  ),
};
