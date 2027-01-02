import {lazy,Suspense,useState,useEffect,useMemo,useRef,type CSSProperties,type PointerEvent} from 'react'
import {ArrowLeftRight,Download,Search,ChevronRight,Plus,X,SlidersHorizontal,ArrowUpRight,RefreshCw,Award,Eye,Glasses,Activity} from 'lucide-react'
import {
  AnimNum,card,colors,DNA_DIMS,Emblem,fmtDelta,fmtHeight,fmtMoney,fmtWeight,InfoTip,isReducedMotion,
  Portrait,outlook,fmt,label,pct,post,ReviewButton,rosterYears,statList,teams,useAtlas,useFile,
  Waiting,TierBadge,tierAt,tierLabels,type Path,type Profile,type Row,type Season
} from './data'
import type {FgZone,PassingMetrics} from './stadium3d'

const Stadium3D = lazy(()=>import('./stadium3d').then(m=>({default:m.Stadium3D})))

const compareColors=['var(--mint)','var(--gold)','var(--sky)']
const TIER_ODD_KEYS:[string,string,string][]=[
  ['Superstar','超级巨星','tier-seg-5'],
  ['Star','球星','tier-seg-4'],
  ['Pro Bowl','明星级','tier-seg-3'],
  ['Starter','首发','tier-seg-2'],
  ['Reserve','替补','tier-seg-1'],
  ['Out','离队','tier-seg-0']
]
const FG_BUCKETS:[string,string,string,number][]=[
  ['0–19','fg_made_0_19','fg_missed_0_19',18],
  ['20–29','fg_made_20_29','fg_missed_20_29',25],
  ['30–39','fg_made_30_39','fg_missed_30_39',35],
  ['40–49','fg_made_40_49','fg_missed_40_49',45],
  ['50–59','fg_made_50_59','fg_missed_50_59',54],
  ['60+','fg_made_60_','fg_missed_60_',62]
]

function fmtRate(value?:number|null, decimals=1):string{
  if(value==null||!Number.isFinite(value))return '—'
  const scaled=Math.abs(value)<=1.0001?value*100:value
  return fmt(scaled,decimals)+'%'
}

function fmtSigned(value?:number|null, decimals=2, suffix=''):string{
  if(value==null||!Number.isFinite(value))return '—'
  return fmtDelta(value,decimals,suffix)
}

function Helmet({row}:{row:Pick<Row,'team'|'number'>}){
  const paint=colors[row.team]||'#3e8493'
  return <svg className="helmet" viewBox="0 0 380 250" aria-hidden="true">
    <defs>
      <radialGradient id="paint" cx="64%" cy="15%" r="83%">
        <stop stopColor="#fff" stopOpacity=".58"/><stop offset=".32" stopColor={paint}/><stop offset=".73" stopColor="#000" stopOpacity=".14"/><stop offset="1" stopColor="#02070e" stopOpacity=".81"/>
      </radialGradient>
      <linearGradient id="steel" x2="0" y2="1"><stop stopColor="#f9fafb"/><stop offset=".42" stopColor="#bbc6d1"/><stop offset="1" stopColor="#626e78"/></linearGradient>
      <linearGradient id="glass" x2=".3" y2="1"><stop stopColor="#030a10"/><stop offset=".36" stopColor="#425365"/><stop offset=".5" stopColor="#142234"/><stop offset="1" stopColor="#030711"/></linearGradient>
      <path id="shell" d="M55 141C49 64 101 17 171 14C239 10 296 49 301 108L258 120L227 119L211 149L217 196L184 220L133 200L80 188Q64 181 55 141"/>
    </defs>
    <g transform="translate(378 5) scale(-1 1) rotate(-5 185 120)">
      <path d="M141 195L202 219L242 183L256 145L301 126L296 94L193 99Z" fill="#020611" stroke="#273244" strokeWidth="6"/>
      <path d="M212 115L289 99L295 137L241 155L213 151Z" fill="url(#glass)" stroke="#060c14" strokeWidth="5"/>
      <use href="#shell" fill={paint}/><use href="#shell" fill="url(#paint)" stroke="#fff" strokeOpacity=".2"/>
      <path d="M171 14Q248 21 270 109L283 108Q258 25 189 14" fill="#fff" opacity=".75"/>
      <path d="M74 82Q105 20 181 22Q119 29 74 82" fill="white" opacity=".48"/>
      <path d="M66 140Q70 180 97 185L135 192M211 199L198 173L200 135L216 111L255 111" fill="none" stroke="#000" strokeOpacity=".39" strokeWidth="4"/>
      <g fill="#10151e"><rect x="154" y="43" width="28" height="7" rx="3" transform="rotate(-14 154 43)"/><rect x="193" y="37" width="18" height="6" rx="3"/><circle cx="170" cy="170" r="12" stroke={paint} strokeWidth="5"/></g>
      <text transform="translate(136 143) scale(-1 1) skewX(-8)" textAnchor="middle" fontFamily="Arial Black,Arial,sans-serif" fontWeight="1000" fontSize="75" letterSpacing="-5" fill="#fff" opacity=".95">{Number(row.number)||row.team}</text>
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d="M249 117L265 166L329 165M189 179L310 202L348 189L350 161L261 164L222 149L186 155M242 161L273 223L323 225L342 195M317 166L308 219M265 207L327 218" stroke="#111824" strokeWidth="11"/>
        <path d="M249 117L265 166L329 165M189 179L310 202L348 189L350 161L261 164L222 149L186 155M242 161L273 223L323 225L342 195M317 166L308 219M265 207L327 218" stroke="url(#steel)" strokeWidth="7"/>
      </g>
      <g fill="#edf2f5" stroke="#404d60" strokeWidth="3"><circle cx="190" cy="156" r="7"/><circle cx="205" cy="182" r="7"/><rect x="240" y="109" width="18" height="13" rx="3"/></g>
    </g>
  </svg>
}

export function Player({leaders}:{leaders:Row[]}){
  const {data,current,tr,cn,open,initialTeam,initialYear}=useAtlas()
  const [query,setQuery]=useState('')
  const [team,setTeam]=useState(initialTeam||'')
  const [pos,setPos]=useState('')
  const [year,setYear]=useState(initialYear&&initialYear<=data.end?String(initialYear):'')
  const [tierFilter,setTierFilter]=useState('')
  const [count,setCount]=useState(60)
  const {value,error}=useFile<Record<string,Profile>>('players/'+current.unit)
  const profile=value?.[current.id]
  const choices=useMemo(()=>[...new Set(leaders.flatMap(row=>row.teams.flat()))].sort(),[leaders])
  const rows=useMemo(()=>{
    const filtered=leaders.filter(row=>row.name.toLowerCase().includes(query.trim().toLowerCase())&&
      row.years.some((season,index)=>(year?season===Number(year):!tierFilter||season===row.last)&&(!pos||row.roles[index]===pos||row.returns[pos]?.includes(season))&&(!team||row.teams[index].includes(team)))&&
      (!tierFilter||(tierFilter==='rookie'?!!tierAt(row,Number(year)).rookie:tierAt(row,Number(year)).level===Number(tierFilter))))
    if(year||tierFilter==='rookie')filtered.sort((left,right)=>{
      const a=tierAt(left,Number(year)),b=tierAt(right,Number(year))
      return (tierFilter==='rookie'?(a.rookie! - b.rookie!):b.level-a.level)||(b.percentile??-1)-(a.percentile??-1)||left.name.localeCompare(right.name)
    })
    return filtered
  },[query,pos,team,year,tierFilter,leaders])
  const shown=rows.slice(0,count)
  if(!query&&!team&&!pos&&!year&&!tierFilter){
    const index=shown.findIndex(row=>row.id===current.id)
    if(index>=0)shown.splice(index,1)
    shown.unshift(current)
  }
  const hasFilters=!!(pos||team||year||tierFilter)
  function clearAll(){
    setPos('');setTeam('');setYear('');setQuery('');setTierFilter('');setCount(60)
  }
  return <div className="explore">
    <section className="directory">
      <div className="filters">
        <div className="line"><h2>{tr('Players','球员')}</h2><span className="count">{fmt(rows.length)}</span></div>
        <label className="field">
          <Search/>
          <input value={query} onChange={event=>setQuery(event.target.value)} placeholder={tr('Filter by name','按姓名筛选')}/>
          {query&&<button type="button" className="field-clear" aria-label={tr('Clear search','清除搜索')} onClick={()=>setQuery('')}><X size={14}/></button>}
        </label>
        <div className="filterline">
          <select aria-label={tr('Position','位置')} value={pos} onChange={event=>setPos(event.target.value)}><option value="">{tr('All positions','位置')}</option>{Object.keys(data.roles).map(role=><option key={role}>{role}</option>)}</select>
          <select aria-label={tr('Team','球队')} value={team} onChange={event=>setTeam(event.target.value)}><option value="">{tr('Team','球队')}</option>{choices.map(key=><option key={key}>{key}</option>)}</select>
          <select aria-label={tr('Season','赛季')} value={year} onChange={event=>setYear(event.target.value)}><option value="">{tr('Year','赛季')}</option>{data.boards.filter(season=>season<=data.end).map(season=><option key={season}>{season}</option>)}</select>
        </div>
        <select aria-label={tr('Player hierarchy','球员等级')} value={tierFilter} onChange={event=>{setTierFilter(event.target.value);setCount(60)}}>
          <option value="">{tr('Production & workload tiers','产量与工作量等级')}</option>
          <option value="rookie">{tr('Rookie ladder','新秀榜')}</option>
          {[5,4,3,2,1,0].map(level=><option key={level} value={level}>{tierLabels[level][cn?1:0]}</option>)}
        </select>
        {hasFilters&&<div className="filter-chips">
          {pos&&<button type="button" className="chip" onClick={()=>setPos('')}>{pos}<X size={12}/></button>}
          {team&&<button type="button" className="chip" onClick={()=>setTeam('')}>{team}<X size={12}/></button>}
          {year&&<button type="button" className="chip" onClick={()=>setYear('')}>{year}<X size={12}/></button>}
          {tierFilter&&<button type="button" className="chip" onClick={()=>setTierFilter('')}>{tierFilter==='rookie'?tr('Rookie ladder','新秀榜'):tierLabels[Number(tierFilter)][cn?1:0]}<X size={12}/></button>}
          <button type="button" className="chip" onClick={clearAll}>{tr('Clear all','清空全部')}</button>
        </div>}
      </div>
      <div className="scrollrows">{shown.map(row=>{
        const season=year?row.years.indexOf(Number(year)):row.years.length-1
        const statPreview=!year&&row.value!=null&&row.value>0?fmt(row.value):row.years.length+tr('Y','季')
        return <button key={row.id} className={'playerrow '+(row.id===current.id?'on':'')} onClick={()=>open(row.id)}>
          <Emblem row={row} team={year?team||row.teams[season][0]:row.team}/><span className="player-meta"><strong>{row.name}</strong><small>{row.roles[season]} · {row.teams[season].join('/')} · {row.years[season]}</small><TierBadge tier={tierAt(row,Number(year))} compact/></span><span className="player-stat">{statPreview}</span><ChevronRight/>
        </button>
      })}
      {rows.length>count&&<button className="more" onClick={()=>setCount(count+60)}>{tr('Show more','显示更多')}</button>}
      {!rows.length&&<button onClick={clearAll}>{tr('No results · Clear filters','无匹配 · 清空筛选')}</button>}</div>
    </section>
    {profile&&profile.version===data.version?<Detail key={profile.id} profile={profile} year={Number(year)} team={team}/>:<Waiting error={error||!!value}/>}
  </div>
}

type CurvePoint = {
  year:number
  point:number|null
  low?:number
  high?:number
  roster?:number
  base?:number
  isFuture:boolean
}

type CompOverlay = {
  name:string
  points:(number|null)[]
  onClear:()=>void
}

function Curve({profile,path,baseline,horizon,metric,component,full,overlay}:{
  profile:Profile;path:number[][];baseline?:number[][];horizon:number;metric:string;component:number;full:boolean;overlay?:CompOverlay
}){
  const {cn,tr}=useAtlas()
  const [hoverIdx,setHoverIdx]=useState<number|null>(null)
  const survival=metric==='roster'
  const rawHistory=full?profile.history:profile.history.slice(-6)
  const history:CurvePoint[]=rawHistory.map(row=>({
    year:row.year,
    point:survival?row.active:(row.stats[metric]??null),
    roster:row.active,
    isFuture:false
  }))
  const base=history.at(-1)!
  const futureTarget:CurvePoint[]=path.slice(0,horizon).map((line,index)=>{
    const baseLine=baseline?.[index]
    const pt=survival?line[0]:(line[component]??line[2])
    const bPt=baseLine?(survival?baseLine[0]:(baseLine[component]??baseLine[2])):undefined
    return {
      year:base.year+index+1,
      point:pt,
      low:line[1],
      high:line[3],
      roster:line[0],
      base:bPt,
      isFuture:true
    }
  })
  const morphKey=`${profile.id}|${metric}|${full}|${horizon}|${component}`
  const targetSig=futureTarget.map(p=>`${p.point??''},${p.low??''},${p.high??''},${p.roster??''}`).join(';')
  const [future,setFuture]=useState<CurvePoint[]>(futureTarget)
  const prevFutureRef=useRef<{key:string;pts:CurvePoint[]}>({key:morphKey,pts:futureTarget})
  useEffect(()=>{
    const prev=prevFutureRef.current
    if(isReducedMotion()||prev.key!==morphKey||prev.pts.length!==futureTarget.length){
      prevFutureRef.current={key:morphKey,pts:futureTarget}
      setFuture(futureTarget)
      return
    }
    const fromPts=prev.pts
    let raf=0
    const start=performance.now()
    const duration=380
    const lerp=(a:number|undefined|null,b:number|undefined|null,t:number):number|undefined=>{
      if(b==null)return undefined
      if(a==null)return b
      return a+(b-a)*t
    }
    const tick=(now:number)=>{
      const raw=Math.min(1,(now-start)/duration)
      const e=1-Math.pow(1-raw,3)
      const next=futureTarget.map((tp,i)=>({
        ...tp,
        point:lerp(fromPts[i]?.point,tp.point,e)??null,
        low:lerp(fromPts[i]?.low,tp.low,e),
        high:lerp(fromPts[i]?.high,tp.high,e),
        roster:lerp(fromPts[i]?.roster,tp.roster,e)
      }))
      prevFutureRef.current={key:morphKey,pts:raw>=1?futureTarget:next}
      setFuture(raw>=1?futureTarget:next)
      if(raw<1)raf=requestAnimationFrame(tick)
    }
    raf=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(raf)
  },[morphKey,targetSig])
  const activeFuture=isReducedMotion()||prevFutureRef.current.key!==morphKey?futureTarget:future
  const values=[...history,...activeFuture]
  const overlayVals=overlay?overlay.points.slice(0,values.length):[]
  const hasOverlay=overlayVals.some(v=>v!=null)
  const showBaseline=!!baseline&&activeFuture.some(item=>item.base!=null&&item.point!=null&&Math.abs(item.point-item.base)>(survival?0.001:0.05))
  const max=survival?1:Math.max(
    1,
    ...values.map(row=>row.point||0),
    ...activeFuture.map(row=>row.high||0),
    ...futureTarget.map(row=>row.high||0),
    ...activeFuture.map(row=>row.base||0),
    ...overlayVals.map(v=>v||0)
  )
  const tick=survival?.25:Math.max(1,Math.ceil(max/4/Math.pow(10,Math.floor(Math.log10(max/4))))*Math.pow(10,Math.floor(Math.log10(max/4))))
  const xpos=(index:number)=>59+(index/Math.max(values.length-1,1))*651
  const ypos=(val:number)=>200-(Math.max(0,val)/(tick*4))*177
  const start=history.length-1
  const linePath=(list:Array<{point:number|null}>,offset:number)=>list.map((row,index)=>row.point==null?'':((index&&list[index-1].point!=null?'L':'M')+xpos(offset+index)+' '+ypos(row.point))).join(' ')
  const band=(base.point==null?'':xpos(start)+','+ypos(base.point)+' ')+
    activeFuture.map((row,index)=>xpos(index+start+1)+','+ypos(row.high??row.point??0)).concat(
      activeFuture.map((row,index)=>xpos(index+start+1)+','+ypos(row.low??row.point??0)).reverse()
    ).join(' ')
  const highStroke=activeFuture.length&&base.point!=null?`M${xpos(start)} ${ypos(base.point)} `+activeFuture.map((row,index)=>`L${xpos(index+start+1)} ${ypos(row.high??row.point??0)}`).join(' '):''
  const lowStroke=activeFuture.length&&base.point!=null?`M${xpos(start)} ${ypos(base.point)} `+activeFuture.map((row,index)=>`L${xpos(index+start+1)} ${ypos(row.low??row.point??0)}`).join(' '):''
  const obsIndices=history.map((row,index)=>row.point!=null?index:-1).filter(i=>i>=0)
  const obsArea=obsIndices.length>1?`M${xpos(obsIndices[0])} 200 `+obsIndices.map(i=>`L${xpos(i)} ${ypos(history[i].point!)}`).join(' ')+` L${xpos(obsIndices[obsIndices.length-1])} 200 Z`:''
  const baseLinePath=showBaseline?linePath([{point:base.point},...activeFuture.map(row=>({point:row.base??null}))],start):''
  const overlayPath=hasOverlay?linePath(overlayVals.map(point=>({point})),0):''
  const formatVal=(point:number)=>survival?pct(point):fmt(point,1)
  const hovered=hoverIdx!=null?values[hoverIdx]:null
  const hoveredComp=hoverIdx!=null&&hasOverlay?overlayVals[hoverIdx]??null:null
  const hoverPct=hoverIdx!=null?(xpos(hoverIdx)/740)*100:0
  const hoverRight=hoverPct>62
  function onMove(event:PointerEvent<SVGSVGElement>){
    const rect=event.currentTarget.getBoundingClientRect()
    const svgX=((event.clientX-rect.left)/Math.max(rect.width,1))*740
    let best=0,bestDist=Infinity
    for(let i=0;i<values.length;i++){
      const dist=Math.abs(xpos(i)-svgX)
      if(dist<bestDist){bestDist=dist;best=i}
    }
    setHoverIdx(best)
  }
  const delta=hovered?.isFuture&&showBaseline&&hovered.point!=null&&hovered.base!=null?hovered.point-hovered.base:null
  const labelEvery=values.length<=12?1:Math.ceil(values.length/10)
  return <div className="chartframe">
    <div className="chartwrap">
      <svg className="curve" viewBox="0 0 740 240" role="img" aria-label={label(metric,cn)} onPointerMove={onMove} onPointerLeave={()=>setHoverIdx(null)}>
        <defs>
          <linearGradient id="range" x2="0" y2="1"><stop stopColor="var(--gold)" stopOpacity=".27"/><stop offset="1" stopColor="var(--gold)" stopOpacity=".02"/></linearGradient>
          <linearGradient id="obsArea" x2="0" y2="1"><stop stopColor="var(--mint)" stopOpacity=".24"/><stop offset="1" stopColor="var(--mint)" stopOpacity=".01"/></linearGradient>
        </defs>
        {[0,1,2,3,4].map(index=><g key={index}><path d={'M59 '+ypos(tick*index)+' H710'} stroke="var(--line)" strokeDasharray="4 5"/><text x="45" y={ypos(tick*index)+5} textAnchor="end">{formatVal(tick*index)}</text></g>)}
        {obsArea&&<path className="curve-band" key={'oa-'+morphKey} d={obsArea} fill="url(#obsArea)"/>}
        {!survival&&component===2&&<>
          <polygon className="curve-band" points={band} fill="url(#range)"/>
          {highStroke&&<path d={highStroke} fill="none" stroke="var(--gold)" strokeOpacity=".42" strokeWidth="1.2" strokeDasharray="3 4"/>}
          {lowStroke&&<path d={lowStroke} fill="none" stroke="var(--gold)" strokeOpacity=".42" strokeWidth="1.2" strokeDasharray="3 4"/>}
        </>}
        <line x1={xpos(start)} x2={xpos(start)} y1={18} y2={200} stroke="#718197" strokeDasharray="4 4"/>
        <text x={xpos(start)} y={12} textAnchor="middle" fill="#8b9ab0" fontSize="10" fontWeight="600">{tr('Now','当前')}</text>
        {showBaseline&&baseLinePath&&<path d={baseLinePath} fill="none" stroke="var(--muted,#8b9ab0)" strokeOpacity=".65" strokeWidth="2.1" strokeDasharray="4 4"/>}
        {hasOverlay&&overlayPath&&<>
          <path d={overlayPath} fill="none" stroke="var(--sky)" strokeWidth="2.5" strokeDasharray="5 4" strokeLinejoin="round"/>
          {overlayVals.map((val,idx)=>val!=null&&<circle key={'ov-'+idx} cx={xpos(idx)} cy={ypos(val)} r={hoverIdx===idx?5.2:3.2} fill="var(--sky)" stroke="var(--panel)" strokeWidth="1.6"/>)}
        </>}
        <path key={'obs-'+morphKey} className="curve-obs" pathLength={100} d={linePath(history,0)} fill="none" stroke="var(--mint)" strokeWidth="3.3" strokeLinejoin="round"/>
        <path className="curve-proj" d={linePath([base,...activeFuture],start)} fill="none" stroke="var(--gold)" strokeWidth="3.3" strokeDasharray="8 5"/>
        {base.point!=null&&<circle className="curve-beacon" cx={xpos(start)} cy={ypos(base.point)} r="5.5" fill="none" stroke="var(--mint)" strokeWidth="2"/>}
        {hoverIdx!=null&&<line className="chart-guide" x1={xpos(hoverIdx)} x2={xpos(hoverIdx)} y1={18} y2={200}/>}
        {values.map((row,index)=>{
          const isHot=hoverIdx===index
          return <g key={row.year}>
            {isHot&&row.point!=null&&<circle cx={xpos(index)} cy={ypos(row.point)} r="10" fill={index<=start?'var(--mint)':'var(--gold)'} opacity=".22"/>}
            {row.point!=null&&<circle cx={xpos(index)} cy={ypos(row.point)} r={isHot?6.8:4.4} stroke="var(--panel)" strokeWidth="2" fill={index<=start?'var(--mint)':'var(--gold)'}><title>{row.year} · {formatVal(row.point)}</title></circle>}
            {(index%labelEvery===0||index===values.length-1||index===start)&&<text x={xpos(index)} y="226" textAnchor="middle">{row.year}</text>}
          </g>
        })}
      </svg>
      {hovered&&<div className="chart-tooltip" style={hoverRight?{right:`${Math.max(4,100-hoverPct+2)}%`,left:'auto'}:{left:`${Math.min(68,Math.max(4,hoverPct+2))}%`}}>
        <strong>{hovered.year} · {hovered.isFuture?tr('Forecast','预测'):tr('Observed','实际')}</strong>
        <div>{label(metric,cn)}: <b>{hovered.point!=null?formatVal(hovered.point):'—'}</b></div>
        {hovered.isFuture&&!survival&&component===2&&hovered.low!=null&&hovered.high!=null&&<div className="chart-tooltip-band">{tr('10–90%','10–90%')} · {fmt(hovered.low,1)} – {fmt(hovered.high,1)}</div>}
        {hovered.roster!=null&&!survival&&<div>{tr('Roster %','留队概率')}: <b>{pct(hovered.roster)}</b></div>}
        {hoveredComp!=null&&overlay&&<div style={{color:'var(--sky)'}}>{overlay.name}: <b>{formatVal(hoveredComp)}</b></div>}
        {delta!=null&&<div className={'delta-pill '+(delta>0?'is-up':delta<0?'is-down':'is-flat')}>{tr('vs Base','较基准')} {survival?fmtDelta(delta*100,1,'%'):fmtDelta(delta,1)}</div>}
      </div>}
    </div>
    <div className="legend">
      <span>{tr('Observed','实际')}</span>
      <span>{tr('Projection','预测')}</span>
      {!survival&&component===2&&<span>{tr('10–90% range','10–90% 区间')}<InfoTip term="range"/></span>}
      {showBaseline&&<span>{tr('Baseline','基准线')}</span>}
      {overlay&&<button type="button" className="chip" onClick={overlay.onClear} title={tr('Clear historical comp overlay','移除历史模板叠加')}>
        <i style={{display:'inline-block',width:10,height:3,background:'var(--sky)',borderRadius:2}}/>{overlay.name}{!hasOverlay&&' ('+tr('no overlap','无同龄交集')+')'}<X size={12}/>
      </button>}
    </div>
  </div>
}

function FgZoneDiagram({season}:{season:Season}){
  const {tr}=useAtlas()
  const [hoverIdx,setHoverIdx]=useState<number|null>(null)
  const zones:FgZone[]=FG_BUCKETS.map(([lbl,mKey,missKey,dist])=>{
    const made=season.stats[mKey]??0
    const missed=season.stats[missKey]??0
    return {label:lbl,made,att:made+missed,dist}
  })
  const anyBucket=zones.some(z=>z.att>0)
  return <div className="fg-diagram">
    <div className="line">
      <strong>{tr('Field-goal range zones','射门距离分区命中率')}</strong>
      <small>{season.year} · {anyBucket?zones.reduce((s,z)=>s+z.made,0)+'/'+zones.reduce((s,z)=>s+z.att,0):tr('No bucket splits','无分区记录')}</small>
    </div>
    <svg viewBox="0 0 560 154" role="img" aria-label={tr('Field goal make rate by distance','各距离射门命中率')}>
      <rect x="0" y="0" width="560" height="154" rx="10" fill="color-mix(in srgb, var(--mint) 8%, var(--panel))"/>
      {/* Endzone & uprights */}
      <rect x="498" y="0" width="62" height="154" rx="8" fill="color-mix(in srgb, var(--gold) 12%, var(--panel))"/>
      <line x1="498" y1="0" x2="498" y2="154" stroke="var(--line)" strokeWidth="1.5"/>
      <path d="M532 48 L532 106 M532 77 L544 77 M544 58 L544 96" stroke="var(--gold)" strokeWidth="3" strokeLinecap="round"/>
      {zones.map((z,idx)=>{
        const x=16+idx*79
        const rate=z.att>0?z.made/z.att:null
        const barH=rate!=null?Math.max(8,rate*78):6
        const tone=rate==null?'var(--line)':rate>=0.85?'var(--good)':rate>=0.7?'var(--mint)':rate>=0.5?'var(--gold)':'var(--bad)'
        const hot=hoverIdx===idx
        return <g key={z.label} onMouseEnter={()=>setHoverIdx(idx)} onMouseLeave={()=>setHoverIdx(null)} style={{cursor:'pointer'}}>
          <rect x={x} y="14" width="70" height="106" rx="8" fill={hot?'var(--hover)':'var(--field)'} stroke={hot?'var(--gold)':'var(--line)'} strokeWidth={hot?1.6:1}/>
          <rect x={x+14} y={108-barH} width="42" height={barH} rx="5" fill={tone} opacity={rate==null?.4:.9}/>
          <text x={x+35} y="32" textAnchor="middle" fill="var(--text)" fontSize="12" fontWeight="750">{rate!=null?Math.round(rate*100)+'%':'—'}</text>
          <text x={x+35} y="136" textAnchor="middle" fill="var(--muted)" fontSize="11" fontWeight="650">{z.label} yd</text>
          <text x={x+35} y="149" textAnchor="middle" fill="var(--muted)" fontSize="10">{z.att>0?`${z.made}/${z.att}`:'0/0'}</text>
        </g>
      })}
    </svg>
  </div>
}

type TrackCard = {title:string; value:string; sub?:string; tip?:Parameters<typeof InfoTip>[0]['term']}

function TrackingLab({profile,row,selectedYear,club}:{profile:Profile;row:Row;selectedYear:number;club:string}){
  const {tr,cn,units}=useAtlas()
  const [seasonYear,setSeasonYear]=useState(selectedYear)
  const [show3d,setShow3d]=useState(false)
  useEffect(()=>{setSeasonYear(selectedYear)},[selectedYear])
  const season=profile.history.find(s=>s.year===seasonYear)??profile.history.at(-1)!
  const pos=season.pos
  const st=season.stats
  const ngs=season.ngs
  const adv=season.adv

  const isQb=pos==='QB'
  const isRec=['WR','TE'].includes(pos)
  const isRb=['RB','FB'].includes(pos)
  const isDef=['EDGE','DT','DL','LB','CB','S','DB'].includes(pos)
  const isK=pos==='K'
  const isP=pos==='P'
  const isOlSt=!isQb&&!isRec&&!isRb&&!isDef&&!isK&&!isP

  const fgZones:FgZone[]=useMemo(()=>FG_BUCKETS.map(([lbl,mKey,missKey,dist])=>{
    const made=st[mKey]??0
    const missed=st[missKey]??0
    return {label:lbl,made,att:made+missed,dist}
  }),[st])

  const passingMetrics:PassingMetrics=useMemo(()=>({
    adot:ngs?.iay??adv?.adot??null,
    airYards:st.passing_air_yards??null,
    yac:st.passing_yards_after_catch??null,
    cpoe:ngs?.cpoe??st.passing_cpoe??null,
    epa:st.passing_epa??null,
    compPct:st.attempts&&st.completions!=null?st.completions/st.attempts:null,
    attempts:st.attempts??null
  }),[st,ngs,adv])

  const cards:TrackCard[]=(()=>{
    if(isQb){
      const dropbacks=(st.attempts??0)+(st.sacks_suffered??0)
      const epaPerPlay=st.passing_epa!=null&&dropbacks>0?st.passing_epa/dropbacks:null
      const cpoeVal=ngs?.cpoe??st.passing_cpoe
      return [
        {title:tr('EPA / dropback','每档传球 EPA'),value:fmtSigned(epaPerPlay,2),sub:st.passing_epa!=null?`${tr('Total','总计')} ${fmtSigned(st.passing_epa,1)} · ${fmt(dropbacks)} DB`:tr('No EPA data','无 EPA 数据'),tip:'epa'},
        {title:tr('CPOE','超预期传球率'),value:fmtSigned(cpoeVal,1,'%'),sub:st.attempts&&st.completions!=null?`${fmt(st.completions)}/${fmt(st.attempts)} (${pct(st.completions/st.attempts)})`:undefined,tip:'cpoe'},
        {title:tr('Air Yards / YAC','空中码 / 接后推进'),value:`${fmt(st.passing_air_yards)} / ${fmt(st.passing_yards_after_catch)}`,sub:`PACR ${fmt(st.pacr,2)} · IAY ${fmt(ngs?.iay,1)}`},
        {title:tr('Pocket & Release','口袋与出手时间'),value:adv?.pocket!=null?`${fmt(adv.pocket,2)}s`:ngs?.ttt!=null?`${fmt(ngs.ttt,2)}s`:'—',sub:`TTT ${ngs?.ttt!=null?fmt(ngs.ttt,2)+'s':'—'} · ${tr('Scrambles','逃逸')} ${fmt(adv?.scrambles)}`},
        {title:tr('Pressure & On-Target','受压与精准率'),value:`${fmtRate(adv?.press_pct)} / ${fmtRate(adv?.on_tgt)}`,sub:`${tr('Bad throw','失准')} ${fmtRate(adv?.bad_pct)} · ${tr('Agg%','强传')} ${fmtRate(ngs?.agg)}`},
        {title:tr('Play-Action & Explosives','假跑与大码数'),value:`${fmt(adv?.pa_att)} PA · ${fmt(adv?.rpo)} RPO`,sub:`20+ yd: ${fmt(st.passing_20)} · 40+ yd: ${fmt(st.passing_40)}`}
      ]
    }
    if(isRec){
      const epaPerTgt=st.receiving_epa!=null&&st.targets?st.receiving_epa/st.targets:null
      return [
        {title:tr('Target / Air Share','目标 / 空中码占比'),value:`${fmtRate(st.target_share)} / ${fmtRate(st.air_yards_share??ngs?.ay_share)}`,sub:`${fmt(st.targets)} ${label('targets',cn)} · ${fmt(st.receptions)} ${label('receptions',cn)}`},
        {title:tr('WOPR & RACR','加权机会与转化'),value:fmt(st.wopr,2),sub:`RACR ${fmt(st.racr,2)} · ${tr('1st downs','首攻')} ${fmt(st.receiving_first_downs)}`,tip:'wopr'},
        {title:tr('Receiving EPA','接球 EPA'),value:fmtSigned(st.receiving_epa,1),sub:epaPerTgt!=null?`${fmtSigned(epaPerTgt,2)} / ${tr('target','目标')}`:undefined,tip:'epa'},
        {title:tr('Separation & Cushion','摆脱与防守间距'),value:ngs?.sep!=null?`${fmt(ngs.sep,2)} yd`:'—',sub:`${tr('Cushion','间距')} ${ngs?.cush!=null?fmt(ngs.cush,2)+' yd':'—'}`},
        {title:tr('aDOT & YACOE','目标深度与接后超预期'),value:adv?.adot!=null?`${fmt(adv.adot,1)} yd`:ngs?.iay!=null?`${fmt(ngs.iay,1)} yd`:'—',sub:`YACOE ${fmtSigned(ngs?.yacoe,2)} · YAC ${fmt(st.receiving_yards_after_catch)}`},
        {title:tr('Hands & Contact','稳健度与对抗'),value:fmtRate(adv?.drop_pct),sub:`${tr('Broken tkl','挣脱擒抱')} ${fmt(adv?.brk_tkl)} · 20+: ${fmt(st.receiving_20)}`}
      ]
    }
    if(isRb){
      const epaPerCar=st.rushing_epa!=null&&st.carries?st.rushing_epa/st.carries:null
      return [
        {title:tr('Rushing EPA','冲球 EPA'),value:fmtSigned(st.rushing_epa,1),sub:epaPerCar!=null?`${fmtSigned(epaPerCar,2)} / ${tr('carry','冲球')}`:undefined,tip:'epa'},
        {title:tr('RYOE / att (NGS)','每次冲球超预期码'),value:fmtSigned(ngs?.ryoe,2),sub:`${tr('Efficiency','效率比')} ${fmt(ngs?.eff,2)} · TLOS ${ngs?.tlos!=null?fmt(ngs.tlos,2)+'s':'—'}`},
        {title:tr('8+ Box Rate','8 人防箱面对率'),value:fmtRate(ngs?.box8),sub:`${tr('Rush % over exp.','超预期率')} ${fmtRate(ngs?.roep)}`},
        {title:tr('Before / After Contact','接触前后码数'),value:`${fmt(adv?.ybc,2)} / ${fmt(adv?.yac,2)}`,sub:`${tr('Broken tackles','挣脱擒抱')} ${fmt(adv?.brk_tkl)}`},
        {title:tr('Explosives & Security','爆发冲球与护球'),value:`10+: ${fmt(st.rushing_10)} · 20+: ${fmt(st.rushing_20)}`,sub:`${tr('1st downs','首攻')} ${fmt(st.rushing_first_downs)} · ${tr('Fum lost','掉球')} ${fmt(st.rushing_fumbles_lost)}`},
        {title:tr('Receiving Impact','接球贡献'),value:fmtSigned(st.receiving_epa,1),sub:`${tr('Target share','目标占比')} ${fmtRate(st.target_share)} · ${fmt(st.receiving_yards)} yd`}
      ]
    }
    if(isDef){
      return [
        {title:tr('Pass-Rush Disruption','冲传施压'),value:`${fmt(adv?.prss)} ${tr('prss','施压')}`,sub:`${tr('Hurries','仓促')} ${fmt(adv?.hrry)} · QBKd ${fmt(adv?.qbkd)} · ${tr('QB hits','撞击')} ${fmt(st.def_qb_hits)}`},
        {title:tr('Backfield & Turnovers','后场破坏与球权'),value:`${fmt(st.def_tackles_for_loss)} TFL · ${fmt(st.def_fumbles_forced)} FF`,sub:`${tr('Blitzes','突袭')} ${fmt(adv?.bltz)} · ${tr('Def TD','防守达阵')} ${fmt(st.def_tds)}`},
        {title:tr('Coverage Targets','盯防目标与命中'),value:adv?.tgt!=null?`${fmt(adv.tgt)} ${tr('tgts','目标')}`:'—',sub:`${tr('Comp%','命中率')} ${fmtRate(adv?.cmp_pct)} · ${tr('Bats','拍落')} ${fmt(adv?.bats)}`},
        {title:tr('Coverage Efficiency','盯防失分效率'),value:adv?.rat_allowed!=null?fmt(adv.rat_allowed,1):'—',sub:`${tr('Yds/tgt','每次目标失码')} ${fmt(adv?.yds_tgt,1)} · PD ${fmt(st.def_pass_defended)}`},
        {title:tr('Tackling Reliability','擒抱稳健度'),value:fmtRate(adv?.mtkl_pct),sub:`${tr('Solo','单人')} ${fmt(st.def_tackles_solo)} · ${tr('Ast','协同')} ${fmt(st.def_tackles_with_assist)}`}
      ]
    }
    if(isK){
      const fgPct=st.fg_att?st.fg_made/st.fg_att:null
      return [
        {title:tr('FG Accuracy','射门命中率'),value:fgPct!=null?pct(fgPct):'—',sub:`${fmt(st.fg_made)} / ${fmt(st.fg_att)} FG`},
        {title:tr('Longest FG','最远命中'),value:st.fg_long!=null?`${fmt(st.fg_long)} yd`:'—',sub:`${tr('Game-winning','制胜射门')} ${fmt(st.gwfg_made)}`},
        {title:tr('Extra Points (PAT)','附加分'),value:st.pat_att!=null?`${fmt(st.pat_made)} / ${fmt(st.pat_att)}`:'—',sub:st.pat_att?pct((st.pat_made??0)/st.pat_att):undefined}
      ]
    }
    if(isP){
      const gross=st.pt_att?st.pt_yards/st.pt_att:null
      const net=st.pt_att&&st.pt_net_yards!=null?st.pt_net_yards/st.pt_att:null
      return [
        {title:tr('Punts Inside 20','20 码内精准弃踢'),value:fmt(st.pt_inside_20),sub:st.pt_att&&st.pt_inside_20!=null?pct(st.pt_inside_20/st.pt_att)+' '+tr('of punts','占比'):undefined},
        {title:tr('Net Punt Avg','净弃踢均码'),value:net!=null?`${fmt(net,1)} yd`:'—',sub:`${tr('Net yards','净码数')} ${fmt(st.pt_net_yards)}`},
        {title:tr('Gross Punt Avg','总弃踢均码'),value:gross!=null?`${fmt(gross,1)} yd`:'—',sub:`${fmt(st.pt_att)} ${tr('punts','次弃踢')} · ${fmt(st.st_snaps)} ST`}
      ]
    }
    // OL / ST / Returners / Other (honest, never fabricated)
    const snapTotal=st.offense_snaps??st.st_snaps??st.defense_snaps
    return [
      {title:tr('Durability & Workload','耐战与出勤'),value:`${fmt(st.active_weeks)} ${tr('wks','周')}`,sub:`${fmt(st.appearances??st.games)} ${tr('games','场')} · ${profile.history.length} ${tr('NFL seasons','赛季')}`},
      {title:tr('Snap Volume','上场档数'),value:fmt(snapTotal),sub:`Off ${fmt(st.offense_snaps)} · ST ${fmt(st.st_snaps)}`},
      {title:tr('Draft & Combine RAS','选秀与体测 RAS'),value:profile.combine?.ras!=null?`${fmt(profile.combine.ras,1)}`:'—',sub:profile.pick?`${profile.draft||''} #${profile.pick}`:tr('Undrafted / unrecorded','落选或未记录'),tip:'ras'},
      {title:tr('Contract Cap %','合约薪资帽占比'),value:profile.contract?.capPct!=null?fmtRate(profile.contract.capPct):'—',sub:profile.contract?.apy!=null?`${fmtMoney(profile.contract.apy)}/yr · ${fmtMoney(profile.contract.guaranteed)} gtd`:tr('No contract record','无合约记录'),tip:'contract'}
    ]
  })()

  const showCombineBar=!!profile.combine&&!isOlSt
  const showContractBar=!!profile.contract&&!isOlSt
  const canShow3d=isQb||isK

  return <section className="panel tracking-lab">
    <div className="line">
      <h2><Activity size={20}/>{tr('Tracking & play-style lab','进阶追踪与打法实验室')}</h2>
      <div className="actions">
        <select aria-label={tr('Tracking season','追踪数据赛季')} value={season.year} onChange={event=>setSeasonYear(Number(event.target.value))}>
          {[...profile.history].reverse().map(rec=><option key={rec.year} value={rec.year}>{rec.year} · {rec.pos} · {rec.team}</option>)}
        </select>
        {canShow3d&&<>
          <button type="button" className={show3d?'chosen':''} aria-pressed={show3d} onClick={()=>setShow3d(v=>!v)}>
            <Glasses size={16}/>{isQb?tr('3D / WebXR Passing View','3D / WebXR 传球视角'):tr('3D / WebXR Kick Range','3D / WebXR 射门范围')}
          </button>
          <InfoTip term="webxr"/>
        </>}
      </div>
    </div>
    {season.year<2016&&!isOlSt&&<small>{tr('Next Gen Stats begin in 2016 and PFR advanced splits begin in 2018. Dashes indicate pre-coverage eras.','Next Gen Stats 始于 2016 年，PFR 进阶分项始于 2018 年；横线代表该赛季无公开覆盖，不补零。')}</small>}
    {isOlSt&&<small>{tr('Blocking grades are not published in open CC BY 4.0 nflverse feeds and are intentionally omitted rather than fabricated.','公开 CC BY 4.0 nflverse 数据源不包含阻挡评分，此处忠实留空而不虚构。')}</small>}
    <div className="tracking-grid">
      {cards.map(item=><div className="tracking-card" key={item.title}>
        <small className="inline" style={{gap:5}}>{item.title}{item.tip&&<InfoTip term={item.tip}/>}</small>
        <strong>{item.value}</strong>
        {item.sub&&<small>{item.sub}</small>}
      </div>)}
    </div>
    {isK&&<FgZoneDiagram season={season}/>}
    {show3d&&canShow3d&&<Suspense fallback={<Waiting/>}>
      {isQb
        ? <Stadium3D mode="passing" team={club} playerName={row.name} passing={passingMetrics}/>
        : <Stadium3D mode="kicking" team={club} playerName={row.name} fgZones={fgZones}/>}
    </Suspense>}
    {(showCombineBar||showContractBar)&&<div className="tracking-grid">
      {showCombineBar&&profile.combine&&<div className="tracking-card">
        <small className="inline" style={{gap:5}}>{tr('Combine RAS profile','联合试训体测 RAS')}<InfoTip term="ras"/></small>
        <strong>{profile.combine.ras!=null?`${fmt(profile.combine.ras,1)} %ile`:'—'}</strong>
        <small>{[
          profile.combine.forty!=null?`40yd ${fmt(profile.combine.forty,2)}s`:'',
          profile.combine.vertical!=null?`Vert ${fmt(profile.combine.vertical,1)}"`:'',
          profile.combine.broad_jump!=null?`Broad ${fmt(profile.combine.broad_jump)}"`:'',
          profile.combine.cone!=null?`3-Cone ${fmt(profile.combine.cone,2)}s`:'',
          profile.combine.shuttle!=null?`Shuttle ${fmt(profile.combine.shuttle,2)}s`:'',
          profile.combine.bench!=null?`Bench ${fmt(profile.combine.bench)}`:'',
          profile.combine.ht!=null?fmtHeight(profile.combine.ht,units==='metric'):'',
          profile.combine.wt!=null?fmtWeight(profile.combine.wt,units==='metric'):''
        ].filter(Boolean).join(' · ')||tr('Drills recorded: ','已测项目：')+(profile.combine.drills??0)}</small>
      </div>}
      {showContractBar&&profile.contract&&<div className="tracking-card">
        <small className="inline" style={{gap:5}}>{tr('Contract snapshot','合约快照')}<InfoTip term="contract"/></small>
        <strong>{fmtMoney(profile.contract.apy)}{profile.contract.apy!=null?'/yr':''}</strong>
        <small>{[
          profile.contract.capPct!=null?`${fmtRate(profile.contract.capPct)} ${tr('cap','帽占')}`:'',
          profile.contract.guaranteed!=null?`${fmtMoney(profile.contract.guaranteed)} ${tr('gtd','保障')}`:'',
          profile.contract.years!=null?`${profile.contract.years}${tr('Y','年')}`:'',
          profile.contract.signed?`${tr('Signed','签约')} ${profile.contract.signed}`:''
        ].filter(Boolean).join(' · ')||'—'}</small>
      </div>}
    </div>}
  </section>
}

function Detail({profile,year,team}:{profile:Profile;year:number;team:string}){
  const {current:row,cn,tr,compare,local,data,go,units,find}=useAtlas()
  const [tab,setTab]=useState(0)
  const [horizon,setHorizon]=useState(5)
  const [preset,setPreset]=useState(0)
  const [sliders,setSliders]=useState([100,100,100])
  const [simulation,setSimulation]=useState<Path>()
  const [error,setError]=useState(false)
  const [busy,setBusy]=useState(false)
  const [component,setComponent]=useState(2)
  const [fullCareer,setFullCareer]=useState(false)
  const [compPeerId,setCompPeerId]=useState<string|null>(null)
  const [compProfile,setCompProfile]=useState<Profile|null>(null)
  const heroRef=useRef<HTMLElement>(null)
  useEffect(()=>{
    if(!compPeerId){setCompProfile(null);return}
    const peerRow=find.get(compPeerId)
    if(!peerRow){setCompProfile(null);return}
    const controller=new AbortController()
    fetch('./data/players/'+peerRow.unit+'.json',{signal:controller.signal})
      .then(res=>res.json())
      .then(bucket=>{if(!controller.signal.aborted)setCompProfile(bucket[compPeerId]||null)})
      .catch(()=>{if(!controller.signal.aborted)setCompProfile(null)})
    return ()=>controller.abort()
  },[compPeerId,find])
  function onHeroMove(event:PointerEvent<HTMLElement>){
    if(isReducedMotion()||!heroRef.current)return
    const rect=event.currentTarget.getBoundingClientRect()
    const nx=((event.clientX-rect.left)/Math.max(rect.width,1)-0.5)*2
    const ny=((event.clientY-rect.top)/Math.max(rect.height,1)-0.5)*2
    heroRef.current.style.setProperty('--hx',nx.toFixed(3))
    heroRef.current.style.setProperty('--hy',ny.toFixed(3))
  }
  function onHeroLeave(){
    heroRef.current?.style.setProperty('--hx','0')
    heroRef.current?.style.setProperty('--hy','0')
  }
  const latest=profile.history.at(-1)!
  const selected=profile.history.find(season=>season.year===year)??latest
  const club=year&&selected.teams.includes(team)?team:selected.team
  const rated=profile.history.filter(season=>season.tier?.level)
  const lastRated=rated.at(-1)
  const best=rated.length?rated.reduce((peak,season)=>{
    const difference=season.tier.level-peak.tier.level||Number(peak.tier.workload)-Number(season.tier.workload)||
      season.tier.percentile!-peak.tier.percentile!
    return difference>=0?season:peak
  }):null
  const [weeks,setWeeks]=useState(latest.stats.active_weeks??12)
  const [target,setTarget]=useState('')
  const weeksOnly=(row.value??0)<=0
  const production=data.roles[row.pos][0]
  const supported=profile.forecast.slice(0,horizon).every(point=>point[5]!=null)
  const metric=target==='roster'?'roster':target==='active_weeks'||!supported?'active_weeks':production
  const roster=metric==='roster'
  const path=tab!==1?profile.forecast:local?(simulation||profile.forecast):(preset?profile.whatIf[preset-1]:profile.forecast)
  const projectSeries=(source:Path)=>source.slice(0,horizon).map(([chance,lowWeeks,medianWeeks,highWeeks,low,median,high,...parts])=>
    metric===production&&!roster?[chance,low!,median!,high!,...parts.slice(data.methods.length)]:
    [chance,lowWeeks,medianWeeks,highWeeks,...parts.slice(0,data.methods.length)])
  const curve=projectSeries(path)
  const baseCurve=projectSeries(profile.forecast)
  const result=curve[horizon-1]
  const baseResult=baseCurve[horizon-1]
  const line=statList(selected.pos)
  const log=[...line,'active_weeks']
  const settings=weeksOnly?{active_weeks:weeks}:{opportunity:sliders[0]/100,efficiency:sliders[1]/100,availability:sliders[2]/100}
  const readout=(value:number)=>roster?pct(value):fmt(value,1)
  const point=roster?result[0]:result[component]??result[2]
  const basePoint=roster?baseResult[0]:baseResult[component]??baseResult[2]
  const scenarioDelta=tab===1?point-basePoint:0
  const showScenarioDelta=tab===1&&Math.abs(scenarioDelta)>(roster?0.001:0.05)
  const presets=[tr('Baseline','基准'),...(weeksOnly?data.weekPresets.map(count=>count+' '+label('active_weeks',cn)):[tr('More volume +25%','机会 +25%'),tr('Lower volume −25%','机会 −25%'),tr('Efficiency +15%','效率 +15%'),tr('Missed season','赛季缺席')])]
  const heading=label(metric,cn)
  const statMax=useMemo(()=>{
    const out:Record<string,number>={}
    for(const key of [...line,'active_weeks']){
      let maxVal=0
      for(const rec of profile.history){
        const v=rec.stats[key]
        if(v!=null&&v>maxVal)maxVal=v
      }
      out[key]=maxVal
    }
    return out
  },[profile.history,selected.pos])
  const contractPill=profile.contract?.apy!=null
    ? [
        `${fmtMoney(profile.contract.apy)}/yr`,
        profile.contract.capPct!=null?`${fmtRate(profile.contract.capPct)} ${tr('cap','帽占')}`:'',
        profile.contract.signed?String(profile.contract.signed):''
      ].filter(Boolean).join(' · ')
    : ''
  const bioItems=[
    fmtHeight(profile.height,units==='metric'),
    fmtWeight(profile.weight,units==='metric'),
    profile.college||'',
    selected.age?tr('Age ','年龄 ')+selected.age:'',
    profile.pick?(profile.draft?profile.draft+' ':'')+tr('Pick #','顺位 ')+profile.pick:'',
    contractPill,
    row.first+'–'+row.last
  ].filter(Boolean)
  const compOverlay:CompOverlay|undefined=useMemo(()=>{
    if(!compPeerId||!compProfile)return undefined
    const rawHistory=fullCareer?profile.history:profile.history.slice(-6)
    const baseYear=rawHistory.at(-1)!.year
    const years=[...rawHistory.map(s=>s.year),...Array.from({length:horizon},(_,i)=>baseYear+i+1)]
    const subjectBaseAge=latest.age??row.age
    const peerByAge=new Map<number,Season>()
    for(const s of compProfile.history){
      if(s.age!=null)peerByAge.set(s.age,s)
    }
    const subjectStartYear=profile.history[0].year
    const points=years.map(yr=>{
      let match:Season|undefined
      if(subjectBaseAge!=null&&peerByAge.size>0){
        match=peerByAge.get(subjectBaseAge+(yr-latest.year))
      }
      if(!match){
        const careerIdx=yr-subjectStartYear
        if(careerIdx>=0&&careerIdx<compProfile.history.length)match=compProfile.history[careerIdx]
      }
      if(!match)return null
      return roster?match.active:(match.stats[metric]??null)
    })
    return {name:compProfile.name,points,onClear:()=>setCompPeerId(null)}
  },[compPeerId,compProfile,fullCareer,profile.history,horizon,latest.age,latest.year,row.age,roster,metric])
  function share(){
    const obsSpark=profile.history.slice(-6).map(rec=>roster?rec.active:(rec.stats[metric]??NaN)).filter(Number.isFinite)
    const medSpark=curve.map(step=>roster?step[0]:(step[component]??step[2]))
    const lowSpark=curve.map(step=>roster?step[0]:step[1])
    const highSpark=curve.map(step=>roster?step[0]:step[3])
    const tierLabel=selected.tier?.level?tierLabels[selected.tier.level][cn?1:0]:undefined
    const badge=profile.contract?.apy!=null?`${fmtMoney(profile.contract.apy)}/yr`:profile.combine?.ras!=null?`RAS ${fmt(profile.combine.ras,1)}`:undefined
    card(row.name,selected.pos+'  /  '+selected.teams.join('/')+'  /  '+selected.year,[
      ...line.map(stat=>label(stat,cn)+'    '+fmt(selected.stats[stat],1)),
      (row.last+horizon)+'   '+heading+'    '+readout(point),
      tr('Roster probability','留队概率')+'    '+pct(result[0])+'    ·    '+data.version
    ],{team:club,tierLabel,badge,sparkline:{obs:obsSpark,med:medSpark,low:lowSpark,high:highSpark}})
  }
  async function run(){
    setError(false);setBusy(true)
    try{setSimulation(await post<Path>('project',{version:data.version,player:row.id,...settings}))}
    catch{setError(true)}finally{setBusy(false)}
  }
  const hasTierOdds=Array.isArray(profile.tierOdds)&&profile.tierOdds.length===6
  const hasDrivers=Array.isArray(profile.drivers)&&profile.drivers.length>0
  const maxDriverAbs=hasDrivers?Math.max(0.001,...profile.drivers!.map(d=>Math.abs(d.delta))):1
  return <article className="detail">
    <section ref={heroRef} className="hero" style={{'--team-tint':colors[club]||'#3e8493'} as CSSProperties} onPointerMove={onHeroMove} onPointerLeave={onHeroLeave}>
      <div className="yard"/><Helmet row={{team:club,number:selected.number}}/><Portrait row={row} large/>
      <div className="heroText">
        <div className="position"><span>{selected.pos}</span>{teams[club]||club}{Number(selected.number)>0?'  ·  #'+selected.number:''}</div>
        <h1>{row.name}</h1>
        <div className="hero-tiers">
          <span className="career-tier">{selected===latest?tr('Latest','最近'):tr('Selected','所选')} {selected.year}<TierBadge tier={selected.tier}/></span>
          {selected!==latest&&<span className="career-tier">{tr('Latest','最近')} {latest.year} · {latest.team}<TierBadge tier={latest.tier} compact/></span>}
          {lastRated&&lastRated!==latest&&lastRated!==selected&&<span className="career-tier">{tr('Last rated','最近评级')} {lastRated.year}<TierBadge tier={lastRated.tier} compact/></span>}
          {best&&<span className="career-tier">{tr('Career peak','生涯巅峰')} {best.year}{best!==selected&&best!==latest&&best!==lastRated&&<TierBadge tier={best.tier} compact/>}</span>}
        </div>
        {bioItems.length>0&&<div className="hero-bio">{bioItems.map(item=><span key={item}>{item}</span>)}</div>}
        <div className="actions"><button className="primary" onClick={()=>compare(row.id)}><ArrowLeftRight/>{tr('Compare','对比')}</button><button onClick={share}><Download/>{tr('Scouting card','球探卡')}</button></div>
      </div>
    </section>
    <section className="metrics">{line.map(stat=>{
      const val=selected.stats[stat]
      const isPeak=profile.history.length>1&&val!=null&&val>0&&val===statMax[stat]
      return <div key={stat}><small>{label(stat,cn)}</small><strong><AnimNum value={val} decimals={1}/></strong><span>{selected.year} {tr('season','赛季')}{isPeak?' · ★ '+tr('Peak','巅峰'):''}</span></div>
    })}</section>
    {selected!==latest&&<small>{tr('Forecasts and comparisons use the latest roster season: ','预测与对比基于最近在册赛季：')}{latest.year} · {latest.pos} · {latest.team}</small>}
    <div className="tabs">{[tr('Career forecast','生涯预测'),tr('What-If','情景模拟'),tr('Season log','赛季数据')].map((name,index)=><button key={name} className={tab===index?'active':''} onClick={()=>{setTab(index);setComponent(2)}}>{name}</button>)}</div>
    {tab===2?<section className="panel tablewrap" tabIndex={0}><table><thead><tr><th>{tr('Season','赛季')}</th><th>{tr('Team','球队')}</th><th>{tr('Role','位置')}</th><th>{tr('Tier','等级')}</th>{log.map(stat=><th key={stat}>{label(stat,cn)}{stat==='active_weeks'&&<InfoTip term="active_weeks"/>}</th>)}</tr></thead>
      <tbody>{[...profile.history].reverse().map(rec=><tr key={rec.year} className={rec.year===selected.year?'row-selected':''}>
        <td>{rec.year}</td>
        <td>{rec.teams.join('/')}</td>
        <td>{rec.pos}</td>
        <td><TierBadge tier={rec.tier} compact/></td>
        {log.map(stat=>{
          const val=rec.stats[stat]
          const maxV=statMax[stat]||0
          const isPeak=profile.history.length>1&&val!=null&&val>0&&val===maxV
          const showBar=(stat===line[0]||stat==='active_weeks')&&val!=null&&val>0&&maxV>0
          return <td key={stat} className={isPeak?'cell-peak':''}>
            {showBar?<span className="inline-bar" style={{'--bar':`${Math.min(100,(val/maxV)*100)}%`} as CSSProperties}>{fmt(val,1)}</span>:fmt(val,1)}
          </td>
        })}
      </tr>)}</tbody></table></section>:<>
    {tab===1&&<section className="panel">
      <h3><SlidersHorizontal/>{tr('What changes?','调整条件')}</h3>
      {local?<div className="stack">{weeksOnly?<label>{label('active_weeks',cn)} · {weeks}<input type="range" min={0} max={18} value={weeks} disabled={busy} onChange={event=>{setWeeks(Number(event.target.value));setSimulation(undefined)}}/></label>:
        [tr('Opportunity','机会'),tr('Efficiency','效率'),tr('Availability','出勤')].map((name,index)=><label key={name}>{name} · {sliders[index]}%<input type="range" min={[0,50,0][index]} max={[200,150,150][index]} value={sliders[index]} disabled={busy} onChange={event=>{setSliders(sliders.map((value,slot)=>index===slot?Number(event.target.value):value));setSimulation(undefined)}}/></label>)}
        <div className="actions"><button className="primary" disabled={busy} onClick={run}>{tr('Run simulation','运行模拟')}</button><button disabled={busy} onClick={()=>{setWeeks(latest.stats.active_weeks??12);setSliders([100,100,100]);setSimulation(undefined);setError(false)}}><RefreshCw/>{tr('Reset','重置')}</button></div>{error&&<p role="alert">{tr('Simulation unavailable. Check the server.','无法模拟，请检查本地服务。')}</p>}</div>:
      <div className="actions">{presets.map((title,index)=><button key={title} className={preset===index?'chosen':''} onClick={()=>setPreset(index)}>{title}</button>)}</div>}
      <p>{tr('Changes adjust observed inputs, not causal injury or coaching effects. Missing production stays unavailable.','调整仅作用于已记录的输入，不代表伤病或教练的因果影响。缺失数据不补零。')}</p>
    </section>}
    <section className="panel chartpanel">
      <div className="line"><select className="metric" aria-label={tr('Forecast metric','预测指标')} value={metric} onChange={event=>{setTarget(event.target.value);setComponent(2)}}>
        {supported&&<option value={production}>{label(production,cn)}</option>}
        <option value="active_weeks">{label('active_weeks',cn)}</option><option value="roster">{label('roster',cn)}</option>
      </select><div className="segments">{data.horizons.map(year=><button className={horizon===year?'selected':''} key={year} onClick={()=>setHorizon(year)}>{year}{tr('Y','年')}</button>)}</div></div>
      <div className="line sub">
        <span>{row.last+horizon} · {tr('Forecast','预测')} <b><AnimNum value={point} decimals={1} asPct={roster}/></b>
          {showScenarioDelta&&<span className={'delta-pill '+(scenarioDelta>0?'is-up':scenarioDelta<0?'is-down':'is-flat')}>{roster?fmtDelta(scenarioDelta*100,1,'%'):fmtDelta(scenarioDelta,1)} {tr('vs base','较基准')}</span>}
        </span>
        <div className="actions">
          {profile.history.length>6&&<div className="segments">
            <button type="button" className={!fullCareer?'selected':''} onClick={()=>setFullCareer(false)}>{tr('Recent','近期')}</button>
            <button type="button" className={fullCareer?'selected':''} onClick={()=>setFullCareer(true)}>{tr('Full career','完整生涯')}</button>
          </div>}
          {local&&!roster&&tab===0?<select aria-label="Model" value={component} onChange={event=>setComponent(Number(event.target.value))}><option value={2}>{tr('Adaptive ensemble','自适应集成')}</option>{data.methods.map((name,index)=><option value={index+4} key={name}>{name}</option>)}</select>:<span className="tag">{tr('Adaptive ensemble','自适应集成')}</span>}
        </div>
      </div>
      <Curve profile={profile} path={curve} baseline={tab===1?baseCurve:undefined} horizon={horizon} metric={metric} component={component} full={fullCareer} overlay={compOverlay}/>
      <div className="summary">{!roster&&component===2&&[tr('Floor','下沿'),tr('Median','中位数'),tr('Ceiling','上沿')].map((name,index)=><div key={name}><small>{name}</small><strong><AnimNum value={result[index+1]} decimals={1}/></strong></div>)}<div><small>{tr('Roster probability','留队概率')}<InfoTip term="roster"/></small><strong><AnimNum value={result[0]} asPct/></strong></div></div>
      <div className="line"><span>{tr('Expected roster seasons · next 10','未来十年预计在册赛季')} <b className="gold"><AnimNum value={rosterYears(path)} decimals={1}/></b></span>
        {metric!=='active_weeks'&&<button className="text" onClick={()=>{setTarget('active_weeks');setComponent(2)}}>{tr('Median active weeks','激活周数中位数')} · {fmt(path[horizon-1][2],1)}<ArrowUpRight/></button>}
      </div>
      {hasTierOdds&&<div className="stack" style={{gap:8}}>
        <div className="line"><strong style={{fontSize:14}} className="inline">{tr('5-year career tier odds','未来五年最高等级概率')}<InfoTip term="tier_odds"/></strong></div>
        <div className="tier-odds-bar" role="img" aria-label={TIER_ODD_KEYS.map(([en,zh],i)=>`${tr(en,zh)} ${pct(profile.tierOdds![i])}`).join(', ')}>
          {profile.tierOdds!.map((prob,idx)=>{
            const [en,zh,cls]=TIER_ODD_KEYS[idx]
            const w=Math.max(0,prob*100)
            return w>0.2?<div key={en} className={'tier-odds-seg '+cls} style={{width:`${w.toFixed(1)}%`}} title={`${tr(en,zh)}: ${pct(prob)}`}>{w>=11?`${Math.round(w)}%`:''}</div>:null
          })}
        </div>
        <div className="tier-odds-legend">
          {profile.tierOdds!.map((prob,idx)=>{
            const [en,zh,cls]=TIER_ODD_KEYS[idx]
            const dotBg=cls==='tier-seg-5'?'var(--gold)':cls==='tier-seg-4'?'color-mix(in srgb,var(--gold) 45%,var(--mint))':cls==='tier-seg-3'?'var(--mint)':cls==='tier-seg-2'?'var(--sky)':cls==='tier-seg-1'?'var(--muted)':'var(--bad)'
            return <span key={en}><i style={{display:'inline-block',width:9,height:9,borderRadius:99,background:dotBg}}/>{tr(en,zh)} <b>{pct(prob)}</b></span>
          })}
        </div>
      </div>}
      {hasDrivers&&<div className="stack" style={{gap:8}}>
        <div className="line"><strong style={{fontSize:14}} className="inline">{tr('Forecast drivers (+3Y median)','预测驱动因子（+3 年中位数）')}<InfoTip term="drivers"/></strong></div>
        <div className="driver-list">
          {profile.drivers!.map(drv=>{
            const pctW=Math.min(50,(Math.abs(drv.delta)/maxDriverAbs)*48)
            const cls=drv.delta>0.005?'is-up':drv.delta<-0.005?'is-down':'is-flat'
            return <div className="driver-row" key={drv.key}>
              <span title={tr(drv.en,drv.zh)}>{tr(drv.en,drv.zh)}</span>
              <div className="driver-bar-track">
                {Math.abs(drv.delta)>0.0005&&<div className={drv.delta>=0?'driver-bar-pos':'driver-bar-neg'} style={{width:`${pctW.toFixed(1)}%`}}/>}
              </div>
              <span className={'delta-pill '+cls}>{fmtDelta(drv.delta,Math.abs(drv.delta)<10?2:1)}</span>
            </div>
          })}
        </div>
      </div>}
      <p>{row.last<data.end?tr('Retrospective estimate using the modern model. ','现代模型回顾估计。'):tr('Latest season may be partial. ','当前赛季可能尚未结束。')}
        {roster?tr('Roster presence includes reserve and developmental roles.','在册包含储备及训练阵容。'):metric==='active_weeks'?tr('Weeks listed active for a team game, conditional on roster presence. Not snaps or starts.','在册条件下球队比赛周的激活次数，并非上场档数或首发次数。'):tr('Production assumes participation in the same role.','产量预测假设球员以相同位置参赛。')}
        {!supported&&tr(' Insufficient position-specific production history at this horizon.',' 此期限没有足够的同位置产量记录。')}{!roster&&component!==2&&tr(' Selected component at 1, 3, 5 and 10 years; ensemble elsewhere.',' 第 1、3、5、10 年采用所选模型，其余年份为集成预测。')}</p>
      <div className="actions"><button onClick={()=>go('lab')}>{tr('Model details','模型详情')}<ArrowUpRight/></button>
        <ReviewButton title={tr('AI prediction','AI 预测')} evidence={{
          task:'forecast',player:row.name,position:row.pos,team:row.team,age:row.age,through:row.last,history:profile.history.slice(-5),
          horizon,metric,estimate:point,model:roster||component===2?'ensemble':data.methods[component-4],
          productionMetric:production,outlook:outlook(path),expectedSeasons:rosterYears(path),
          scenario:tab!==1?'base':local?(simulation?settings:'base'):presets[preset]
        }}/>
        <ReviewButton title={tr('Player DNA','球员 DNA')} evidence={{task:'style',player:row.name,position:row.pos,team:row.team,age:row.age,history:profile.history}}/>
      </div>
    </section></>}
    <TrackingLab profile={profile} row={row} selectedYear={selected.year} club={club}/>
    <Peers row={row} compPeerId={compPeerId} onToggleComp={peerId=>{setCompPeerId(prev=>prev===peerId?null:peerId);if(tab===2)setTab(0)}}/>
  </article>
}

function Peers({row,compPeerId,onToggleComp}:{row:Row;compPeerId:string|null;onToggleComp:(id:string)=>void}){
  const {data,tr,open,compare,cn}=useAtlas()
  const [metric,scale]=data.roles[row.pos]
  const peers=data.players.filter(peer=>peer.pos===row.pos&&peer.id!==row.id&&peer.last<=row.last)
  const comparable=peers.filter(peer=>peer.peak!=null)
  const percentile=row.peak!=null&&comparable.length?comparable.filter(peer=>peer.peak!<row.peak!).length/comparable.length:null
  const distance=(peer:Row)=>Math.abs(peer.years.length-row.years.length)/10+
    Math.abs(peer.chance-row.chance)+(row.peak==null?0:peer.peak==null?2:Math.abs(peer.peak-row.peak)/scale)
  const similar=peers.sort((left,right)=>distance(left)-distance(right)).slice(0,3)
  return <section className="panel stack">
    <div className="line"><h2>{tr('Position comparisons','同位置对比')}<InfoTip term="tier"/></h2><span className="tag">{row.pos} · {fmt(peers.length+1)}</span></div>
    {percentile!=null&&<div>
      <p>{tr('Peak','巅峰')} {label(metric,cn)} · {fmt(row.peak,1)} · {tr('Above','高于')} {pct(percentile)} {tr('of measured peers','的同位置球员')}</p>
      <div className="pct-bar" aria-label={pct(percentile)}><div className="pct-fill" style={{width:`${Math.round(percentile*100)}%`}}/></div>
    </div>}
    <p>{tr('Closest by roster years, peak production when recorded and estimated retention.','依据在册年数、已记录的巅峰数据和预计留队概率匹配。')}</p>
    <div className="peer-grid">
      {similar.map(peer=>{
        const isOverlaid=compPeerId===peer.id
        return <div key={peer.id} className="peer-card">
          <button className="text" onClick={()=>open(peer.id)}><Emblem row={peer}/><span>{peer.name}</span></button>
          <small>{peer.team} · {peer.first}–{peer.last}</small>
          <TierBadge tier={tierAt(peer)} compact/>
          {peer.peak!=null&&<small>{tr('Peak','巅峰')}: {fmt(peer.peak,1)}</small>}
          <div className="actions">
            <button type="button" className={isOverlaid?'chosen':''} aria-pressed={isOverlaid} onClick={()=>onToggleComp(peer.id)}>
              <Eye size={14}/>{isOverlaid?tr('Hide overlay','移除叠加'):tr('Overlay on chart','叠加到曲线')}
            </button>
            <button onClick={()=>{compare(row.id);compare(peer.id)}}><Plus/>{tr('Compare','对比')}</button>
          </div>
        </div>
      })}
    </div>
  </section>
}

type AlignMode = 'forecast'|'age'|'career'

function CompareChart({profiles,find,metric,setMetric,sharedMetric}:{
  profiles:Profile[];find:Map<string,Row>;metric:string;setMetric:(m:string)=>void;sharedMetric:string|null
}){
  const {cn,tr}=useAtlas()
  const [hoverIdx,setHoverIdx]=useState<number|null>(null)
  const [align,setAlign]=useState<AlignMode>('forecast')
  const survival=metric==='roster'

  const {axis,series}=useMemo(()=>{
    const getHistVal=(s:Season)=>{
      if(survival)return s.active??null
      if(metric==='active_weeks')return s.stats.active_weeks??null
      return s.stats[metric]??null
    }
    const getForeVal=(f:Path[number])=>{
      if(survival)return f[0]
      if(metric==='active_weeks')return f[2]
      return f[5]??null
    }
    if(align==='forecast'){
      const steps=[0,1,2,3,4,5,6,7,8,9,10]
      const built=profiles.map((profile,idx)=>{
        const row=find.get(profile.id)!
        const last=profile.history.at(-1)!
        const obs:(number|null)[]=steps.map(step=>step===0?getHistVal(last):null)
        const proj:(number|null)[]=steps.map(step=>{
          if(step===0)return getHistVal(last)
          const f=profile.forecast[step-1]
          return f?getForeVal(f):null
        })
        return {id:profile.id,name:row.name,color:compareColors[idx]||'var(--mint)',obs,proj,anchorIdx:0}
      })
      return {axis:steps.map(s=>({key:s,label:s===0?tr('Now','当前'):'+'+s+tr('Y','年')})),series:built}
    }
    if(align==='age'){
      const ages:number[]=[]
      for(const profile of profiles){
        for(const s of profile.history){if(s.age!=null)ages.push(s.age)}
        const lastAge=profile.history.at(-1)?.age??find.get(profile.id)?.age
        if(lastAge!=null)ages.push(lastAge+5)
      }
      const minAge=ages.length?Math.max(20,Math.min(...ages)):21
      const maxAge=ages.length?Math.min(44,Math.max(...ages)):35
      const ageAxis:number[]=[]
      for(let a=minAge;a<=maxAge;a++)ageAxis.push(a)
      const built=profiles.map((profile,idx)=>{
        const row=find.get(profile.id)!
        const byAge=new Map<number,Season>()
        for(const s of profile.history){if(s.age!=null)byAge.set(s.age,s)}
        const last=profile.history.at(-1)!
        const lastAge=last.age??row.age
        const anchorIdx=lastAge!=null?ageAxis.indexOf(lastAge):-1
        const obs:(number|null)[]=ageAxis.map(a=>byAge.has(a)?getHistVal(byAge.get(a)!):null)
        const proj:(number|null)[]=ageAxis.map(a=>{
          if(lastAge==null)return null
          if(a===lastAge)return getHistVal(last)
          const step=a-lastAge
          if(step>=1&&step<=profile.forecast.length)return getForeVal(profile.forecast[step-1])
          return null
        })
        return {id:profile.id,name:row.name,color:compareColors[idx]||'var(--mint)',obs,proj,anchorIdx}
      })
      return {axis:ageAxis.map(a=>({key:a,label:tr('Age ','')+a})),series:built}
    }
    // Career Year (Yr 1+)
    const maxLen=Math.min(20,Math.max(6,...profiles.map(p=>p.history.length+5)))
    const yrs=Array.from({length:maxLen},(_,i)=>i+1)
    const built=profiles.map((profile,idx)=>{
      const row=find.get(profile.id)!
      const obsLen=profile.history.length
      const obs:(number|null)[]=yrs.map(yr=>yr<=obsLen?getHistVal(profile.history[yr-1]):null)
      const proj:(number|null)[]=yrs.map(yr=>{
        if(yr===obsLen)return getHistVal(profile.history[obsLen-1])
        const step=yr-obsLen
        if(step>=1&&step<=profile.forecast.length)return getForeVal(profile.forecast[step-1])
        return null
      })
      return {id:profile.id,name:row.name,color:compareColors[idx]||'var(--mint)',obs,proj,anchorIdx:obsLen-1}
    })
    return {axis:yrs.map(y=>({key:y,label:tr('Yr ','第')+y+(cn?'季':'')})),series:built}
  },[profiles,find,metric,survival,align,cn])

  const allVals=series.flatMap(s=>[...s.obs,...s.proj].filter((v):v is number=>v!=null))
  const max=survival?1:Math.max(1,...allVals)
  const tick=survival?.25:Math.max(1,Math.ceil(max/4/Math.pow(10,Math.floor(Math.log10(max/4))))*Math.pow(10,Math.floor(Math.log10(max/4))))
  const xpos=(index:number)=>59+(index/Math.max(1,axis.length-1))*651
  const ypos=(val:number)=>194-(Math.max(0,val)/(tick*4))*170
  const formatVal=(val:number)=>survival?pct(val):fmt(val,1)
  const makePath=(arr:(number|null)[])=>arr.map((v,i)=>v==null?'':((i&&arr[i-1]!=null?'L':'M')+xpos(i)+' '+ypos(v))).join(' ')
  function onMove(event:PointerEvent<SVGSVGElement>){
    const rect=event.currentTarget.getBoundingClientRect()
    const svgX=((event.clientX-rect.left)/Math.max(rect.width,1))*740
    let best=0,bestDist=Infinity
    for(let i=0;i<axis.length;i++){
      const dist=Math.abs(xpos(i)-svgX)
      if(dist<bestDist){bestDist=dist;best=i}
    }
    setHoverIdx(best)
  }
  const hoverPct=hoverIdx!=null?(xpos(hoverIdx)/740)*100:0
  const hoverRight=hoverPct>62
  const labelEvery=axis.length<=12?1:Math.ceil(axis.length/9)
  return <section className="panel compare-chart-card stack">
    <div className="line">
      <h3>{tr('Forecast trajectory','预测轨迹对比')}</h3>
      <div className="actions">
        <div className="segments" role="group" aria-label={tr('Alignment mode','对齐方式')}>
          <button type="button" className={align==='forecast'?'selected':''} onClick={()=>{setAlign('forecast');setHoverIdx(null)}}>{tr('Forecast (+1Y–+10Y)','未来预测 (+1–10年)')}</button>
          <button type="button" className={align==='age'?'selected':''} onClick={()=>{setAlign('age');setHoverIdx(null)}}>{tr('Full Career (by Age)','完整生涯（按年龄）')}</button>
          <button type="button" className={align==='career'?'selected':''} onClick={()=>{setAlign('career');setHoverIdx(null)}}>{tr('Career Year (Yr 1+)','生涯年份（第1季起）')}</button>
        </div>
        <div className="segments">
          <button type="button" className={metric==='active_weeks'?'selected':''} onClick={()=>setMetric('active_weeks')}>{tr('Active weeks','激活周数')}</button>
          <button type="button" className={metric==='roster'?'selected':''} onClick={()=>setMetric('roster')}>{tr('Roster %','留队概率')}</button>
          {sharedMetric&&<button type="button" className={metric===sharedMetric?'selected':''} onClick={()=>setMetric(sharedMetric)}>{label(sharedMetric,cn)}</button>}
        </div>
      </div>
    </div>
    <div className="chartwrap">
      <svg className="curve" viewBox="0 0 740 230" role="img" aria-label={label(metric,cn)} onPointerMove={onMove} onPointerLeave={()=>setHoverIdx(null)}>
        {[0,1,2,3,4].map(index=><g key={index}><path d={'M59 '+ypos(tick*index)+' H710'} stroke="var(--line)" strokeDasharray="4 5"/><text x="45" y={ypos(tick*index)+5} textAnchor="end">{formatVal(tick*index)}</text></g>)}
        {hoverIdx!=null&&<line className="chart-guide" x1={xpos(hoverIdx)} x2={xpos(hoverIdx)} y1={16} y2={194}/>}
        {series.map(s=>{
          const obsD=makePath(s.obs)
          const projD=makePath(s.proj)
          const anchorVal=s.anchorIdx>=0?(s.obs[s.anchorIdx]??s.proj[s.anchorIdx]):null
          return <g key={s.id}>
            {obsD&&<path key={metric+'-obs-'+align+'-'+s.id} className="curve-obs" pathLength={100} d={obsD} fill="none" stroke={s.color} strokeWidth="2.9" strokeLinejoin="round"/>}
            {projD&&<path key={metric+'-proj-'+align+'-'+s.id} className={align==='forecast'?'curve-obs':'curve-proj'} pathLength={align==='forecast'?100:undefined} d={projD} fill="none" stroke={s.color} strokeWidth={align==='forecast'?'2.8':'2.2'} strokeDasharray={align==='forecast'?undefined:'6 5'} strokeOpacity={align==='forecast'?1:.82} strokeLinejoin="round"/>}
            {anchorVal!=null&&s.anchorIdx>=0&&<circle className="curve-beacon" cx={xpos(s.anchorIdx)} cy={ypos(anchorVal)} r="4.5" fill="none" stroke={s.color} strokeWidth="1.6"/>}
            {axis.map((_,i)=>{
              const v=s.obs[i]??s.proj[i]
              return v!=null&&<circle key={i} cx={xpos(i)} cy={ypos(v)} r={hoverIdx===i?5.6:3.0} fill={s.color} fillOpacity={s.obs[i]!=null?1:.75} stroke="var(--panel)" strokeWidth="1.6"/>
            })}
          </g>
        })}
        {axis.map((item,i)=>(i%labelEvery===0||i===axis.length-1)&&<text key={item.key} x={xpos(i)} y="218" textAnchor="middle">{item.label}</text>)}
      </svg>
      {hoverIdx!=null&&axis[hoverIdx]&&<div className="chart-tooltip" style={hoverRight?{right:`${Math.max(4,100-hoverPct+2)}%`,left:'auto'}:{left:`${Math.min(68,Math.max(4,hoverPct+2))}%`}}>
        <strong>{axis[hoverIdx].label}</strong>
        {series.map(s=>{
          const obsV=s.obs[hoverIdx]
          const projV=s.proj[hoverIdx]
          const v=obsV??projV
          const tag=obsV!=null?'':projV!=null?' ('+tr('proj','预测')+')':''
          return <div key={s.id}><span style={{color:s.color}}>●</span> {s.name}: <b>{v!=null?formatVal(v):'—'}</b>{tag}</div>
        })}
      </div>}
    </div>
    <div className="legend">
      {series.map(s=><span key={s.id}><i style={{display:'inline-block',width:10,height:10,borderRadius:99,background:s.color,marginRight:6}}/>{s.name}</span>)}
      {align!=='forecast'&&<small>{tr('Solid = observed · Dashed = forecast','实线 = 实际 · 虚线 = 预测')}</small>}
    </div>
  </section>
}

function CompareDnaRadar({profiles,find}:{profiles:Profile[];find:Map<string,Row>}){
  const {tr}=useAtlas()
  const valid=profiles.map((p,idx)=>({profile:p,row:find.get(p.id)!,color:compareColors[idx]||'var(--mint)'}))
    .filter(item=>Array.isArray(item.profile.dna)&&item.profile.dna.some(v=>v!=null))
  if(valid.length<2)return null
  const cx=160,cy=146,r=96
  const angles=DNA_DIMS.map((_,i)=>-Math.PI/2+(i*2*Math.PI)/DNA_DIMS.length)
  const pt=(angle:number,frac:number):[number,number]=>[cx+Math.cos(angle)*r*frac,cy+Math.sin(angle)*r*frac]
  return <section className="panel stack">
    <div className="line">
      <h3>{tr('8-Axis Statistical DNA Overlay','8 维统计 DNA 叠加对比')}<InfoTip term="dna"/></h3>
      <span className="tag">{tr('Position-relative percentiles','同位置百分位')}</span>
    </div>
    <div className="dna-radar-grid">
      <div className="dna-radar-dual">
        <svg viewBox="0 0 320 292" role="img" aria-label={tr('Multi-player 8-axis DNA radar','多球员 8 维 DNA 雷达图')}>
          {[0.25,0.5,0.75,1].map(ring=><polygon key={ring} points={angles.map(a=>pt(a,ring).map(n=>n.toFixed(1)).join(',')).join(' ')} fill="none" stroke="var(--line)" strokeWidth={ring===1?1.1:.65} opacity={ring===1?.85:.5}/>)}
          {angles.map((a,i)=>{
            const [x2,y2]=pt(a,1)
            const [lx,ly]=pt(a,1.2)
            const anchor=Math.abs(Math.cos(a))<0.2?'middle':Math.cos(a)>0?'start':'end'
            return <g key={DNA_DIMS[i].key}>
              <line x1={cx} y1={cy} x2={x2} y2={y2} stroke="var(--line)" strokeWidth=".7" opacity=".55"/>
              <text x={lx} y={ly+3} textAnchor={anchor} fill="var(--text)" fontSize="10.5" fontWeight="650">{tr(DNA_DIMS[i].shortEn,DNA_DIMS[i].shortZh)}</text>
            </g>
          })}
          {valid.map(item=>{
            const pts=angles.map((a,i)=>{
              const val=item.profile.dna?.[i]
              const frac=val!=null?Math.max(0.06,Math.min(1,val/100)):0.06
              return pt(a,frac)
            })
            return <g key={item.profile.id}>
              <polygon points={pts.map(([x,y])=>`${x.toFixed(1)},${y.toFixed(1)}`).join(' ')} fill={item.color} fillOpacity=".16" stroke={item.color} strokeWidth="2.2" strokeLinejoin="round"/>
              {pts.map(([x,y],i)=>item.profile.dna?.[i]!=null&&<circle key={i} cx={x} cy={y} r="3.2" fill={item.color} stroke="var(--panel)" strokeWidth="1.2"/>)}
            </g>
          })}
        </svg>
        <div className="legend">
          {valid.map(item=><span key={item.profile.id}><i style={{display:'inline-block',width:10,height:10,borderRadius:99,background:item.color,marginRight:6}}/>{item.row.name}</span>)}
        </div>
      </div>
      <div className="stack" style={{gap:10}}>
        {DNA_DIMS.map((dim,idx)=>{
          const vals=valid.map(v=>({name:v.row.name,color:v.color,val:v.profile.dna?.[idx]??null}))
          const bestVal=Math.max(...vals.map(v=>v.val??-1))
          return <div key={dim.key} className="line" style={{fontSize:13}}>
            <span style={{fontWeight:600}}>{tr(dim.en,dim.zh)}</span>
            <div className="actions" style={{gap:6}}>
              {vals.map(v=><span key={v.name} className={v.val!=null&&v.val===bestVal&&bestVal>=0?'rank-pill rank-1':'rank-pill'} style={{borderColor:v.color}}>{v.val!=null?Math.round(v.val):'—'}</span>)}
            </div>
          </div>
        })}
      </div>
    </div>
  </section>
}

export function Compare({ids,setIds,players}:{ids:string[];setIds:(ids:string[])=>void;players:Row[]}){
  const {tr,find,open,cn,current,data,syncUrl}=useAtlas()
  const [query,setQuery]=useState('')
  const [profiles,setProfiles]=useState<Profile[]>([])
  const [error,setError]=useState(false)
  const [chartMetric,setChartMetric]=useState('active_weeks')
  const choices=ids.length?ids:[current.id]
  useEffect(()=>{
    syncUrl({view:'compare',players:choices})
  },[choices.join(',')])
  useEffect(()=>{
    const controller=new AbortController()
    setProfiles([]);setError(false)
    Promise.all(choices.map(async key=>{
      const row=find.get(key)!
      const response=await fetch('./data/players/'+row.unit+'.json',{signal:controller.signal})
      return (await response.json())[key] as Profile
    })).then(setProfiles).catch(()=>{if(!controller.signal.aborted)setError(true)})
    return ()=>controller.abort()
  },[ids,current.id])
  const presets=useMemo(()=>{
    const byVal=(pos:string)=>{
      const active=players.filter(row=>row.pos===pos&&row.last===data.end&&row.value!=null&&row.value>0)
        .sort((a,b)=>(b.value??-1)-(a.value??-1))
      const pool=active.length>=3?active:players.filter(row=>row.pos===pos).sort((a,b)=>(b.value??b.peak??-1)-(a.value??a.peak??-1))
      return pool.slice(0,3).map(row=>row.id)
    }
    const rookies=players.filter(row=>tierAt(row).rookie).sort((a,b)=>(tierAt(a).rookie!-tierAt(b).rookie!)||((tierAt(b).percentile??-1)-(tierAt(a).percentile??-1))).slice(0,3).map(row=>row.id)
    return [
      {label:tr('Top QBs','顶级四分卫'),ids:byVal('QB')},
      {label:tr('Top WRs','顶级外接手'),ids:byVal('WR')},
      {label:tr('Top RBs','顶级跑卫'),ids:byVal('RB')},
      {label:tr('Top Rookies','顶级新秀'),ids:rookies}
    ].filter(item=>item.ids.length>=2)
  },[players,cn,data.end])
  const sharedMetric=useMemo(()=>{
    if(profiles.length<2)return null
    const metrics=profiles.map(profile=>data.roles[find.get(profile.id)!.pos][0])
    return metrics.every(m=>m===metrics[0])?metrics[0]:null
  },[profiles,find,data.roles])
  const activeChartMetric=chartMetric!== 'active_weeks'&&chartMetric!=='roster'&&chartMetric!==sharedMetric?'active_weeks':chartMetric
  const leaders=useMemo(()=>{
    const maxMap:Record<string,number>={}
    if(profiles.length<2)return maxMap
    const maxRoster=Math.max(...profiles.map(p=>rosterYears(p.forecast)))
    if(Number.isFinite(maxRoster))maxMap.__roster=maxRoster
    for(const year of [1,3,5,10]){
      const m=Math.max(...profiles.map(p=>p.forecast[year-1][2]))
      if(Number.isFinite(m))maxMap['__w'+year]=m
    }
    const statKeys=[...new Set(profiles.flatMap(p=>statList(find.get(p.id)!.pos)))]
    for(const stat of statKeys){
      const vals=profiles.map(p=>p.history.at(-1)!.stats[stat]).filter((v):v is number=>v!=null)
      if(vals.length>=2)maxMap[stat]=Math.max(...vals)
    }
    return maxMap
  },[profiles,find])
  const hasSummaryRow=profiles.length>=2&&profiles.some(p=>p.contract?.apy!=null||p.tierOdds?.length===6)
  const list=players.filter(row=>!choices.includes(row.id)&&row.name.toLowerCase().includes(query.toLowerCase())).slice(0,6)
  return <article className="page"><h1>{tr('Compare arena','球员对比')}</h1><p>{tr('Compare up to three players. Production is specific to each position.','可对比三名球员，各位置的统计口径不同。')}</p>
    {presets.length>0&&<div className="compare-presets">{presets.map(preset=><button key={preset.label} type="button" onClick={()=>setIds(preset.ids)}>{preset.label}</button>)}</div>}
    {choices.length<3&&<section className="panel stack"><input value={query} placeholder={tr('Search for a player to add','搜索并添加球员')} onChange={event=>setQuery(event.target.value)}/><div className="actions">{list.map(row=><button key={row.id} onClick={()=>{setIds([...choices,row.id]);setQuery('')}}><Emblem row={row}/>{row.name} · {row.pos} · {row.team}</button>)}</div></section>}
    {!profiles.length?<Waiting error={error}/>:<>
      {profiles.length>1&&<CompareChart profiles={profiles} find={find} metric={activeChartMetric} setMetric={setChartMetric} sharedMetric={sharedMetric}/>}
      {profiles.length>1&&<CompareDnaRadar profiles={profiles} find={find}/>}
      {hasSummaryRow&&<section className="panel stack">
        <h3>{tr('Contract & 5-year tier outlook','合约与未来五年等级展望')}</h3>
        <div className="kpi-strip">
          {profiles.map((profile,idx)=>{
            const row=find.get(profile.id)!
            const starPlus=profile.tierOdds?.length===6?(profile.tierOdds[0]+profile.tierOdds[1]+profile.tierOdds[2]):null
            return <div key={profile.id} style={{borderTop:`3px solid ${compareColors[idx]||'var(--mint)'}`}}>
              <small>{row.name}</small>
              <strong>{profile.contract?.apy!=null?`${fmtMoney(profile.contract.apy)}/yr`:'—'}</strong>
              <span>{profile.contract?.capPct!=null?`${fmtRate(profile.contract.capPct)} ${tr('cap','帽占')}`:tr('No contract','无合约')}{starPlus!=null?` · ${pct(starPlus)} ${tr('Pro Bowl+','明星+')}`:''}</span>
            </div>
          })}
        </div>
      </section>}
      <div className="comparison">{profiles.map((profile,idx)=>{
        const row=find.get(profile.id)!
        const rYrs=rosterYears(profile.forecast)
        const isRosterLead=profiles.length>1&&leaders.__roster!=null&&rYrs===leaders.__roster
        return <section className={'panel stack compare-card-'+idx} key={profile.id}>
          <div className="line"><Emblem row={row}/>{choices.length>1&&<button aria-label={tr('Remove','移除')} className="icon" onClick={()=>setIds(choices.filter(key=>key!==row.id))}><X/></button>}</div>
          <h2>{row.name}</h2><p>{row.pos} · {row.team} · {row.first}–{row.last}</p><TierBadge tier={tierAt(row)}/>
          {statList(row.pos).map(stat=>{
            const val=profile.history.at(-1)!.stats[stat]
            const isLead=profiles.length>1&&val!=null&&leaders[stat]!=null&&val>0&&val===leaders[stat]&&profiles.filter(p=>p.history.at(-1)!.stats[stat]!=null).length>=2
            return <div className="line" key={stat}><span>{label(stat,cn)}</span><b>{fmt(val,1)}{isLead&&<span className="leader-badge" title={tr('Leader','领先')}><Award size={12}/></span>}</b></div>
          })}
          <div className="line"><span>{tr('Roster years · next 10','未来十年在册赛季')}</span><b><AnimNum value={rYrs} decimals={1}/>{isRosterLead&&<span className="leader-badge" title={tr('Leader','领先')}><Award size={12}/></span>}</b></div>
          <h3>{tr('Median active weeks · roster probability','激活周数中位数 · 留队概率')}</h3>
          {[1,3,5,10].map(year=>{
            const wVal=profile.forecast[year-1][2]
            const isWLead=profiles.length>1&&leaders['__w'+year]!=null&&wVal===leaders['__w'+year]
            return <div key={year}><div className="line">+{year}{tr('Y','年')}<b>{fmt(wVal,1)} · {pct(profile.forecast[year-1][0])}{isWLead&&<span className="leader-badge" title={tr('Leader','领先')}><Award size={12}/></span>}</b></div><progress max="1" value={profile.forecast[year-1][0]}/></div>
          })}
          <button onClick={()=>open(row.id)}>{tr('View profile','球员档案')}<ArrowUpRight/></button>
        </section>
      })}</div>
    </>}
    <ReviewButton evidence={{comparison:profiles.map(profile=>({name:profile.name,latest:profile.history.at(-1),metric:data.roles[find.get(profile.id)!.pos][0],forecast:outlook(profile.forecast)}))}}/>
  </article>
}
