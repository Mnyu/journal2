import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth-session';
import * as alertService from '@/services/alert';
import * as kiteTicker from '@/lib/kite-ticker';
import { ValidationError } from '@/lib/errors';

export async function POST(request: NextRequest) {
  try {
    const session = await requireSession();

    // Get all pending alerts for this user
    const pendingAlerts = await alertService.getActiveAlerts(session.user.id);

    // Resolve symbols to instrument tokens
    const { resolveSymbolsToTokens } = await import('@/services/instrument-resolver');
    const tokens = await resolveSymbolsToTokens(pendingAlerts.map((a) => a.symbol));

    // Get currently subscribed tokens
    const currentTokens = kiteTicker.getSubscribedTokens();

    // Unsubscribe old tokens
    const oldTokens = currentTokens.filter((t) => !tokens.includes(t));
    if (oldTokens.length > 0) {
      await kiteTicker.unsubscribeFromTokens(oldTokens);
    }

    // Subscribe to new tokens
    const newTokens = tokens.filter((t) => !currentTokens.includes(t));
    if (newTokens.length > 0) {
      await kiteTicker.subscribeToTokens(newTokens);
    }

    // Update DB: cancel triggered alerts no longer in pending list
    const currentSymbols = pendingAlerts.map((a) => a.symbol);
    await alertService.cancelPendingAlertsBySymbol(session.user.id, currentSymbols);

    return NextResponse.json({
      subscribed: pendingAlerts.map((a) => a.symbol),
      unsubscribed: oldTokens,
    });
  } catch (error) {
    console.error(error);
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: error.message, details: error.details }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
