'use client';
import { useEffect, useState } from 'react';
export default function Fundae(){const [logs,setLogs]=useState<any[]>([]);useEffect(()=>{fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/logs`,{credentials:'include'}).then(r=>r.json()).then(setLogs);},[]);return <div><h1 className="text-xl">Logs</h1><a className="text-blue-600" href={`${process.env.NEXT_PUBLIC_API_URL}/api/exports/xlsx`} target="_blank">Descargar XLSX</a>{logs.map(l=><div key={l.id} className="text-sm border-b py-1">{l.type} {l.action}</div>)}</div>;}
