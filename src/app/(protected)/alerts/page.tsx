import AlertsHeader from '@/components/alerts/alerts-header';
import AlertsTable from '@/components/alerts/alerts-table';
import AlertsKPIs from '@/components/alerts/alerts-kpis';
import { getAlerts } from '@/services/alert';
import { AlertListFilters } from '@/schemas/alert';

interface AlertsPageProps {
  searchParams: Promise<AlertListFilters>;
}

const AlertsPage = async ({ searchParams }: AlertsPageProps) => {
  const params = await searchParams;
  const { requireSession } = await import('@/lib/auth-session');
  const session = await requireSession();

  const data = await getAlerts(session.user.id, params);

  return (
    <section className='h-full w-full flex flex-col gap-4 p-1 overflow-auto'>
      <AlertsHeader />
      <AlertsKPIs />
      <AlertsTable data={data} />
    </section>
  );
};

export default AlertsPage;
