import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Flashlight, FlashlightOff, X } from 'lucide-react';

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDecode: (rawValue: string) => void;
  onManualSubmit: (rawValue: string) => void;
  submitting?: boolean;
}

export function QrScannerModal({
  open,
  onClose,
  onDecode,
  onManualSubmit,
  submitting = false,
}: QrScannerModalProps) {
  const [manualId, setManualId] = useState('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const scannerRef = useRef<{
    stop: () => Promise<void>;
    clear: () => void;
    getRunningTrackCapabilities?: () => Record<string, unknown>;
    applyVideoConstraints?: (constraints: MediaTrackConstraints) => Promise<void>;
  } | null>(null);
  const handledRef = useRef(false);
  const isRunningRef = useRef(false);

  const stopCamera = async () => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    if (!inst) return;
    if (isRunningRef.current) {
      isRunningRef.current = false;
      try {
        await inst.stop();
      } catch {
        // Ignore stop race if camera already ended
      }
    }
    try {
      inst.clear();
    } catch {
      // Ignore DOM cleanup race
    }
    setTorchOn(false);
    setTorchSupported(false);
  };

  useEffect(() => {
    if (!open) return;
    handledRef.current = false;
    setCameraError(null);
    setManualId('');

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    let cancelled = false;

    const start = async () => {
      try {
        const { Html5Qrcode } = await import('html5-qrcode');
        if (cancelled) return;

        const qr = new Html5Qrcode('kriti-qr-reader', { verbose: false });
        scannerRef.current = qr as unknown as typeof scannerRef.current;

        await qr.start(
          { facingMode: 'environment' },
          {
            fps: 12,
            qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
              const size = Math.max(
                160,
                Math.min(260, Math.floor(Math.min(viewfinderWidth, viewfinderHeight) * 0.68)),
              );
              return { width: size, height: size };
            },
            aspectRatio: 1.0,
          },
          (decodedText: string) => {
            if (handledRef.current || cancelled) return;
            handledRef.current = true;
            stopCamera().finally(() => {
              onDecode(decodedText);
            });
          },
          () => {
            // Frame decode miss — expected while aligning QR
          },
        );

        if (cancelled) {
          await stopCamera();
          return;
        }
        isRunningRef.current = true;

        try {
          const caps = (qr as unknown as { getRunningTrackCapabilities?: () => Record<string, unknown> })
            .getRunningTrackCapabilities?.();
          if (caps && caps.torch) {
            setTorchSupported(true);
          }
        } catch {
          // Torch capability probing optional
        }
      } catch (err) {
        if (!cancelled) {
          const msg =
            err instanceof Error && /permission|denied|notallowed/i.test(err.message)
              ? 'Camera permission denied. Allow camera access or enter the delegate ID below.'
              : 'Camera unavailable on this device. Enter the delegate ID below.';
          setCameraError(msg);
        }
      }
    };

    start();

    return () => {
      cancelled = true;
      document.body.style.overflow = prevOverflow;
      void stopCamera();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleToggleTorch = async () => {
    const inst = scannerRef.current;
    if (!inst?.applyVideoConstraints || !torchSupported) return;
    const next = !torchOn;
    try {
      await inst.applyVideoConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleClose = () => {
    void stopCamera().finally(onClose);
  };

  const handleManualForm = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualId.trim();
    if (!trimmed || submitting) return;
    void stopCamera().finally(() => {
      onManualSubmit(trimmed);
    });
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex h-[100dvh] max-h-[100dvh] w-full flex-col overflow-hidden overscroll-none bg-black"
      role="dialog"
      aria-modal="true"
      aria-label="Scan delegate QR code"
      data-testid="qr-scanner-modal"
    >
      {/* Top overlay controls */}
      <div className="relative z-20 flex shrink-0 items-center justify-between gap-2 bg-gradient-to-b from-abyssal/95 to-transparent pt-[max(0.75rem,env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pb-3 pl-[max(1rem,env(safe-area-inset-left))]">
        <button
          type="button"
          onClick={handleClose}
          className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center border border-edge/60 bg-abyssal/80 text-paper transition-colors hover:border-paper"
          aria-label="Close scanner"
          data-testid="scanner-close-btn"
        >
          <X className="h-5 w-5" />
        </button>

        <span className="min-w-0 truncate text-center font-mono text-xs tracking-[0.14em] text-paper uppercase">
          Scan Delegate QR
        </span>

        {torchSupported ? (
          <button
            type="button"
            onClick={handleToggleTorch}
            className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center border border-edge/60 bg-abyssal/80 text-paper transition-colors hover:border-gold"
            aria-label={torchOn ? 'Turn off flashlight' : 'Turn on flashlight'}
          >
            {torchOn ? <FlashlightOff className="h-5 w-5 text-gold" /> : <Flashlight className="h-5 w-5" />}
          </button>
        ) : (
          <div className="h-11 w-11 shrink-0" aria-hidden="true" />
        )}
      </div>

      {/* Camera canvas with UPI-style centered viewfinder */}
      <div className="relative min-h-0 flex-1 overflow-hidden bg-black">
        {/* Isolated wrapper prevents html5-qrcode inline position:relative from breaking centering */}
        <div className="absolute inset-0 z-0 overflow-hidden">
          <div id="kriti-qr-reader" className="h-full w-full" />
        </div>

        {/* Centered overlay layer */}
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center gap-4 p-4">
          <div className="relative aspect-square w-[min(68vw,260px,42dvh)]">
            {/* Corner brackets */}
            <span className="absolute top-0 left-0 h-7 w-7 border-t-2 border-l-2 border-gold" />
            <span className="absolute top-0 right-0 h-7 w-7 border-t-2 border-r-2 border-gold" />
            <span className="absolute bottom-0 left-0 h-7 w-7 border-b-2 border-l-2 border-gold" />
            <span className="absolute bottom-0 right-0 h-7 w-7 border-b-2 border-r-2 border-gold" />
            {!cameraError && (
              <span className="kriti-scan-line absolute right-2 left-2 top-0 h-0.5 bg-vein-core shadow-[0_0_12px_#d9372b]" />
            )}
          </div>
          {cameraError ? (
            <p className="w-full max-w-xs border border-warning/50 bg-abyssal/90 px-4 py-3 text-center text-sm leading-snug text-paper">
              {cameraError}
            </p>
          ) : (
            <p className="bg-abyssal/75 px-3 py-1.5 text-center font-mono text-[11px] tracking-[0.1em] text-chalk uppercase">
              Align QR code inside the frame
            </p>
          )}
        </div>
      </div>

      {/* UPI-inspired docked bottom manual ID drawer */}
      <form
        onSubmit={handleManualForm}
        className="relative z-20 shrink-0 border-t border-charcoal bg-surface pt-3.5 pr-[max(1rem,env(safe-area-inset-right))] pb-[max(1rem,env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))]"
      >
        <label
          htmlFor="scanner-manual-id"
          className="mb-2 block font-mono text-[11px] tracking-[0.12em] text-dim uppercase"
        >
          Or enter Delegate ID
        </label>
        <div className="flex w-full gap-2">
          <input
            id="scanner-manual-id"
            type="text"
            inputMode="text"
            autoComplete="off"
            autoCapitalize="characters"
            enterKeyHint="go"
            value={manualId}
            onChange={(e) => setManualId(e.target.value)}
            placeholder="9001 or KACT-9001"
            className="min-h-12 min-w-0 flex-1 border border-edge bg-inset px-3.5 font-mono text-base tracking-[0.06em] text-paper uppercase placeholder:text-ephemeral focus:border-gold focus:outline-none"
            data-testid="scanner-manual-input"
          />
          <button
            type="submit"
            disabled={!manualId.trim() || submitting}
            className="inline-flex min-h-12 min-w-12 shrink-0 cursor-pointer items-center justify-center bg-rust px-4 font-mono text-xs font-medium tracking-[0.12em] text-paper uppercase transition-colors hover:bg-rust-press disabled:cursor-not-allowed disabled:opacity-45"
            aria-label="Check delegate ID"
            data-testid="scanner-manual-submit"
          >
            <ArrowRight className="h-5 w-5" />
          </button>
        </div>
      </form>
    </div>
  );
}
