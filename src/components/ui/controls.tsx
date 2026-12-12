'use client';
import { useId, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import * as Alert from '@radix-ui/react-alert-dialog';
import { X, LoaderCircle } from 'lucide-react';
import { Button } from './button';
import { cn } from '@/lib/utils';
export function Input(props: React.ComponentPropsWithRef<'input'>) {
  if (props.type === 'date') {
    // An empty date shows a plain placeholder instead of the browser's dd-mm-yyyy mask.
    const { placeholder = 'Any date', ...rest } = props;
    const empty = !props.value && !props.defaultValue;
    return (
      <span className={cn('date-input', empty && 'is-empty')} data-placeholder={placeholder}>
        <input {...rest} className={cn('input', props.className)} />
      </span>
    );
  }
  return <input {...props} className={cn('input', props.className)} />;
}
export function Textarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={cn('input textarea', props.className)} />;
}
export { Select } from './select';
export { Checkbox } from './checkbox';
/**
 * Focus handling for dialogs that never scrolls the page: the first field
 * inside the dialog (or the dialog itself) gets focus on open, and whatever
 * had focus before gets it back on close, both with preventScroll.
 */
const returnFocus: (HTMLElement | null)[] = [];
export const steadyFocus = {
  onOpenAutoFocus(event: Event) {
    event.preventDefault();
    returnFocus.push(document.activeElement instanceof HTMLElement ? document.activeElement : null);
    const content = event.currentTarget as HTMLElement | null;
    const target =
      content?.querySelector<HTMLElement>(
        '[autofocus], .modal-body input:not([disabled]):not([type=hidden]), .entries-sheet input:not([disabled]), .modal-body textarea, .modal-body select',
      ) ||
      content?.querySelector<HTMLElement>('button:not([disabled]), [href], input, [tabindex]') ||
      content;
    target?.focus({ preventScroll: true });
  },
  onCloseAutoFocus(event: Event) {
    event.preventDefault();
    const target = returnFocus.pop(),
      content = event.currentTarget as HTMLElement | null,
      active = document.activeElement;
    // Leave focus alone if the person has already moved it somewhere else.
    const free = !active || active === document.body || !!content?.contains(active);
    if (free && target?.isConnected) target.focus({ preventScroll: true });
  },
};
export function Drawer({
  open,
  onOpenChange,
  children,
  title,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
  title: string;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="drawer-overlay" />
        <DialogPrimitive.Content className="navigation-drawer" {...steadyFocus}>
          <header className="drawer-header">
            <DialogPrimitive.Title>{title}</DialogPrimitive.Title>
            <DialogPrimitive.Description className="sr-only">
              Workspace navigation
            </DialogPrimitive.Description>
            <DialogPrimitive.Close asChild>
              <Button variant="ghost" size="icon" aria-label="Close navigation">
                <X size={20} />
              </Button>
            </DialogPrimitive.Close>
          </header>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
export function Field({
  label,
  error,
  children,
  hint,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
  hint?: string;
}) {
  return (
    <div className="field">
      <label className="field-control">
        <span className="field-label">{label}</span>
        {children}
      </label>
      {hint && <span className="hint">{hint}</span>}
      {error && (
        <span className="error" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
export function Spinner() {
  return <LoaderCircle size={18} className="spin" aria-label="Loading" />;
}
export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  wide = false,
  confirmDiscard = false,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  wide?: boolean;
  confirmDiscard?: boolean;
}) {
  const [discard, setDiscard] = useState(false);
  return (
    <>
      <DialogPrimitive.Root
        open={open}
        onOpenChange={(next) => {
          if (!next && confirmDiscard) setDiscard(true);
          else onOpenChange(next);
        }}
      >
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="modal-overlay" />
          <DialogPrimitive.Content className={cn('modal', wide && 'modal-wide')} {...steadyFocus}>
            <header className="modal-header">
              <div>
                <DialogPrimitive.Title>{title}</DialogPrimitive.Title>
                <DialogPrimitive.Description className={description ? 'muted' : 'sr-only'}>
                  {description || title}
                </DialogPrimitive.Description>
              </div>
              <DialogPrimitive.Close asChild>
                <Button variant="ghost" size="icon" aria-label="Close dialog">
                  <X size={18} />
                </Button>
              </DialogPrimitive.Close>
            </header>
            {children}
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
      <Alert.Root open={discard} onOpenChange={setDiscard}>
        <Alert.Portal>
          <Alert.Overlay className="modal-overlay discard-overlay" />
          <Alert.Content className="modal discard-modal" {...steadyFocus}>
            <header className="modal-header">
              <Alert.Title>Discard unsaved changes?</Alert.Title>
            </header>
            <div className="modal-body">
              <Alert.Description>Your changes have not been saved.</Alert.Description>
            </div>
            <footer className="modal-footer">
              <Alert.Cancel asChild>
                <Button variant="secondary">Keep editing</Button>
              </Alert.Cancel>
              <Alert.Action asChild>
                <Button
                  variant="destructive"
                  onClick={() => {
                    setDiscard(false);
                    onOpenChange(false);
                  }}
                >
                  Discard changes
                </Button>
              </Alert.Action>
            </footer>
          </Alert.Content>
        </Alert.Portal>
      </Alert.Root>
    </>
  );
}
export function Confirm({
  title,
  description,
  onConfirm,
  children,
  disabled = false,
  actionLabel = 'Confirm',
  tone = 'destructive',
}: {
  title: string;
  description: string;
  onConfirm: () => Promise<void>;
  children: React.ReactNode;
  disabled?: boolean;
  actionLabel?: string;
  tone?: 'destructive' | 'warning' | 'default';
}) {
  const id = useId();
  const [open, setOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <Alert.Root
      open={open}
      onOpenChange={(next) => {
        if (!busy) {
          setOpen(next);
          setError('');
        }
      }}
    >
      <Alert.Trigger asChild>{children}</Alert.Trigger>
      <Alert.Portal>
        <Alert.Overlay className="modal-overlay" />
        <Alert.Content className="modal" aria-describedby={id} {...steadyFocus}>
          <header className="modal-header">
            <Alert.Title>{title}</Alert.Title>
          </header>
          <div className="modal-body">
            <Alert.Description id={id}>{description}</Alert.Description>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </div>
          <footer className="modal-footer">
            <Alert.Cancel asChild>
              <Button variant="secondary">Cancel</Button>
            </Alert.Cancel>
            <Button
              variant={tone}
              disabled={disabled || busy}
              onClick={async () => {
                setBusy(true);
                setError('');
                try {
                  await onConfirm();
                  setOpen(false);
                } catch (e) {
                  setError(
                    typeof e === 'string'
                      ? e
                      : e instanceof Error
                        ? e.message
                        : 'Unable to complete this action.',
                  );
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy && <Spinner />}
              {actionLabel}
            </Button>
          </footer>
        </Alert.Content>
      </Alert.Portal>
    </Alert.Root>
  );
}
export function Empty({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: React.ComponentType<{ size?: number }>;
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon size={24} />
      </span>
      <h3>{title}</h3>
      <p>{description}</p>
      {children}
    </div>
  );
}
export function DiscardButton({
  onDiscard,
  disabled = false,
}: {
  onDiscard: () => void;
  disabled?: boolean;
}) {
  return (
    <Confirm
      title="Discard unsaved changes?"
      description="Your changes have not been saved."
      actionLabel="Discard changes"
      onConfirm={async () => onDiscard()}
    >
      <Button type="button" variant="secondary" disabled={disabled}>
        Cancel
      </Button>
    </Confirm>
  );
}
export function Badge({
  children,
  tone = 'neutral',
}: {
  children: React.ReactNode;
  tone?: string;
}) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}
