import './globals.css';
import Link from 'next/link';

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es"><body>
      <nav className="p-4 bg-white border-b flex gap-4">
        <Link href="/catalog">Catálogo</Link>
        <Link href="/login">Login</Link>
        <Link href="/dashboard">Dashboard</Link>
      </nav>
      <main className="p-6">{children}</main>
    </body></html>
  );
}
