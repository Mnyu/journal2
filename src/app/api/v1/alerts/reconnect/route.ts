import { NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth-session';
import * as kiteTicker from '@/lib/kite-ticker';

export async function POST() {
  try {
    await requireSession();

    // Force disconnect (clears singleton + connected flag)
    kiteTicker.disconnect();

    // Re-establish the connection — getTicker() will create a new instance
    // and call connect() since connected is now false
    await kiteTicker.getTicker();

    const status = kiteTicker.getKiteStatus();
    return NextResponse.json({ ok: true, connected: status.connected });
  } catch (error) {
    console.error('[Reconnect] Error:', error);
    return NextResponse.json({ error: 'Failed to reconnect' }, { status: 500 });
  }
}
