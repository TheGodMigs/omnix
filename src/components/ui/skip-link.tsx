export function SkipLink({ targetId = 'main' }: { targetId?: string }) {
  return (
    <a
      href={`#${targetId}`}
      className="fixed top-3 left-3 z-50 -translate-y-20 rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-fg transition-transform duration-(--motion-fast) focus:translate-y-0"
    >
      Skip to content
    </a>
  );
}
