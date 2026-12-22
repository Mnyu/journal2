'use client';

import { useState, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { manualTriggerSchema, type ManualTriggerInput } from '@/schemas/alert';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Field, FieldLabel, FieldError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Zap, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

const ManualTriggerForm = () => {
  const [open, setOpen] = useState(false);
  const [triggering, setTriggering] = useState(false);

  const form = useForm<ManualTriggerInput>({
    resolver: zodResolver(manualTriggerSchema),
    mode: 'onBlur',
    defaultValues: {
      symbol: '',
      triggerPrice: undefined,
      // buyPrice: undefined,
      stopLoss: undefined,
      targetPrice: undefined,
    },
  });

  const onSubmit = useCallback(
    async (data: ManualTriggerInput) => {
      setTriggering(true);
      try {
        const response = await fetch('/api/v1/alerts/trigger', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.error || 'Failed to trigger alert');
        }

        toast.success(`Manual alert triggered for ${data.symbol}`);
        form.reset();
        setOpen(false);

        // Dispatch event with the triggered alert data so the table can add it immediately
        const now = new Date().toISOString();
        window.dispatchEvent(
          new CustomEvent('alerts:created', {
            detail: { ...data, status: 'TRIGGERED' as const, triggerType: 'MANUAL' as const },
          }),
        );
        window.dispatchEvent(new CustomEvent('alerts:refresh'));
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Failed to trigger alert');
      } finally {
        setTriggering(false);
      }
    },
    [form],
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant='default'
          className='gap-1.5 px-3 py-2 bg-primary text-primary-foreground hover:bg-primary/90 cursor-pointer'
        >
          <Zap className='size-3' />
          Manual Trigger
        </Button>
      </DialogTrigger>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>Manual Trigger</DialogTitle>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className='space-y-4'>
          <Field>
            <FieldLabel>Symbol</FieldLabel>
            <Input {...form.register('symbol')} placeholder='e.g., INFY' disabled={triggering} />
            {form.getFieldState('symbol').invalid && <FieldError errors={[form.getFieldState('symbol').error]} />}
          </Field>

          <Field>
            <FieldLabel>Trigger Price</FieldLabel>
            <Input
              type='number'
              step='0.01'
              {...form.register('triggerPrice', { valueAsNumber: true })}
              placeholder='e.g., 1500.00'
              disabled={triggering}
            />
            {form.getFieldState('triggerPrice').invalid && (
              <FieldError errors={[form.getFieldState('triggerPrice').error]} />
            )}
          </Field>

          {/* <Field>
            <FieldLabel>Buy Price</FieldLabel>
            <Input
              type='number'
              step='0.01'
              {...form.register('buyPrice', { valueAsNumber: true })}
              placeholder='e.g., 1495.00'
              disabled={triggering}
            />
            {form.getFieldState('buyPrice').invalid && <FieldError errors={[form.getFieldState('buyPrice').error]} />}
          </Field> */}

          <Field>
            <FieldLabel>Stop Loss</FieldLabel>
            <Input
              type='number'
              step='0.01'
              {...form.register('stopLoss', { valueAsNumber: true })}
              placeholder='e.g., 1480.00'
              disabled={triggering}
            />
            {form.getFieldState('stopLoss').invalid && <FieldError errors={[form.getFieldState('stopLoss').error]} />}
          </Field>

          <Field>
            <FieldLabel>Target Price</FieldLabel>
            <Input
              type='number'
              step='0.01'
              {...form.register('targetPrice', { valueAsNumber: true })}
              placeholder='e.g., 1520.00'
              disabled={triggering}
            />
            {form.getFieldState('targetPrice').invalid && (
              <FieldError errors={[form.getFieldState('targetPrice').error]} />
            )}
          </Field>

          <div className='flex justify-end gap-2'>
            <Button type='button' variant='outline' onClick={() => setOpen(false)} disabled={triggering}>
              Cancel
            </Button>
            <Button type='submit' disabled={triggering || !form.formState.isValid} className='gap-1.5'>
              {triggering ? (
                <>
                  <Loader2 className='size-3.5 animate-spin' />
                  Firing...
                </>
              ) : (
                <>
                  <Zap className='size-3.5' />
                  Fire Now
                </>
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default ManualTriggerForm;
