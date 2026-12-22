'use server';

import { actionFailure, ActionResponse, actionSuccess } from '@/lib/action-response';
import { AppError, InternalError, ValidationError } from '@/lib/errors';
import * as alertService from '@/services/alert';
import { CreateAlertInput, manualTriggerSchema, UpdateAlertInput, updateAlertSchema } from '@/schemas/alert';
import { AlertDTO } from '@/types/dto';
import { flattenError } from 'zod';

export const createAlert = async (input: unknown): Promise<ActionResponse<AlertDTO>> => {
  try {
    const parsed = input as CreateAlertInput;
    const { requireSession } = await import('@/lib/auth-session');
    const session = await requireSession();
    return actionSuccess(await alertService.createAlert(session.user.id, parsed));
  } catch (error) {
    console.error(error);
    if (error instanceof AppError) return actionFailure(error);
    return actionFailure(new InternalError());
  }
};

export const updateAlert = async (id: string, input: unknown): Promise<ActionResponse<AlertDTO>> => {
  try {
    const parsed = updateAlertSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError('Input validation failed', flattenError(parsed.error).fieldErrors);
    }
    return actionSuccess(await alertService.updateAlert(id, parsed.data));
  } catch (error) {
    console.error(error);
    if (error instanceof AppError) return actionFailure(error);
    return actionFailure(new InternalError());
  }
};

export const deleteAlert = async (id: string): Promise<ActionResponse<void>> => {
  try {
    const { requireSession } = await import('@/lib/auth-session');
    const session = await requireSession();
    await alertService.deleteAlert(session.user.id, id);
    return actionSuccess(undefined);
  } catch (error) {
    console.error(error);
    if (error instanceof AppError) return actionFailure(error);
    return actionFailure(new InternalError());
  }
};

export const cancelAlert = async (id: string): Promise<ActionResponse<AlertDTO>> => {
  try {
    return actionSuccess(await alertService.cancelAlert(id));
  } catch (error) {
    console.error(error);
    if (error instanceof AppError) return actionFailure(error);
    return actionFailure(new InternalError());
  }
};

export const syncSubscriptions = async (): Promise<
  ActionResponse<{ subscribed: string[]; unsubscribed: string[] }>
> => {
  try {
    const { requireSession } = await import('@/lib/auth-session');
    await requireSession();

    // The subscription manager is the single entry point: it re-reads the
    // desired state from the DB (global scope — the Kite API key / access token
    // are global app config, so the shared WebSocket connection reflects every
    // user's pending alerts) and converges the subscription set.
    const subscriptionManager = await import('@/lib/subscription-manager');
    await subscriptionManager.reconcile();

    return actionSuccess({
      subscribed: subscriptionManager.getPendingAlerts().map((a) => a.symbol),
      unsubscribed: [],
    });
  } catch (error) {
    console.error(error);
    if (error instanceof AppError) return actionFailure(error);
    return actionFailure(new InternalError());
  }
};

export const manualTrigger = async (input: unknown): Promise<ActionResponse<AlertDTO>> => {
  try {
    const parsed = manualTriggerSchema.safeParse(input);
    if (!parsed.success) {
      throw new ValidationError('Input validation failed', flattenError(parsed.error).fieldErrors);
    }

    const { requireSession } = await import('@/lib/auth-session');
    const session = await requireSession();

    const { createAlerts } = await import('@/repositories/alert');
    const newAlert = {
      userId: session.user.id,
      symbol: parsed.data.symbol.toUpperCase(),
      triggerPrice: parsed.data.triggerPrice,
      // buyPrice: parsed.data.buyPrice,
      stopLoss: parsed.data.stopLoss,
      targetPrice: parsed.data.targetPrice,
      status: 'TRIGGERED' as const,
      triggerType: 'MANUAL' as const,
      triggeredAt: new Date(),
      triggeredPrice: null,
    };

    const created = await createAlerts([newAlert]);
    await alertService.fireWebhook(created[0]);

    return actionSuccess(alertService.buildAlertDTO(created[0]));
  } catch (error) {
    console.error(error);
    if (error instanceof AppError) return actionFailure(error);
    return actionFailure(new InternalError());
  }
};
