export function ScrollHint() {
  return (
    <div
      data-intro="hint"
      aria-hidden="true"
      className="unit-stage desktop:bottom-70 pointer-events-none absolute inset-x-0 bottom-37 motion-reduce:hidden"
    >
      <div className="animate-rise typography-caption-1-regular flex flex-col items-center gap-2 [--rise-delay:2.5s] [--rise-duration:1s]">
        <span className="opacity-40">scroll</span>
        <span className="animate-drip h-23 w-px bg-linear-to-b from-transparent to-[#999999]" />
      </div>
    </div>
  );
}
