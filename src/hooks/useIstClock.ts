import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchServerIstStatus } from '../services/attendanceApi';
import type { ServerIstStatus } from '../types/domain';
import { formatCountdownToMidnightIst, formatIstClock, getIstDateKey } from '../utils/istTime';

/**
 * Syncs against PostgreSQL server IST time and ticks locally using the offset
 * so phone clock drift cannot distort the displayed IST time or countdown.
 */
export function useIstClock(enabled: boolean) {
  const offsetRef = useRef<number>(0);
  const [status, setStatus] = useState<ServerIstStatus | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [syncError, setSyncError] = useState<string | null>(null);

  const sync = useCallback(async () => {
    if (!enabled) return;
    try {
      const server = await fetchServerIstStatus();
      offsetRef.current = server.epoch_ms - Date.now();
      setStatus(server);
      setNowMs(Date.now() + offsetRef.current);
      setSyncError(null);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'IST sync failed');
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    sync();
    const tick = window.setInterval(() => {
      setNowMs(Date.now() + offsetRef.current);
    }, 1000);
    const resync = window.setInterval(() => {
      sync();
    }, 60_000);
    return () => {
      window.clearInterval(tick);
      window.clearInterval(resync);
    };
  }, [enabled, sync]);

  const istDate = status ? getIstDateKey(nowMs) : getIstDateKey(Date.now());
  const clockLabel = formatIstClock(nowMs);
  const countdownLabel = formatCountdownToMidnightIst(nowMs);

  // Re-sync automatically when crossing midnight IST
  const lastDateRef = useRef<string>(istDate);
  useEffect(() => {
    if (status && lastDateRef.current !== istDate) {
      lastDateRef.current = istDate;
      sync();
    }
  }, [istDate, status, sync]);

  return { status, istDate, clockLabel, countdownLabel, syncError, sync };
}
