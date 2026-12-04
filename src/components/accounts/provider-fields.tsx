'use client';
import { useRef } from 'react';
import { Upload, Trash2 } from 'lucide-react';
import {
  emptyProvider,
  prepareLogo,
  providerOptions,
  type ProviderData,
  type ProviderType,
} from '@/lib/ledger/providers';
import { ProviderMark } from './provider-mark';
import { Button } from '../ui/button';
import { Field, Input, Textarea, Select, Confirm } from '../ui/controls';
import { toast } from 'sonner';
export function ProviderControls({
  value,
  onChange,
}: {
  value: ProviderData;
  onChange: (value: ProviderData) => void;
}) {
  const file = useRef<HTMLInputElement>(null);
  return (
    <>
      <Field label="Account type">
        <Select
          value={value.type}
          onChange={(e) => onChange({ ...value, type: e.target.value as ProviderType })}
        >
          {providerOptions.map(([type, label]) => (
            <option key={type} value={type}>
              {label}
            </option>
          ))}
        </Select>
      </Field>
      {value.type === 'other' && (
        <Field label="Type name">
          <Input
            value={value.name}
            onChange={(e) => onChange({ ...value, name: e.target.value })}
            maxLength={60}
            placeholder="e.g. Investment account"
            required
          />
        </Field>
      )}
      <div className="provider-logo-editor span-2">
        <span className="provider-logo-preview">
          <ProviderMark provider={value} size={36} />
        </span>
        <div>
          <strong>Account logo</strong>
          <p className="hint">PNG, JPEG or WebP</p>
        </div>
        <input
          ref={file}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          hidden
          onChange={async (e) => {
            const selected = e.target.files?.[0];
            e.target.value = '';
            if (!selected) return;
            try {
              onChange({ ...value, logo: await prepareLogo(selected) });
            } catch (error) {
              toast.error(error instanceof Error ? error.message : 'Unable to read image.');
            }
          }}
        />
        <Button
          type="button"
          variant="secondary"
          size="small"
          onClick={() => file.current?.click()}
        >
          <Upload size={15} />
          Upload logo
        </Button>
        {value.logo && (
          <Confirm
            title="Remove this logo?"
            description="The default icon will be used."
            actionLabel="Remove logo"
            onConfirm={async () => onChange({ ...value, logo: null })}
          >
            <Button type="button" variant="destructive" size="icon" aria-label="Remove logo">
              <Trash2 size={15} />
            </Button>
          </Confirm>
        )}
      </div>
    </>
  );
}
export function WalletDetails({
  value,
  onChange,
}: {
  value: ProviderData;
  onChange: (value: ProviderData) => void;
}) {
  if (value.type === 'cash') return <p className="muted">No extra details needed.</p>;
  const handle =
    value.type === 'cashapp'
      ? 'Cashtag'
      : value.type === 'crypto'
        ? 'Wallet address'
        : 'Username or account ID';
  return (
    <div className="form-grid">
      <Field label={handle}>
        <Input
          value={value.handle}
          onChange={(e) => onChange({ ...value, handle: e.target.value })}
          maxLength={160}
        />
      </Field>
      <Field label="Email">
        <Input
          type="email"
          value={value.email}
          onChange={(e) => onChange({ ...value, email: e.target.value })}
          maxLength={160}
        />
      </Field>
      <Field label="Phone">
        <Input
          value={value.phone}
          onChange={(e) => onChange({ ...value, phone: e.target.value })}
          maxLength={80}
        />
      </Field>
      <Field label="Reference">
        <Input
          value={value.reference}
          onChange={(e) => onChange({ ...value, reference: e.target.value })}
          maxLength={160}
        />
      </Field>
      <div className="span-2">
        <Field label="Notes">
          <Textarea
            value={value.notes}
            onChange={(e) => onChange({ ...value, notes: e.target.value })}
            maxLength={3000}
          />
        </Field>
      </div>
    </div>
  );
}
export { emptyProvider };
