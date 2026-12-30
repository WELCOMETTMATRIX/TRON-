import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCatalogue } from '@/hooks/useCatalogue';
import { useAuth } from '@/hooks/useAuth';
import { useAccount } from '@/hooks/useAccount';
import { useOrderBook } from '@/hooks/useOrderBook';
import { useScenePalette } from '@/components/Scene3DMaterials';
import { enrichHistory, usd, type MarketCoin } from '@/lib/market';
import { validCandles, validPrices } from '@/lib/chart-safety';
import { bookStats, walkBook, type Book } from '@/lib/exchange/book';
import { placeOrder } from '@/lib/exchange/orders.functions';
import { matchPaperOrdersForBook, placePaperOrder } from '@/lib/exchange/paper';
import { BOOK_MAX_AGE_MS } from '@/lib/exchange/paper';
import { exchangeCandles, type ChartInterval } from '@/lib/exchange/chart-data';
import { ProChart } from './ProChart';
import { amt, px, chg } from '@/lib/exchange/format';
import { Space, Label, Control, Keyboard, editText, useCompact, GlassPanel, TokenLogo } from './Space';
import { AccountObjects } from './Account';

export default function SpatialTrade({id}:{id:string}) {return <Space><TradeWorld id={id}/></Space>;}
function TradeWorld({id}:{id:string}) {
  const cat=useCatalogue();const coin=cat.data?.find(c=>c.id===id)??cat.data?.find(c=>id===`${c.symbol}-${c.id}`||c.id===id.replace(`${c.symbol}-`,''));
  useEffect(()=>{localStorage.setItem('vx:last-trade',id);},[id]);
  return coin?<Market key={coin.id} coin={coin}/>:<><Label size={0.3}>{cat.isFetching?'CONNECTING TO MARKET':cat.isError?'MARKET FEED UNAVAILABLE':'ASSET NOT IN LIVE CATALOGUE'}</Label><Control label="Retry feed" position={[0,-1,0]} width={3} height={0.8} onClick={()=>void cat.refetch()}/></>;
}
function Market({coin}:{coin:MarketCoin}) {
  const compact=useCompact();const p=useScenePalette(); const {user}=useAuth();const acct=useAccount(user?.id);const {book,status,transport}=useOrderBook(coin.symbol,coin.current_price);
  const [panelMode,setPanelMode]=useState<'split'|'chart'|'ticket'>('split');
  const [interval,setInterval]=useState<ChartInterval>('4h');
  const [view,setView]=useState<'book'|'trades'|'info'|'orders'>('book');const [preset,setPreset]=useState<number|null>(null);
  const history=useQuery({queryKey:['history',coin.id],queryFn:async()=>(await enrichHistory([coin],1))[0]??coin,staleTime:300000});const h=history.data??coin;
  const venueHistory=useQuery({queryKey:['venue-candles',book?.venue,book?.pair,interval],queryFn:()=>book?exchangeCandles(book,interval):Promise.resolve([]),enabled:!!book,staleTime:30000,refetchInterval:60000,retry:1});
  const timed=venueHistory.data??[];
  useEffect(()=>{if(!user&&book) matchPaperOrdersForBook(coin.id,book);},[user,book,coin.id]);
  const top=compact?6.9:4.65;const ch=coin.price_change_percentage_24h_in_currency; const up=(ch??0)>=0;
  const a=acct.data;const hold=a?.holdings.find(v=>v.asset_id===coin.id);
  const chartData={id:coin.id,name:coin.name,symbol:coin.symbol,image:coin.image,price:book?.trades[0]?.price??coin.current_price,change7d:coin.price_change_percentage_7d_in_currency??0,marketCap:coin.market_cap,volume:coin.total_volume,series:validPrices(h.sparkline_in_7d?.price),ohlc:timed.length?timed:validCandles(h.ohlc_7d)};
  const usdtFree=a?.account?Number(a.account.usdt)-Number(a.account.usdt_locked):0;
  const assetFree=hold?Number(hold.qty)-Number(hold.locked):0;
  const showMarket=!compact?panelMode==='split':panelMode==='split';
  const showTicket=!compact?panelMode==='split'||panelMode==='ticket':panelMode==='ticket';
  return <>
    <TokenLogo url={coin.image} symbol={coin.symbol} size={compact?0.72:0.6} position={[compact?-4.45:-8.5,top,0.12]}/>
    <Label position={[compact?-3.85:-7.9,top,0]} size={0.4} align="left" width={compact?4.8:6}>{`${coin.symbol.toUpperCase()} / USDT`}</Label>
    <Label position={[compact?-4.65:-8.8,top-0.58,0]} size={0.16} align="left" color={p.metal}>{`${coin.name}  /  #${coin.market_cap_rank??'—'}`}</Label>
    <Label position={[compact?4.65:8.7,top,0]} size={compact?0.31:0.38} align="right" width={compact?3.7:5} color={up?p.up:p.down}>{px(book?.trades[0]?.price??coin.current_price)}</Label>
    <Label position={[compact?4.65:8.7,top-0.58,0]} size={0.17} align="right" color={up?p.up:p.down}>{`${chg(ch)} / 24H`}</Label>
    {compact?<>
      <Control label="Market" position={[-3.25,5.35,0]} width={2.95} height={0.76} textSize={0.18} active={panelMode==='split'} onClick={()=>setPanelMode('split')}/>
      <Control label="Full chart" position={[0,5.35,0]} width={2.95} height={0.76} textSize={0.18} active={panelMode==='chart'} onClick={()=>setPanelMode('chart')}/>
      <Control label="Paper trade" position={[3.25,5.35,0]} width={2.95} height={0.76} textSize={0.18} active={panelMode==='ticket'} onClick={()=>setPanelMode('ticket')}/>
    </>:<>
      <Control label={panelMode==='chart'?'Exit chart':'Full chart'} position={[-1.4,4.45,0]} width={2.2} height={0.62} textSize={0.15} active={panelMode==='chart'} onClick={()=>setPanelMode(panelMode==='chart'?'split':'chart')}/>
      <Control label={panelMode==='ticket'?'Exit ticket':'Full ticket'} position={[1.1,4.45,0]} width={2.2} height={0.62} textSize={0.15} active={panelMode==='ticket'} onClick={()=>setPanelMode(panelMode==='ticket'?'split':'ticket')}/>
    </>}
    {panelMode==='chart'&&<>
      <GlassPanel size={[compact?9.8:18.8,compact?13.2:9.8]} position={[0,compact?-1.6:-1.1,-0.6]} radius={0.18} depth={0.2}/>
      <group position={[0,compact?-1:-1.1,0.1]}>
        <ProChart chart={chartData} timed={timed} width={compact?9:17} height={compact?5.5:4.2} full source={timed.length?`${book?.venue.toUpperCase()} / ${interval.toUpperCase()} / USDT`:venueHistory.isFetching?'LOADING EXCHANGE CANDLES':'CATALOGUE HISTORY / USD'}/>
      </group>
      {(['1h','4h','1d'] as const).map((v,i)=><Control key={v} label={v.toUpperCase()} position={[(i-1)*1.55,compact?3.8:3.1,0.3]} width={1.3} height={0.62} active={interval===v} onClick={()=>setInterval(v)}/>)}
      <Label position={[0,compact?-6.35:-4.9,0.1]} size={0.14} color={p.metal} width={compact?9:16}>{`24H VOL ${usd(coin.total_volume)} / MARKET CAP ${usd(coin.market_cap)}`}</Label>
      <Control label="Paper trade" position={[compact?-2.2:-2.2,compact?-7.5:-5.7,0.15]} width={3.4} height={0.78} textSize={0.19} color={p.up} active onClick={()=>setPanelMode('ticket')}/>
      <Control label="Back to market" position={[compact?2.2:2.2,compact?-7.5:-5.7,0.15]} width={3.4} height={0.78} textSize={0.19} onClick={()=>setPanelMode('split')}/>
    </>}
    {showMarket&&<>
    {compact&&<GlassPanel size={[9.8,3.35]} position={[0,3.2,-0.65]} radius={0.14} depth={0.18}/>}
    <group position={[compact?0:-3.8,compact?3.15:2.05,0.1]}>
      <ProChart chart={chartData} timed={timed} width={compact?9.1:9.6} height={compact?2.15:2.4} onPick={()=>setPanelMode('chart')}/>
    </group>
    <Label position={[compact?-4.65:-8.5,compact?1.25:0.38,0]} align="left" color={p.metal} size={compact?0.15:0.13} width={compact?9.3:12}>{timed.length?`${interval.toUpperCase()} CANDLES / ${book?.venue.toUpperCase()} / VOL ${usd(coin.total_volume)}`:'CATALOGUE HISTORY / USD'}</Label>
    {(['book','trades','info','orders'] as const).map((v,i)=><Control key={v} label={v.toUpperCase()} position={[(compact?-3.55:-7.5)+i*(compact?2.36:2.3),compact?0.5:-0.72,0]} width={compact?2.15:1.9} height={compact?0.72:0.64} textSize={0.16} active={view===v} onClick={()=>setView(v)}/>)}
    {compact&&<GlassPanel size={[9.8,7.9]} position={[0,-4,-0.5]} radius={0.14} depth={0.18}/>}
    <group position={[compact?0:-3.9,compact?-3.55:-3.25,0]} scale={compact?1:1}>
      {view==='info'?<Info coin={coin}/>:view==='orders'?<AccountObjects assetId={coin.id} position={[0,1.4,0]} maxRows={4}/>:book?(view==='book'?<Depth book={book} onPrice={n=>{setPreset(n);if(compact)setPanelMode('ticket');}}/>:<RecentTrades book={book}/>):<Label position={[0,0,0]} size={0.18} width={8}>{status==='loading'?'CONNECTING TO LIVE ORDER BOOK':'NO LIVE USDT BOOK / TRADING CLOSED'}</Label>}
    </group>
    {book&&<Label position={[compact?0:-3.9,compact?-8.25:-5.7,0]} size={compact?0.15:0.12} color={p.metal}>{`${book.venue.toUpperCase()} / ${book.pair} / ${transport==='stream'?'STREAMING':'LIVE REFRESH'}`}</Label>}
    </>}
    {showTicket&&<group position={[panelMode==='ticket'?0:5.25,panelMode==='ticket'?(compact?3.7:3.3):3.4,0]} scale={panelMode==='ticket'?(compact?1.08:1.05):1}>
      {book?<Ticket coin={coin} book={book} userId={user?.id} usdtFree={usdtFree} assetFree={assetFree} preset={preset} full={panelMode==='ticket'}/>:<Label size={0.22} width={7}>TRADING AWAITS A LIVE BOOK</Label>}
    </group>}
  </>;
}
function Depth({book,onPrice}:{book:Book;onPrice:(n:number)=>void}) {
  const p=useScenePalette();const compact=useCompact();const s=bookStats(book);
  if(compact){
    const rows=5;const asks=book.asks.slice(0,rows).reverse();const bids=book.bids.slice(0,rows);const max=Math.max(...asks.map(v=>v[1]),...bids.map(v=>v[1]),1);
    const row=(side:'bids'|'asks',price:number,qty:number,y:number)=>{const color=side==='bids'?p.up:p.down;const w=0.2+qty/max*8.1;return <group key={`${side}-${price}`} position={[0,y,0]} onClick={e=>{e.stopPropagation();onPrice(price);}} onPointerOver={()=>{document.body.style.cursor='pointer';}} onPointerOut={()=>{document.body.style.cursor='';}}>
      <mesh position={[4.45-w/2,0,-0.12]}><planeGeometry args={[w,0.46]}/><meshBasicMaterial color={color} transparent opacity={0.14} depthWrite={false}/></mesh>
      <mesh position={[0,0,-0.2]}><planeGeometry args={[9.1,0.5]}/><meshBasicMaterial transparent opacity={0} depthWrite={false}/></mesh>
      <Label position={[-4.15,0,0.08]} align="left" size={0.19} color={color}>{px(price)}</Label>
      <Label position={[4.15,0,0.08]} align="right" size={0.18}>{amt(qty)}</Label>
      <mesh position={[0,-0.27,-0.05]}><planeGeometry args={[8.9,0.012]}/><meshBasicMaterial color={p.metal} transparent opacity={0.12}/></mesh>
    </group>;};
    return <>
      <Label position={[-4.15,3,0]} align="left" size={0.14} color={p.metal}>PRICE / USDT</Label>
      <Label position={[4.15,3,0]} align="right" size={0.14} color={p.metal}>AMOUNT</Label>
      {asks.map(([price,qty],i)=>row('asks',price,qty,2.42-i*0.55))}
      <Label position={[0,-0.48,0]} size={0.17} color={p.paper}>{`SPREAD ${px(s.spread)}  /  ${(s.pressure*100).toFixed(0)}% BIDS`}</Label>
      {bids.map(([price,qty],i)=>row('bids',price,qty,-1.15-i*0.55))}
      <Label position={[-4.15,-4.05,0]} align="left" size={0.13} color={p.up}>{`BID ${usd(s.bidDepth)}`}</Label>
      <Label position={[4.15,-4.05,0]} align="right" size={0.13} color={p.down}>{`ASK ${usd(s.askDepth)}`}</Label>
    </>;
  }
  const rows=8;const max=Math.max(...book.bids.slice(0,rows).map(v=>v[1]),...book.asks.slice(0,rows).map(v=>v[1]),1);
  return <>
    <Label position={[-4,1.75,0]} align="left" size={0.16} color={p.up}>{`BIDS ${(s.pressure*100).toFixed(0)}%`}</Label>
    <Label position={[4,1.75,0]} align="right" size={0.16} color={p.down}>{`ASKS ${((1-s.pressure)*100).toFixed(0)}%`}</Label>
    <Label position={[0,1.75,0]} size={0.12} color={p.metal}>{`SPREAD ${px(s.spread)}`}</Label>
    {(['bids','asks'] as const).map(side=>book[side].slice(0,rows).map(([price,qty],i)=>{
      const sign=side==='bids'?-1:1;const color=side==='bids'?p.up:p.down; const w=0.08+qty/max*3.8;const y=1.2-i*0.41;
      return <group key={`${side}-${price}`} onClick={e=>{e.stopPropagation();onPrice(price);}} onPointerOver={()=>{document.body.style.cursor='pointer';}} onPointerOut={()=>{document.body.style.cursor='';}}>
        <mesh position={[sign*(0.2+w/2),y,-0.18-i*0.05]}>
          <boxGeometry args={[w,0.26,0.25+qty/max*0.8]}/><meshStandardMaterial color={color} transparent opacity={0.38} metalness={0.4} roughness={0.3}/>
        </mesh>
        <Label position={[sign*0.3,y,0.5]} align={side==='bids'?'right':'left'} size={compact?0.18:0.14} color={color}>{px(price)}</Label>
        <Label position={[sign*3.94,y,0.5]} align={side==='bids'?'left':'right'} size={compact?0.16:0.12}>{amt(qty)}</Label>
      </group>;
    }))}
    <Label position={[-3.95,-2.35,0]} align="left" size={0.12} color={p.metal}>{`BID DEPTH ${usd(s.bidDepth)}`}</Label>
    <Label position={[3.95,-2.35,0]} align="right" size={0.12} color={p.metal}>{`ASK DEPTH ${usd(s.askDepth)}`}</Label>
  </>;
}
function RecentTrades({book}:{book:Book}) {
  const p=useScenePalette();return <>{book.trades.slice(0,8).map((t,i)=><group key={t.id} position={[0,1.35-i*0.46,0]}><Label position={[-3.8,0,0]} align="left" color={t.side==='buy'?p.up:p.down} size={0.17}>{`${t.side.toUpperCase()} ${px(t.price)}`}</Label><Label position={[1,0,0]} size={0.16}>{amt(t.qty)}</Label><Label position={[3.8,0,0]} align="right" size={0.13} color={p.metal}>{new Date(t.time).toLocaleTimeString([],{hour12:false})}</Label></group>)}</>;
}
function Info({coin:c}:{coin:MarketCoin}) {
  const p=useScenePalette();const rows=[['Market cap',usd(c.market_cap)],['24h volume',usd(c.total_volume)],['ATH',px(c.ath)],['ATL',px(c.atl)],['Circulating',amt(c.circulating_supply)],['Total supply',amt(c.total_supply)],['Max supply',c.max_supply?amt(c.max_supply):'∞']];
  return <>{rows.map(([k,v],i)=><group key={k??i} position={[0,1.4-i*0.5,0]}><Label position={[-3.7,0,0]} size={0.16} color={p.metal} align="left">{k??''}</Label><Label position={[3.7,0,0]} size={0.17} align="right">{v??'—'}</Label></group>)}</>;
}
type OrderType='market'|'limit'|'stop_loss'|'take_profit';
function Ticket({coin,book,userId,usdtFree,assetFree,preset,full=false}:{coin:MarketCoin;book:Book;userId:string|undefined;usdtFree:number;assetFree:number;preset:number|null;full?:boolean}) {
  const p=useScenePalette();const qc=useQueryClient();const [side,setSide]=useState<'buy'|'sell'>('buy');const [type,setType]=useState<OrderType>('market');const [qty,setQty]=useState('');const [price,setPrice]=useState('');const [field,setField]=useState<'qty'|'price'>('qty');const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');
  useEffect(()=>{if(preset){setPrice(String(preset));setType('limit');setField('qty');}},[preset]);
  const protective=type==='stop_loss'||type==='take_profit';const effSide=protective?'sell':side;const q=Number(qty)||0;const pr=Number(price)||0;const s=bookStats(book);const walk=q>0?walkBook(effSide,q,book):null;
  const [now,setNow]=useState(Date.now());
  useEffect(()=>{const timer=window.setInterval(()=>setNow(Date.now()),1000);return()=>window.clearInterval(timer);},[]);
  const stale=now-book.at>BOOK_MAX_AGE_MS;
  const est=type==='limit'?pr:walk?.avgPrice??(effSide==='buy'?s.bestAsk:s.bestBid);const total=q*est;const invalid=stale||q<=0||(type!=='market'&&pr<=0)||(type==='market'&&!walk)||(effSide==='buy'?total*1.001>usdtFree:q>assetFree);
  const slippage=walk?Math.abs(walk.avgPrice/(effSide==='buy'?s.bestAsk:s.bestBid)-1)*100:0;
  useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.ctrlKey||e.metaKey||e.altKey||busy)return;const k=e.key==='Backspace'?'⌫':e.key;if(!/^[0-9.]$/.test(k)&&k!=='⌫')return;e.preventDefault();const setter=field==='qty'?setQty:setPrice;setter(v=>k==='.'&&v.includes('.')?v:editText(v,k).slice(0,18));};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);},[field,busy]);
  const submit=async()=>{
    if(invalid||busy)return;setBusy(true);setMessage('EXECUTING ON LIVE BOOK');
    try{
      if(!userId){
        const response=await fetch(`/api/public/book?${new URLSearchParams({symbol:coin.symbol,ref:String(coin.current_price),venue:book.venue})}`);
        if(!response.ok)throw new Error('LIVE PRICE REFRESH FAILED');
        const fresh=(await response.json() as {book:Book|null}).book;
        if(!fresh)throw new Error('NO LIVE BOOK / ORDER NOT PLACED');
        const result=placePaperOrder({assetId:coin.id,symbol:coin.symbol,venue:fresh.venue,side:effSide,type,qty:q,price:type==='limit'?pr:null,triggerPrice:protective?pr:null},fresh);
        setMessage(result.status==='filled'?`FILLED ${amt(q)} @ ${px(result.avg_fill_price)}`:result.status==='rejected'?result.reason??'REJECTED':'ORDER OPEN / AWAITING PRICE');
        if(result.status!=='rejected') setQty('');
      } else {
        const result=await placeOrder({data:{assetId:coin.id,symbol:coin.symbol,refPrice:coin.current_price,venue:book.venue,side:effSide,type,qty:q,price:type==='limit'?pr:null,triggerPrice:protective?pr:null}});
        setMessage(result.status==='filled'?`FILLED ${amt(q)} @ ${px(result.avg_fill_price)}`:result.status==='rejected'?result.reason??'REJECTED':'ORDER OPEN / AWAITING PRICE');setQty('');await qc.invalidateQueries({queryKey:['account',userId]});
      }
    }catch(error){setMessage(error instanceof Error?error.message:'ORDER FAILED');}finally{setBusy(false);}
  };
  const types:[OrderType,string][]=[['market','Market'],['limit','Limit'],['stop_loss','Stop'],['take_profit','Profit']];
  return <>
    <GlassPanel size={[full?9.2:8.2,12]} position={[0,-4.4,-0.35]} radius={0.1} depth={0.22}/>
    <Label position={[-3.5,0.5,0]} align="left" size={0.17} color={p.metal} width={4.1}>{userId?'ORDER EXECUTION':'PAPER / PRACTICE USDT'}</Label>
    <Label position={[3.5,0.5,0]} align="right" size={0.13} color={stale?p.down:p.up} width={2.7}>{stale?'FEED STALE':`${book.venue.toUpperCase()} LIVE`}</Label>
    <Control label="Buy" position={[-1.75,-0.25,0]} width={3.2} height={0.74} textSize={0.19} active={!protective&&side==='buy'} color={p.up} disabled={protective} onClick={()=>setSide('buy')}/>
    <Control label="Sell" position={[1.75,-0.25,0]} width={3.2} height={0.74} textSize={0.19} active={effSide==='sell'} color={p.down} onClick={()=>setSide('sell')}/>
    {types.map(([value,label],i)=><Control key={value} label={label} position={[(i-1.5)*1.78,-1.18,0]} width={1.58} height={0.64} textSize={0.15} active={type===value} onClick={()=>{setType(value);if(value!=='market'&&!price)setPrice(String(s.bestBid));}}/>)}
    <Control label="Amount" position={[-2.35,-2.08,0]} width={1.9} height={0.66} textSize={0.16} active={field==='qty'} onClick={()=>setField('qty')}/>
    <Label position={[3.35,-2.08,0.15]} align="right" size={0.3} width={4}>{qty||'0.00'}</Label>
    {type!=='market'&&<><Control label={protective?'Trigger':'Price'} position={[-2.35,-2.86,0]} width={1.9} height={0.64} textSize={0.16} active={field==='price'} onClick={()=>setField('price')}/><Label position={[3.35,-2.86,0.15]} size={0.23} width={4} align="right">{price||'0.00'}</Label></>}
    <group position={[-1.9,-3.75,0]}><Keyboard numeric onKey={key=>{const value=field==='qty'?qty:price;if(key==='.'&&value.includes('.'))return;const next=editText(value,key);if(next.length>18)return;if(field==='qty')setQty(next);else setPrice(next);}}/></group>
    {[0.25,0.5,0.75,1].map((f,i)=><Control key={f} label={`${f*100}%`} position={[1.3+(i%2)*1.55,-3.75-Math.floor(i/2)*0.86,0]} width={1.34} height={0.66} textSize={0.16} onClick={()=>{const max=effSide==='buy'?usdtFree/1.001/(type==='limit'&&pr?pr:s.bestAsk||1):assetFree;setQty(String(Number((max*f).toPrecision(6))));}}/>)}
    <Label position={[3.5,-5.25,0]} align="right" size={0.13} color={p.metal} width={3.6}>{`FREE ${amt(effSide==='buy'?usdtFree:assetFree)} ${effSide==='buy'?'USDT':coin.symbol.toUpperCase()}`}</Label>
    <Label position={[-3.5,-6.55,0]} align="left" size={0.15} color={p.up} width={3.35}>{`BID ${px(s.bestBid)}`}</Label>
    <Label position={[3.5,-6.55,0]} align="right" size={0.15} color={p.down} width={3.35}>{`ASK ${px(s.bestAsk)}`}</Label>
    <Label position={[-3.5,-7.15,0]} align="left" size={0.13} color={p.metal} width={3.4}>{`AVG ${px(est)} / ${slippage.toFixed(3)}% IMPACT`}</Label>
    <Label position={[3.5,-7.15,0]} align="right" size={0.13} color={p.metal} width={3.4}>{`TOTAL ${amt(total)} / FEE ${amt(total*0.001)}`}</Label>
    <Control label={busy?'Executing':protective?'Set trigger':`Execute ${effSide}`} position={[0,-8,0]} width={7} height={0.9} textSize={0.22} color={effSide==='buy'?p.up:p.down} active disabled={busy||invalid} onClick={()=>void submit()}/>
    <Label position={[0,-9.15,0]} size={0.16} width={7.5} color={message.startsWith('FILLED')?p.up:stale?p.down:p.paper}>{message||(stale?'WAITING FOR LIVE PRICE REFRESH':q>0&&invalid?'CHECK BALANCE, PRICE OR BOOK DEPTH':`SPREAD ${s.spreadPct.toFixed(3)}% / FEE 0.1%`)}</Label>
  </>;
}
