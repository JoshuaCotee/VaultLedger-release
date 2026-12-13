// Vite sets this for desktop builds. The Next.js site shares a few components.
declare const __VAULTLEDGER_MACOS__: boolean;
export const isMacOS = typeof __VAULTLEDGER_MACOS__ !== 'undefined' && __VAULTLEDGER_MACOS__;

export function isDesktop(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}
export async function native<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  if (!isDesktop()) throw new Error('This feature requires the desktop application.');
  const { invoke } = await import('@tauri-apps/api/core');
  try {
    return await invoke<T>(command, args);
  } catch (error) {
    throw error instanceof Error
      ? error
      : new Error(typeof error === 'string' ? error : 'Unable to complete this action.');
  }
}
export type StorageLocationInfo = {
  ready: boolean;
  configured: boolean;
  directory: string;
  defaultDirectory: string;
  error: string | null;
};
export function savedMessage(message: string) {
  return message;
}
