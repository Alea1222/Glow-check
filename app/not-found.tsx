import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-16 text-center">
      <h1 className="text-xl font-extrabold">We couldn’t find that product</h1>
      <p className="text-sm text-muted">It may have been removed, or the link is wrong.</p>
      <Link href="/home" className="btn-primary mt-2">
        Back to Explore
      </Link>
    </div>
  );
}
