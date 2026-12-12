'use client';
import { Copy } from 'lucide-react';
import { toast } from 'sonner';
/** A quiet copy button for a big number; it shows when the number is hovered. */
export function CopyNumber({ value, label }: { value: string; label: string }) {
  const plain = value.replace(/[^\d.,\-−]/g, '').replace('−', '-');
  return (
    <button
      type="button"
      className="copy-number"
      aria-label={`Copy ${label}`}
      title="Copy"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(plain);
          toast.success('Copied');
        } catch {
          toast.error('Copy is not available here. Select the number instead.');
        }
      }}
    >
      <Copy size={13} />
    </button>
  );
}
