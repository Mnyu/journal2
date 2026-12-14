import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth-session';
import * as alertService from '@/services/alert';
import { ValidationError } from '@/lib/errors';

export async function GET(request: NextRequest) {
  try {
    const session = await requireSession();
    const { searchParams } = new URL(request.url);

    const page = parseInt(searchParams.get('page') || '1', 10);
    const pageSize = parseInt(searchParams.get('pageSize') || '10', 10);
    const status = (searchParams.get('status') || undefined) as 'PENDING' | 'TRIGGERED' | 'CANCELLED' | undefined;
    const symbol = searchParams.get('symbol') || undefined;

    const result = await alertService.getAlerts(session.user.id, {
      page,
      pageSize,
      status,
      symbol,
      sort: 'createdAt' as const,
      direction: 'desc' as const,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error(error);
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: error.message, details: error.details }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireSession();
    const body = await request.json();

    const result = await alertService.createAlert(session.user.id, body);
    return NextResponse.json(result);
  } catch (error) {
    console.error(error);
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: error.message, details: error.details }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
