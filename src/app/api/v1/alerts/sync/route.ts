import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth-session';
import * as alertService from '@/services/alert';
import * as kiteTicker from '@/lib/kite-ticker';
import { ValidationError } from '@/lib/errors';

export async function POST(request: NextRequest) {
  try {
    const session = await requireSession();

    // Get all pending alerts for this user (tokens are persisted in DB)
    const pendingAlerts = await alertService.getActiveAlerts(session.user.id);
    const tokens = pendingAlerts.map((a) => a.instrumentToken).filter((t): t is number => t !== null);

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

    // Update DB: cancel alerts whose tokens are no longer in the pending list
    const tokenToSymbol = new Map(pendingAlerts.map((a) => [a.instrumentToken, a.symbol]).filter((a): a is [number, string] => a[0] !== null));
    const oldSymbols = oldTokens
      .map((t) => tokenToSymbol.get(t))
      .filter((s): s is string => s != null);
    if (oldSymbols.length > 0) {
      await alertService.cancelPendingAlertsBySymbol(session.user.id, oldSymbols);
    }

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
