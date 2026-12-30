import { useEffect, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { SceneHtml as Html } from '@/components/Scene3DHtml';
import { supabase } from '@/integrations/supabase/client';
import { lovable } from '@/integrations/lovable/index';
import { useAuth } from '@/hooks/useAuth';
import { useScenePalette } from '@/components/Scene3DMaterials';
import { Space, Label, Control, Keyboard, editText, GlassPanel } from './Space';

export default function SpatialAuth() {return <Space><AuthWorld/></Space>;}
function AuthWorld() {
  const p=useScenePalette();const {user}=useAuth();const nav=useNavigate();const [mode,setMode]=useState<'in'|'up'>('in');const [field,setField]=useState<'email'|'password'>('email');const [email,setEmail]=useState('');const [password,setPassword]=useState('');const [shift,setShift]=useState(false);const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');
  useEffect(()=>{if(user)void nav({to:'/portfolio'});},[user,nav]);
  const add=(key:string)=>{const value=field==='email'?email:password;const next=editText(value,shift&&key.length===1?key.toUpperCase():key);if(field==='email')setEmail(next);else setPassword(next);};
  useEffect(()=>{const handle=(e:KeyboardEvent)=>{if(e.ctrlKey||e.metaKey||e.altKey||(e.target instanceof HTMLInputElement))return;if(e.key==='Tab'){e.preventDefault();setField(field==='email'?'password':'email');}else if(e.key==='Backspace'){e.preventDefault();add('⌫');}else if(e.key.length===1){e.preventDefault();add(e.key);}};window.addEventListener('keydown',handle);return()=>window.removeEventListener('keydown',handle);});
  const submit=async()=>{
    if(!email.includes('@')||password.length<6){setMessage('ENTER EMAIL AND PASSWORD (MIN. 6 CHARACTERS)');return;}setBusy(true);
    try{const {data,error}=mode==='in'?await supabase.auth.signInWithPassword({email,password}):await supabase.auth.signUp({email,password,options:{emailRedirectTo:window.location.origin}});if(error)setMessage(error.message);else if(mode==='up'&&!data.session)setMessage('CHECK YOUR EMAIL TO CONFIRM YOUR ACCOUNT');}catch(e){setMessage(e instanceof Error?e.message:'SIGN IN FAILED');}finally{setBusy(false);}
  };
  const oauth=async(provider:'google'|'lovable')=>{setBusy(true);const r=await lovable.auth.signInWithOAuth(provider,{redirect_uri:window.location.origin});if(r.error)setMessage(r.error.message??'SIGN IN FAILED');setBusy(false);};
  return <>
    <GlassPanel size={[9.2,12]} position={[0,-0.5,-0.3]} radius={0.12} depth={0.22}/>
    <Label position={[0,4.5,0]} size={0.48}>{mode==='in'?'ACCESS TRON':'CREATE TRON ACCOUNT'}</Label>
    <Label position={[0,3.7,0]} size={0.16} color={p.metal}>{mode==='in'?'YOUR ACCOUNT / LIVE ORDER EXECUTION':'10,000 PRACTICE USDT / NO REAL FUNDS MOVE'}</Label>
    <Control label="Google" position={[-2,2.7,0]} radius={0.8} disabled={busy} onClick={()=>void oauth('google')}/>
    <Control label="Lovable" position={[2,2.7,0]} radius={0.8} disabled={busy} onClick={()=>void oauth('lovable')}/>
    <Control label="Email" position={[-3.3,1.55,0]} radius={0.65} active={field==='email'} onClick={()=>setField('email')}/>
    <Label position={[-2.3,1.55,0]} align="left" size={0.26} width={6}>{email||'EMAIL ADDRESS'}</Label>
    <Control label="Password" position={[-3.3,0.35,0]} radius={0.65} active={field==='password'} onClick={()=>setField('password')}/>
    <Label position={[-2.3,0.35,0]} align="left" size={0.26} width={6}>{password?'•'.repeat(Math.min(password.length,24)):'PASSWORD'}</Label>
    <Keyboard position={[0,-0.85,0]} onKey={add}/>
    <Control label="Shift" position={[-3.7,-3.9,0]} radius={0.55} active={shift} onClick={()=>setShift(!shift)}/>
    <Control label={busy?'Connecting':mode==='in'?'Sign in':'Create account'} position={[0,-4.2,0]} radius={0.82} active disabled={busy} onClick={()=>void submit()}/>
    <Control label={mode==='in'?'Register':'Sign in instead'} position={[3.4,-3.9,0]} radius={0.64} onClick={()=>setMode(mode==='in'?'up':'in')}/>
    <Label position={[0,-5.65,0]} size={0.16} width={9} color={p.down}>{message}</Label>
    <Html className="sr-only"><input aria-label="Email address" type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)}/><input aria-label="Account password" type="password" autoComplete={mode==='in'?'current-password':'new-password'} value={password} onChange={e=>setPassword(e.target.value)}/></Html>
  </>;
}
