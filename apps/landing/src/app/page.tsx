import { SceneStage } from '@/features/scenes/SceneStage';
import { LandingHeader } from '@/shared/components/LandingHeader';

export default function LandingPage() {
  return (
    <>
      <LandingHeader />
      <main>
        <SceneStage />
      </main>
    </>
  );
}
