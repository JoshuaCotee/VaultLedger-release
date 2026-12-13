'use client';
import { useState } from 'react';
import { Check, Code2, Coffee, Copy, ExternalLink } from 'lucide-react';
import { support } from '@/lib/support';
import { isMacOS } from '@/lib/desktop/native';
import { Button } from '../ui/button';
import { Modal } from '../ui/controls';
export function SupportModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [copied, setCopied] = useState(''),
    [error, setError] = useState('');
  async function copy(code: string, address: string) {
    setError('');
    try {
      await navigator.clipboard.writeText(address);
      setCopied(code);
    } catch {
      setCopied('');
      setError(`Select the address and press ${isMacOS ? '⌘+C' : 'Ctrl+C'} to copy.`);
    }
  }
  return (
    <Modal
      open={open}
      onOpenChange={(value) => {
        onOpenChange(value);
        setCopied('');
        setError('');
      }}
      title="Buy me a coffee"
      description="Thanks for supporting VaultLedger."
    >
      <div className="donation-method">
        <div className="donation-method-heading">
          <div>
            <h3>Cash App</h3>
            <span className="muted">${support.cashAppTag}</span>
          </div>
          <Button asChild variant="donate" size="small">
            <a href={support.cashAppUrl} target="_blank" rel="noreferrer">
              Open Cash App
              <ExternalLink size={15} />
            </a>
          </Button>
        </div>
      </div>
      {support.wallets.map((wallet) => (
        <section className="donation-method" key={wallet.code}>
          <div className="donation-method-heading">
            <div>
              <h3>{wallet.name}</h3>
              <span className="muted">{wallet.code}</span>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="small"
              aria-label={`Copy ${wallet.code} address`}
              onClick={() => void copy(wallet.code, wallet.address)}
            >
              {copied === wallet.code ? <Check size={15} /> : <Copy size={15} />}
              {copied === wallet.code ? 'Copied' : 'Copy address'}
            </Button>
          </div>
          <code className="donation-address" aria-label={`${wallet.name} address`}>
            {wallet.address}
          </code>
        </section>
      ))}
      <footer className="donation-footer">
        <span className="hint">Use the matching BTC or LTC network.</span>
        <span className="sr-only" role="status">
          {copied ? `${copied} address copied` : ''}
        </span>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </footer>
    </Modal>
  );
}
export function SupportButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="donate" type="button" onClick={() => setOpen(true)}>
        <Coffee size={18} />
        Buy me a coffee
      </Button>
      <SupportModal open={open} onOpenChange={setOpen} />
    </>
  );
}
export function DeveloperButton({ className }: { className?: string }) {
  return (
    <Button asChild variant="secondary" className={className}>
      <a href={support.developerUrl} target="_blank" rel="noreferrer">
        <Code2 size={17} />
        Developer
        <ExternalLink size={14} />
      </a>
    </Button>
  );
}
