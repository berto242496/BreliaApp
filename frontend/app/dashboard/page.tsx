'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';

export default function Dashboard() {
  const [me, setMe] = useState<any>(null);
  useEffect(() => { fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/auth/me`, { credentials: 'include' }).then(r=>r.json()).then(setMe).catch(()=>setMe(null)); }, []);
  if (!me) return <p>Inicia sesión.</p>;
  const links: Record<string, { href: string; label: string }[]> = {
    ADMIN: [{ href: '/admin/courses', label: 'Alta curso' }],
    USUARIO: [{ href: '/my-courses', label: 'Mis cursos' }],
    TUTOR: [{ href: '/dashboard/tutor', label: 'Convocatorias' }],
    FUNDAE: [{ href: '/dashboard/fundae', label: 'Exports y logs' }]
  };
  return <div><h1 className="text-2xl">Dashboard {me.role}</h1><ul>{(links[me.role]||[]).map(l=><li key={l.href}><Link className="text-blue-600" href={l.href}>{l.label}</Link></li>)}</ul></div>;
}
