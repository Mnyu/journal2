import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth-session';
import * as subscriptionManager from '@/lib/subscription-manager';
import { ValidationError } from '@/lib/errors';

export async function POST(request: NextRequest) {
  try {
    await requireSession();

    // The subscription manager is the single entry point: it re-reads the
    // desired state from the DB (global scope — the Kite API key / access token
    // are global app config, so the shared WebSocket connection reflects every
    // user's pending alerts) and converges the subscription set.
    await subscriptionManager.reconcile();

    return NextResponse.json({
      subscribed: subscriptionManager.getPendingAlerts().map((a) => a.symbol),
      unsubscribed: [],
    });
  } catch (error) {
    console.error(error);
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: error.message, details: error.details }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}