'use client';

import { useAlertStats } from '@/hooks/use-alerts-refresh';
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card';
import { Activity, Clock, CheckCircle2 } from 'lucide-react';

const AlertsKPIs = () => {
  const { activeAlerts, triggeredToday, lastTriggered, loading } = useAlertStats();

  if (loading) {
    return (
      <section className='grid grid-cols-2 md:grid-cols-3 gap-3'>
        {[1, 2, 3].map((i) => (
          <Card key={i}>
            <CardHeader className='pb-2'>
              <CardTitle className='text-sm'>Loading...</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </section>
    );
  }

  return (
    <section className='grid grid-cols-2 md:grid-cols-3 gap-3'>
      <Card>
        <CardHeader className='pb-2'>
          <CardTitle className='text-sm flex items-center gap-1.5'>
            <Activity className='size-3.5' />
            Active Alerts
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className='text-2xl font-semibold text-[var(--primary)]'>{activeAlerts}</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className='pb-2'>
          <CardTitle className='text-sm flex items-center gap-1.5'>
            <CheckCircle2 className='size-3.5 text-[var(--green)]' />
            Triggered Today
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className='text-2xl font-semibold text-[var(--green)]'>{triggeredToday}</p>
          <p className='text-xs text-muted-foreground'>alerts fired</p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className='pb-2'>
          <CardTitle className='text-sm flex items-center gap-1.5'>
            <Clock className='size-3.5' />
            Last Triggered
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className='text-lg font-semibold'>
            {lastTriggered ? new Date(lastTriggered).toLocaleTimeString() : '—'}
          </p>
          <p className='text-xs text-muted-foreground'>
            {lastTriggered ? 'time ago' : 'No triggers yet'}
          </p>
        </CardContent>
      </Card>

    </section>
  );
};

export default AlertsKPIs;
