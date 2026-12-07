'use client';

import { useState, useEffect, useCallback } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  CONFIG_KEY_ACCESS_TOKEN,
  CONFIG_KEY_API_KEY,
  CONFIG_KEY_API_SECRET,
  CONFIG_KEY_WEBHOOK_URL,
  type ConfigKey,
  CONFIG_KEYS,
} from '@/constants/config-keys';

// ==================== Metadata ====================

const configMeta: Record<ConfigKey, { label: string; category: string; description: string; isSecret: boolean }> = {
  [CONFIG_KEY_API_KEY]: {
    label: 'API Key',
    category: 'Kite',
    description: 'Your Zerodha Kite API key. Found in the Kite dashboard.',
    isSecret: false,
  },
  [CONFIG_KEY_API_SECRET]: {
    label: 'API Secret',
    category: 'Kite',
    description: 'Your Zerodha Kite API secret. Keep this confidential.',
    isSecret: true,
  },
  [CONFIG_KEY_ACCESS_TOKEN]: {
    label: 'Access Token',
    category: 'Kite',
    description: 'OAuth access token for authenticated API requests.',
    isSecret: true,
  },
  [CONFIG_KEY_WEBHOOK_URL]: {
    label: 'Webhook URL',
    category: 'Alerts',
    description: 'URL where alert notifications are sent as POST requests.',
    isSecret: false,
  },
};

// ==================== Config Item ====================

function ConfigItem({ configKey }: { configKey: ConfigKey }) {
  const meta = configMeta[configKey];
  const [savedValue, setSavedValue] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/v1/config?key=${encodeURIComponent(configKey)}`);
      if (res.ok) {
        const data = await res.json();
        setSavedValue(data.value ?? null);
      }
    } catch {
      // ignore
    } finally {
      setLoaded(true);
    }
  }, [configKey]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async () => {
    if (!editValue.trim()) return;
    setIsSaving(true);
    try {
      const res = await fetch('/api/v1/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: configKey, value: editValue.trim() }),
      });
      if (res.ok) {
        setSavedValue(editValue.trim());
        setIsEditing(false);
        setEditValue('');
        toast.success(`${meta.label} saved`);
      } else {
        const data = await res.json().catch(() => ({}));
        console.error('[Config] Save failed:', data);
        toast.error(data.error || 'Failed to save');
      }
    } catch (err) {
      console.error('[Config] Save threw:', err);
      toast.error('Failed to save configuration');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const res = await fetch('/api/v1/config', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: configKey, value: '' }),
      });
      if (res.ok) {
        setSavedValue(null);
        toast.success(`${meta.label} removed`);
      } else {
        const data = await res.json().catch(() => ({}));
        console.error('[Config] Delete failed:', data);
        toast.error(data.error || 'Failed to delete');
      }
    } catch (err) {
      console.error('[Config] Delete threw:', err);
      toast.error('Failed to delete configuration');
    } finally {
      setIsDeleting(false);
    }
  };

  const startEdit = () => {
    setEditValue(savedValue ?? '');
    setIsEditing(true);
  };

  const cancelEdit = () => {
    setIsEditing(false);
    setEditValue('');
  };

  const hasValue = !!savedValue;

  // Loading state
  if (!loaded) {
    return (
      <Card>
        <CardHeader>
          <div className='flex items-start justify-between gap-3'>
            <div className='flex flex-col gap-2'>
              <Skeleton className='h-5 w-32' />
              <Skeleton className='h-4 w-64' />
            </div>
            <Skeleton className='h-7 w-20' />
          </div>
        </CardHeader>
        <CardContent>
          <Skeleton className='h-8 w-full' />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className='group/card'>
      <CardHeader>
        <div className='flex flex-col gap-1'>
          <div className='flex items-start justify-between gap-3'>
            <div className='flex flex-col gap-1.5'>
              <div className='flex flex-wrap items-center gap-2'>
                <CardTitle className='text-base'>{meta.label}</CardTitle>
                <Badge variant='outline'>{meta.category}</Badge>
                {meta.isSecret && <Badge variant='secondary'>Secret</Badge>}
              </div>
              <CardDescription>{meta.description}</CardDescription>
            </div>
            <div className='flex items-center gap-2 shrink-0'>
              {isEditing ? (
                <>
                  <Button
                    size='sm'
                    variant='outline'
                    onClick={cancelEdit}
                    disabled={isSaving}
                  >
                    Cancel
                  </Button>
                  <Button size='sm' onClick={handleSave} disabled={isSaving || !editValue.trim()}>
                    {isSaving ? 'Saving…' : 'Save'}
                  </Button>
                </>
              ) : (
                <>
                  <Button size='sm' variant='outline' onClick={startEdit}>
                    Edit
                  </Button>
                  {hasValue && (
                    <Button size='sm' variant='destructive' onClick={handleDelete} disabled={isDeleting}>
                      {isDeleting ? 'Deleting…' : 'Delete'}
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {isEditing ? (
          <Input
            type={meta.isSecret ? 'password' : 'text'}
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            placeholder={`Enter ${meta.label.toLowerCase()}`}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter' && editValue.trim()) handleSave();
              if (e.key === 'Escape') cancelEdit();
            }}
          />
        ) : (
          <div className='text-sm font-mono'>
            {hasValue ? (
              <span className='text-muted-foreground break-all'>
                {meta.isSecret ? maskValue(savedValue!) : savedValue}
              </span>
            ) : (
              <span className='text-muted-foreground/60 italic'>Not configured</span>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function maskValue(value: string): string {
  if (value.length <= 6) return '••••••';
  return `${value.slice(0, 4)}••••${value.slice(-2)}`;
}

// ==================== Main ====================

const ConfigSettings = () => {
  return (
    <div className='flex flex-col gap-4'>
      {CONFIG_KEYS.map((configKey) => (
        <ConfigItem key={configKey} configKey={configKey} />
      ))}
    </div>
  );
};

export default ConfigSettings;
