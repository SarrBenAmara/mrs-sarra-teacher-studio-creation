/** The official Mrs Sarra persona, always shown unaltered (only scaled). */
const SIZES = [64, 128, 192, 256, 512] as const;

export function Persona({ size = 48, className = '', ring = true }: { size?: number; className?: string; ring?: boolean }) {
  const px = SIZES.find((s) => s >= size * 2) ?? 512;
  return (
    <img
      src={`${import.meta.env.BASE_URL}brand/persona-${px}.png`}
      width={size}
      height={size}
      alt="Mrs Sarra persona"
      draggable={false}
      className={`shrink-0 select-none rounded-full ${ring ? 'ring-2 ring-white/70 shadow-md' : ''} ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

export function PersonaLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-16 text-plum-700 dark:text-plum-200" role="status">
      <div className="relative">
        <Persona size={88} />
        <span className="absolute -inset-2 animate-spin rounded-full border-2 border-transparent border-t-plum-500 [animation-duration:1.4s]" />
      </div>
      <p className="font-display text-lg">{label}</p>
    </div>
  );
}
