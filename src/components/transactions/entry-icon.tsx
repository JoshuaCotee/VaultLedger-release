import { createElement } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Banknote,
  BriefcaseBusiness,
  Car,
  Coffee,
  Droplets,
  Dumbbell,
  Flame,
  Fuel,
  Gift,
  GraduationCap,
  HandCoins,
  HeartPulse,
  House,
  Landmark,
  Plane,
  Popcorn,
  Receipt,
  RotateCcw,
  Scale,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Smartphone,
  TrainFront,
  Tv,
  Utensils,
  Wifi,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import {
  siAirbnb,
  siApple,
  siApplemusic,
  siAtandt,
  siAudible,
  siBinance,
  siBookingdotcom,
  siBurgerking,
  siCashapp,
  siCoinbase,
  siDiscord,
  siDoordash,
  siDropbox,
  siDuolingo,
  siEbay,
  siEmirates,
  siEtsy,
  siExpedia,
  siFigma,
  siGithub,
  siGoogle,
  siHbo,
  siIcloud,
  siIkea,
  siKfc,
  siLyft,
  siMcdonalds,
  siNetflix,
  siNotion,
  siPatreon,
  siPaypal,
  siPlaystation,
  siRevolut,
  siRyanair,
  siShopify,
  siSpotify,
  siStarbucks,
  siSteam,
  siStripe,
  siTarget,
  siTesla,
  siTwitch,
  siUber,
  siUbereats,
  siVenmo,
  siVerizon,
  siWise,
  siYoutube,
  siZoom,
  type SimpleIcon,
} from 'simple-icons';
import type { TransactionData } from '@/lib/ledger/model';
/** Keyword groups matched against an entry's description, first match wins. */
const topics: [RegExp, LucideIcon][] = [
  [/\b(refund|cashback|reversal|returned?)\b/, RotateCcw],
  [/\b(salary|payroll|wage|paycheck|bonus|invoice|client|freelance|studio)\b/, BriefcaseBusiness],
  [/\b(loan|lent|borrow|debt|owe[sd]?)\b/, HandCoins],
  [/\b(rent|mortgage|landlord|housing|hoa)\b/, House],
  [/\b(grocer(y|ies)|supermarket|walmart|costco|aldi|kroger|whole foods)\b/, ShoppingCart],
  [/\b(restaurant|dinner|lunch|breakfast|food|pizza|takeout|doordash|uber eats)\b/, Utensils],
  [/\b(coffee|cafe|starbucks)\b/, Coffee],
  [/\b(electric(ity)?|power|energy)\b/, Zap],
  [/\b(gas bill|heating)\b/, Flame],
  [/\b(water)\b/, Droplets],
  [/\b(internet|wi-?fi|broadband|fiber)\b/, Wifi],
  [/\b(phone|mobile|cell|verizon|t-mobile|at&t)\b/, Smartphone],
  [/\b(netflix|spotify|hulu|disney|youtube|subscription|streaming|tv)\b/, Tv],
  [/\b(insurance|premium|policy)\b/, ShieldCheck],
  [/\b(fuel|petrol|gasoline|gas station|shell|chevron)\b/, Fuel],
  [/\b(car|auto|parking|toll|uber|lyft|taxi)\b/, Car],
  [/\b(train|metro|bus|transit|subway)\b/, TrainFront],
  [/\b(flight|airline|airport|hotel|travel|trip|booking)\b/, Plane],
  [/\b(doctor|hospital|pharmacy|medic(al|ine)|dentist|clinic|health)\b/, HeartPulse],
  [/\b(gym|fitness)\b/, Dumbbell],
  [/\b(school|tuition|course|college|university|books?)\b/, GraduationCap],
  [/\b(gift|present|donation|charity)\b/, Gift],
  [/\b(amazon|shopping|store|clothes|shoes|mall)\b/, ShoppingBag],
  [/\b(movie|cinema|concert|tickets?)\b/, Popcorn],
  [/\b(tax|irs|fee|fine)\b/, Landmark],
  [/\b(bill|utility|utilities)\b/, Receipt],
  [/\b(cash|atm|withdrawal|deposit)\b/, Banknote],
];
/** Popular merchants and services, matched by name before the topic icons. */
const brands: [RegExp, SimpleIcon][] = [
  [/(netflix)/, siNetflix],
  [/(spotify)/, siSpotify],
  [/(uber eats|ubereats)/, siUbereats],
  [/(uber)/, siUber],
  [/(lyft)/, siLyft],
  [/(apple music)/, siApplemusic],
  [/(icloud)/, siIcloud],
  [/(apple)/, siApple],
  [/(youtube)/, siYoutube],
  [/(google)/, siGoogle],
  [/(airbnb)/, siAirbnb],
  [/(paypal)/, siPaypal],
  [/(wise)/, siWise],
  [/(venmo)/, siVenmo],
  [/(cash ?app)/, siCashapp],
  [/(stripe)/, siStripe],
  [/(steam)/, siSteam],
  [/(starbucks)/, siStarbucks],
  [/(mcdonald'?s)/, siMcdonalds],
  [/(kfc)/, siKfc],
  [/(burger king)/, siBurgerking],
  [/(doordash)/, siDoordash],
  [/(target)/, siTarget],
  [/(ikea)/, siIkea],
  [/(ebay)/, siEbay],
  [/(etsy)/, siEtsy],
  [/(shopify)/, siShopify],
  [/(playstation|psn)/, siPlaystation],
  [/(twitch)/, siTwitch],
  [/(patreon)/, siPatreon],
  [/(discord)/, siDiscord],
  [/(zoom)/, siZoom],
  [/(github)/, siGithub],
  [/(dropbox)/, siDropbox],
  [/(notion)/, siNotion],
  [/(figma)/, siFigma],
  [/(tesla)/, siTesla],
  [/(verizon)/, siVerizon],
  [/(at&t|att)/, siAtandt],
  [/(hbo)/, siHbo],
  [/(booking\.com)/, siBookingdotcom],
  [/(expedia)/, siExpedia],
  [/(ryanair)/, siRyanair],
  [/(emirates)/, siEmirates],
  [/(duolingo)/, siDuolingo],
  [/(audible)/, siAudible],
  [/(revolut)/, siRevolut],
  [/(coinbase)/, siCoinbase],
  [/(binance)/, siBinance],
];
export function entryBrand(description: string) {
  const text = description.toLowerCase();
  return brands.find(([pattern]) => pattern.test(text))?.[1];
}
/** Brand colors too close to the page (near black or white) use the text color. */
function brandColor(hex: string) {
  const n = parseInt(hex, 16),
    l = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return l < 0.18 || l > 0.9 ? 'currentColor' : `#${hex}`;
}
export function entryIcon(t: Pick<TransactionData, 'description' | 'type' | 'amount'>) {
  if (t.type === 'adjustment') return Scale;
  const text = t.description.toLowerCase();
  for (const [pattern, icon] of topics) if (pattern.test(text)) return icon;
  return t.type === 'credit' ? ArrowDown : ArrowUp;
}
/** A tinted tile with an icon that fits the entry: lime for received, coral for paid. */
export function EntryIcon({
  entry,
  size = 15,
}: {
  entry: Pick<TransactionData, 'description' | 'type' | 'amount'>;
  size?: number;
}) {
  const incoming =
    entry.type === 'credit' || (entry.type === 'adjustment' && BigInt(entry.amount) > 0n);
  const brand = entryBrand(entry.description);
  if (brand)
    return (
      <span className="ov-icon brand" aria-hidden="true">
        <svg viewBox="0 0 24 24" width={size} height={size} fill={brandColor(brand.hex)}>
          <path d={brand.path} />
        </svg>
      </span>
    );
  return (
    <span className={`ov-icon ${incoming ? 'in' : 'out'}`} aria-hidden="true">
      {createElement(entryIcon(entry), { size, strokeWidth: 2 })}
    </span>
  );
}
