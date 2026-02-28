'use client';
import { useEffect, useState } from 'react';

export default function Player({ params }: { params: { enrollmentId: string } }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/my/enrollments`, { credentials: 'include' })
      .then((r) => r.json())
      .then((rows) => {
        const e = rows.find((x: any) => x.id === params.enrollmentId);
        if (!e?.cohort?.course?.scormPackage?.launchUrl) return;
        setSrc(`${process.env.NEXT_PUBLIC_API_URL}/scorm/${e.cohort.course.id}/${e.cohort.course.scormPackage.launchUrl}`);
      });
    (window as any).API = {
      LMSInitialize: async () => fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/scorm/1.2/${params.enrollmentId}/initialize`,{method:'POST',credentials:'include'}),
      LMSGetValue: async (key: string) => (await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/scorm/1.2/${params.enrollmentId}/get`,{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({key})})).json(),
      LMSSetValue: async (key: string, value: string) => fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/scorm/1.2/${params.enrollmentId}/set`,{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({key,value})}),
      LMSCommit: async () => fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/scorm/1.2/${params.enrollmentId}/commit`,{method:'POST',credentials:'include'}),
      LMSFinish: async () => fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/scorm/1.2/${params.enrollmentId}/finish`,{method:'POST',credentials:'include'})
    };
  }, [params.enrollmentId]);
  return <div><h1 className="text-xl">Player</h1>{src ? <iframe className="w-full h-[80vh] border" src={src} /> : 'Sin launch URL'}</div>;
}
