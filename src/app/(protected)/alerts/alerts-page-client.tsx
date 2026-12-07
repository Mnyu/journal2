'use client';

import { useRef } from 'react';
import type { AlertsTableHandle } from '@/components/alerts/alerts-table';
import type { AlertDTO } from '@/types/dto';
import AlertsHeader from '@/components/alerts/alerts-header';
import AlertsTable from '@/components/alerts/alerts-table';
import AlertsKPIs from '@/components/alerts/alerts-kpis';

interface AlertsPageClientProps {
  data: { data: AlertDTO[]; pagination: any };
}

const AlertsPageClient = ({ data }: AlertsPageClientProps) => {
  const tableRef = useRef<AlertsTableHandle | null>(null);

  return (
    <section className='h-full w-full flex flex-col gap-4 p-1 overflow-auto'>
      <AlertsHeader tableRef={tableRef} />
      <AlertsKPIs />
      <AlertsTable data={data} ref={tableRef} />
    </section>
  );
};

export default AlertsPageClient;
