'use client';

import { Wifi, WifiOff, RefreshCw, Play, Zap } from 'lucide-react';
import { useAlertsRefresh } from '@/hooks/use-alerts-refresh';
import { useState, useCallback, useRef } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import type { AlertsTableHandle } from './alerts-table';
import ManualTriggerForm from './manual-trigger-form';
import AlertForm from './alert-form';

const AlertsHeader = ({ tableRef }: { tableRef: React.RefObject<AlertsTableHandle | null> }) => {
  const { connected, subscribedCount, lastTickTime } = useAlertsRefresh();
  const [syncing, setSyncing] = useState(false);

  const handleSync = useCallback(async () => {
    setSyncing(true);
    try {
      const response = await fetch('/api/v1/alerts/sync', {
        method: 'POST',
        credentials: 'include',
      });
      if (!response.ok) throw new Error('Sync failed');
      const data = await response.json();
      toast.success(`Synced ${data.subscribed.length} alerts`);
      // Refresh the table after sync
      if (tableRef.current) {
        tableRef.current.refresh();
      }
    } catch {
      toast.error('Failed to sync subscriptions');
    } finally {
      setSyncing(false);
    }
  }, [tableRef]);

  const handleReconnect = useCallback(async () => {
    setSyncing(true);
    try {
      const response = await fetch('/api/v1/alerts/reconnect', {
        method: 'POST',
        credentials: 'include',
      });
      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to reconnect');
      }
      toast.success('Reconnection initiated');
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to reconnect';
      toast.error(message);
    } finally {
      setSyncing(false);
    }
  }, []);

  return (
    <section className='pt-3 px-2 space-y-4'>
      {/* Title */}
      <h1 className='text-xl sm:text-2xl leading-none font-semibold'>Alerts</h1>
      <p className='text-sm text-muted-foreground'>Track stock alerts for the next trading day</p>

      {/* Controls row — all on one line on desktop, wraps to multiple rows on smaller screens */}
      <div className='flex flex-wrap items-center gap-2 justify-end'>
        {/* 1. Add Alert */}
        <AlertForm tableRef={tableRef} />

        {/* 2. Connection Status */}
        <div className='flex items-center gap-1.5 text-sm'>
          {connected ? (
            <>
              <Wifi className='size-4 text-[var(--green)]' />
              <span className='text-muted-foreground'>Connected</span>
              {subscribedCount > 0 && (
                <span className='hidden sm:inline text-muted-foreground/70'>· {subscribedCount} subscribed</span>
              )}
            </>
          ) : (
            <>
              <WifiOff className='size-4 text-[var(--red)]' />
              <span className='text-muted-foreground'>Disconnected</span>
              <button
                onClick={handleReconnect}
                className='p-1 rounded hover:bg-muted/50 cursor-pointer transition-colors'
                title='Reconnect'
              >
                <RefreshCw className='size-3' />
              </button>
            </>
          )}
        </div>

        {/* 3. Sync Subscriptions */}
        <Button
          onClick={handleSync}
          disabled={syncing}
          className='gap-1.5 px-3 py-2 bg-primary text-primary-foreground hover:bg-primary/90 cursor-pointer'
        >
          <Play className='size-3' />
          {syncing ? 'Syncing...' : 'Sync Subscriptions'}
        </Button>

        {/* 4. Manual Trigger */}
        <ManualTriggerForm />
      </div>
    </section>
  );
};

export default AlertsHeader;
