export function ScrollHint() {
  return (
    <div
      data-intro="hint"
      aria-hidden="true"
      className="unit-stage desktop:bottom-70 pointer-events-none absolute inset-x-0 bottom-36 motion-reduce:hidden"
    >
      <div className="animate-rise typography-caption-1-regular text-text-inversed/50 flex flex-col items-center gap-3 [--rise-delay:2.5s] [--rise-duration:1s]">
        scroll
        <span className="animate-drip from-text-inversed h-23 w-px bg-linear-to-b to-transparent" />
      </div>
    </div>
  );
}
