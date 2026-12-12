/** The VaultLedger coin with a V-shaped lock, on its lime tile. */
export function VaultMark({ size = 28 }: { size?: number }) {
  return (
    <svg
      className="vault-mark"
      width={size}
      height={size}
      viewBox="32 32 960 960"
      aria-hidden="true"
      focusable="false"
    >
      <rect x="32" y="32" width="960" height="960" rx="224" fill="#D4F75C" />
      <circle cx="512" cy="512" r="300" fill="#0B0B0C" />
      <circle cx="512" cy="512" r="236" fill="none" stroke="#D4F75C" strokeWidth="20" />
      <path d="M372 392H472A40 40 0 0 0 552 392H652L540 652H484Z" fill="#D4F75C" />
    </svg>
  );
}
