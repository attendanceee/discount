import { WifiOff } from 'lucide-react';

export function OfflineBanner() {
  return (
    <div
      role="alert"
      className="border-b border-warning/40 bg-warning/15 px-4 py-2.5 text-center font-mono text-xs tracking-[0.08em] text-paper uppercase"
      data-testid="offline-banner"
    >
      <span className="inline-flex items-center justify-center gap-2">
        <WifiOff className="h-4 w-4 text-warning" />
        Offline — Claims paused until connection returns
      </span>
    </div>
  );
}
