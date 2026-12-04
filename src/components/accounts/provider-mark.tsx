/* eslint-disable @next/next/no-img-element -- Vault logos are local, bounded raster data URLs. */
import { siCashapp, siPaypal, siStripe, siVenmo, siWise } from 'simple-icons';
import { Banknote, Landmark, Wallet, Coins, Shapes } from 'lucide-react';
import { providerName, type ProviderData, type ProviderType } from '@/lib/ledger/providers';
const brands = {
  cashapp: siCashapp,
  paypal: siPaypal,
  stripe: siStripe,
  venmo: siVenmo,
  wise: siWise,
};
export function ProviderMark({
  provider,
  size = 24,
}: {
  provider?: Partial<ProviderData>;
  size?: number;
}) {
  if (provider?.logo)
    return (
      <img
        className="provider-custom-logo"
        src={provider.logo}
        width={size}
        height={size}
        alt="Account logo"
      />
    );
  const type = provider?.type || 'bank';
  const brand = brands[type as keyof typeof brands];
  if (brand)
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        role="img"
        aria-label={providerName(provider as ProviderData)}
        style={{ color: `#${brand.hex}` }}
      >
        <path fill="currentColor" d={brand.path} />
      </svg>
    );
  const Icon =
    type === 'bank'
      ? Landmark
      : type === 'cash'
        ? Banknote
        : type === 'crypto'
          ? Coins
          : type === 'other'
            ? Shapes
            : Wallet;
  return <Icon size={size} />;
}
export function ProviderPicker({ onSelect }: { onSelect: (type: ProviderType) => void }) {
  return (
    <div className="provider-picker">
      {(
        [
          'bank',
          'cash',
          'cashapp',
          'paypal',
          'stripe',
          'venmo',
          'wise',
          'mobile',
          'crypto',
          'other',
        ] as ProviderType[]
      ).map((type) => (
        <button
          type="button"
          key={type}
          aria-label={providerName({ type } as ProviderData)}
          className="provider-choice"
          onClick={() => onSelect(type)}
        >
          <ProviderMark provider={{ type }} size={26} />
          <span>{providerName({ type } as ProviderData)}</span>
        </button>
      ))}
    </div>
  );
}
