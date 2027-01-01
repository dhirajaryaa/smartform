import { useCallback, useEffect, useRef, useState } from 'react';
import { browser } from '#imports';
import { GrabMailMessageDetail } from '@/lib/grabmail';
import {
  DEFAULT_GRABMAIL_DOMAIN,
  generatePersistentGrabMailAddress,
  GrabMailState,
  updateMailState,
} from '@/lib/storage';
import { validateGrabMailLocalPart } from '@/utils/validation';

const AUTO_REFRESH_INTERVAL_MS = 5_000;

interface UseGrabMailParams {
  mailState: GrabMailState;
  autoRefresh?: boolean;
}

export function useGrabMail({ mailState, autoRefresh = false }: UseGrabMailParams) {
  const [isBusy, setIsBusy] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [selectedMessage, setSelectedMessage] =
    useState<GrabMailMessageDetail | null>(null);

  const mailStateRef = useRef(mailState);
  mailStateRef.current = mailState;
  const autoRefreshRef = useRef(autoRefresh);
  autoRefreshRef.current = autoRefresh;
  const autoPollInFlightRef = useRef(false);

  const applyAddress = useCallback(async (address: string) => {
    setSelectedMessage(null);
    setActionNotice(null);

    await updateMailState({
      address,
      alias: null,
      domain: DEFAULT_GRABMAIL_DOMAIN,
      useAliasForAutofill: false,
      messages: [],
      lastCheckedAt: null,
      pollStatus: 'idle',
      consecutiveErrors: 0,
      retryAfterUntil: null,
      statusMessage: '',
    });

    if (!autoRefreshRef.current) {
      void browser.runtime.sendMessage({ action: 'grabmail-poll-now' }).catch(() => {});
    }

    return address;
  }, []);

  const generateAddress = useCallback(async () => {
    const address = generatePersistentGrabMailAddress();
    return applyAddress(address);
  }, [applyAddress]);

  const setCustomLocalPart = useCallback(
    async (rawLocalPart: string): Promise<string | null> => {
      const candidate = rawLocalPart.includes('@')
        ? rawLocalPart.split('@')[0]
        : rawLocalPart;
      const check = validateGrabMailLocalPart(candidate);
      if (!check.valid) {
        return null;
      }
      const nextAddress = `${check.sanitized}@${DEFAULT_GRABMAIL_DOMAIN}`;
      if (nextAddress === mailStateRef.current.address) {
        return nextAddress;
      }
      return applyAddress(nextAddress);
    },
    [applyAddress],
  );

  const pollNow = useCallback(async (silent = false) => {
    if (!mailStateRef.current.address.trim()) return undefined;

    if (!silent) {
      setIsRefreshing(true);
      setIsBusy(true);
      setActionNotice(null);
    }

    try {
      const res = (await browser.runtime.sendMessage({
        action: 'grabmail-poll-now',
      })) as {
        success: boolean;
        message?: string;
        notice?: string;
        state?: GrabMailState;
      };

      const isRateLimited = res?.state?.pollStatus === 'rate_limited';
      if (!res?.success && res?.message) {
        if (!silent) setActionNotice(res.message);
      } else if (isRateLimited && res?.notice) {
        setActionNotice(res.notice);
      } else if (!silent && res?.state?.pollStatus === 'error' && res?.state.statusMessage) {
        setActionNotice(res.state.statusMessage);
      } else if (!isRateLimited && res?.success) {
        setActionNotice(null);
      }

      return res;
    } catch {
      if (!silent) {
        setActionNotice('Unable to refresh inbox right now.');
      }
      return undefined;
    } finally {
      if (!silent) {
        setIsRefreshing(false);
        setIsBusy(false);
      }
    }
  }, []);

  useEffect(() => {
    const address = mailState.address.trim();
    if (!autoRefresh || !address) return;

    let cancelled = false;

    const runAutoPoll = async () => {
      if (cancelled || autoPollInFlightRef.current) return;
      const latest = mailStateRef.current;
      if (!latest.address.trim()) return;
      if (latest.retryAfterUntil && latest.retryAfterUntil > Date.now()) return;

      autoPollInFlightRef.current = true;
      try {
        await pollNow(true);
      } finally {
        autoPollInFlightRef.current = false;
      }
    };

    void runAutoPoll();
    const id = window.setInterval(() => {
      void runAutoPoll();
    }, AUTO_REFRESH_INTERVAL_MS);

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [autoRefresh, mailState.address, pollNow]);

  const openMessage = useCallback(
    async (messageId: string) => {
      setIsBusy(true);
      setActionNotice(null);
      try {
        const res = (await browser.runtime.sendMessage({
          action: 'grabmail-read-message',
          id: messageId,
          mailbox: mailState.address,
        })) as {
          success: boolean;
          detail?: GrabMailMessageDetail;
          message?: string;
        };
        if (res?.success && res.detail) {
          setSelectedMessage(res.detail);
        } else if (res?.message) {
          setActionNotice(res.message);
        }
      } finally {
        setIsBusy(false);
      }
    },
    [mailState.address],
  );

  const deleteMessage = useCallback(
    async (messageId: string) => {
      setIsBusy(true);
      setActionNotice(null);
      try {
        const res = (await browser.runtime.sendMessage({
          action: 'grabmail-delete-message',
          id: messageId,
          mailbox: mailState.address,
        })) as { success: boolean; message?: string };
        if (res?.success) {
          if (selectedMessage?.id === messageId) {
            setSelectedMessage(null);
          }
        } else if (res?.message) {
          setActionNotice(res.message);
        }
      } finally {
        setIsBusy(false);
      }
    },
    [mailState.address, selectedMessage?.id],
  );

  const clearInbox = useCallback(async () => {
    setIsBusy(true);
    setActionNotice(null);
    try {
      const res = (await browser.runtime.sendMessage({
        action: 'grabmail-clear-inbox',
        mailbox: mailState.address,
      })) as { success: boolean; message?: string };
      if (res?.success) {
        setSelectedMessage(null);
      } else if (res?.message) {
        setActionNotice(res.message);
      }
    } finally {
      setIsBusy(false);
    }
  }, [mailState.address]);

  return {
    isBusy,
    isRefreshing,
    actionNotice,
    setActionNotice,
    effectiveAddress: mailState.address,
    selectedMessage,
    setSelectedMessage,
    generateAddress,
    setCustomLocalPart,
    pollNow,
    openMessage,
    deleteMessage,
    clearInbox,
  };
}
