import {useState,useEffect,useMemo} from 'react'
import {ArrowLeftRight,Download,Search,ChevronRight,Plus,X,SlidersHorizontal,ArrowUpRight,RefreshCw} from 'lucide-react'
import {card,colors,Emblem,Portrait,outlook,fmt,label,pct,post,ReviewButton,rosterYears,statList,teams,useAtlas,useFile,Waiting,TierBadge,tierAt,tierLabels,type Path,type Profile,type Row} from './data'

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
  return <div className="explore">
    <section className="directory">
      <div className="filters">
        <div className="line"><h2>{tr('Players','球员')}</h2><span className="count">{fmt(rows.length)}</span></div>
        <label className="field"><Search/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder={tr('Filter by name','按姓名筛选')}/></label>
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
      </div>
      <div className="scrollrows">{shown.map(row=>{
        const season=year?row.years.indexOf(Number(year)):row.years.length-1
        return <button key={row.id} className={'playerrow '+(row.id===current.id?'on':'')} onClick={()=>open(row.id)}>
          <Emblem row={row} team={year?team||row.teams[season][0]:row.team}/><span className="player-meta"><strong>{row.name}</strong><small>{row.roles[season]} · {row.teams[season].join('/')} · {row.years[season]}</small><TierBadge tier={tierAt(row,Number(year))} compact/></span><ChevronRight/>
        </button>
      })}
      {rows.length>count&&<button className="more" onClick={()=>setCount(count+60)}>{tr('Show more','显示更多')}</button>}
      {!rows.length&&<button onClick={()=>{setPos('');setTeam('');setYear('');setQuery('');setTierFilter('')}}>{tr('No results · Clear filters','无匹配 · 清空筛选')}</button>}</div>
    </section>
    {profile&&profile.version===data.version?<Detail key={profile.id} profile={profile} year={Number(year)} team={team}/>:<Waiting error={error||!!value}/>}
  </div>
}

function Curve({profile,path,horizon,metric,component}:{profile:Profile;path:number[][];horizon:number;metric:string;component:number}){
  const {cn,tr}=useAtlas()
  const survival=metric==='roster'
  const history=profile.history.slice(-6).map(row=>({year:row.year,point:survival?row.active:row.stats[metric]}))
  const base=history.at(-1)!
  const future=path.slice(0,horizon).map((line,index)=>({year:base.year+index+1,point:survival?line[0]:line[component]??line[2],low:line[1],high:line[3]}))
  const values=[...history,...future]
  const max=survival?1:Math.max(1,...values.map(row=>row.point||0),...future.map(row=>row.high||0))
  const tick=survival?.25:Math.max(1,Math.ceil(max/4/Math.pow(10,Math.floor(Math.log10(max/4))))*Math.pow(10,Math.floor(Math.log10(max/4))))
  const xpos=(index:number)=>59+(index/Math.max(values.length-1,1))*651
  const ypos=(value:number)=>200-(value/(tick*4))*177
  const start=history.length-1
  const points=(list:typeof history,offset:number)=>list.map((row,index)=>row.point==null?'':((index&&list[index-1].point!=null?'L':'M')+xpos(offset+index)+' '+ypos(row.point))).join(' ')
  const band=(base.point==null?'':xpos(start)+','+ypos(base.point)+' ')+future.map((row,index)=>xpos(index+start+1)+','+ypos(row.high)).concat(future.map((row,index)=>xpos(index+start+1)+','+ypos(row.low)).reverse()).join(' ')
  const value=(point:number)=>survival?pct(point):fmt(point,1)
  return <div className="chartframe"><svg className="curve" viewBox="0 0 740 240" role="img" aria-label={label(metric,cn)}>
    <defs><linearGradient id="range" x2="0" y2="1"><stop stopColor="var(--gold)" stopOpacity=".27"/><stop offset="1" stopColor="var(--gold)" stopOpacity=".02"/></linearGradient></defs>
    {[0,1,2,3,4].map(index=><g key={index}><path d={'M59 '+ypos(tick*index)+' H710'} stroke="var(--line)" strokeDasharray="4 5"/><text x="45" y={ypos(tick*index)+5} textAnchor="end">{value(tick*index)}</text></g>)}
    {!survival&&component===2&&<polygon points={band} fill="url(#range)"/>}
    <line x1={xpos(start)} x2={xpos(start)} y1={15} y2={200} stroke="#718197" strokeDasharray="4 4"/>
    <path d={points(history,0)} fill="none" stroke="var(--mint)" strokeWidth="3.3" strokeLinejoin="round"/>
    <path d={points([base,...future],start)} fill="none" stroke="var(--gold)" strokeWidth="3.3" strokeDasharray="8 5"/>
    {values.map((row,index)=><g key={row.year}>{row.point!=null&&<circle cx={xpos(index)} cy={ypos(row.point)} r="4.9" stroke="var(--panel)" strokeWidth="2" fill={index<=start?'var(--mint)':'var(--gold)'}><title>{row.year} · {value(row.point)}</title></circle>}
      {(values.length<11||index%2===0||index===values.length-1)&&<text x={xpos(index)} y="226" textAnchor="middle">{row.year}</text>}</g>)}
  </svg><div className="legend"><span>{tr('Observed','实际')}</span><span>{tr('Projection','预测')}</span>{!survival&&component===2&&<span>{tr('10–90% range','10–90% 区间')}</span>}</div></div>
}

function Detail({profile,year,team}:{profile:Profile;year:number;team:string}){
  const {current:row,cn,tr,compare,local,data,go}=useAtlas()
  const [tab,setTab]=useState(0)
  const [horizon,setHorizon]=useState(5)
  const [preset,setPreset]=useState(0)
  const [sliders,setSliders]=useState([100,100,100])
  const [simulation,setSimulation]=useState<Path>()
  const [error,setError]=useState(false)
  const [busy,setBusy]=useState(false)
  const [component,setComponent]=useState(2)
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
  const curve=path.slice(0,horizon).map(([chance,lowWeeks,medianWeeks,highWeeks,low,median,high,...parts])=>
    metric===production&&!roster?[chance,low!,median!,high!,...parts.slice(data.methods.length)]:
    [chance,lowWeeks,medianWeeks,highWeeks,...parts.slice(0,data.methods.length)])
  const result=curve[horizon-1]
  const line=statList(selected.pos)
  const log=[...line,'active_weeks']
  const settings=weeksOnly?{active_weeks:weeks}:{opportunity:sliders[0]/100,efficiency:sliders[1]/100,availability:sliders[2]/100}
  const readout=(value:number)=>roster?pct(value):fmt(value,1)
  const point=roster?result[0]:result[component]??result[2]
  const presets=[tr('Baseline','基准'),...(weeksOnly?data.weekPresets.map(count=>count+' '+label('active_weeks',cn)):[tr('More volume +25%','机会 +25%'),tr('Lower volume −25%','机会 −25%'),tr('Efficiency +15%','效率 +15%'),tr('Missed season','赛季缺席')])]
  const heading=label(metric,cn)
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
    <section className="hero">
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
        <p>{[profile.college,selected.age?tr('Age ','年龄 ')+selected.age:null,profile.pick?profile.draft+' '+tr('Pick #','顺位 ')+profile.pick:row.first+'–'+row.last].filter(Boolean).join('   /   ')}</p>
        <div className="actions"><button className="primary" onClick={()=>compare(row.id)}><ArrowLeftRight/>{tr('Compare','对比')}</button><button onClick={share}><Download/>{tr('Scouting card','球探卡')}</button></div>
      </div>
    </section>
    <section className="metrics">{line.map(stat=><div key={stat}><small>{label(stat,cn)}</small><strong>{fmt(selected.stats[stat],1)}</strong><span>{selected.year} {tr('season','赛季')}</span></div>)}</section>
    {selected!==latest&&<small>{tr('Forecasts and comparisons use the latest roster season: ','预测与对比基于最近在册赛季：')}{latest.year} · {latest.pos} · {latest.team}</small>}
    <div className="tabs">{[tr('Career forecast','生涯预测'),tr('What-If','情景模拟'),tr('Season log','赛季数据')].map((name,index)=><button key={name} className={tab===index?'active':''} onClick={()=>{setTab(index);setComponent(2)}}>{name}</button>)}</div>
    {tab===2?<section className="panel tablewrap" tabIndex={0}><table><thead><tr><th>{tr('Season','赛季')}</th><th>{tr('Team','球队')}</th><th>{tr('Role','位置')}</th><th>{tr('Tier','等级')}</th>{log.map(stat=><th key={stat}>{label(stat,cn)}</th>)}</tr></thead>
      <tbody>{[...profile.history].reverse().map(rec=><tr key={rec.year}><td>{rec.year}</td><td>{rec.teams.join('/')}</td><td>{rec.pos}</td><td><TierBadge tier={rec.tier} compact/></td>{log.map(stat=><td key={stat}>{fmt(rec.stats[stat],1)}</td>)}</tr>)}</tbody></table></section>:<>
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
      <div className="line sub"><span>{row.last+horizon} · {tr('Forecast','预测')} <b>{readout(point)}</b></span>
      {local&&!roster&&tab===0?<select aria-label="Model" value={component} onChange={event=>setComponent(Number(event.target.value))}><option value={2}>{tr('Adaptive ensemble','自适应集成')}</option>{data.methods.map((name,index)=><option value={index+4} key={name}>{name}</option>)}</select>:<span className="tag">{tr('Adaptive ensemble','自适应集成')}</span>}</div>
      <Curve profile={profile} path={curve} horizon={horizon} metric={metric} component={component}/>
      <div className="summary">{!roster&&component===2&&[tr('Floor','下沿'),tr('Median','中位数'),tr('Ceiling','上沿')].map((name,index)=><div key={name}><small>{name}</small><strong>{fmt(result[index+1],1)}</strong></div>)}<div><small>{tr('Roster probability','留队概率')}</small><strong>{pct(result[0])}</strong></div></div>
      <div className="line"><span>{tr('Expected roster seasons · next 10','未来十年预计在册赛季')} <b className="gold">{fmt(rosterYears(path),1)}</b></span>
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
    <div className="line"><h2>{tr('Position comparisons','同位置对比')}</h2><span className="tag">{row.pos} · {fmt(peers.length+1)}</span></div>
    {percentile!=null&&<p>{tr('Peak','巅峰')} {label(metric,cn)} · {fmt(row.peak,1)} · {tr('Above','高于')} {pct(percentile)} {tr('of measured peers','的同位置球员')}</p>}
    <p>{tr('Closest by roster years, peak production when recorded and estimated retention.','依据在册年数、已记录的巅峰数据和预计留队概率匹配。')}</p>
    {similar.map(peer=><div key={peer.id} className="line"><button className="text" onClick={()=>open(peer.id)}><Emblem row={peer}/>{peer.name} · {peer.last}</button><button onClick={()=>{compare(row.id);compare(peer.id)}}><Plus/>{tr('Compare','对比')}</button></div>)}
  </section>
}

export function Compare({ids,setIds,players}:{ids:string[];setIds:(ids:string[])=>void;players:Row[]}){
  const {tr,find,open,cn,current,data}=useAtlas()
  const [query,setQuery]=useState('')
  const [profiles,setProfiles]=useState<Profile[]>([])
  const [error,setError]=useState(false)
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
  const list=players.filter(row=>!choices.includes(row.id)&&row.name.toLowerCase().includes(query.toLowerCase())).slice(0,6)
  return <article className="page"><h1>{tr('Compare arena','球员对比')}</h1><p>{tr('Compare up to three players. Production is specific to each position.','可对比三名球员，各位置的统计口径不同。')}</p>
    {choices.length<3&&<section className="panel stack"><input value={query} placeholder={tr('Search for a player to add','搜索并添加球员')} onChange={event=>setQuery(event.target.value)}/><div className="actions">{list.map(row=><button key={row.id} onClick={()=>{setIds([...choices,row.id]);setQuery('')}}><Emblem row={row}/>{row.name} · {row.pos} · {row.team}</button>)}</div></section>}
    {!profiles.length?<Waiting error={error}/>:<div className="comparison">{profiles.map(profile=>{
      const row=find.get(profile.id)!
      return <section className="panel stack" key={profile.id}><div className="line"><Emblem row={row}/>{choices.length>1&&<button aria-label={tr('Remove','移除')} className="icon" onClick={()=>setIds(choices.filter(key=>key!==row.id))}><X/></button>}</div>
        <h2>{row.name}</h2><p>{row.pos} · {row.team} · {row.first}–{row.last}</p><TierBadge tier={tierAt(row)}/>
        {statList(row.pos).map(stat=><div className="line" key={stat}><span>{label(stat,cn)}</span><b>{fmt(profile.history.at(-1)!.stats[stat],1)}</b></div>)}
        <div className="line"><span>{tr('Roster years · next 10','未来十年在册赛季')}</span><b>{fmt(rosterYears(profile.forecast),1)}</b></div>
        <h3>{tr('Median active weeks · roster probability','激活周数中位数 · 留队概率')}</h3>
        {[1,3,5,10].map(year=><div key={year}><div className="line">+{year}{tr('Y','年')}<b>{fmt(profile.forecast[year-1][2],1)} · {pct(profile.forecast[year-1][0])}</b></div><progress max="1" value={profile.forecast[year-1][0]}/></div>)}
        <button onClick={()=>open(row.id)}>{tr('View profile','球员档案')}<ArrowUpRight/></button>
      </section>})}</div>}
    <ReviewButton evidence={{comparison:profiles.map(profile=>({name:profile.name,latest:profile.history.at(-1),metric:data.roles[find.get(profile.id)!.pos][0],forecast:outlook(profile.forecast)}))}}/>
  </article>
}
