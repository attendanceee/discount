export function Footer() {
  return (
    <footer className="mt-auto border-t border-charcoal bg-abyssal pt-4 pr-[max(1rem,env(safe-area-inset-right))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))]">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-center gap-1 text-center font-mono text-[11px] tracking-[0.1em] text-ephemeral uppercase sm:flex-row sm:justify-between sm:gap-4 sm:text-left">
        <span>© 2026 Deekshith Vodela</span>
        <span>MIT License</span>
      </div>
    </footer>
  );
}
