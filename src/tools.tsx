import {type CSSProperties,type MouseEvent,useEffect,useRef,useState} from 'react'
import {ArrowUpDown,ArrowUpRight,ChevronRight,RefreshCw} from 'lucide-react'
import {AnimNum,colors,Emblem,fmt,fmtDelta,InfoTip,isReducedMotion,label,outlook,pct,post,ReviewButton,rosterYears,teams as teamNames,tierAt,TierBadge,useAtlas,useFile,Waiting,type Path} from './data'

type Pick = {name:string;pos:string;school:string;team?:string;pick?:number;id?:string;testing:number|null;firstFive?:number;slot?:number;forty?:number;vertical?:number}
type Club = {dt:string;team:string;player_name:string;gsis_id:string;pos_grp:string;pos_abb:string;pos_slot:string;pos_rank:string}
type DepthData = {depth:Club[];style:Record<number,Record<string,[number,number,Record<string,number>]>>}
type Scores = {mae:number;rmse:number;baseline:number;n:number;brier?:number;coverage?:number;actual?:number;predicted?:number;methods:number[];weights:number[];calibration:number;training:number}
type LabData = {reports:Record<number,Record<string,Record<string,Scores>>>;audit:{year:number;players:number;teams:number;stats:number;unresolved:number;unmatched:number;weekly:number;weeklyUnmatched:number}[];feeds:[string,string,number,string][]}
type Templates = Record<string,{volume:number;age:number;games:number;path:Path}[]>
type SortKey = 'name'|'pos'|'school'|'forty'|'vertical'|'testing'|'capital'|'usage'|'pick'|'team'|'firstFive'|'slot'|'diff'

const METHOD_COLORS = ['#00a3ff','#25d08a','#ff9f43','#a66cff','#ff5c77','#5bc0de']

function medianOf(values:number[]):number|null{
  if(!values.length)return null
  const sorted=[...values].sort((a,b)=>a-b)
  const mid=Math.floor(sorted.length/2)
  return sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2
}

function deltaClass(value:number,eps=0.05){
  if(value>eps)return 'is-up'
  if(value<-eps)return 'is-down'
  return 'is-flat'
}

function ProspectFanChart({path,metric}:{path:Path;metric:string}){
  const {data,cn,tr}=useAtlas()
  const hasProd=metric!=='roster'&&path.some(step=>step[5]!=null)
  const [mode,setMode]=useState<'weeks'|'roster'|'prod'>('weeks')
  const [hover,setHover]=useState<number|null>(null)
  const activeMode=mode==='prod'&&!hasProd?'weeks':mode

  const years=data.horizons
  const targetPoints=years.map(year=>{
    const row=path[year-1]
    if(activeMode==='roster')return {year,low:row[0]*100,mid:row[0]*100,high:row[0]*100,roster:row[0]}
    if(activeMode==='prod')return {year,low:row[4]??null,mid:row[5]??null,high:row[6]??null,roster:row[0]}
    return {year,low:row[1],mid:row[2],high:row[3],roster:row[0]}
  })
  const ptSig=targetPoints.map(p=>`${p.low??''},${p.mid??''},${p.high??''}`).join(';')
  const [animPts,setAnimPts]=useState(targetPoints)
  const prevRef=useRef({mode:activeMode,pts:targetPoints})
  useEffect(()=>{
    const prev=prevRef.current
    if(isReducedMotion()||prev.mode!==activeMode||prev.pts.length!==targetPoints.length){
      prevRef.current={mode:activeMode,pts:targetPoints}
      setAnimPts(targetPoints)
      return
    }
    const fromPts=prev.pts
    let raf=0
    const start=performance.now()
    const lerp=(a:number|null,b:number|null,t:number)=>b==null?null:a==null?b:a+(b-a)*t
    const tick=(now:number)=>{
      const raw=Math.min(1,(now-start)/360)
      const e=1-Math.pow(1-raw,3)
      const next=targetPoints.map((tp,i)=>({
        ...tp,
        low:lerp(fromPts[i]?.low??null,tp.low,e),
        mid:lerp(fromPts[i]?.mid??null,tp.mid,e),
        high:lerp(fromPts[i]?.high??null,tp.high,e)
      }))
      prevRef.current={mode:activeMode,pts:raw>=1?targetPoints:next}
      setAnimPts(raw>=1?targetPoints:next)
      if(raw<1)raf=requestAnimationFrame(tick)
    }
    raf=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(raf)
  },[activeMode,ptSig])
  const points=isReducedMotion()||prevRef.current.mode!==activeMode?targetPoints:animPts

  const validValues=points.flatMap(p=>[p.low,p.mid,p.high].filter((v):v is number=>v!=null))
  const rawMax=validValues.length?Math.max(...validValues):1
  const maxY=activeMode==='roster'?100:Math.max(1,Math.ceil(rawMax*1.12))
  const W=640,H=220,PL=46,PR=18,PT=18,PB=30
  const chartW=W-PL-PR,chartH=H-PT-PB
  const xAt=(index:number)=>PL+(years.length<=1?chartW/2:(index/(years.length-1))*chartW)
  const yAt=(value:number)=>PT+chartH-(Math.max(0,Math.min(maxY,value))/maxY)*chartH

  const validPoints=points.map((p,index)=>({...p,index})).filter(p=>p.mid!=null)
  const lineD=validPoints.map((p,i)=>`${i?'L':'M'}${xAt(p.index).toFixed(1)},${yAt(p.mid!).toFixed(1)}`).join(' ')
  const bandPoints=points.map((p,index)=>({...p,index})).filter(p=>p.low!=null&&p.high!=null)
  const bandD=activeMode!=='roster'&&bandPoints.length>1
    ? `${bandPoints.map((p,i)=>`${i?'L':'M'}${xAt(p.index).toFixed(1)},${yAt(p.high!).toFixed(1)}`).join(' ')} ${[...bandPoints].reverse().map(p=>`L${xAt(p.index).toFixed(1)},${yAt(p.low!).toFixed(1)}`).join(' ')} Z`
    : ''

  const yTicks=[0,0.25,0.5,0.75,1].map(step=>maxY*step)
  const stroke=activeMode==='roster'?'#25d08a':activeMode==='prod'?'#ff9f43':'#00a3ff'
  const fill=activeMode==='prod'?'rgba(255,159,67,.18)':'rgba(0,163,255,.18)'
  const activePoint=hover!=null?points[hover]:null
  const unitLabel=activeMode==='roster'?tr('Roster %','留队概率'):activeMode==='prod'?label(metric,cn):label('active_weeks',cn)

  function handleMove(event:MouseEvent<SVGSVGElement>){
    const rect=event.currentTarget.getBoundingClientRect()
    const svgX=((event.clientX-rect.left)/rect.width)*W
    const ratio=Math.max(0,Math.min(1,(svgX-PL)/chartW))
    setHover(Math.round(ratio*(years.length-1)))
  }

  return <div className="stack">
    <div className="line">
      <div className="actions">
        <button type="button" className={activeMode==='weeks'?'chosen':''} onClick={()=>setMode('weeks')}>{label('active_weeks',cn)}</button>
        <button type="button" className={activeMode==='roster'?'chosen':''} onClick={()=>setMode('roster')}>{tr('Roster %','留队概率')}</button>
        {hasProd&&<button type="button" className={activeMode==='prod'?'chosen':''} onClick={()=>setMode('prod')}>{label(metric,cn)}</button>}
      </div>
      <span className="muted">{activeMode==='roster'?tr('Projected roster probability','预计留队概率'):tr('P10–P90 band & median','P10–P90 区间与中位数')} <InfoTip term="range"/></span>
    </div>
    <div className="chartwrap" onMouseLeave={()=>setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={unitLabel} onMouseMove={handleMove} style={{width:'100%',height:'auto',display:'block'}}>
        {yTicks.map(tick=><g key={tick}>
          <line x1={PL} x2={W-PR} y1={yAt(tick)} y2={yAt(tick)} stroke="currentColor" strokeOpacity="0.1" strokeDasharray="3 4"/>
          <text x={PL-8} y={yAt(tick)+4} textAnchor="end" fontSize="11" fill="currentColor" opacity="0.65">{activeMode==='roster'?`${Math.round(tick)}%`:fmt(tick,tick<10?1:0)}</text>
        </g>)}
        {years.map((year,index)=><text key={year} x={xAt(index)} y={H-8} textAnchor="middle" fontSize="11" fill="currentColor" opacity="0.65">+{year}</text>)}
        {bandD&&<path className="curve-band" d={bandD} fill={fill}/>}
        {lineD&&<path key={'pf-'+activeMode} className="curve-obs" pathLength={100} d={lineD} fill="none" stroke={stroke} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"/>}
        {lineD&&<path className="curve-proj" d={lineD} fill="none" stroke={stroke} strokeOpacity=".45" strokeWidth="1.6" strokeDasharray="6 6"/>}
        {validPoints[0]&&<circle className="curve-beacon" cx={xAt(validPoints[0].index)} cy={yAt(validPoints[0].mid!)} r="4.5" fill="none" stroke={stroke} strokeWidth="1.5"/>}
        {hover!=null&&<line className="chart-guide" x1={xAt(hover)} x2={xAt(hover)} y1={PT} y2={PT+chartH} stroke={stroke} strokeWidth="1" strokeDasharray="3 3" opacity="0.7"/>}
        {validPoints.map(p=><circle key={p.year} cx={xAt(p.index)} cy={yAt(p.mid!)} r={hover===p.index?5.5:3.2} fill={stroke} stroke="var(--bg,#111)" strokeWidth="1.5" tabIndex={0} onFocus={()=>setHover(p.index)} onBlur={()=>setHover(null)}/>)}
      </svg>
      {activePoint&&<div className="chart-tooltip" style={{left:`${Math.min(82,Math.max(18,(xAt(hover!)/W)*100))}%`}}>
        <strong>+{activePoint.year} · {unitLabel}</strong>
        {activeMode==='roster'
          ? <span>{pct(activePoint.roster)}</span>
          : <>
              <span>{tr('Median','中位数')}: {fmt(activePoint.mid,1)}</span>
              {activePoint.low!=null&&activePoint.high!=null&&<span className="chart-tooltip-band">P10–P90: {fmt(activePoint.low,1)} – {fmt(activePoint.high,1)}</span>}
              <span>{tr('Roster','留队')}: {pct(activePoint.roster)}</span>
            </>}
      </div>}
    </div>
  </div>
}

export function Prospect(){
  const {local,data,cn,tr,find,open}=useAtlas()
  const templates=useFile<Templates>('prospects')
  const [name,setName]=useState('')
  const [pos,setPos]=useState('QB')
  const [age,setAge]=useState(22)
  const [games,setGames]=useState(12)
  const [volume,setVolume]=useState(2500)
  const [path,setPath]=useState<Path>()
  const [error,setError]=useState(false)
  const [busy,setBusy]=useState(false)
  const [metric,scale]=data.roles[pos]
  const [forty,setForty]=useState('')
  const [vertical,setVertical]=useState('')
  const draft=useFile<Pick[]>('draft-'+data.latestDraft)
  const [added,setAdded]=useState(false)

  const testingGauge=(field:'forty'|'vertical',raw:string)=>{
    const value=Number(raw)
    if(!raw||!Number.isFinite(value))return null
    if(field==='forty'&&(value<3||value>9))return null
    if(field==='vertical'&&(value<5||value>60))return null
    const sample=draft.value?.filter(other=>other.pos===pos&&other[field]!=null)||[]
    if(sample.length<10)return null
    const better=sample.filter(other=>field==='forty'?other[field]!>value:other[field]!<value).length
    return {pct:Math.round((better/sample.length)*100),n:sample.length}
  }
  const fortyGauge=testingGauge('forty',forty)
  const verticalGauge=testingGauge('vertical',vertical)

  const peers=forty&&vertical?draft.value?.filter(row=>row.pos===pos&&row.forty!=null&&row.vertical!=null).sort((first,second)=>{
    const distance=(row:Pick)=>Math.abs((row.forty!-Number(forty))*15)+Math.abs(row.vertical!-Number(vertical))
    return distance(first)-distance(second)
  }).slice(0,3):undefined
  const template=templates.value?.[pos]?.slice().sort((first,second)=>{
    const score=(entry:typeof first)=>Math.abs(entry.age-age)/4+Math.abs(games-entry.games)/17+Math.abs(volume-entry.volume)/scale
    return score(first)-score(second)
  })[0]
  const result=local?path:template?.path
  function addProspect(){
    const row:Pick={name:name.trim(),pos,school:tr('Manual entry','手动录入'),testing:null,
      forty:Number(forty)||undefined,vertical:Number(vertical)||undefined}
    const tests=['forty','vertical'] as const
    const scores=tests.flatMap(field=>{
      const sample=draft.value?.filter(other=>other.pos===pos&&other[field])||[]
      if(!row[field]||sample.length<10)return []
      return [sample.filter(other=>field==='forty'?other[field]!>row[field]!:other[field]!<row[field]!).length/sample.length]
    })
    if(scores.length)row.testing=Math.round(100*scores.reduce((sum,value)=>sum+value,0)/scores.length)
    const list=manualClass(data.latestDraft+1)
    localStorage.setItem('atlas-class-'+(data.latestDraft+1),JSON.stringify([...list.filter(other=>other.name!==row.name||other.pos!==pos),row]))
    setAdded(true)
  }
  async function evaluate(){
    setError(false);setBusy(true)
    try{setPath(await post<Path>('project',{version:data.version,age,pos,volume,games}))}
    catch{setError(true)}finally{setBusy(false)}
  }
  return <article className="page"><h1>{tr('Custom prospect','自定义新秀')}</h1>
    <p>{tr('Enter an expected NFL rookie workload. College totals are not automatically converted to NFL performance.','输入预计 NFL 新秀赛季数据。大学数据不会自动换算为 NFL 成绩。')}</p>
    <section className="panel stack">
      <form className="stack" onSubmit={event=>{event.preventDefault();if(local)evaluate()}} onChange={()=>{setPath(undefined);setAdded(false)}}>
        <div className="stack">
          <h3>{tr('Player & role','球员与位置')}</h3>
          <div className="inputs">
            <label>{tr('Prospect name','姓名')}<input maxLength={65} placeholder={tr('Your prospect','新秀')} value={name} onChange={event=>setName(event.target.value)}/></label>
            <label>{tr('Position','位置')}<select value={pos} onChange={event=>{setPos(event.target.value);setVolume(Math.round(data.roles[event.target.value][1]*.6))}}>{Object.keys(data.roles).map(key=><option key={key}>{key}</option>)}</select></label>
            <label>{tr('Age','年龄')}<input type="number" required min="18" max="55" value={age} onChange={event=>setAge(Number(event.target.value))}/></label>
          </div>
        </div>
        <div className="stack">
          <h3>{tr('Projected rookie workload','预计新秀赛季负荷')}</h3>
          <div className="inputs">
            <label>{label('active_weeks',cn)}<input type="number" required min="0" max="17" value={games} onChange={event=>setGames(Number(event.target.value))}/></label>
            {metric!=='roster'&&<label>{label(metric,cn)}<input type="number" required min="0" max={scale*3} step="any" value={volume} onChange={event=>setVolume(Number(event.target.value))}/></label>}
          </div>
        </div>
        <div className="stack">
          <h3>{tr('Testing measurements','体测数据')} <InfoTip term="testing"/></h3>
          <div className="inputs">
            <label>{tr('40-yard dash (s)','40 码跑（秒）')}<input placeholder="4.70" min="3" max="9" type="number" step=".01" value={forty} onChange={event=>setForty(event.target.value)}/></label>
            <label>{tr('Vertical (in)','纵跳（英寸）')}<input placeholder="34" min="5" max="60" type="number" step=".5" value={vertical} onChange={event=>setVertical(event.target.value)}/></label>
          </div>
          {(fortyGauge||verticalGauge)&&<div className="peer-grid">
            {fortyGauge&&<div className="peer-card stack">
              <div className="line"><small>{tr('40-yd percentile','40 码百分位')} ({pos})</small><strong><AnimNum value={fortyGauge.pct} suffix="th"/></strong></div>
              <div className="pct-bar"><div className="pct-fill" style={{width:`${fortyGauge.pct}%`}}/></div>
              <small>n = {fortyGauge.n}</small>
            </div>}
            {verticalGauge&&<div className="peer-card stack">
              <div className="line"><small>{tr('Vertical percentile','纵跳百分位')} ({pos})</small><strong><AnimNum value={verticalGauge.pct} suffix="th"/></strong></div>
              <div className="pct-bar"><div className="pct-fill" style={{width:`${verticalGauge.pct}%`}}/></div>
              <small>n = {verticalGauge.n}</small>
            </div>}
          </div>}
        </div>
        <div className="actions">
          {local&&<button className="primary" disabled={busy}>{tr('Evaluate','评估')}<ChevronRight/></button>}
          <button type="button" disabled={!name.trim()||added||!draft.value||(!!forty&&(+forty<3||+forty>9))||(!!vertical&&(+vertical<5||+vertical>60))} onClick={addProspect}>{added?tr('Added on this device','已保存到本设备'):tr('Save to upcoming board','保存到下届选秀榜')} · {data.latestDraft+1}</button>
        </div>
      </form>
      {forty&&vertical&&<div className="stack">
        <h3>{tr('Nearest testing profiles (not model inputs)','体测近似球员（不作为模型输入）')}</h3>
        {peers&&peers.length>0?<div className="peer-grid">
          {peers.map((row,index)=>{
            const match=row.id?find.get(row.id):undefined
            return <div className="peer-card stack" key={`${row.name}-${index}`}>
              <div className="line">
                {match?<button type="button" className="text" onClick={()=>open(row.id!)}><Emblem row={match}/>{row.name}<TierBadge tier={tierAt(match)} compact/></button>:<strong>{row.name}</strong>}
                <span>{row.pos}</span>
              </div>
              <small>{row.school||'—'} · {tr('40 yd','40 码')} {fmt(row.forty,2)}s · {tr('Vert','纵跳')} {fmt(row.vertical,1)} in{row.testing!=null?` · ${row.testing}th`:''}</small>
            </div>
          })}
        </div>:<p>—</p>}
      </div>}
      {!local&&template&&<p>{tr('Web estimate · nearest preset, not a live prediction','网页估计 · 使用最接近的预设，并非实时预测')} · {template.age} {tr('years','岁')} · {template.games} {label('active_weeks',cn)} {metric!=='roster'?'· '+fmt(template.volume)+' '+label(metric,cn):''}</p>}
      {(error||templates.error)&&<p role="alert">{tr('Forecast not available. Check the inputs and local edition.','预测不可用，请检查输入与本地服务。')}</p>}
    </section>
    {result&&<section className="panel stack">
      <div className="line">
        <h2>{name||tr('Prospect','新秀')} · {pos}</h2>
        <span>{tr('Expected roster seasons · next 10','未来十年预计在册赛季')} · <strong><AnimNum value={rosterYears(result)} decimals={1}/></strong> <InfoTip term="roster"/></span>
      </div>
      <p>{tr('Ranges assume roster presence.','区间以在册为条件。')}</p>
      <ProspectFanChart path={result} metric={metric}/>
      <div className="tablewrap" tabIndex={0}><table><thead><tr>{[tr('Year','年份'),label('active_weeks',cn)+' · P10 / 50 / 90',...(metric!=='roster'?[label(metric,cn)+' · P10 / 50 / 90']:[]),tr('Roster','留队概率')].map(item=><th key={item}>{item}</th>)}</tr></thead><tbody>{data.horizons.map(year=>{
        const row=result[year-1]
        return <tr key={year}><td>+{year}</td><td>{row.slice(1,4).map(value=>fmt(value,1)).join(' / ')}</td>{metric!=='roster'&&<td>{row[5]==null?'—':row.slice(4,7).map(value=>fmt(value,1)).join(' / ')}</td>}<td>{pct(row[0])}</td></tr>
      })}</tbody></table></div>
      <ReviewButton evidence={{name,pos,age,games,volume,metric,basis:local?'live simulation':'nearest template, not individual inference',result:outlook(result)}}/></section>}
  </article>
}

function manualClass(year:number):Pick[]{
  try{return JSON.parse(localStorage.getItem('atlas-class-'+year)||'[]')}catch{return []}
}

export function Draft(){
  const {data,tr,go,open,find}=useAtlas()
  const [year,setYear]=useState(data.boards[0])
  const [pos,setPos]=useState('')
  const [query,setQuery]=useState('')
  const [reveal,setReveal]=useState(false)
  const [club,setClub]=useState('')
  const [sort,setSort]=useState<{key:SortKey;dir:'asc'|'desc'}|null>(null)
  const teams=useFile<DepthData>('teams')
  const styles=teams.value?.style[year-1]
  const usage=styles?.[club]?.[2]
  const capital=data.capital[year]||data.capital[data.latestDraft]
  const {value,error}=useFile<Pick[]>('draft-'+Math.min(year,data.boards[0]))
  const upcoming=year>data.latestDraft
  const manual=upcoming?manualClass(year):[]
  const pending=year>data.boards[0]&&!manual.length
  const filtered=(year>data.boards[0]?manual:value?.concat(manual))?.filter(row=>(!pos||row.pos===pos)&&row.name.toLowerCase().includes(query.toLowerCase()))

  const rows=filtered?[...filtered]:undefined
  if(rows){
    if(sort){
      const valOf=(row:Pick):string|number|null=>{
        switch(sort.key){
          case 'name': return row.name
          case 'pos': return row.pos
          case 'school': return row.school||null
          case 'forty': return row.forty??null
          case 'vertical': return row.vertical??null
          case 'testing': return row.testing??null
          case 'capital': return capital[row.pos]??null
          case 'usage': return usage?.[row.pos]??null
          case 'pick': return row.pick??null
          case 'team': return row.team||null
          case 'firstFive': return row.firstFive??null
          case 'slot': return row.slot??null
          case 'diff': return row.firstFive!=null&&row.slot!=null?row.firstFive-row.slot:null
        }
      }
      rows.sort((left,right)=>{
        const a=valOf(left),b=valOf(right)
        if(a==null&&b==null)return left.name.localeCompare(right.name)
        if(a==null)return 1
        if(b==null)return -1
        const cmp=typeof a==='string'&&typeof b==='string'?a.localeCompare(b):Number(a)-Number(b)
        return sort.dir==='asc'?cmp:-cmp
      })
    }else if(!reveal){
      rows.sort((left,right)=>(right.testing??-1)-(left.testing??-1)||left.name.localeCompare(right.name))
    }
  }

  function toggleSort(key:SortKey){
    const ascByDefault=key==='name'||key==='pos'||key==='school'||key==='forty'||key==='capital'||key==='pick'||key==='team'||key==='slot'
    setSort(prev=>prev?.key===key?{key,dir:prev.dir==='asc'?'desc':'asc'}:{key,dir:ascByDefault?'asc':'desc'})
  }
  const sortHeader=(key:SortKey,text:string)=><th aria-sort={sort?.key===key?(sort.dir==='asc'?'ascending':'descending'):'none'}>
    <button type="button" className="sort-btn" onClick={()=>toggleSort(key)}>{text}<ArrowUpDown size={13}/></button>
  </th>

  const measuredCount=rows?rows.filter(r=>r.testing!=null).length:0
  const medianForty=rows?medianOf(rows.map(r=>r.forty).filter((v):v is number=>v!=null)):null
  const topTest=rows&&measuredCount?Math.max(...rows.map(r=>r.testing).filter((v):v is number=>v!=null)):null

  return <article className="page">
    <h1>{tr('Draft board','选秀榜')}</h1>
    <p>{tr('Testing rank uses only the 40-yard dash and vertical jump relative to the same position up to the selected year. Not a career grade.','体测排名仅使用所选年份及之前同位置的 40 码跑和纵跳表现，不代表生涯评级。')} <InfoTip term="testing"/></p>
    <section className="panel stack"><div className="actions">
      <select aria-label={tr('Draft year','选秀年份')} value={year} onChange={event=>{setYear(Number(event.target.value));setReveal(false);setClub('');setSort(null)}}>
        <option value={data.latestDraft+1}>{data.latestDraft+1} · {tr('Upcoming','即将到来')}</option>
        {data.boards.filter(season=>season<=data.latestDraft).map(season=><option key={season}>{season}</option>)}
      </select>
      <select aria-label="Position" value={pos} onChange={event=>setPos(event.target.value)}><option value="">{tr('All positions','全部位置')}</option>{Object.keys(data.roles).map(item=><option key={item}>{item}</option>)}</select>
      <input placeholder={tr('Search class','搜索新秀')} value={query} onChange={event=>setQuery(event.target.value)}/>
      {styles&&<select aria-label={tr('Team fit','球队适配')} value={club} onChange={event=>setClub(event.target.value)}><option value="">{tr('Team fit','球队适配')}</option>{Object.keys(styles).sort().map(name=><option key={name}>{name}</option>)}</select>}
      {!upcoming?<button className={reveal?'chosen':''} onClick={()=>{setReveal(!reveal);setSort(null)}}>{reveal?tr('Hide outcomes','隐藏结果'):tr('Reveal outcomes','显示选秀结果')}</button>:<button onClick={()=>go('prospect')}>{tr('Add prospect','添加新秀')}</button>}
    </div>
    {pending?<div className="empty"><h3>{tr('Awaiting open prospect data','等待公开新秀数据')}</h3><p>{tr('This class has no verified records yet. Evaluate a prospect manually.','此届暂无已验证名单。可手动评估新秀。')}</p><button onClick={()=>go('prospect')}>{tr('Custom prospect','自定义新秀')}<ArrowUpRight/></button></div>:!rows?<Waiting error={error}/>:<>
      <div className="kpi-strip">
        <div><small>{tr('Entries','记录数')}</small><strong><AnimNum value={rows.length}/></strong></div>
        <div><small>{tr('Measured testing','有效体测')}</small><strong><AnimNum value={measuredCount}/></strong></div>
        <div><small>{tr('Median 40 yd','40 码中位数')}</small><strong>{medianForty!=null?<AnimNum value={medianForty} decimals={2} suffix=" s"/>:'—'}</strong></div>
        <div><small>{tr('Top test %ile','最高体测百分位')}</small><strong>{topTest!=null?<AnimNum value={topTest}/>:'—'}</strong></div>
      </div>
      <p>{fmt(rows.length)} {tr('records · Missing tests are unranked. Manual entries use the latest drafted class as reference. Slot baseline is median roster years in the first five seasons of nearby picks from older classes.','条记录 · 体测缺失不排名，手动录入参考最近一届。顺位基准为往届相邻顺位前五季在册年数中位数。')}</p>
      <p>{tr('Position value: median pick in the previous five classes with at least five selections. Lower means earlier.','位置价值：前五届至少五次入选的同位置顺位中位数，越低越靠前。')}
        {usage&&(' '+club+' · '+(year-1)+' · '+tr('Fit proxy: positional share of pass attempts (QB) or carries plus targets (backs and receivers) per offensive play. Not a player grade.','适配参考：每档进攻中该位置的传球出手（四分卫）或冲球及接球目标占比，不代表个人能力。'))}</p>
      <div className="tablewrap" tabIndex={0}><table><thead><tr>
        {sortHeader('name',tr('Player','球员'))}
        {sortHeader('pos',tr('Pos','位置'))}
        {sortHeader('school',tr('College','学校'))}
        {sortHeader('forty',tr('40 yd','40 码'))}
        {sortHeader('vertical',tr('Vertical','纵跳'))}
        {sortHeader('testing',tr('Test %ile','体测百分位'))}
        {sortHeader('capital',tr('Position value','位置价值'))}
        {usage&&sortHeader('usage',club+' '+tr('usage','使用率'))}
        {reveal&&<>
          {sortHeader('pick',tr('Pick','顺位'))}
          {sortHeader('team',tr('Club','球队'))}
          {sortHeader('firstFive',tr('Years','年数'))}
          {sortHeader('slot',tr('Slot baseline','顺位基准'))}
          {sortHeader('diff',tr('Years vs. slot','超出基准年数'))}
        </>}
      </tr></thead><tbody>
        {rows.map((row,index)=>{
          const diff=row.firstFive!=null&&row.slot!=null?row.firstFive-row.slot:null
          return <tr key={`${row.name}-${row.pos}-${index}`}><td>{reveal&&row.id?<button className="text" onClick={()=>open(row.id!)}>{find.has(row.id)&&<Emblem row={find.get(row.id)!}/>}{row.name}{find.has(row.id)&&<TierBadge tier={tierAt(find.get(row.id)!)} compact/>}</button>:row.name}</td><td>{row.pos}</td><td>{row.school||'—'}</td><td>{fmt(row.forty,2)}</td><td>{fmt(row.vertical,1)}</td><td className="gold">{row.testing!=null?<div className="stack"><span>{fmt(row.testing)}</span><div className="pct-bar"><div className="pct-fill" style={{width:`${Math.min(100,Math.max(0,row.testing))}%`}}/></div></div>:'—'}</td><td>{fmt(capital[row.pos],1)}</td>{usage&&<td>{pct(usage[row.pos])}</td>}
            {reveal&&<><td>{fmt(row.pick)}</td><td>{row.team||'—'}</td><td>{fmt(row.firstFive)}</td><td>{fmt(row.slot,1)}</td><td>{diff!=null?<span className={`delta-pill ${deltaClass(diff)}`}>{fmtDelta(diff,1)}</span>:'—'}</td></>}</tr>
        })}
      </tbody></table></div></>}
    </section>
  </article>
}

export function Depth(){
  const {tr,find,open,current,data,local}=useAtlas()
  const {value,error}=useFile<DepthData>('teams')
  const [team,setTeam]=useState(current.last===data.end?current.team:'KC')
  const [changes,setChanges]=useState<Record<string,number>>({})
  const [unit,setUnit]=useState('__ALL__')
  if(!value)return <Waiting error={error}/>
  const roster=value.depth.filter(entry=>entry.team===team)
  const groups=[...new Set(roster.map(entry=>entry.pos_grp))]
  const activeUnit=unit==='__ALL__'||groups.includes(unit)?unit:'__ALL__'
  const visibleGroups=activeUnit==='__ALL__'?groups:[activeUnit]
  const ratio=value.style[data.end][team]
  const origin=value.style[data.end][current.team]
  const relevant=['QB','RB','WR','TE','FB'].includes(current.pos)&&current.last===data.end
  const compatibility=relevant&&origin&&ratio?Math.max(0,1-Math.abs(origin[0]-ratio[0])*2-Math.abs(origin[1]-ratio[1])*.05):null
  const passRatePct=ratio?.[0]!=null?Math.min(100,Math.max(0,ratio[0]*100)):0
  const compatPct=compatibility!=null?Math.min(100,Math.max(0,compatibility*100)):0

  return <article className="page">
    <div className="line"><h1>{tr('Depth charts','阵容深度表')}</h1><select aria-label="Team" value={team} onChange={event=>{setTeam(event.target.value);setChanges({});setUnit('__ALL__')}}>{[...new Set(value.depth.map(row=>row.team))].sort().map(club=><option key={club}>{club}</option>)}</select></div>
    <p>{tr('Snapshot','数据日期')} · {roster[0]?.dt.slice(0,10)} · {tr('Last listed team approximates team totals for traded players.','转队球员数据归入最后列出的球队，结果为估计值。')}</p>
    <section className="panel stack" style={{'--team-tint':colors[team]||'#00a3ff',borderTop:`3px solid var(--team-tint)`} as CSSProperties}>
      <div className="line">
        <div>
          <h2>{teamNames[team]||team}</h2>
          <small>{current.name} → {team}</small>
        </div>
        <button onClick={()=>open(current.id)}>{tr('Profile','球员档案')}</button>
      </div>
      <div className="kpi-strip">
        <div className="stack">
          <small>{tr('Pass rate','传球比率')}</small>
          <strong><AnimNum value={ratio?.[0]} asPct/></strong>
          <div className="pct-bar"><div className="pct-fill" style={{width:`${passRatePct}%`}}/></div>
        </div>
        <div className="stack">
          <small>{tr('Yards / target','每次目标码数')}</small>
          <strong><AnimNum value={ratio?.[1]} decimals={2}/></strong>
        </div>
        <div className="stack">
          <small>{tr('Scheme similarity','体系相似度')}</small>
          <strong><AnimNum value={compatibility} asPct/></strong>
          {compatibility!=null&&<div className="pct-bar"><div className="pct-fill" style={{width:`${compatPct}%`}}/></div>}
        </div>
      </div>
      <p>{tr('Offensive fit proxy: compares pass rate and yards per target with the selected player’s latest offense. Not a performance grade. Defense and older roles lack equivalent evidence.','进攻适配参考值：与球员当前球队的传球比例和每次目标码数比较，并非实力评级。防守和旧赛季暂无同等证据。')} <InfoTip term="opportunity"/></p>
      {local&&<div className="line"><p>{tr('Adjust rank to model a share of opportunities by position. Ability is unchanged.','调整排名估计各位置的机会份额，不改变实力。')}</p><button onClick={()=>setChanges({})}><RefreshCw/>{tr('Reset','重置')}</button></div>}
    </section>
    <div className="unit-tabs" role="tablist" aria-label={tr('Unit filter','组别筛选')}>
      <button type="button" role="tab" aria-selected={activeUnit==='__ALL__'} className={activeUnit==='__ALL__'?'chosen':''} onClick={()=>setUnit('__ALL__')}>{tr('All','全部')} ({roster.length})</button>
      {groups.map(group=><button key={group} type="button" role="tab" aria-selected={activeUnit===group} className={activeUnit===group?'chosen':''} onClick={()=>setUnit(group)}>{group} ({roster.filter(r=>r.pos_grp===group).length})</button>)}
    </div>
    {visibleGroups.map(group=>{
      const groupRows=roster.filter(row=>row.pos_grp===group)
      const id=(row:Club)=>row.player_name+row.pos_abb+row.pos_slot+group
      const rank=(row:Club)=>changes[id(row)]??(Number(row.pos_rank)||1)
      return <section className="panel stack" key={group}><h2>{group}</h2><div className="tablewrap"><table><thead><tr><th>{tr('Role','位置')}</th><th>{tr('Player','球员')}</th><th>{tr('Rank','排名')}</th><th>{tr('Opportunity proxy','机会占比估算')} <InfoTip term="opportunity"/></th></tr></thead><tbody>{groupRows.map((row,index)=>{
        const r=rank(row)
        const weight=groupRows.filter(other=>other.pos_abb===row.pos_abb&&other.pos_slot===row.pos_slot).reduce((total,peer)=>total+1/rank(peer),0)
        const share=(1/r)/weight
        const rankBadge=<span className={`rank-pill ${r===1?'rank-1':r===2?'rank-2':''}`}>{r}</span>
        return <tr key={index}><td>{row.pos_abb}</td><td>{find.has(row.gsis_id)?<button className="text" onClick={()=>open(row.gsis_id)}><Emblem row={find.get(row.gsis_id)!}/>{row.player_name}<TierBadge tier={tierAt(find.get(row.gsis_id)!)} compact/></button>:row.player_name}</td><td>{local?<div className="actions">{rankBadge}<select aria-label={row.player_name} value={r} onChange={event=>setChanges({...changes,[id(row)]:Number(event.target.value)})}>{Array.from({length:Math.max(8,r)},(_,slot)=><option key={slot}>{slot+1}</option>)}</select></div>:rankBadge}</td><td><div className="actions"><span>{pct(share)}</span><div className="pct-bar" style={{minWidth:72}}><div className="pct-fill" style={{width:`${Math.min(100,share*100)}%`}}/></div></div></td></tr>
      })}</tbody></table></div></section>
    })}
  </article>
}

function Score({scores,title}:{scores:Scores|undefined;title:string}){
  const {data,tr}=useAtlas()
  if(!scores)return <section className="panel" style={{minWidth:0}}><h2>{title}</h2><p>{tr('Insufficient observations for this target.','此指标观测数据不足。')}</p></section>
  const gain=scores.baseline-scores.mae
  return <section className="panel stack" style={{minWidth:0}}>
    <div className="line" style={{flexWrap:'wrap',gap:'6px 10px',alignItems:'center'}}>
      <h2 style={{margin:0}}>{title}</h2>
      <span className={`delta-pill ${deltaClass(gain,0.0005)}`}>{tr('vs baseline','较基准')} {fmtDelta(gain,3)}</span>
    </div>
    <div className="summary" style={{display:'grid',gridTemplateColumns:'repeat(2,minmax(0,1fr))',gap:'10px 14px'}}>{Object.entries({N:scores.n,MAE:scores.mae,RMSE:scores.rmse,[tr('Baseline MAE','基准 MAE')]:scores.baseline}).map(([name,value])=><div key={name} style={{minWidth:0}}><small>{name}</small><strong><AnimNum value={value} decimals={3}/></strong></div>)}</div>
    <p>{scores.coverage!=null?tr('80% interval coverage: ','80% 区间实际覆盖率：')+pct(scores.coverage):'Brier: '+fmt(scores.brier,4)+' · '+tr('Predicted / observed ','预测 / 实际 ')+pct(scores.predicted)+' / '+pct(scores.actual)} <InfoTip term="brier"/></p>
    <p>{tr('Live component weights · Holdout component MAE','当前模型权重 · 测试集组件 MAE')} · {tr('Training / calibration','训练 / 校准')} {fmt(scores.training)} / {fmt(scores.calibration)}</p>
    {(scores.training<35||scores.calibration<35)&&<p>{tr('Sparse role: shared estimates or residual ranges are pooled across positions.','该位置样本稀少，使用跨位置共享估计或残差区间。')}</p>}
    <div className="weight-stack" aria-label={tr('Ensemble weights','集成权重')}>
      {data.methods.map((method,index)=>{
        const w=scores.weights[index]??0
        return w>0?<div className="weight-seg" key={method} title={`${method}: ${pct(w)}`} style={{width:`${w*100}%`,background:METHOD_COLORS[index%METHOD_COLORS.length]}}/>:null
      })}
    </div>
    {data.methods.map((method,index)=><div className="weight" key={method} style={{gridTemplateColumns:'minmax(0,1.25fr) minmax(40px,1fr) auto auto',gap:'8px',minWidth:0}}><span style={{overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{method}</span><progress max={1} value={scores.weights[index]} style={{width:'100%',minWidth:0}}/><span style={{whiteSpace:'nowrap',textAlign:'right'}}>{pct(scores.weights[index])}</span><span style={{whiteSpace:'nowrap',textAlign:'right'}}>{fmt(scores.methods[index],3)}</span></div>)}
  </section>
}

export function Lab(){
  const {data,tr,find,open,cn,current}=useAtlas()
  const [pos,setPos]=useState(current.pos)
  const [horizon,setHorizon]=useState(1)
  const [query,setQuery]=useState('')
  const {value,error}=useFile<LabData>('lab')
  const replay=useFile<Record<string,[string,number,number,number|null,number|null,number,number|null]>>('replay-'+horizon)
  if(!value)return <Waiting error={error}/>
  const report=value.reports[horizon]
  const rows=Object.entries(replay.value||{}).filter(([key,line])=>line[0]===pos&&find.get(key)?.name.toLowerCase().includes(query.toLowerCase()))
  const stayedRate=rows.length?rows.filter(([,line])=>line[2]).length/rows.length:null
  const weekErrors=rows.filter(([,line])=>line[6]!=null).map(([,line])=>Math.abs(line[6]!-line[5]))
  const avgWeeksErr=weekErrors.length?weekErrors.reduce((a,b)=>a+b,0)/weekErrors.length:null

  return <article className="page">
    <div className="line"><h1>{tr('Model lab','模型实验室')}</h1>
      <div className="actions"><select aria-label="Position" value={pos} onChange={event=>setPos(event.target.value)}>{Object.keys(data.roles).map(key=><option key={key}>{key}</option>)}</select>
      <select aria-label="Horizon" value={horizon} onChange={event=>setHorizon(Number(event.target.value))}>{data.horizons.map(year=><option key={year} value={year}>{year}{tr('Y','年')}</option>)}</select></div></div>
    <p>{tr('Held-out replay','样本外回测')} · {data.trainingEnd-horizon} → {data.trainingEnd} · {tr('Training labels precede the two calibration seasons. Lower error is better. Last repeats the previous observation or uses the age curve if missing.','训练标签早于两个校准赛季。误差越小越好；Last 沿用上季数值，缺失时使用年龄曲线。')}</p>
    <p>{tr('Inputs: age, observed experience, active game weeks, roster status, position, current and prior production, and evidence availability. Weekly ACT status excludes byes and is not proof of snaps.','输入：年龄、在册经历、比赛周激活次数、名单状态、位置、当前和过去产量及数据可用性。激活次数排除轮空周，并非实际出场。')}</p>
    <div className="score-grid">
      <Score title={tr('Roster retention','留队概率')} scores={report.roster[pos]}/>
      <Score title={label('active_weeks',cn)} scores={report.workload[pos]}/>
      {data.roles[pos][0]!=='roster'&&<Score title={label(data.roles[pos][0],cn)} scores={report.production[pos]}/>}
    </div>
    <section className="panel stack"><div className="line"><h2>{tr('Career replay','生涯回测')} · {rows.length}</h2><input value={query} onChange={event=>setQuery(event.target.value)} placeholder={tr('Find a player','搜索球员')}/></div>
      {replay.value&&<div className="kpi-strip">
        <div><small>{tr('Evaluated','评估样本')}</small><strong><AnimNum value={rows.length}/></strong></div>
        <div><small>{tr('Stayed %','实际留队率')}</small><strong><AnimNum value={stayedRate} asPct/></strong></div>
        <div><small>{tr('Avg weeks error','平均周数误差')}</small><strong>{avgWeeksErr!=null?<AnimNum value={avgWeeksErr} decimals={2}/>:'—'}</strong></div>
      </div>}
      {!replay.value?<Waiting error={replay.error}/>:<div className="tablewrap replay" tabIndex={0}><table><thead><tr>{[tr('Player','球员'),tr('Stay %','留队率'),tr('Stayed','留队结果'),tr('Weeks forecast','激活周预测'),tr('Weeks observed','激活周实际'),tr('Production forecast','产量预测'),tr('Production observed','产量实际')].map(name=><th key={name}>{name}</th>)}</tr></thead><tbody>{rows.map(([key,line])=>{
        const weekDiff=line[6]!=null?line[6]-line[5]:null
        const prodDiff=line[4]!=null&&line[3]!=null?line[4]-line[3]:null
        return <tr key={key}>
          <td><button className="text" onClick={()=>open(key)}>{find.has(key)&&<Emblem row={find.get(key)!}/>}{find.get(key)?.name}</button></td>
          <td>{pct(line[1])}</td>
          <td><span className={`delta-pill ${line[2]?'is-up':'is-down'}`}>{line[2]?tr('Yes','是'):tr('No','否')}</span></td>
          <td>{fmt(line[5],1)}</td>
          <td><div className="actions"><span>{fmt(line[6],1)}</span>{weekDiff!=null&&<span className={`delta-pill ${deltaClass(weekDiff,0.1)}`}>{fmtDelta(weekDiff,1)}</span>}</div></td>
          <td>{fmt(line[3],1)}</td>
          <td><div className="actions"><span>{fmt(line[4],1)}</span>{prodDiff!=null&&<span className={`delta-pill ${deltaClass(prodDiff,0.5)}`}>{fmtDelta(prodDiff,1)}</span>}</div></td>
        </tr>
      })}</tbody></table></div>}
      <ReviewButton evidence={{horizon,pos,report:report.roster[pos],sample:rows.slice(0,20).map(([key,values])=>({player:find.get(key)?.name,rosterForecast:values[1],retained:values[2],productionForecast:values[3],productionActual:values[4],weeksForecast:values[5],weeksActual:values[6]}))}}/>
    </section>
    <details className="panel"><summary>{tr('Data coverage and sources','数据覆盖与来源')}</summary><div className="tablewrap" tabIndex={0}><table><thead><tr>{[tr('Season','赛季'),tr('Players','球员'),tr('Teams','球队'),tr('Stats','统计'),tr('Weekly coverage','周名单覆盖'),tr('Fallback IDs','临时 ID'),tr('Unmatched stats','未匹配统计'),tr('Unmatched weekly','未匹配周名单')].map(title=><th key={title}>{title}</th>)}</tr></thead><tbody>{value.audit.map(row=><tr key={row.year}><td>{row.year}</td><td>{row.players}</td><td>{row.teams}</td><td>{row.stats||'—'}</td><td>{row.weekly||'—'}</td><td>{row.unresolved}</td><td>{row.unmatched}</td><td>{row.weeklyUnmatched}</td></tr>)}</tbody></table></div>
    {value.feeds.map(([name,url,count,date])=><p key={name}><a href={url}>{name}</a> · {fmt(count)} · {date.slice(0,10)}</p>)}</details>
  </article>
}
