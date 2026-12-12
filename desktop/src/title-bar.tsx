import { useEffect, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { Copy, Minus, Square, X } from 'lucide-react';
import { VaultMark } from '../../src/components/brand/vault-mark';

export function TitleBar() {
  const [maximized, setMaximized] = useState(false);
  async function toggleMaximize() {
    const current = getCurrentWindow();
    await current.toggleMaximize();
    setMaximized(await current.isMaximized());
  }
  useEffect(() => {
    let active = true;
    let unlisten: (() => void) | undefined;
    const current = getCurrentWindow();
    const update = () =>
      void current.isMaximized().then((value) => {
        if (active) setMaximized(value);
      });
    update();
    void current.onResized(update).then((stop) => {
      if (active) unlisten = stop;
      else stop();
    });
    return () => {
      active = false;
      unlisten?.();
    };
  }, []);
  return (
    <header className="desktop-titlebar">
      <div className="desktop-drag-area" data-tauri-drag-region>
        <VaultMark size={18} />
        <span data-tauri-drag-region>VaultLedger</span>
      </div>
      <div className="desktop-window-controls">
        <button
          type="button"
          aria-label="Minimize window"
          title="Minimize"
          onClick={() => void getCurrentWindow().minimize()}
        >
          <Minus />
        </button>
        <button
          type="button"
          aria-label={maximized ? 'Restore window' : 'Maximize window'}
          title={maximized ? 'Restore' : 'Maximize'}
          onClick={() => void toggleMaximize()}
        >
          {maximized ? <Copy /> : <Square />}
        </button>
        <button
          type="button"
          className="desktop-window-close"
          aria-label="Close window"
          title="Close"
          onClick={() => void getCurrentWindow().close()}
        >
          <X />
        </button>
      </div>
    </header>
  );
}
