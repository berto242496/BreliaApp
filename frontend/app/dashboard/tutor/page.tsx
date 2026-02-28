'use client';
import { useEffect, useState } from 'react';
export default function Tutor(){const [rows,setRows]=useState<any[]>([]);useEffect(()=>{fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/tutor/cohorts`,{credentials:'include'}).then(r=>r.json()).then(setRows);},[]);return <div><h1 className="text-xl">Mis convocatorias</h1>{rows.map(c=><div key={c.id} className="bg-white border p-3 mb-2"><b>{c.course.titulo}</b><table><tbody>{c.enrollments.map((e:any)=><tr key={e.id}><td>{e.user.email}</td><td>{e.status}</td></tr>)}</tbody></table></div>)}</div>;}
