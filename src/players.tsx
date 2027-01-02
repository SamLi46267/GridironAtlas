import {useState,useEffect,useMemo,useRef,type CSSProperties,type PointerEvent} from 'react'
import {ArrowLeftRight,Download,Search,ChevronRight,Plus,X,SlidersHorizontal,ArrowUpRight,RefreshCw,Award} from 'lucide-react'
import {AnimNum,card,colors,Emblem,fmtDelta,fmtHeight,fmtWeight,InfoTip,isReducedMotion,Portrait,outlook,fmt,label,pct,post,ReviewButton,rosterYears,statList,teams,useAtlas,useFile,Waiting,TierBadge,tierAt,tierLabels,type Path,type Profile,type Row} from './data'

const compareColors=['var(--mint)','var(--gold)','var(--sky)']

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
  const {data,current,tr,cn,open}=useAtlas()
  const [query,setQuery]=useState('')
  const [team,setTeam]=useState('')
  const [pos,setPos]=useState('')
  const [year,setYear]=useState('')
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

function Curve({profile,path,baseline,horizon,metric,component,full}:{
  profile:Profile;path:number[][];baseline?:number[][];horizon:number;metric:string;component:number;full:boolean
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
  const showBaseline=!!baseline&&activeFuture.some(item=>item.base!=null&&item.point!=null&&Math.abs(item.point-item.base)>(survival?0.001:0.05))
  const max=survival?1:Math.max(1,...values.map(row=>row.point||0),...activeFuture.map(row=>row.high||0),...futureTarget.map(row=>row.high||0),...activeFuture.map(row=>row.base||0))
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
  const formatVal=(point:number)=>survival?pct(point):fmt(point,1)
  const hovered=hoverIdx!=null?values[hoverIdx]:null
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
        {delta!=null&&<div className={'delta-pill '+(delta>0?'is-up':delta<0?'is-down':'is-flat')}>{tr('vs Base','较基准')} {survival?fmtDelta(delta*100,1,'%'):fmtDelta(delta,1)}</div>}
      </div>}
    </div>
    <div className="legend">
      <span>{tr('Observed','实际')}</span>
      <span>{tr('Projection','预测')}</span>
      {!survival&&component===2&&<span>{tr('10–90% range','10–90% 区间')}<InfoTip term="range"/></span>}
      {showBaseline&&<span>{tr('Baseline','基准线')}</span>}
    </div>
  </div>
}

function Detail({profile,year,team}:{profile:Profile;year:number;team:string}){
  const {current:row,cn,tr,compare,local,data,go,units}=useAtlas()
  const [tab,setTab]=useState(0)
  const [horizon,setHorizon]=useState(5)
  const [preset,setPreset]=useState(0)
  const [sliders,setSliders]=useState([100,100,100])
  const [simulation,setSimulation]=useState<Path>()
  const [error,setError]=useState(false)
  const [busy,setBusy]=useState(false)
  const [component,setComponent]=useState(2)
  const [fullCareer,setFullCareer]=useState(false)
  const heroRef=useRef<HTMLElement>(null)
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
  const bioItems=[
    fmtHeight(profile.height,units==='metric'),
    fmtWeight(profile.weight,units==='metric'),
    profile.college||'',
    selected.age?tr('Age ','年龄 ')+selected.age:'',
    profile.pick?(profile.draft?profile.draft+' ':'')+tr('Pick #','顺位 ')+profile.pick:'',
    row.first+'–'+row.last
  ].filter(Boolean)
  function share(){
    card(row.name,selected.pos+'  /  '+selected.teams.join('/')+'  /  '+selected.year,[
      ...line.map(stat=>label(stat,cn)+'    '+fmt(selected.stats[stat],1)),
      (row.last+horizon)+'   '+heading+'    '+readout(point),
      tr('Roster probability','留队概率')+'    '+pct(result[0])+'    ·    '+data.version])
  }
  async function run(){
    setError(false);setBusy(true)
    try{setSimulation(await post<Path>('project',{version:data.version,player:row.id,...settings}))}
    catch{setError(true)}finally{setBusy(false)}
  }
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
      <Curve profile={profile} path={curve} baseline={tab===1?baseCurve:undefined} horizon={horizon} metric={metric} component={component} full={fullCareer}/>
      <div className="summary">{!roster&&component===2&&[tr('Floor','下沿'),tr('Median','中位数'),tr('Ceiling','上沿')].map((name,index)=><div key={name}><small>{name}</small><strong><AnimNum value={result[index+1]} decimals={1}/></strong></div>)}<div><small>{tr('Roster probability','留队概率')}<InfoTip term="roster"/></small><strong><AnimNum value={result[0]} asPct/></strong></div></div>
      <div className="line"><span>{tr('Expected roster seasons · next 10','未来十年预计在册赛季')} <b className="gold"><AnimNum value={rosterYears(path)} decimals={1}/></b></span>
        {metric!=='active_weeks'&&<button className="text" onClick={()=>{setTarget('active_weeks');setComponent(2)}}>{tr('Median active weeks','激活周数中位数')} · {fmt(path[horizon-1][2],1)}<ArrowUpRight/></button>}
      </div>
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
    <Peers row={row}/>
  </article>
}

function Peers({row}:{row:Row}){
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
      {similar.map(peer=><div key={peer.id} className="peer-card">
        <button className="text" onClick={()=>open(peer.id)}><Emblem row={peer}/><span>{peer.name}</span></button>
        <small>{peer.team} · {peer.first}–{peer.last}</small>
        <TierBadge tier={tierAt(peer)} compact/>
        {peer.peak!=null&&<small>{tr('Peak','巅峰')}: {fmt(peer.peak,1)}</small>}
        <button onClick={()=>{compare(row.id);compare(peer.id)}}><Plus/>{tr('Compare','对比')}</button>
      </div>)}
    </div>
  </section>
}

function CompareChart({profiles,find,metric,setMetric,sharedMetric}:{
  profiles:Profile[];find:Map<string,Row>;metric:string;setMetric:(m:string)=>void;sharedMetric:string|null
}){
  const {cn,tr}=useAtlas()
  const [hoverIdx,setHoverIdx]=useState<number|null>(null)
  const survival=metric==='roster'
  const years=[0,1,2,3,4,5,6,7,8,9,10]
  const series=profiles.map((profile,idx)=>{
    const row=find.get(profile.id)!
    const last=profile.history.at(-1)!
    const pts=years.map(step=>{
      if(step===0){
        if(survival)return last.active??null
        if(metric==='active_weeks')return last.stats.active_weeks??null
        return last.stats[metric]??null
      }
      const f=profile.forecast[step-1]
      if(!f)return null
      if(survival)return f[0]
      if(metric==='active_weeks')return f[2]
      return f[5]??null
    })
    return {id:profile.id,name:row.name,color:compareColors[idx]||'var(--mint)',pts}
  })
  const allVals=series.flatMap(s=>s.pts.filter((v):v is number=>v!=null))
  const max=survival?1:Math.max(1,...allVals)
  const tick=survival?.25:Math.max(1,Math.ceil(max/4/Math.pow(10,Math.floor(Math.log10(max/4))))*Math.pow(10,Math.floor(Math.log10(max/4))))
  const xpos=(index:number)=>59+(index/10)*651
  const ypos=(val:number)=>194-(Math.max(0,val)/(tick*4))*170
  const formatVal=(val:number)=>survival?pct(val):fmt(val,1)
  function onMove(event:PointerEvent<SVGSVGElement>){
    const rect=event.currentTarget.getBoundingClientRect()
    const svgX=((event.clientX-rect.left)/Math.max(rect.width,1))*740
    let best=0,bestDist=Infinity
    for(let i=0;i<years.length;i++){
      const dist=Math.abs(xpos(i)-svgX)
      if(dist<bestDist){bestDist=dist;best=i}
    }
    setHoverIdx(best)
  }
  const hoverPct=hoverIdx!=null?(xpos(hoverIdx)/740)*100:0
  const hoverRight=hoverPct>62
  return <section className="panel compare-chart-card stack">
    <div className="line">
      <h3>{tr('Forecast trajectory','预测轨迹对比')}</h3>
      <div className="segments">
        <button type="button" className={metric==='active_weeks'?'selected':''} onClick={()=>setMetric('active_weeks')}>{tr('Active weeks','激活周数')}</button>
        <button type="button" className={metric==='roster'?'selected':''} onClick={()=>setMetric('roster')}>{tr('Roster %','留队概率')}</button>
        {sharedMetric&&<button type="button" className={metric===sharedMetric?'selected':''} onClick={()=>setMetric(sharedMetric)}>{label(sharedMetric,cn)}</button>}
      </div>
    </div>
    <div className="chartwrap">
      <svg className="curve" viewBox="0 0 740 230" role="img" aria-label={label(metric,cn)} onPointerMove={onMove} onPointerLeave={()=>setHoverIdx(null)}>
        {[0,1,2,3,4].map(index=><g key={index}><path d={'M59 '+ypos(tick*index)+' H710'} stroke="var(--line)" strokeDasharray="4 5"/><text x="45" y={ypos(tick*index)+5} textAnchor="end">{formatVal(tick*index)}</text></g>)}
        {hoverIdx!=null&&<line className="chart-guide" x1={xpos(hoverIdx)} x2={xpos(hoverIdx)} y1={16} y2={194}/>}
        {series.map(s=>{
          const d=s.pts.map((v,i)=>v==null?'':((i&&s.pts[i-1]!=null?'L':'M')+xpos(i)+' '+ypos(v))).join(' ')
          const projD=s.pts.map((v,i)=>v==null?'':((i&&s.pts[i-1]!=null?'L':'M')+xpos(i)+' '+ypos(v))).join(' ')
          return <g key={s.id}>
            <path key={metric+'-'+s.id} className="curve-obs" pathLength={100} d={d} fill="none" stroke={s.color} strokeWidth="2.8" strokeLinejoin="round"/>
            <path className="curve-proj" d={projD} fill="none" stroke={s.color} strokeOpacity=".3" strokeWidth="1.6" strokeDasharray="6 6"/>
            {s.pts[0]!=null&&<circle className="curve-beacon" cx={xpos(0)} cy={ypos(s.pts[0]!)} r="4.5" fill="none" stroke={s.color} strokeWidth="1.6"/>}
            {s.pts.map((v,i)=>v!=null&&<circle key={i} cx={xpos(i)} cy={ypos(v)} r={hoverIdx===i?5.6:3.2} fill={s.color} stroke="var(--panel)" strokeWidth="1.6"/>)}
          </g>
        })}
        {years.map((y,i)=><text key={y} x={xpos(i)} y="218" textAnchor="middle">{y===0?tr('Now','当前'):'+'+y+tr('Y','年')}</text>)}
      </svg>
      {hoverIdx!=null&&<div className="chart-tooltip" style={hoverRight?{right:`${Math.max(4,100-hoverPct+2)}%`,left:'auto'}:{left:`${Math.min(68,Math.max(4,hoverPct+2))}%`}}>
        <strong>{hoverIdx===0?tr('Latest observed','最近实际'):'+'+hoverIdx+tr('Y forecast','年预测')}</strong>
        {series.map(s=><div key={s.id}><span style={{color:s.color}}>●</span> {s.name}: <b>{s.pts[hoverIdx]!=null?formatVal(s.pts[hoverIdx]!):'—'}</b></div>)}
      </div>}
    </div>
    <div className="legend">
      {series.map(s=><span key={s.id}><i style={{display:'inline-block',width:10,height:10,borderRadius:99,background:s.color,marginRight:6}}/>{s.name}</span>)}
    </div>
  </section>
}

export function Compare({ids,setIds,players}:{ids:string[];setIds:(ids:string[])=>void;players:Row[]}){
  const {tr,find,open,cn,current,data}=useAtlas()
  const [query,setQuery]=useState('')
  const [profiles,setProfiles]=useState<Profile[]>([])
  const [error,setError]=useState(false)
  const [chartMetric,setChartMetric]=useState('active_weeks')
  const choices=ids.length?ids:[current.id]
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
  const list=players.filter(row=>!choices.includes(row.id)&&row.name.toLowerCase().includes(query.toLowerCase())).slice(0,6)
  return <article className="page"><h1>{tr('Compare arena','球员对比')}</h1><p>{tr('Compare up to three players. Production is specific to each position.','可对比三名球员，各位置的统计口径不同。')}</p>
    {presets.length>0&&<div className="compare-presets">{presets.map(preset=><button key={preset.label} type="button" onClick={()=>setIds(preset.ids)}>{preset.label}</button>)}</div>}
    {choices.length<3&&<section className="panel stack"><input value={query} placeholder={tr('Search for a player to add','搜索并添加球员')} onChange={event=>setQuery(event.target.value)}/><div className="actions">{list.map(row=><button key={row.id} onClick={()=>{setIds([...choices,row.id]);setQuery('')}}><Emblem row={row}/>{row.name} · {row.pos} · {row.team}</button>)}</div></section>}
    {!profiles.length?<Waiting error={error}/>:<>
      {profiles.length>1&&<CompareChart profiles={profiles} find={find} metric={activeChartMetric} setMetric={setChartMetric} sharedMetric={sharedMetric}/>}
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
