import { Story } from '@/features/story/components/Story';
import { LandingHeader } from '@/shared/components/LandingHeader';

export default function LandingPage() {
  return (
    <>
      <LandingHeader />
      <main>
        <Story />
      </main>
    </>
  );
}
