import { useCallback, useEffect, useState } from 'react';

export function useCopyFeedback(resetKey?: string | null, durationMs = 2500) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [resetKey]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), durationMs);
    return () => window.clearTimeout(timer);
  }, [copied, durationMs]);

  const copy = useCallback(async (value: string | null | undefined) => {
    if (!value) return false;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      return true;
    } catch (error) {
      console.error('Failed to copy to clipboard:', error);
      return false;
    }
  }, []);

  const reset = useCallback(() => setCopied(false), []);

  return { copied, copy, reset };
}
