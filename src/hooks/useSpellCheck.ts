import { useState, useEffect, useRef, useCallback } from 'react';
import { apiClient } from '../lib/apiClient';

interface WordCorrection {
  original: string;
  corrected: string;
  distance: number;
  docFrequency: number;
  similarity: number;
}

interface SpellCheckOptions {
  enabled?: boolean;
  debounceMs?: number;
}

export function useSpellCheck(
  query: string,
  options: SpellCheckOptions = {}
) {
  const { enabled = true, debounceMs = 350 } = options;

  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [corrections, setCorrections] = useState<WordCorrection[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  // Keep track of suggestions rejected for specific queries so they don't reappear
  const rejectedQueriesRef = useRef<Set<string>>(new Set());
  const abortControllerRef = useRef<AbortController | null>(null);
  const latestQueryRef = useRef<string>(query);

  latestQueryRef.current = query;

  const clearSuggestion = useCallback(() => {
    setSuggestion(null);
    setCorrections([]);
    setIsLoading(false);
  }, []);

  const dismissSuggestion = useCallback(() => {
    const trimmed = query.trim();
    if (trimmed) {
      rejectedQueriesRef.current.add(trimmed.toLowerCase());
    }
    clearSuggestion();
  }, [query, clearSuggestion]);

  const acceptSuggestion = useCallback(() => {
    clearSuggestion();
  }, [clearSuggestion]);

  useEffect(() => {
    const trimmed = query.trim();

    // If disabled, empty, or too short, clear suggestion immediately
    if (!enabled || !trimmed || trimmed.length < 3) {
      clearSuggestion();
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      return;
    }

    // If user previously rejected a suggestion for this exact input, don't show it again
    if (rejectedQueriesRef.current.has(trimmed.toLowerCase())) {
      clearSuggestion();
      return;
    }

    // Cancel in-flight request
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    const timer = setTimeout(async () => {
      try {
        setIsLoading(true);
        const res = await apiClient.get('/patents/spellcheck', {
          params: { q: trimmed },
          signal: abortController.signal,
        });

        // Ensure this response corresponds to the latest query
        if (latestQueryRef.current.trim() !== trimmed) {
          return;
        }

        if (res.data?.success && res.data.data?.hasCorrection) {
          const corrected = res.data.data.correctedQuery;
          // Only show if corrected is distinct from current trimmed input
          if (corrected && corrected.toLowerCase() !== trimmed.toLowerCase()) {
            // Check if this was already rejected
            if (!rejectedQueriesRef.current.has(trimmed.toLowerCase())) {
              setSuggestion(corrected);
              setCorrections(res.data.data.corrections || []);
              return;
            }
          }
        }

        // No valid correction
        setSuggestion(null);
        setCorrections([]);
      } catch (err: any) {
        if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
          // Expected request cancellation from typing debounce
          return;
        }
        // Fail silently without disrupting user experience
        setSuggestion(null);
        setCorrections([]);
      } finally {
        setIsLoading(false);
      }
    }, debounceMs);

    return () => {
      clearTimeout(timer);
      abortController.abort();
    };
  }, [query, enabled, debounceMs, clearSuggestion]);

  return {
    suggestion,
    corrections,
    isLoading,
    dismissSuggestion,
    acceptSuggestion,
    clearSuggestion,
  };
}
