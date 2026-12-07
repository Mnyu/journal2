import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth-session';
import * as alertService from '@/services/alert';
import * as kiteTicker from '@/lib/kite-ticker';

export async function GET(request: NextRequest) {
  try {
    const session = await requireSession();

    const [stats, kiteConfig, kiteStatus] = await Promise.all([
      alertService.getAlertStats(session.user.id),
      alertService.getKiteConfig(),
      kiteTicker.getTicker().then(() => kiteTicker.getKiteStatus()),
    ]);

    return NextResponse.json({
      stats,
      kite: {
        ...kiteConfig,
        ...kiteStatus,
      },
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
