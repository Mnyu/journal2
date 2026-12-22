'use client';

import { useState, useCallback, useEffect, createContext, useContext } from 'react';
import { useSearchParams } from 'next/navigation';
import type { AlertDTO } from '@/types/dto';

// ==================== URL pagination helpers ====================

// The URL is the source of truth for which page is displayed: pagination
// buttons push `?page=N`, and every fetch (initial load, page change,
// background polling) must respect it.
const getPaginationFromUrl = (searchParams: URLSearchParams) => ({
  page: Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1),
  pageSize: Math.min(1000, Math.max(1, parseInt(searchParams.get('pageSize') ?? '10', 10) || 10)),
});

// ==================== Shared state (consumed by all three components) ====================

interface KiteStatusFields {
  connected: boolean;
  subscribedCount: number;
  lastTickTime: string | null;
  webhookDeliveryFailures: number;
}

interface AlertsRefreshContextValue {
  // KPI state
  activeAlerts: number;
  triggeredToday: number;
  lastTriggered: string | null;
  kpiLoading: boolean;

  // Kite / websocket status
  kite: KiteStatusFields;

  // Table state
  tableData: AlertDTO[];
  pagination: { page: number; pageSize: number; totalPages: number; totalRecords: number; hasNextPage: boolean; hasPreviousPage: boolean };
  tableLoading: boolean;

  // Trigger a manual refresh (used by table edit/delete)
  refreshAll: () => Promise<void>;
}

const AlertsRefreshContext = createContext<AlertsRefreshContextValue | null>(null);

function useAlertsRefreshInternal(): AlertsRefreshContextValue {
  const searchParams = useSearchParams();
  const { page, pageSize } = getPaginationFromUrl(searchParams);

  // --- KPI state ---
  const [activeAlerts, setActiveAlerts] = useState(0);
  const [triggeredToday, setTriggeredToday] = useState(0);
  const [lastTriggered, setLastTriggered] = useState<string | null>(null);
  const [kpiLoading, setKpiLoading] = useState(true);

  // --- Kite / websocket status ---
  const [kite, setKite] = useState<KiteStatusFields>({
    connected: false,
    subscribedCount: 0,
    lastTickTime: null,
    webhookDeliveryFailures: 0,
  });

  // --- Table state ---
  // The URL supplies the current page/pageSize; the API response only
  // supplies the totals (which don't depend on the page).
  const [tableData, setTableData] = useState<AlertDTO[]>([]);
  const [totals, setTotals] = useState({
    totalPages: 0,
    totalRecords: 0,
    hasNextPage: false,
    hasPreviousPage: false,
  });
  const [tableLoading, setTableLoading] = useState(true);

  // --- Fetch stats (KPIs + Kite status) ---
  const fetchStats = useCallback(async () => {
    try {
      const response = await fetch('/api/v1/alerts/stats', { credentials: 'include' });
      if (!response.ok) return;
      const data = await response.json();
      if (data.stats) {
        setActiveAlerts(data.stats.activeAlerts);
        setTriggeredToday(data.stats.triggeredToday);
        setLastTriggered(data.stats.lastTriggered);
      }
      if (data.kite) {
        setKite((prev) => ({
          ...prev,
          connected: data.kite.connected ?? false,
          subscribedCount: data.kite.subscribedCount ?? 0,
          lastTickTime: data.kite.lastTickTime ?? null,
          webhookDeliveryFailures: data.kite.webhookDeliveryFailures ?? 0,
        }));
      }
    } catch {
      // Ignore — will retry on next interval
    } finally {
      setKpiLoading(false);
    }
  }, []);

  // --- Fetch table data for the page the URL is currently pointing at ---
  const fetchTable = useCallback(async (): Promise<void> => {
    try {
      const url = `/api/v1/alerts?page=${page}&pageSize=${pageSize}`;
      const response = await fetch(url, { credentials: 'include' });
      if (!response.ok) return;
      const result = await response.json();
      if (result?.data) {
        setTableData(result.data);
        setTotals({
          totalPages: result.pagination.totalPages,
          totalRecords: result.pagination.totalRecords,
          hasNextPage: result.pagination.hasNextPage,
          hasPreviousPage: result.pagination.hasPreviousPage,
        });
      }
    } catch {
      // Ignore — will retry on next interval
    } finally {
      setTableLoading(false);
    }
  }, [page, pageSize]);

  // --- Coordinated refresh: stats + table ---
  // NOTE: We deliberately do NOT set loading flags here.
  // The old data stays visible during background refreshes — that's the UX.
  // Loading indicators only appear on initial mount.
  const refreshAll = useCallback(async (): Promise<void> => {
    await Promise.all([fetchStats(), fetchTable()]);
  }, [fetchStats, fetchTable]);

  // --- Load on mount, and whenever the URL pagination changes (e.g. a page button is clicked) ---
  useEffect(() => {
    refreshAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- page/pageSize come from the URL
  }, [page, pageSize]);

  // --- 5-second refresh interval for everything ---
  useEffect(() => {
    const interval = setInterval(() => {
      refreshAll();
    }, 5000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refreshAll identity tracks the URL page
  }, [refreshAll]);

  return {
    activeAlerts,
    triggeredToday,
    lastTriggered,
    kpiLoading,
    kite,
    tableData,
    pagination: { page, pageSize, ...totals },
    tableLoading,
    refreshAll,
  };
}

// ==================== Public hook (for components outside the provider) ====================

export const useAlertsRefresh = (): {
  connected: boolean;
  subscribedCount: number;
  lastTickTime: string | null;
} => {
  const ctx = useContext(AlertsRefreshContext);
  if (!ctx) {
    // Fallback: single-purpose polling (old behavior) — should not happen when provider wraps the page
    const [connected, setConnected] = useState(false);
    const [subscribedCount, setSubscribedCount] = useState(0);
    const [lastTickTime, setLastTickTime] = useState<string | null>(null);

    const fetchStatus = useCallback(async () => {
      try {
        const res = await fetch('/api/v1/alerts/stats', { credentials: 'include' });
        if (!res.ok) return;
        const data = await res.json();
        if (data.kite) {
          setConnected(data.kite.connected ?? false);
          setSubscribedCount(data.kite.subscribedCount ?? 0);
          setLastTickTime(data.kite.lastTickTime ?? null);
        }
      } catch {
        // ignore
      }
    }, []);

    useEffect(() => {
      fetchStatus();
      const interval = setInterval(fetchStatus, 5000);
      return () => clearInterval(interval);
    }, [fetchStatus]);

    return {
      connected,
      subscribedCount,
      lastTickTime,
    };
  }

  return {
    connected: ctx.kite.connected,
    subscribedCount: ctx.kite.subscribedCount,
    lastTickTime: ctx.kite.lastTickTime,
  };
};

// ==================== KPI hook (consumed by AlertsKPIs) ====================

export const useAlertStats = () => {
  const ctx = useContext(AlertsRefreshContext);
  if (!ctx) {
    // Fallback: standalone polling (old behavior)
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
  }

  return {
    activeAlerts: ctx.activeAlerts,
    triggeredToday: ctx.triggeredToday,
    lastTriggered: ctx.lastTriggered,
    loading: ctx.kpiLoading,
  };
};

// ==================== Table hook (consumed by AlertsTable) ====================

export const useAlertsTableData = (
  initialData: { data: AlertDTO[]; pagination: any },
): {
  tableData: AlertDTO[];
  pagination: { page: number; pageSize: number; totalPages: number; totalRecords: number; hasNextPage: boolean; hasPreviousPage: boolean };
  tableLoading: boolean;
  refresh: () => Promise<void>;
} => {
  const ctx = useContext(AlertsRefreshContext);
  const searchParams = useSearchParams();
  const { page, pageSize } = getPaginationFromUrl(searchParams);

  if (!ctx) {
    // Fallback: standalone polling, driven by the URL pagination
    const [data, setData] = useState<AlertDTO[]>(initialData.data);
    const [totals, setTotals] = useState({
      totalPages: initialData.pagination?.totalPages ?? 0,
      totalRecords: initialData.pagination?.totalRecords ?? 0,
      hasNextPage: initialData.pagination?.hasNextPage ?? false,
      hasPreviousPage: initialData.pagination?.hasPreviousPage ?? false,
    });

    const fetchPage = useCallback(async (): Promise<void> => {
      try {
        const url = `/api/v1/alerts?page=${page}&pageSize=${pageSize}`;
        const response = await fetch(url, { credentials: 'include' });
        if (!response.ok) return;
        const result = await response.json();
        if (result?.data) {
          setData(result.data);
          setTotals({
            totalPages: result.pagination.totalPages,
            totalRecords: result.pagination.totalRecords,
            hasNextPage: result.pagination.hasNextPage,
            hasPreviousPage: result.pagination.hasPreviousPage,
          });
        }
      } catch {
        // ignore
      }
    }, [page, pageSize]);

    useEffect(() => {
      fetchPage();
      // eslint-disable-next-line react-hooks/exhaustive-deps -- refetch on URL pagination changes
    }, [page, pageSize]);

    return { tableData: data, pagination: { page, pageSize, ...totals }, tableLoading: false, refresh: fetchPage };
  }

  return {
    tableData: ctx.tableData,
    pagination: ctx.pagination,
    tableLoading: ctx.tableLoading,
    refresh: ctx.refreshAll,
  };
};

// ==================== Provider (wraps the page) ====================

export const AlertsRefreshProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const value = useAlertsRefreshInternal();
  return (
    <AlertsRefreshContext.Provider value={value}>
      {children}
    </AlertsRefreshContext.Provider>
  );
};

export type { KiteStatusFields };
