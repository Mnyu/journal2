import AlertsHeader from '@/components/alerts/alerts-header';
import AlertsTable from '@/components/alerts/alerts-table';
import AlertsKPIs from '@/components/alerts/alerts-kpis';
import { getAlerts } from '@/services/alert';
import { AlertListFilters } from '@/schemas/alert';
import AlertsPageClient from './alerts-page-client';
import { AlertsRefreshProvider } from '@/hooks/use-alerts-refresh';

interface AlertsPageProps {
  searchParams: Promise<AlertListFilters>;
}

const AlertsPage = async ({ searchParams }: AlertsPageProps) => {
  const params = await searchParams;
  const { requireSession } = await import('@/lib/auth-session');
  const session = await requireSession();
  const data = await getAlerts(session.user.id, params);

  return (
    <AlertsRefreshProvider>
      <AlertsPageClient data={data} />
    </AlertsRefreshProvider>
  );
};

export default AlertsPage;
