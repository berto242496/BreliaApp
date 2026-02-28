'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';

export default function MyCourses(){
  const [rows,setRows]=useState<any[]>([]);
  useEffect(()=>{fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/my/enrollments`,{credentials:'include'}).then(r=>r.json()).then(setRows);},[]);
  return <div><h1 className="text-xl mb-4">Mis cursos</h1>{rows.map(r=><div key={r.id} className="bg-white border p-3 mb-2">{r.cohort.course.titulo} <Link className="text-blue-600" href={`/player/${r.id}`}>Iniciar</Link></div>)}</div>;
}
