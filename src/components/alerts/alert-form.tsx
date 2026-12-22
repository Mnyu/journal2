'use client';

import { useState, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { createAlertSchema, type CreateAlertInput } from '@/schemas/alert';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Field, FieldLabel, FieldError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { PlusCircle, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import type { AlertsTableHandle } from './alerts-table';

const AlertForm = ({ tableRef }: { tableRef: React.RefObject<AlertsTableHandle | null> }) => {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  const form = useForm<CreateAlertInput>({
    resolver: zodResolver(createAlertSchema),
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
    async (data: CreateAlertInput) => {
      setCreating(true);
      try {
        const response = await fetch('/api/v1/alerts', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.error || `Failed to create alert (status: ${response.status})`);
        }

        toast.success(`Alert created for ${data.symbol}`);
        form.reset();

        // Refresh the table via the shared ref
        if (tableRef.current) {
          await tableRef.current.refresh();
        }
        setOpen(false);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Failed to create alert');
      } finally {
        setCreating(false);
      }
    },
    [form, tableRef],
  );

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant='outline' className='gap-1.5 px-3 py-2 cursor-pointer'>
          <PlusCircle className='size-3' />
          Add Alert
        </Button>
      </DialogTrigger>
      <DialogContent className='sm:max-w-md'>
        <DialogHeader>
          <DialogTitle>Add New Alert</DialogTitle>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className='space-y-4'>
          <Field>
            <FieldLabel>Symbol</FieldLabel>
            <Input {...form.register('symbol')} placeholder='e.g., RELIANCE' disabled={creating} />
            {form.getFieldState('symbol').invalid && <FieldError errors={[form.getFieldState('symbol').error]} />}
          </Field>

          <Field>
            <FieldLabel>Trigger Price</FieldLabel>
            <Input
              type='number'
              step='0.01'
              {...form.register('triggerPrice', { valueAsNumber: true })}
              placeholder='e.g., 2450.00'
              disabled={creating}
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
              placeholder='e.g., 2445.00'
              disabled={creating}
            />
            {form.getFieldState('buyPrice').invalid && (
              <FieldError errors={[form.getFieldState('buyPrice').error]} />
            )}
          </Field> */}

          <Field>
            <FieldLabel>Stop Loss</FieldLabel>
            <Input
              type='number'
              step='0.01'
              {...form.register('stopLoss', { valueAsNumber: true })}
              placeholder='e.g., 2430.00'
              disabled={creating}
            />
            {form.getFieldState('stopLoss').invalid && <FieldError errors={[form.getFieldState('stopLoss').error]} />}
          </Field>

          <Field>
            <FieldLabel>Target Price</FieldLabel>
            <Input
              type='number'
              step='0.01'
              {...form.register('targetPrice', { valueAsNumber: true })}
              placeholder='e.g., 2470.00'
              disabled={creating}
            />
            {form.getFieldState('targetPrice').invalid && (
              <FieldError errors={[form.getFieldState('targetPrice').error]} />
            )}
          </Field>

          <div className='flex justify-end gap-2'>
            <Button type='button' variant='outline' onClick={() => setOpen(false)} disabled={creating}>
              Cancel
            </Button>
            <Button type='submit' disabled={creating || !form.formState.isValid}>
              {creating ? (
                <>
                  <Loader2 className='size-3.5 animate-spin' />
                  Creating...
                </>
              ) : (
                'Create Alert'
              )}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};

export default AlertForm;
