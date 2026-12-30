import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { useAccount } from '@/hooks/useAccount';
import { useAuth } from '@/hooks/useAuth';
import { useCatalogue } from '@/hooks/useCatalogue';
import { cancelOrder } from '@/lib/exchange/orders.functions';
import { cancelPaperOrder, resetPaperAccount } from '@/lib/exchange/paper';
import { supabase } from '@/integrations/supabase/client';
import { amt, px, chg } from '@/lib/exchange/format';
import { useScenePalette } from '@/components/Scene3DMaterials';
import { Space, Label, Control, useCompact, GlassPanel, type Point } from './Space';

export default function SpatialAccount() { return <Space><AccountWorld/></Space>; }
function AccountWorld() {
  const compact=useCompact();const p=useScenePalette();const {user}=useAuth();const acct=useAccount(user?.id);const cat=useCatalogue();const a=acct.data;
  const top=compact?6.9:4.5;const prices=new Map(cat.data?.map(c=>[c.id,c.current_price]));
  const known=(a?.holdings??[]).every(h=>prices.has(h.asset_id));const value=(a?.holdings??[]).reduce((v,h)=>v+Number(h.qty)*(prices.get(h.asset_id)??0),0);const cost=(a?.holdings??[]).reduce((v,h)=>v+Number(h.qty)*Number(h.avg_price),0);
  return <>
    <Label position={[compact?-4.5:-8.6,top,0]} align="left" size={0.34}>PAPER PORTFOLIO</Label>
    {acct.isLoading?<Label size={0.25}>LOADING ACCOUNT</Label>:<>
      {user?<Control label="Sign out" position={[compact?3.4:8,top,0]} width={2.1} height={0.68} onClick={()=>void supabase.auth.signOut()}/>:<Control label="Reset $10k" position={[compact?3.4:7.8,top,0]} width={2.3} height={0.68} textSize={0.16} onClick={()=>resetPaperAccount()}/>}
      <Label position={[0,top-1.25,0]} size={0.16} color={p.metal}>TOTAL VALUE / PRACTICE USDT</Label>
      <Label position={[0,top-2.2,0]} size={0.7}>{a&&known?amt(Number(a.account?.usdt??0)+value):'—'}</Label>
      <Label position={[0,top-3.1,0]} size={0.18} color={value-cost>=0?p.up:p.down}>{known?`UNREALIZED P&L ${amt(value-cost)} USDT`:'AWAITING LIVE MARK PRICES'}</Label>
      {[['USDT',amt(Number(a?.account?.usdt??0))],['IN ORDERS',amt(Number(a?.account?.usdt_locked??0))],['POSITIONS',known?amt(value):'—']].map(([name,val],i)=><group key={name??i} position={[(i-1)*(compact?3.2:5),top-4.3,-0.3]}>
        <GlassPanel size={[compact?2.9:4.6,1.3]} position={[0,0,-0.15]} radius={0.06}/>
        <Label position={[0,0.3,0]} size={0.13} color={p.metal}>{name??''}</Label><Label position={[0,-0.15,0]} size={0.25}>{val??'—'}</Label>
      </group>)}
      <AccountObjects position={[0,compact?-1.2:-1.2,0]} maxRows={compact?4:4}/>
    </>}
  </>;
}
export function AccountObjects({position=[0,0,0],assetId,maxRows=4}:{position?:Point;assetId?:string;maxRows?:number}) {
  const p=useScenePalette();const {user}=useAuth();const acct=useAccount(user?.id);const cat=useCatalogue();const nav=useNavigate();const qc=useQueryClient();const [tab,setTab]=useState<'open'|'positions'|'history'>('open');const [page,setPage]=useState(0);const [message,setMessage]=useState('');const [busy,setBusy]=useState<string|null>(null);
  const a=acct.data;const orders=(a?.orders??[]).filter(o=>!assetId||o.asset_id===assetId);const holdings=(a?.holdings??[]).filter(h=>!assetId||h.asset_id===assetId);const open=orders.filter(o=>o.status==='open');const history=orders.filter(o=>o.status!=='open');const list=tab==='positions'?holdings:tab==='open'?open:history;const maxPage=Math.max(0,Math.ceil(list.length/maxRows)-1);const current=Math.min(page,maxPage);
  const cancel=async(id:string)=>{setBusy(id);try{if(!user){cancelPaperOrder(id);setMessage('ORDER CANCELLED / FUNDS RELEASED');}else{await cancelOrder({data:{orderId:id}});await qc.invalidateQueries({queryKey:['account',user?.id]});setMessage('ORDER CANCELLED / FUNDS RELEASED');}}catch(e){setMessage(e instanceof Error?e.message:'CANCELLATION FAILED');}finally{setBusy(null);}};
  return <group position={position}>
    {(['open','positions','history'] as const).map((name,i)=><Control key={name} label={name==='open'?`Open (${open.length})`:name==='positions'?'Positions':'History'} position={[(i-1)*2.8,0,0]} width={2.45} height={0.68} textSize={0.16} active={tab===name} onClick={()=>{setTab(name);setPage(0);}}/>)}
    {!list.length?<Label position={[0,-1.6,0]} size={0.22}>{`NO ${tab==='open'?'OPEN ORDERS':tab.toUpperCase()}`}</Label>:<>
      {tab==='positions'?holdings.slice(current*maxRows,(current+1)*maxRows).map((h,i)=>{
        const mark=cat.data?.find(c=>c.id===h.asset_id)?.current_price;const pnl=mark===undefined?null:(mark-Number(h.avg_price))*Number(h.qty);
        return <group key={h.asset_id} position={[0,-1.3-i*0.85,0]}>
          <Control label={h.symbol.toUpperCase()} position={[-3.3,0,0]} width={1.35} height={0.6} textSize={0.15} onClick={()=>void nav({to:'/trade/$id',params:{id:h.asset_id}})}/>
          <Label position={[-2.4,0.12,0]} align="left" size={0.17}>{`${amt(Number(h.qty))} / ENTRY ${px(Number(h.avg_price))}`}</Label>
          <Label position={[-2.4,-0.25,0]} align="left" size={0.13} color={p.metal}>{`MARK ${mark===undefined?'—':px(mark)} / LOCKED ${amt(Number(h.locked))}`}</Label>
          <Label position={[3.7,0,0]} align="right" size={0.16} color={pnl===null?p.metal:pnl>=0?p.up:p.down}>{pnl===null?'—':`${amt(pnl)} / ${chg(Number(h.avg_price)?(Number(mark)/Number(h.avg_price)-1)*100:0)}`}</Label>
        </group>;
      }):(tab==='open'?open:history).slice(current*maxRows,(current+1)*maxRows).map((o,i)=><group key={o.id} position={[0,-1.3-i*0.85,0]}>
        <Label position={[-3.7,0.15,0]} align="left" size={0.17} color={o.side==='buy'?p.up:p.down}>{`${o.side.toUpperCase()} ${o.symbol.toUpperCase()} / ${o.type.replace('_',' ').toUpperCase()}`}</Label>
        <Label position={[-3.7,-0.2,0]} align="left" size={0.14} width={6.1} color={p.metal}>{`${amt(Number(o.qty))} @ ${px(Number(o.avg_fill_price??o.price??o.trigger_price))} / ${o.venue} / ${o.status}`}</Label>
        {tab==='open'?<Control label="Cancel" position={[3.2,0,0]} width={1.45} height={0.58} textSize={0.15} color={p.down} disabled={busy===o.id} onClick={()=>void cancel(o.id)}/>:<Label position={[3.7,0.12,0]} size={0.12} align="right" color={p.metal}>{`FEE ${amt(Number(a?.fills.find(f=>f.order_id===o.id)?.fee??0))}`}</Label>}
      </group>)}
      {maxPage>0&&<><Control label="Prev" position={[-1.8,-1.3-maxRows*0.85,0]} width={1.6} height={0.62} disabled={current===0} onClick={()=>setPage(current-1)}/><Control label="Next" position={[1.8,-1.3-maxRows*0.85,0]} width={1.6} height={0.62} disabled={current===maxPage} onClick={()=>setPage(current+1)}/></>}
    </>}
    <Label position={[0,-2-maxRows*0.85,0]} size={0.13} width={8}>{message}</Label>
  </group>;
}
