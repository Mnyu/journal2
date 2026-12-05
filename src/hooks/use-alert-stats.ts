'use client';

import { useEffect, useState, useCallback } from 'react';

export const useAlertStats = () => {
  const [stats, setStats] = useState({
    activeAlerts: 0,
    triggeredToday: 0,
    lastTriggered: null as string | null,
    loading: true,
  });

  const fetchStats = useCallback(async () => {
    try {
      const response = await fetch('/api/v1/alerts/stats', { credentials: 'include' });
      if (!response.ok) return;
      const data = await response.json();
      setStats({
        activeAlerts: data.stats.activeAlerts,
        triggeredToday: data.stats.triggeredToday,
        lastTriggered: data.stats.lastTriggered,
        loading: false,
      });
    } catch {
      setStats((prev) => ({ ...prev, loading: false }));
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  return stats;
};
