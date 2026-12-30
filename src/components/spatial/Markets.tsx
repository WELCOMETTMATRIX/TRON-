import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useCatalogue } from '@/hooks/useCatalogue';
import { useAuth } from '@/hooks/useAuth';
import { useFavorites } from '@/hooks/useFavorites';
import { useTokenHistories } from '@/hooks/useTokenHistories';
import { gecko, marketsPath, usd, type MarketCoin } from '@/lib/market';
import { validCandles, validPrices } from '@/lib/chart-safety';
import { CandlePanel } from '@/components/Scene3DCandles';
import { useScenePalette } from '@/components/Scene3DMaterials';
import { px, chg } from '@/lib/exchange/format';
import { Space, Label, Control, Keyboard, editText, useCompact, GlassPanel, TokenLogo } from './Space';

export default function SpatialMarkets() { return <Space><MarketWorld/></Space>; }
function MarketWorld() {
  const compact=useCompact(); const p=useScenePalette(); const nav=useNavigate(); const cat=useCatalogue(); const {user}=useAuth(); const {favs,toggle}=useFavorites(user?.id);
  const [filter,setFilter]=useState('All'); const [query,setQuery]=useState(''); const [search,setSearch]=useState(false); const [page,setPage]=useState(0); const [category,setCategory]=useState<string|null>(null);
  const [fullCoin,setFullCoin]=useState<MarketCoin|null>(null);
  const cats=useQuery({queryKey:['cats'],queryFn:()=>gecko<{id:string;name:string}[]>('/coins/categories?order=market_cap_desc'),staleTime:600000});
  const trend=useQuery({queryKey:['trending'],queryFn:()=>gecko<{coins:{item:{id:string}}[]}>('/search/trending'),enabled:filter==='Trending',staleTime:300000});
  const sector=useQuery({queryKey:['cat-coins',category],queryFn:()=>category?gecko<MarketCoin[]>(marketsPath({perPage:250,category})):Promise.resolve([]),enabled:!!category,staleTime:120000});
  const filtered=useMemo(()=>{
    let rows=category?sector.data??[]:cat.data??[];
    if(filter==='Favorites') rows=rows.filter(c=>favs.has(c.id));
    if(filter==='Trending') {const ids=new Set(trend.data?.coins.map(c=>c.item.id));rows=rows.filter(c=>ids.has(c.id));}
    if(filter==='Gainers') rows=[...rows].sort((a,b)=>(b.price_change_percentage_24h_in_currency??0)-(a.price_change_percentage_24h_in_currency??0));
    if(filter==='Losers') rows=[...rows].sort((a,b)=>(a.price_change_percentage_24h_in_currency??0)-(b.price_change_percentage_24h_in_currency??0));
    if(filter==='Volume') rows=[...rows].sort((a,b)=>b.total_volume-a.total_volume);
    return rows.filter(c=>`${c.name} ${c.symbol}`.toLowerCase().includes(query.toLowerCase()));
  },[cat.data,filter,query,favs,category,sector.data,trend.data]);
  const count=compact?4:6; const maxPage=Math.max(0,Math.ceil(filtered.length/count)-1);const current=Math.min(page,maxPage);
  const visible=useMemo(()=>filtered.slice(current*count,(current+1)*count),[filtered,current,count]); const {histories}=useTokenHistories(visible);
  useEffect(()=>{if(!search)return;const onKey=(e:KeyboardEvent)=>{if(e.ctrlKey||e.metaKey||e.altKey)return;if(e.key==='Escape'){setSearch(false);return;}if(e.key==='Backspace'||e.key.length===1){e.preventDefault();setQuery(value=>editText(value,e.key==='Backspace'?'⌫':e.key));setPage(0);}};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey);},[search]);
  const top=compact?6.9:4.8;
  if(fullCoin){
    const c=histories.get(fullCoin.id)??fullCoin;
    const up=(c.price_change_percentage_24h_in_currency??0)>=0;
    const series=validPrices(c.sparkline_in_7d?.price);
    const candles=validCandles(c.ohlc_7d);
    return <>
      <GlassPanel size={[compact?9.8:18.8,compact?14.6:10.6]} position={[0,compact?-0.4:-0.5,-0.55]} radius={0.18} depth={0.22}/>
      <TokenLogo url={c.image} symbol={c.symbol} size={compact?0.78:0.72} position={[compact?-4.2:-8.4,compact?5.8:3.8,0.1]}/>
      <Label position={[compact?-3.55:-7.7,compact?5.95:3.95,0.1]} align="left" size={0.34} width={compact?4.4:7}>{`${c.symbol.toUpperCase()} / USDT`}</Label>
      <Label position={[compact?-3.55:-7.7,compact?5.45:3.45,0.1]} align="left" size={0.15} color={p.metal} width={compact?4.4:7}>{`${c.name}  /  7D FULL CHART`}</Label>
      <Label position={[compact?4.45:8.6,compact?5.95:3.95,0.1]} align="right" size={0.32} color={up?p.up:p.down}>{px(c.current_price)}</Label>
      <Label position={[compact?4.45:8.6,compact?5.45:3.45,0.1]} align="right" size={0.16} color={up?p.up:p.down}>{`${chg(c.price_change_percentage_24h_in_currency)} / 24H`}</Label>
      <group position={[0,compact?0.7:0.1,0.1]} scale={compact?1.45:2.25}>
        {series.length>1||candles.length>1?<CandlePanel bare index={0} position={[0,0,0]} color={up?p.up:p.down} chart={{id:c.id,symbol:c.symbol,name:c.name,image:c.image,price:c.current_price,change7d:c.price_change_percentage_7d_in_currency??0,marketCap:c.market_cap,volume:c.total_volume,series,ohlc:candles}}/>:<Label size={0.25} color={p.metal}>{'History unavailable'}</Label>}
      </group>
      <Label position={[compact?-4.4:-8.4,compact?-4.2:-3.5,0.1]} align="left" size={0.15} color={p.metal}>{`HIGH ${px(c.high_24h)}  /  LOW ${px(c.low_24h)}`}</Label>
      <Label position={[compact?4.4:8.4,compact?-4.2:-3.5,0.1]} align="right" size={0.15} color={p.metal}>{`MC ${usd(c.market_cap)}  /  VOL ${usd(c.total_volume)}`}</Label>
      <Control label="Trade now" position={[compact?-2.2:-2.2,compact?-6:-4.7,0.15]} width={compact?3.8:3.6} height={0.82} textSize={0.2} color={p.up} active onClick={()=>void nav({to:'/trade/$id',params:{id:c.id}})}/>
      <Control label="Close chart" position={[compact?2.2:2.2,compact?-6:-4.7,0.15]} width={compact?3.8:3.6} height={0.82} textSize={0.2} onClick={()=>setFullCoin(null)}/>
    </>;
  }
  return <>
    <Label position={[compact?-4.65:-8.9,top+(compact?0.25:0.2),0]} align="left" size={0.3}>{`${(cat.data?.length??0).toLocaleString()} MARKETS`}</Label>
    <Label position={[compact?-4.65:-8.9,top-(compact?0.18:0.32),0]} align="left" size={0.14} color={p.metal}>{cat.isFetching?'VENUE FEEDS SYNCING':'GLOBAL SPOT / 7 DAY HISTORY'}</Label>
    <Control label="Search" position={[compact?3.85:8.0,top,0]} width={compact?1.9:1.6} height={0.72} textSize={0.18} active={search} onClick={()=>setSearch(!search)}/>
    {['All','Favorites','Trending','Gainers','Losers','Volume'].map((name,i)=><Control key={name} label={name} position={[compact?(i%3-1)*3.25:(i-2.5)*2.15,top-1.12-(compact?Math.floor(i/3)*0.9:0),0]} width={compact?2.95:1.92} height={compact?0.72:0.66} textSize={compact?0.19:0.16} active={filter===name} onClick={()=>{setFilter(name);setPage(0);setCategory(null);}}/>)}
    {search?<>
      <Label position={[0,compact?2.8:1.75,0]} size={0.35} width={9.5}>{query||'SEARCH COIN / SYMBOL'}</Label>
      <Keyboard position={[0,compact?1.45:0.5,0]} onKey={key=>{setQuery(editText(query,key));setPage(0);}}/>
      <Control label="Clear" position={[-1.4,compact?-1.85:-3.1,0]} width={2.2} height={0.74} onClick={()=>setQuery('')}/>
      <Control label="Done" position={[1.4,compact?-1.85:-3.1,0]} width={2.2} height={0.74} active onClick={()=>setSearch(false)}/>
    </>:<>
      {visible.map((base,i)=>{const c=histories.get(base.id)??base;const columns=compact?1:3;const x=compact?0:(i%columns-1)*6.45;const y=compact?2-i*2.55:0.8-Math.floor(i/columns)*4.5;const up=(c.price_change_percentage_24h_in_currency??0)>=0;const series=validPrices(c.sparkline_in_7d?.price);const candles=validCandles(c.ohlc_7d);
        const open=()=>void nav({to:'/trade/$id',params:{id:c.id}});
        if(compact) return <group key={c.id} position={[x,y,0]}>
          <GlassPanel size={[9.8,2.3]} position={[0,0,-0.14]} radius={0.12} depth={0.22} onClick={open}/>
          <TokenLogo url={c.image} symbol={c.symbol} size={0.64} position={[-4.15,0.52,0.08]}/>
          <Label position={[-3.55,0.68,0.08]} align="left" size={0.26} width={2.5}>{c.symbol.toUpperCase()}</Label>
          <Label position={[-3.55,0.25,0.08]} align="left" size={0.15} width={2.8} color={p.metal}>{c.name}</Label>
          <Control label="Full" position={[3.05,0.6,0.1]} width={1.25} height={0.58} textSize={0.15} onClick={()=>setFullCoin(c)}/>
          <Control label={favs.has(c.id)?'★':'☆'} position={[4.25,0.6,0.1]} width={0.72} height={0.58} textSize={0.18} onClick={()=>void toggle(c.id)}/>
          <Label position={[-3.55,-0.5,0.08]} align="left" size={0.34} width={3.6}>{px(c.current_price)}</Label>
          <Label position={[0.05,-0.5,0.08]} align="left" size={0.19} width={1.7} color={up?p.up:p.down}>{chg(c.price_change_percentage_24h_in_currency)}</Label>
          <Label position={[0.35,0.68,0.08]} align="left" size={0.12} width={2} color={p.metal}>{`MC ${usd(c.market_cap)}`}</Label>
          <Label position={[0.35,0.25,0.08]} align="left" size={0.12} width={2} color={p.metal}>{`VOL ${usd(c.total_volume)}`}</Label>
          <group scale={0.38} position={[2.75,-0.42,0.18]}>{series.length>1||candles.length>1?<CandlePanel bare index={0} position={[0,0,0]} color={up?p.up:p.down} chart={{id:c.id,symbol:c.symbol,name:c.name,image:c.image,price:c.current_price,change7d:c.price_change_percentage_7d_in_currency??0,marketCap:c.market_cap,volume:c.total_volume,series,ohlc:candles}} onPick={()=>setFullCoin(c)}/>:<Label size={0.25} color={p.metal}>{'History unavailable'}</Label>}</group>
          <mesh position={[0,-1.05,0.04]}><planeGeometry args={[9.2,0.018]}/><meshBasicMaterial color={up?p.up:p.down} transparent opacity={0.35}/></mesh>
        </group>;
        const half=2.6;
        return <group key={c.id} position={[x,y,0]}>
          <GlassPanel size={[6,4.05]} position={[0,0,-0.14]} radius={0.08} depth={0.22} onClick={open}/>
          <TokenLogo url={c.image} symbol={c.symbol} size={0.58} position={[-half+0.3,1.4,0.08]}/>
          <Label position={[-half+0.78,1.54,0.08]} align="left" size={0.22} width={3}>{c.symbol.toUpperCase()}</Label>
          <Label position={[-half+0.78,1.15,0.08]} align="left" size={0.12} width={3} color={p.metal}>{c.name}</Label>
          <Control label="Full" position={[half-1.05,1.4,0.1]} width={0.95} height={0.5} textSize={0.14} onClick={()=>setFullCoin(c)}/>
          <Control label={favs.has(c.id)?'★':'☆'} position={[half-0.12,1.4,0.1]} width={0.56} height={0.5} textSize={0.18} onClick={()=>void toggle(c.id)}/>
          <Label position={[-half,0.52,0.08]} align="left" size={0.3} width={3.8}>{px(c.current_price)}</Label>
          <Label position={[half,0.52,0.08]} align="right" size={0.15} width={1.3} color={up?p.up:p.down}>{chg(c.price_change_percentage_24h_in_currency)}</Label>
          <group scale={0.72} position={[0,-0.54,0.18]}>{series.length>1||candles.length>1?<CandlePanel bare index={0} position={[0,0,0]} color={up?p.up:p.down} chart={{id:c.id,symbol:c.symbol,name:c.name,image:c.image,price:c.current_price,change7d:c.price_change_percentage_7d_in_currency??0,marketCap:c.market_cap,volume:c.total_volume,series,ohlc:candles}} onPick={()=>setFullCoin(c)}/>:<Label size={0.25} color={p.metal}>{'History unavailable'}</Label>}</group>
          <Label position={[-half,-1.5,0.08]} align="left" size={0.11} width={3} color={p.metal}>{`MC ${usd(c.market_cap)}`}</Label>
          <Label position={[half,-1.5,0.08]} align="right" size={0.11} width={3} color={p.metal}>{`VOL ${usd(c.total_volume)}`}</Label>
          <mesh position={[0,-1.92,0.04]}><planeGeometry args={[5.7,0.018]}/><meshBasicMaterial color={up?p.up:p.down} transparent opacity={0.45}/></mesh>
        </group>;
      })}
      {!visible.length&&<Label position={[0,1,0]} size={0.28} width={9}>{cat.isLoading||sector.isLoading||trend.isLoading?'CONNECTING TO LIVE MARKETS':query?'NO MATCHING MARKETS':filter==='Favorites'?'NO SAVED MARKETS':'NO LIVE DATA AVAILABLE'}</Label>}
    </>}
    <Control label="←" position={[-2.1,compact?-8.35:-6.2,0]} disabled={current===0} width={compact?1.45:0.95} height={compact?0.76:0.58} textSize={0.24} onClick={()=>setPage(current-1)}/>
    <Label position={[0,compact?-8.35:-6.2,0]} size={compact?0.26:0.17}>{`${current+1} / ${maxPage+1}`}</Label>
    <Control label="→" position={[2.1,compact?-8.35:-6.2,0]} disabled={current===maxPage} width={compact?1.45:0.95} height={compact?0.76:0.58} textSize={0.24} onClick={()=>setPage(current+1)}/>
    <Control label={category?(cats.data?.find(c=>c.id===category)?.name??'Sector'):'Sectors'} position={[compact?0:6.9,compact?-9.75:-6.2,0]} width={compact?3.2:2.1} height={compact?0.76:0.62} textSize={0.16} onClick={()=>{const list=cats.data??[];const index=list.findIndex(c=>c.id===category);setCategory(list[index+1]?.id??null);setPage(0);setFilter('All');}}/>
  </>;
}
