import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth-session';
import * as alertService from '@/services/alert';
import { ValidationError } from '@/lib/errors';

export async function POST(request: NextRequest) {
  try {
    const session = await requireSession();
    const body = await request.json();

    const newAlert = {
      userId: session.user.id,
      symbol: body.symbol.toUpperCase(),
      triggerPrice: body.triggerPrice.toString(),
      // buyPrice: body.buyPrice.toString(),
      stopLoss: body.stopLoss.toString(),
      targetPrice: body.targetPrice.toString(),
      status: 'TRIGGERED' as const,
      triggerType: 'MANUAL' as const,
      triggeredAt: new Date(),
      triggeredPrice: body.triggeredPrice?.toString() ?? null,
    };

    const { createAlerts } = await import('@/repositories/alert');
    const created = await createAlerts([newAlert]);
    await alertService.fireWebhook(created[0]);

    return NextResponse.json(alertService.buildAlertDTO(created[0]));
  } catch (error) {
    console.error(error);
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: error.message, details: error.details }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
