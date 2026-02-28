'use client';
import { FormEvent, useState } from 'react';

export default function AdminCourses() {
  const [courseId, setCourseId] = useState('');
  const [launches, setLaunches] = useState<string[]>([]);
  const [msg, setMsg] = useState('');

  async function createCourse(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const body = Object.fromEntries(form.entries());
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/courses`, { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, tags: ['mvp'] }) });
    const json = await res.json();
    setCourseId(json.id);
  }

  async function upload(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/courses/${courseId}/scorm`, { method: 'POST', credentials: 'include', body: form });
    const json = await res.json();
    setLaunches(json.launchCandidates || []);
  }

  return <div className="space-y-4"><h1 className="text-xl">Alta curso</h1>
    <form onSubmit={createCourse} className="space-y-2 bg-white p-4 border rounded"><input name="titulo" placeholder="Título" className="border p-2 w-full" /><select name="status" className="border p-2 w-full"><option value="draft">draft</option><option value="published">published</option></select><button className="bg-blue-600 text-white px-3 py-2 rounded">Crear</button></form>
    {courseId && <form onSubmit={upload} className="space-y-2 bg-white p-4 border rounded"><input type="file" name="zip" accept=".zip" /><button className="bg-green-600 text-white px-3 py-2 rounded">Subir ZIP</button></form>}
    {launches.length > 0 && <div className="bg-white p-4 border rounded"><p>Launch candidato:</p>{launches.map((l)=><button key={l} onClick={async()=>{await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/courses/${courseId}/scorm/launch`,{method:'PATCH',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({launchUrl:l})});setMsg('Launch guardado');}} className="block text-blue-600">{l}</button>)}<p>{msg}</p></div>}
  </div>;
}
