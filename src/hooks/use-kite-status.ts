'use client';

import { useEffect, useState, useCallback } from 'react';

export const useKiteStatus = () => {
  const [status, setStatus] = useState({
    connected: false,
    subscribedCount: 0,
    lastTickTime: null as string | null,
    webhookDeliveryFailures: 0,
  });

  const fetchStatus = useCallback(async () => {
    try {
      const response = await fetch('/api/v1/alerts/stats', { credentials: 'include' });
      if (!response.ok) return;
      const data = await response.json();
      setStatus(data.kite);
    } catch {
      // Ignore errors
    }
  }, []);

  useEffect(() => {
    fetchStatus();
    const interval = setInterval(fetchStatus, 5000);
    return () => clearInterval(interval);
  }, [fetchStatus]);

  return status;
};
