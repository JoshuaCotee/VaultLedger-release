import Link from 'next/link';
export default function NotFound() {
  return (
    <main className="standalone">
      <h1>Page not found</h1>
      <p className="muted">This page does not exist or is unavailable.</p>
      <Link href="/">Return to your vault</Link>
    </main>
  );
}
