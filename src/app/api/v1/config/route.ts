import { NextRequest, NextResponse } from 'next/server';
import { requireSession } from '@/lib/auth-session';
import * as appConfigService from '@/services/app-config';
import { ValidationError } from '@/lib/errors';
import { upsertConfigSchema } from '@/schemas/config.schema';
import { CONFIG_KEYS } from '@/constants/config-keys';

export async function POST(request: NextRequest) {
  try {
    await requireSession();

    const body = await request.json();
    const parsed = upsertConfigSchema.safeParse(body);

    if (!parsed.success) {
      const errors = parsed.error.flatten().fieldErrors;
      return NextResponse.json(
        { error: 'Validation failed', details: errors },
        { status: 400 },
      );
    }

    const { key, value } = parsed.data;
    await appConfigService.saveAppConfigValue(key, value);

    return NextResponse.json({ success: true, key });
  } catch (error) {
    console.error(error);
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    await requireSession();

    const { searchParams } = new URL(request.url);
    const key = searchParams.get('key');

    if (key) {
      const value = await appConfigService.getAppConfigValue(key);
      return NextResponse.json({ key, value });
    }

    const values = await appConfigService.getAllConfigValues();
    return NextResponse.json({ configs: Object.entries(values).map(([key, value]) => ({ key, value })) });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    await requireSession();

    const body = await request.json();
    const parsed = upsertConfigSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed' },
        { status: 400 },
      );
    }

    await appConfigService.deleteAppConfigValue(parsed.data.key);

    return NextResponse.json({ success: true, key: parsed.data.key });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
