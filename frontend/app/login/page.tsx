'use client';
import { useState } from 'react';

export default function LoginPage() {
  const [email, setEmail] = useState('admin@demo.local');
  const [password, setPassword] = useState('Test1234!');
  const [msg, setMsg] = useState('');
  return <form className="space-y-3 max-w-md" onSubmit={async (e)=>{e.preventDefault();const res=await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/auth/login`,{method:'POST',headers:{'Content-Type':'application/json'},credentials:'include',body:JSON.stringify({email,password})});setMsg(res.ok?'Login OK':'Error');}}>
    <h1 className="text-xl">Login</h1>
    <input className="border p-2 w-full" value={email} onChange={e=>setEmail(e.target.value)} />
    <input className="border p-2 w-full" type="password" value={password} onChange={e=>setPassword(e.target.value)} />
    <button className="bg-blue-600 text-white px-3 py-2 rounded">Entrar</button>
    <p>{msg}</p>
  </form>;
}
