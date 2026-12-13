import { emptyDocument, type LocalDocument } from '../../src/lib/local/document';
import { base64 } from '../../src/lib/encryption/crypto';
const owner = '71be43cb-3bd0-40c9-9524-366cd12fb743',
  storageKey = 'vaultledger.disposable-fixture';
type Fixture = {
  master: string;
  revision: number;
  payload: LocalDocument;
  biometric: boolean;
  pin: string | null;
};
let state: Fixture | undefined =
  JSON.parse(localStorage.getItem(storageKey) || 'null') || undefined;
const persist = () => localStorage.setItem(storageKey, JSON.stringify(state));
let unlocked = false;
function storageInfo() {
  const chosen = localStorage.getItem('vaultledger.fixture-folder');
  return {
    ready: !!chosen,
    configured: !!chosen,
    directory: chosen || 'C:\\Users\\QA\\VaultLedger',
    defaultDirectory: 'C:\\Users\\QA\\VaultLedger',
    error: null,
  };
}
Object.defineProperty(navigator, 'onLine', { get: () => false });
Object.defineProperty(window, '__TAURI_INTERNALS__', {
  value: {
    invoke: async (command: string, args: Record<string, unknown> = {}) => {
      if (command === 'plugin:window|is_maximized')
        return localStorage.getItem('fixture.maximized') === '1';
      if (command.startsWith('plugin:window|')) {
        localStorage.setItem('fixture.window-action', command);
        if (command === 'plugin:window|toggle_maximize')
          localStorage.setItem(
            'fixture.maximized',
            localStorage.getItem('fixture.maximized') === '1' ? '0' : '1',
          );
        return;
      }
      if (command === 'plugin:opener|open_url') {
        localStorage.setItem('fixture.external-url', String(args.url));
        return;
      }
      if (command === 'storage_location_info') return storageInfo();
      if (command === 'storage_choose_folder' || command === 'storage_initialize_default') {
        localStorage.setItem('vaultledger.fixture-folder', 'E:\\VaultLedger Data');
        return storageInfo();
      }
      if (command === 'hello_available') return localStorage.getItem('fixture.hello') === '1';
      if (command === 'local_status')
        return {
          owner: state ? owner : null,
          biometry: localStorage.getItem('fixture.biometry'),
          method: state
            ? localStorage.getItem('fixture.hello') === '1'
              ? 'hello'
              : state.biometric
                ? 'biometric'
                : 'pin'
            : null,
          exists: !!state,
          fallbackPin: !!state?.biometric && !!state.pin,
        };
      if (args.method === 'biometric') {
        if (command === 'local_unlock') {
          if (args.pin !== null) throw 'Unexpected PIN with biometric unlock.';
          const count = Number(localStorage.getItem('fixture.prompts') || '0');
          localStorage.setItem('fixture.prompts', String(count + 1));
        }
        if (!localStorage.getItem('fixture.biometry') || localStorage.getItem('fixture.cancel'))
          throw 'Biometric verification cancelled.';
      }
      if (command === 'local_create' || command === 'local_restore_backup') {
        if (
          command === 'local_restore_backup' &&
          args.backupPin !== (localStorage.getItem('fixture.legacy') ? null : '0042')
        )
          throw 'Incorrect backup PIN.';
        const bytes = crypto.getRandomValues(new Uint8Array(32));
        state = {
          master: base64(bytes),
          revision: 1,
          payload: emptyDocument(owner),
          biometric: args.method === 'biometric',
          pin: args.pin as string | null,
        };
        bytes.fill(0);
        persist();
        unlocked = true;
        return { owner, master: state.master };
      }
      if (command === 'local_unlock') {
        if (!state) throw 'No vault.';
        if (args.method === 'pin' && (!state.pin || args.pin !== state.pin)) throw 'Incorrect PIN.';
        if (args.method === 'biometric' && !state.biometric) throw 'Use your PIN.';
        if (args.method === 'pin_to_biometric') {
          if (state.biometric || !state.pin || args.pin !== state.pin) throw 'Incorrect PIN.';
          if (!localStorage.getItem('fixture.biometry') || localStorage.getItem('fixture.cancel'))
            throw 'Biometric verification cancelled.';
          state.biometric = true;
          persist();
        }
        unlocked = true;
        return state.master;
      }
      if (command === 'local_recovery_unlock') {
        if (!state || !localStorage.getItem('fixture.recovery')) throw 'No recovery key selected.';
        unlocked = true;
        return state.master;
      }
      if (command === 'local_lock') {
        unlocked = false;
        return;
      }
      if (command === 'csv_export') {
        if (!unlocked) throw 'Locked';
        localStorage.setItem('fixture.csv', String(args.csv));
        return true;
      }
      if (command === 'local_read') {
        if (!unlocked || !state) throw 'Locked';
        return { revision: state.revision, payload: structuredClone(state.payload) };
      }
      if (command === 'local_write') {
        if (!unlocked || !state) throw 'Locked';
        if (args.revision !== state.revision) throw 'Revision conflict';
        if (localStorage.getItem('fixture.failWrite')) throw 'Simulated disk failure';
        state = {
          ...state,
          revision: state.revision + 1,
          payload: structuredClone(args.payload) as LocalDocument,
        };
        persist();
        return state.revision;
      }
      if (command === 'local_change_device') {
        if (!state || !unlocked) throw 'Locked';
        if ((!state.biometric || args.oldPin) && args.oldPin !== state.pin) throw 'Incorrect PIN.';
        state.biometric = args.method === 'biometric';
        state.pin = args.pin as string | null;
        persist();
        return;
      }
      if (command === 'share_export') {
        localStorage.setItem('fixture.statement', JSON.stringify(args.snapshot));
        return true;
      }
      if (command === 'share_import')
        return JSON.parse(localStorage.getItem('fixture.statement') || 'null');
      if (command === 'local_export_backup') {
        if (!unlocked || args.backupPin !== '0042') throw 'Invalid backup PIN.';
        localStorage.setItem('fixture.exported', '1');
        return true;
      }
      return 1;
    },
    transformCallback: () => 1,
    unregisterCallback: () => {},
    metadata: { currentWindow: { label: 'main' } },
  },
});
Object.defineProperty(window, '__TAURI_EVENT_PLUGIN_INTERNALS__', {
  value: { unregisterListener: () => {} },
});
await import('../../desktop/src/main');
