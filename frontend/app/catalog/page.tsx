import { api } from '../../lib/api';

export default async function CatalogPage() {
  const courses = await api('/api/catalog');
  return <div><h1 className="text-2xl mb-4">Catálogo público</h1><ul className="space-y-2">{courses.map((c: any) => <li key={c.id} className="bg-white p-3 rounded border">{c.titulo} - {c.categoria || 'General'}</li>)}</ul></div>;
}
