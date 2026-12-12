/** The VaultLedger mark: a V-shaped padlock on a lime tile. */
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
      <path
        d="M364 470V390a148 148 0 0 1 296 0V470"
        fill="none"
        stroke="#0B0B0C"
        strokeWidth={size <= 32 ? 50 : 60}
        strokeLinecap="round"
      />
      <path
        d="M262 456Q256 436 276 436H450L512 596L574 436H748Q768 436 762 456L572 820Q562 840 540 840H484Q462 840 452 820Z"
        fill="#0B0B0C"
      />
    </svg>
  );
}
