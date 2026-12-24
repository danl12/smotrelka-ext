import { useCallback, useEffect, useState } from 'react';
import { requestFeedPage } from '@/lib/messages';
import { enabledSetting } from '@/lib/settings';
import type { FeedResult } from '@/lib/smotrelka';

/** The saved on/off switch; null until it has been read. */
export function useEnabled() {
  const [enabled, setEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    void enabledSetting.getValue().then(setEnabled);
    return enabledSetting.watch(setEnabled);
  }, []);

  return [enabled, (value: boolean) => void enabledSetting.setValue(value)] as const;
}

export type ConnectionStatus = 'checking' | FeedResult['status'];

/** Checks the Smotrelka session, but only while the extension is on. */
export function useConnection(enabled: boolean | null) {
  const [status, setStatus] = useState<ConnectionStatus>('checking');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setStatus(enabled === false ? 'disabled' : 'checking');
    if (!enabled) return;

    let active = true;
    requestFeedPage(1).then(
      (result) => active && setStatus(result.status),
      () => active && setStatus('error'),
    );
    return () => {
      active = false;
    };
  }, [enabled, attempt]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);
  return { status, retry };
}
