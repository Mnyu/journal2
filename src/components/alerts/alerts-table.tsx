'use client';

import { useState, useCallback, useImperativeHandle, forwardRef } from 'react';
import { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/table/data-table';
import { useAlertsTableData } from '@/hooks/use-alerts-refresh';
import type { AlertDTO } from '@/types/dto';
import { Pencil, Trash2, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Field, FieldLabel, FieldError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { createAlertSchema, updateAlertSchema } from '@/schemas/alert';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import type { CreateAlertInput, UpdateAlertInput } from '@/schemas/alert';

// ==================== Imperative handle for CRUD components ====================

interface AlertsTableHandle {
  refresh: () => void;
}

interface AlertsTableProps {
  data: { data: AlertDTO[]; pagination: any };
  ref?: React.Ref<AlertsTableHandle>;
}

const AlertStatusBadge = ({ status }: { status: string }) => {
  const baseClasses = 'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium';
  if (status === 'TRIGGERED') {
    return <span className={`${baseClasses} bg-[var(--green)]/10 text-[var(--green)]`}>✓ Triggered</span>;
  }
  if (status === 'CANCELLED') {
    return <span className={`${baseClasses} bg-secondary text-secondary-foreground`}>Cancelled</span>;
  }
  return <span className={`${baseClasses} bg-yellow-500/10 text-yellow-600`}>● Pending</span>;
};

const AlertEditDialog = ({
  alert,
  onCloseAfterRefresh,
  onRefresh,
}: {
  alert: AlertDTO;
  onCloseAfterRefresh: () => void;
  onRefresh: () => Promise<void>;
}) => {
  const [saving, setSaving] = useState(false);
  const form = useForm<UpdateAlertInput>({
    resolver: zodResolver(updateAlertSchema),
    mode: 'onBlur',
    defaultValues: {
      symbol: alert.symbol,
      triggerPrice: alert.triggerPrice,
      // buyPrice: alert.buyPrice,
      stopLoss: alert.stopLoss,
      targetPrice: alert.targetPrice,
    },
  });

  const onSubmit = useCallback(
    async (data: UpdateAlertInput) => {
      setSaving(true);
      try {
        const response = await fetch(`/api/v1/alerts/${alert.id}`, {
          method: 'PATCH',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(data),
        });

        if (!response.ok) {
          const error = await response.json();
          throw new Error(error.error || 'Failed to update alert');
        }

        toast.success(`Alert for ${data.symbol || alert.symbol} updated`);

        // Full refresh to ensure consistency (data comes from shared context)
        await onRefresh();
        onCloseAfterRefresh();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Failed to update alert');
      } finally {
        setSaving(false);
      }
    },
    [alert, onCloseAfterRefresh, onRefresh],
  );

  return (
    <DialogContent className='sm:max-w-md'>
      <DialogHeader>
        <DialogTitle>Edit Alert — {alert.symbol}</DialogTitle>
      </DialogHeader>
      <form onSubmit={form.handleSubmit(onSubmit)} className='space-y-4'>
        <Field>
          <FieldLabel>Symbol</FieldLabel>
          <Input {...form.register('symbol')} placeholder='e.g., RELIANCE' disabled={saving} />
          {form.getFieldState('symbol').invalid && <FieldError errors={[form.getFieldState('symbol').error]} />}
        </Field>

        <Field>
          <FieldLabel>Trigger Price</FieldLabel>
          <Input
            type='number'
            step='0.01'
            {...form.register('triggerPrice', { valueAsNumber: true })}
            disabled={saving}
          />
          {form.getFieldState('triggerPrice').invalid && (
            <FieldError errors={[form.getFieldState('triggerPrice').error]} />
          )}
        </Field>

        {/* <Field>
          <FieldLabel>Buy Price</FieldLabel>
          <Input type='number' step='0.01' {...form.register('buyPrice', { valueAsNumber: true })} disabled={saving} />
          {form.getFieldState('buyPrice').invalid && <FieldError errors={[form.getFieldState('buyPrice').error]} />}
        </Field> */}

        <Field>
          <FieldLabel>Stop Loss</FieldLabel>
          <Input type='number' step='0.01' {...form.register('stopLoss', { valueAsNumber: true })} disabled={saving} />
          {form.getFieldState('stopLoss').invalid && <FieldError errors={[form.getFieldState('stopLoss').error]} />}
        </Field>

        <Field>
          <FieldLabel>Target Price</FieldLabel>
          <Input
            type='number'
            step='0.01'
            {...form.register('targetPrice', { valueAsNumber: true })}
            disabled={saving}
          />
          {form.getFieldState('targetPrice').invalid && (
            <FieldError errors={[form.getFieldState('targetPrice').error]} />
          )}
        </Field>

        <div className='flex justify-end gap-2'>
          <Button type='button' variant='outline' onClick={() => setSaving(false)} disabled={saving}>
            Cancel
          </Button>
          <Button type='submit' disabled={saving || !form.formState.isValid}>
            {saving ? <Loader2 className='size-3.5 animate-spin' /> : 'Save'}
          </Button>
        </div>
      </form>
    </DialogContent>
  );
};

const AlertDeleteDialog = ({
  alertId,
  symbol,
  onCloseAfterRefresh,
  onRefresh,
}: {
  alertId: string;
  symbol: string;
  onCloseAfterRefresh: () => void;
  onRefresh: () => Promise<void>;
}) => {
  const [deleting, setDeleting] = useState(false);

  const handleDelete = useCallback(async () => {
    setDeleting(true);
    try {
      const response = await fetch(`/api/v1/alerts/${alertId}`, { method: 'DELETE', credentials: 'include' });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error);
      }

      toast.success(`Alert for ${symbol} deleted`);

      // Full refresh to ensure consistency (data comes from shared context)
      await onRefresh();
      onCloseAfterRefresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to delete alert');
    } finally {
      setDeleting(false);
    }
  }, [alertId, symbol, onCloseAfterRefresh, onRefresh]);

  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Delete Alert</AlertDialogTitle>
        <AlertDialogDescription>
          Are you sure you want to delete the alert for {symbol}? This action cannot be undone.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={deleting} onClick={() => setDeleting(false)}>
          Cancel
        </AlertDialogCancel>
        <AlertDialogAction onClick={handleDelete} disabled={deleting}>
          {deleting ? <Loader2 className='size-3.5 animate-spin' /> : 'Delete'}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
};

const AlertsTable = forwardRef<AlertsTableHandle, AlertsTableProps>(({ data: initialData }, ref) => {
  const [editingAlert, setEditingAlert] = useState<AlertDTO | null>(null);
  const [deletingAlert, setDeletingAlert] = useState<{ id: string; symbol: string } | null>(null);

  const { tableData, pagination, refresh } = useAlertsTableData(initialData);

  // Expose refresh as imperative handle
  useImperativeHandle(ref, () => ({ refresh }));

  const columns: ColumnDef<AlertDTO, any>[] = [
    {
      accessorKey: 'symbol',
      header: 'Symbol',
      cell: ({ row }) => <span className='font-medium'>{row.original.symbol}</span>,
    },
    {
      accessorKey: 'instrumentToken',
      header: 'Instrument Token',
      cell: ({ row }) =>
        row.original.instrumentToken ? (
          <code className='text-xs bg-muted px-1.5 py-0.5 rounded'>{row.original.instrumentToken}</code>
        ) : (
          <span className='text-xs text-muted-foreground'>—</span>
        ),
    },
    {
      accessorKey: 'triggerPrice',
      header: 'Trigger Price',
      cell: ({ row }) => <span className='text-[var(--primary)]'>₹{Number(row.original.triggerPrice).toFixed(2)}</span>,
    },
    // {
    //   accessorKey: 'buyPrice',
    //   header: 'Buy',
    //   cell: ({ row }) => <span className='text-[var(--green)]'>₹{Number(row.original.buyPrice).toFixed(2)}</span>,
    // },
    {
      accessorKey: 'stopLoss',
      header: 'Stop Loss',
      cell: ({ row }) => <span className='text-[var(--red)]'>₹{Number(row.original.stopLoss).toFixed(2)}</span>,
    },
    {
      accessorKey: 'targetPrice',
      header: 'Target Price',
      cell: ({ row }) => <span className='text-[var(--green)]'>₹{Number(row.original.targetPrice).toFixed(2)}</span>,
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => <AlertStatusBadge status={row.original.status} />,
    },
    {
      accessorKey: 'triggeredPrice',
      header: 'Triggered Price',
      cell: ({ row }) =>
        row.original.triggeredPrice != null ? (
          <span className='text-[var(--green)]'>₹{Number(row.original.triggeredPrice).toFixed(2)}</span>
        ) : (
          <span className='text-xs text-muted-foreground'>—</span>
        ),
    },
    {
      accessorKey: 'triggeredAt',
      header: 'Triggered At',
      cell: ({ row }) =>
        row.original.triggeredAt ? (
          <span className='text-xs text-muted-foreground'>
            {new Date(row.original.triggeredAt).toLocaleString('en-US')}
          </span>
        ) : (
          <span className='text-xs text-muted-foreground'>—</span>
        ),
    },
    {
      accessorKey: 'createdAt',
      header: 'Created',
      cell: ({ row }) => (
        <span className='text-xs text-muted-foreground'>
          {new Date(row.original.createdAt).toLocaleDateString('en-US')}
        </span>
      ),
    },
    {
      id: 'actions',
      header: '',
      cell: ({ row }) => {
        const alert = row.original;
        return (
          <div className='flex items-center gap-1'>
            <Button
              variant='ghost'
              size='icon-xs'
              className='size-7 cursor-pointer'
              onClick={() => setEditingAlert(alert)}
            >
              <Pencil className='size-4' />
            </Button>

            <Button
              variant='ghost'
              size='icon-xs'
              className='size-7 text-[var(--red)] cursor-pointer'
              onClick={() => setDeletingAlert({ id: alert.id, symbol: alert.symbol })}
            >
              <Trash2 className='size-4' />
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className='space-y-4'>
      <div className='overflow-hidden rounded-md border'>
        <DataTable
          columns={columns}
          data={tableData}
          pagination={true}
          page={pagination.page}
          pageSize={pagination.pageSize}
          totalPages={pagination.totalPages}
          totalRecords={pagination.totalRecords}
        />
      </div>

      {/* Edit Dialog */}
      <Dialog
        open={editingAlert !== null}
        onOpenChange={(open) => {
          if (!open) setEditingAlert(null);
        }}
      >
        {editingAlert && (
          <AlertEditDialog alert={editingAlert} onCloseAfterRefresh={() => setEditingAlert(null)} onRefresh={refresh} />
        )}
      </Dialog>

      {/* Delete Dialog */}
      <AlertDialog
        open={deletingAlert !== null}
        onOpenChange={(open) => {
          if (!open) setDeletingAlert(null);
        }}
      >
        {deletingAlert && (
          <AlertDeleteDialog
            alertId={deletingAlert.id}
            symbol={deletingAlert.symbol}
            onCloseAfterRefresh={() => setDeletingAlert(null)}
            onRefresh={refresh}
          />
        )}
      </AlertDialog>
    </div>
  );
});

AlertsTable.displayName = 'AlertsTable';

export default AlertsTable;
export type { AlertsTableHandle, AlertsTableHandle as AlertsTableHandleType };
