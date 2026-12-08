'use client';

import { useState, useEffect, useCallback, useImperativeHandle, forwardRef } from 'react';
import { ColumnDef } from '@tanstack/react-table';
import { DataTable } from '@/components/table/data-table';
import { AlertDTO } from '@/types/dto';
import { Pencil, Trash2, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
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

const AlertEditDialog = ({ alert, onCloseAfterRefresh, onRefresh, setTableData }: { alert: AlertDTO; onCloseAfterRefresh: () => void; onRefresh: () => Promise<void>; setTableData: React.Dispatch<React.SetStateAction<AlertDTO[]>> }) => {
  const [saving, setSaving] = useState(false);
  const form = useForm<UpdateAlertInput>({
    resolver: zodResolver(updateAlertSchema),
    mode: 'onBlur',
    defaultValues: {
      symbol: alert.symbol,
      triggerPrice: alert.triggerPrice,
      buyPrice: alert.buyPrice,
      stopLoss: alert.stopLoss,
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

        const updated: AlertDTO = await response.json();

        // Optimistically update the row
        setTableData((prev) =>
          prev.map((item) => (item.id === updated.id ? updated : item)),
        );

        toast.success(`Alert for ${data.symbol || alert.symbol} updated`);

        // Full refresh to ensure consistency
        await onRefresh();
        onCloseAfterRefresh();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Failed to update alert');
      } finally {
        setSaving(false);
      }
    },
    [alert, onCloseAfterRefresh, onRefresh, setTableData],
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
          {form.getFieldState('symbol').invalid && (
            <FieldError errors={[form.getFieldState('symbol').error]} />
          )}
        </Field>

        <Field>
          <FieldLabel>Trigger Price</FieldLabel>
          <Input type='number' step='0.01' {...form.register('triggerPrice', { valueAsNumber: true })} disabled={saving} />
          {form.getFieldState('triggerPrice').invalid && (
            <FieldError errors={[form.getFieldState('triggerPrice').error]} />
          )}
        </Field>

        <Field>
          <FieldLabel>Buy Price</FieldLabel>
          <Input type='number' step='0.01' {...form.register('buyPrice', { valueAsNumber: true })} disabled={saving} />
          {form.getFieldState('buyPrice').invalid && (
            <FieldError errors={[form.getFieldState('buyPrice').error]} />
          )}
        </Field>

        <Field>
          <FieldLabel>Stop Loss</FieldLabel>
          <Input type='number' step='0.01' {...form.register('stopLoss', { valueAsNumber: true })} disabled={saving} />
          {form.getFieldState('stopLoss').invalid && (
            <FieldError errors={[form.getFieldState('stopLoss').error]} />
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

const AlertDeleteDialog = ({ alertId, symbol, onCloseAfterRefresh, onRefresh, setTableData }: { alertId: string; symbol: string; onCloseAfterRefresh: () => void; onRefresh: () => Promise<void>; setTableData: React.Dispatch<React.SetStateAction<AlertDTO[]>> }) => {
  const [deleting, setDeleting] = useState(false);

  const handleDelete = useCallback(async () => {
    setDeleting(true);
    try {
      const response = await fetch(`/api/v1/alerts/${alertId}`, { method: 'DELETE', credentials: 'include' });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error);
      }

      // Optimistically remove the row
      setTableData((prev) => prev.filter((item) => item.id !== alertId));

      toast.success(`Alert for ${symbol} deleted`);

      // Full refresh to ensure consistency
      await onRefresh();
      onCloseAfterRefresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to delete alert');
    } finally {
      setDeleting(false);
    }
  }, [alertId, symbol, onCloseAfterRefresh, onRefresh, setTableData]);

  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Delete Alert</AlertDialogTitle>
        <AlertDialogDescription>
          Are you sure you want to delete the alert for {symbol}? This action cannot be undone.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel disabled={deleting} onClick={() => setDeleting(false)}>Cancel</AlertDialogCancel>
        <AlertDialogAction onClick={handleDelete} disabled={deleting}>
          {deleting ? <Loader2 className='size-3.5 animate-spin' /> : 'Delete'}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
};

const AlertsTable = forwardRef<AlertsTableHandle, AlertsTableProps>(({ data }, ref) => {
  const [editingAlert, setEditingAlert] = useState<AlertDTO | null>(null);
  const [deletingAlert, setDeletingAlert] = useState<{ id: string; symbol: string } | null>(null);
  const [tableData, setTableData] = useState<AlertDTO[]>([]);
  const [pagination, setPagination] = useState(data.pagination);

  const handleRefresh = useCallback(async (): Promise<void> => {
    try {
      const response = await fetch('/api/v1/alerts', { credentials: 'include' });
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        console.error('[AlertsTable] Failed to refresh alerts:', response.status, response.statusText, errorData);
        return;
      }
      const result = await response.json();
      if (result?.data) {
        setTableData(result.data);
        setPagination(result.pagination);
      }
    } catch (err) {
      console.error('[AlertsTable] Error refreshing alerts:', err);
    }
  }, []);

  // Expose refresh as imperative handle
  useImperativeHandle(ref, () => ({ refresh: handleRefresh }));

  // Load data from API on mount
  useEffect(() => {
    handleRefresh();
  }, [handleRefresh]);

  const columns: ColumnDef<AlertDTO, any>[] = [
    {
      accessorKey: 'symbol',
      header: 'Symbol',
      cell: ({ row }) => (
        <span className='font-medium'>{row.original.symbol}</span>
      ),
    },
    {
      accessorKey: 'instrumentToken',
      header: 'Instrument Token',
      cell: ({ row }) =>
        row.original.instrumentToken ? (
          <code className='text-xs bg-muted px-1.5 py-0.5 rounded'>
            {row.original.instrumentToken}
          </code>
        ) : (
          <span className='text-xs text-muted-foreground'>—</span>
        ),
    },
    {
      accessorKey: 'triggerPrice',
      header: 'Trigger',
      cell: ({ row }) => (
        <span className='text-[var(--primary)]'>₹{Number(row.original.triggerPrice).toFixed(2)}</span>
      ),
    },
    {
      accessorKey: 'buyPrice',
      header: 'Buy',
      cell: ({ row }) => (
        <span className='text-[var(--green)]'>₹{Number(row.original.buyPrice).toFixed(2)}</span>
      ),
    },
    {
      accessorKey: 'stopLoss',
      header: 'Stop Loss',
      cell: ({ row }) => (
        <span className='text-[var(--red)]'>₹{Number(row.original.stopLoss).toFixed(2)}</span>
      ),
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
      <Dialog open={editingAlert !== null} onOpenChange={(open) => {
        if (!open) setEditingAlert(null);
      }}>
        {editingAlert && (
          <AlertEditDialog
            alert={editingAlert}
            onCloseAfterRefresh={() => setEditingAlert(null)}
            onRefresh={handleRefresh}
            setTableData={setTableData}
          />
        )}
      </Dialog>

      {/* Delete Dialog */}
      <AlertDialog open={deletingAlert !== null} onOpenChange={(open) => {
        if (!open) setDeletingAlert(null);
      }}>
        {deletingAlert && (
          <AlertDeleteDialog
            alertId={deletingAlert.id}
            symbol={deletingAlert.symbol}
            onCloseAfterRefresh={() => setDeletingAlert(null)}
            onRefresh={handleRefresh}
            setTableData={setTableData}
          />
        )}
      </AlertDialog>
    </div>
  );
});

AlertsTable.displayName = 'AlertsTable';

export default AlertsTable;
export type { AlertsTableHandle, AlertsTableHandle as AlertsTableHandleType };
