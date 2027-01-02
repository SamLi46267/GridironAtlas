import {type CSSProperties,type MouseEvent,lazy,Suspense,useEffect,useMemo,useRef,useState} from 'react'
import {ArrowUpDown,ArrowUpRight,ChevronRight,Database,Layers,LayoutGrid,Pause,Play,RefreshCw,RotateCcw,Sparkles,Table2} from 'lucide-react'
import {
  AnimNum,colors,Emblem,fmt,fmtDelta,fmtHeight,fmtWeight,InfoTip,isReducedMotion,label,outlook,pct,post,
  ReviewButton,rosterYears,teams as teamNames,tierAt,TierBadge,useAtlas,useFile,Waiting,
  type CareerReplayCase,type CareerReplayFile,type Path,type Row
} from './data'
import type {FormationStarter} from './stadium3d'

const Stadium3D = lazy(()=>import('./stadium3d').then(m=>({default:m.Stadium3D})))

type CombineDrillKey = 'ht'|'wt'|'forty'|'bench'|'vertical'|'broad_jump'|'cone'|'shuttle'
type Pick = {
  name:string;pos:string;school:string;team?:string;pick?:number;id?:string;testing:number|null;firstFive?:number;slot?:number;
  ht?:number|null;wt?:number|null;forty?:number|null;bench?:number|null;vertical?:number|null;broad_jump?:number|null;cone?:number|null;shuttle?:number|null;drills?:number
}
type Club = {dt:string;team:string;player_name:string;gsis_id:string;pos_grp:string;pos_abb:string;pos_slot:string;pos_rank:string}
type TeamMetric = {passEpa?:number|null;rushEpa?:number|null;avgAge?:number|null;capByUnit?:Record<string,number>}
type DepthData = {depth:Club[];style:Record<number,Record<string,[number,number,Record<string,number>]>>;metrics?:Record<number,Record<string,TeamMetric>>}
type Scores = {mae:number;rmse:number;baseline:number;n:number;brier?:number;coverage?:number;actual?:number;predicted?:number;methods:number[];weights:number[];calibration:number;training:number}
type CalibrationDecile = {pred:number;actual:number;n:number}
type LabData = {
  reports:Record<number,Record<string,Record<string,Scores>>>;
  audit:{year:number;players:number;teams:number;stats:number;unresolved:number;unmatched:number;weekly:number;weeklyUnmatched:number}[];
  feeds:[string,string,number,string][];
  calibration?:{deciles?:CalibrationDecile[]}
}
type GridEntry = {volume:number;age:number;games:number;path:Path}
type Templates = Record<string,GridEntry[]>
type SortKey = 'name'|'pos'|'school'|'forty'|'vertical'|'testing'|'capital'|'usage'|'pick'|'team'|'firstFive'|'slot'|'diff'
type SyncStatus = {running:boolean;stage:string;started:string|null;finished:string|null;ok:boolean|null;error:string|null;log:string[]}

const METHOD_COLORS = ['#00a3ff','#25d08a','#ff9f43','#a66cff','#ff5c77','#5bc0de']
const CAP_UNIT_ORDER = ['QB','WR','TE','RB','OL','DL','LB','DB','ST'] as const
const CAP_UNIT_COLORS:Record<string,string> = {
  QB:'#ffc361', WR:'#64dac9', TE:'#34d399', RB:'#ff9f43', OL:'#68b8ff',
  DL:'#ff6b7a', LB:'#a78bfa', DB:'#38bdf8', ST:'#94a3b8'
}

const COMBINE_SPECS:readonly {
  key:CombineDrillKey;higherBetter:boolean;en:string;zh:string;shortEn:string;shortZh:string;
  min:number;max:number;step:number;decimals:number;scale:number;placeholderUs:string;placeholderMetric?:string;unitKind:'height'|'weight'|'inches'|'sec'|'reps'
}[] = [
  {key:'forty',higherBetter:false,en:'40-yard dash',zh:'40 码冲刺',shortEn:'40 yd',shortZh:'40 码',min:3,max:9,step:0.01,decimals:2,scale:0.15,placeholderUs:'4.52',unitKind:'sec'},
  {key:'vertical',higherBetter:true,en:'Vertical jump',zh:'纵跳',shortEn:'Vert',shortZh:'纵跳',min:5,max:60,step:0.5,decimals:1,scale:3.5,placeholderUs:'36',placeholderMetric:'91',unitKind:'inches'},
  {key:'ht',higherBetter:true,en:'Height',zh:'身高',shortEn:'Ht',shortZh:'身高',min:60,max:86,step:0.5,decimals:1,scale:2.5,placeholderUs:'74',placeholderMetric:'188',unitKind:'height'},
  {key:'wt',higherBetter:true,en:'Weight',zh:'体重',shortEn:'Wt',shortZh:'体重',min:140,max:420,step:1,decimals:0,scale:18,placeholderUs:'215',placeholderMetric:'98',unitKind:'weight'},
  {key:'bench',higherBetter:true,en:'Bench press',zh:'卧推次数',shortEn:'Bench',shortZh:'卧推',min:1,max:60,step:1,decimals:0,scale:6,placeholderUs:'18',unitKind:'reps'},
  {key:'broad_jump',higherBetter:true,en:'Broad jump',zh:'立定跳远',shortEn:'Broad',shortZh:'跳远',min:60,max:160,step:1,decimals:0,scale:7,placeholderUs:'122',placeholderMetric:'310',unitKind:'inches'},
  {key:'cone',higherBetter:false,en:'3-cone drill',zh:'三锥折返',shortEn:'3-Cone',shortZh:'三锥',min:5,max:12,step:0.01,decimals:2,scale:0.2,placeholderUs:'6.95',unitKind:'sec'},
  {key:'shuttle',higherBetter:false,en:'20-yd shuttle',zh:'20 码折返',shortEn:'Shuttle',shortZh:'折返',min:3,max:8,step:0.01,decimals:2,scale:0.15,placeholderUs:'4.18',unitKind:'sec'}
]

const SPEC_BY_KEY = Object.fromEntries(COMBINE_SPECS.map(spec=>[spec.key,spec])) as Record<CombineDrillKey,(typeof COMBINE_SPECS)[number]>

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

function formatDrillVal(key:CombineDrillKey,val:number,metric:boolean,cn:boolean):string{
  if(key==='ht')return fmtHeight(val,metric)||`${fmt(val,1)} in`
  if(key==='wt')return fmtWeight(val,metric)||`${fmt(val,0)} lb`
  if(key==='forty'||key==='cone'||key==='shuttle')return `${fmt(val,2)}s`
  if(key==='bench')return `${fmt(val,0)} ${cn?'次':'reps'}`
  if(key==='vertical')return metric?`${fmt(val*2.54,1)} cm`:`${fmt(val,1)} in`
  return metric?`${fmt(val*2.54,0)} cm`:`${fmt(val,0)} in`
}

function drillCountOf(row:Pick):number{
  if(typeof row.drills==='number')return row.drills
  return COMBINE_SPECS.reduce((acc,spec)=>acc+(row[spec.key]!=null?1:0),0)
}

function formatCombineSummary(row:Pick,metric:boolean,cn:boolean):string{
  const parts=COMBINE_SPECS.flatMap(spec=>{
    const val=row[spec.key]
    if(val==null)return []
    return [`${cn?spec.shortZh:spec.shortEn}: ${formatDrillVal(spec.key,val,metric,cn)}`]
  })
  return parts.join(' · ')
}

function usToDisplay(key:CombineDrillKey,val:number,metric:boolean):string{
  const spec=SPEC_BY_KEY[key]
  if(metric){
    if(spec.unitKind==='height'||spec.unitKind==='inches'){
      const cm=val*2.54
      return String(spec.decimals===0?Math.round(cm):Math.round(cm*10)/10)
    }
    if(spec.unitKind==='weight')return String(Math.round(val*0.45359237*10)/10)
  }
  const factor=Math.pow(10,spec.decimals)
  return String(Math.round(val*factor)/factor)
}

function displayToUs(key:CombineDrillKey,raw:string,metric:boolean):number|undefined{
  const clean=raw.trim()
  if(!clean)return undefined
  const num=Number(clean)
  if(!Number.isFinite(num))return undefined
  const spec=SPEC_BY_KEY[key]
  if(metric){
    if(spec.unitKind==='height'||spec.unitKind==='inches')return num/2.54
    if(spec.unitKind==='weight')return num/0.45359237
  }
  return num
}

function interpolateProspectGrid(
  entries:GridEntry[]|undefined,
  age:number,
  games:number,
  volume:number,
  metric:string,
  scale:number
):{path:Path;count:number;exact:boolean}|null{
  if(!entries?.length)return null
  const safeAge=Number.isFinite(age)?age:22
  const safeGames=Number.isFinite(games)?games:12
  const safeVol=Number.isFinite(volume)?volume:0
  const scored=entries.map(entry=>{
    const dAge=(entry.age-safeAge)/4
    const dGames=(entry.games-safeGames)/10
    const dVol=metric==='roster'?0:(entry.volume-safeVol)/Math.max(scale*0.5,1)
    return {entry,dist:Math.hypot(dAge,dGames,dVol)}
  }).sort((a,b)=>a.dist-b.dist)
  const nearest=scored.slice(0,Math.min(4,scored.length))
  if(!nearest.length)return null
  if(nearest[0].dist<1e-6)return {path:nearest[0].entry.path,count:1,exact:true}

  const rawW=nearest.map(item=>1/(item.dist*item.dist+1e-4))
  const totalW=rawW.reduce((sum,w)=>sum+w,0)
  const weights=rawW.map(w=>w/totalW)
  const steps=nearest[0].entry.path.length
  const out:Path=[]
  for(let h=0;h<steps;h++){
    let roster=0,lowW=0,midW=0,highW=0,lowP=0,midP=0,highP=0
    let hasProd=true
    for(let i=0;i<nearest.length;i++){
      const row=nearest[i].entry.path[h]
      const w=weights[i]
      if(!row){hasProd=false;continue}
      roster+=row[0]*w
      lowW+=row[1]*w
      midW+=row[2]*w
      highW+=row[3]*w
      if(row[4]!=null&&row[5]!=null&&row[6]!=null){
        lowP+=row[4]*w
        midP+=row[5]*w
        highP+=row[6]*w
      }else{
        hasProd=false
      }
    }
    const rClamped=Math.round(Math.min(1,Math.max(0,roster))*1000)/1000
    const wMid=Math.round(Math.min(18,Math.max(0,midW))*10)/10
    const wLow=Math.round(Math.min(wMid,Math.max(0,lowW))*10)/10
    const wHigh=Math.round(Math.min(18,Math.max(wMid,highW))*10)/10
    if(hasProd){
      const pMid=Math.round(Math.max(0,midP)*10)/10
      const pLow=Math.round(Math.min(pMid,Math.max(0,lowP))*10)/10
      const pHigh=Math.round(Math.max(pMid,highP)*10)/10
      out.push([rClamped,wLow,wMid,wHigh,pLow,pMid,pHigh])
    }else{
      out.push([rClamped,wLow,wMid,wHigh,null,null,null])
    }
  }
  return {path:out,count:nearest.length,exact:false}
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
  const stroke=activeMode==='roster'?'var(--mint)':activeMode==='prod'?'var(--gold)':'var(--sky)'
  const fill=activeMode==='prod'?'color-mix(in srgb,var(--gold) 20%,transparent)':'color-mix(in srgb,var(--sky) 20%,transparent)'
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
          <line x1={PL} x2={W-PR} y1={yAt(tick)} y2={yAt(tick)} stroke="currentColor" strokeOpacity="0.12" strokeDasharray="3 4"/>
          <text x={PL-8} y={yAt(tick)+4} textAnchor="end" fontSize="11" fill="currentColor" opacity="0.65">{activeMode==='roster'?`${Math.round(tick)}%`:fmt(tick,tick<10?1:0)}</text>
        </g>)}
        {years.map((year,index)=><text key={year} x={xAt(index)} y={H-8} textAnchor="middle" fontSize="11" fill="currentColor" opacity="0.65">+{year}</text>)}
        {bandD&&<path className="curve-band" d={bandD} fill={fill}/>}
        {lineD&&<path key={'pf-'+activeMode} className="curve-obs" pathLength={100} d={lineD} fill="none" stroke={stroke} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"/>}
        {lineD&&<path className="curve-proj" d={lineD} fill="none" stroke={stroke} strokeOpacity=".45" strokeWidth="1.6" strokeDasharray="6 6"/>}
        {validPoints[0]&&<circle className="curve-beacon" cx={xAt(validPoints[0].index)} cy={yAt(validPoints[0].mid!)} r="4.5" fill="none" stroke={stroke} strokeWidth="1.5"/>}
        {hover!=null&&<line className="chart-guide" x1={xAt(hover)} x2={xAt(hover)} y1={PT} y2={PT+chartH} stroke={stroke} strokeWidth="1" strokeDasharray="3 3" opacity="0.7"/>}
        {validPoints.map(p=><circle key={p.year} cx={xAt(p.index)} cy={yAt(p.mid!)} r={hover===p.index?5.5:3.2} fill={stroke} stroke="var(--panel)" strokeWidth="1.5" tabIndex={0} onFocus={()=>setHover(p.index)} onBlur={()=>setHover(null)}/>)}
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
  const {local,data,cn,units,tr,find,open}=useAtlas()
  const isMetric=units==='metric'
  const templates=useFile<Templates>('prospects')
  const grid=useFile<Record<string,GridEntry[]>>('prospect-grid')
  const draft=useFile<Pick[]>('draft-'+data.latestDraft)

  const [name,setName]=useState('')
  const [pos,setPos]=useState('QB')
  const [age,setAge]=useState(22)
  const [games,setGames]=useState(12)
  const [volume,setVolume]=useState(2500)
  const [path,setPath]=useState<Path>()
  const [error,setError]=useState(false)
  const [busy,setBusy]=useState(false)
  const [added,setAdded]=useState(false)
  const [drillsUs,setDrillsUs]=useState<Partial<Record<CombineDrillKey,number>>>({})
  const [drillText,setDrillText]=useState<Record<CombineDrillKey,string>>({
    ht:'',wt:'',forty:'',bench:'',vertical:'',broad_jump:'',cone:'',shuttle:''
  })

  const [metric,scale]=data.roles[pos]
  const reqIdRef=useRef(0)

  // Reformat display text when US/Metric switches without mutating canonical US values
  useEffect(()=>{
    setDrillText(prev=>{
      const next={...prev}
      for(const spec of COMBINE_SPECS){
        const canonical=drillsUs[spec.key]
        if(canonical!=null&&Number.isFinite(canonical)){
          next[spec.key]=usToDisplay(spec.key,canonical,isMetric)
        }
      }
      return next
    })
  },[isMetric])

  function updateDrill(key:CombineDrillKey,raw:string){
    setDrillText(prev=>({...prev,[key]:raw}))
    const usVal=displayToUs(key,raw,isMetric)
    setDrillsUs(prev=>{
      const next={...prev}
      if(usVal==null)delete next[key]
      else next[key]=usVal
      return next
    })
    setAdded(false)
  }

  const validInputs=Number.isFinite(age)&&age>=18&&age<=55
    &&Number.isFinite(games)&&games>=0&&games<=17
    &&(metric==='roster'||(Number.isFinite(volume)&&volume>=0&&volume<=scale*3))

  async function evaluate(){
    if(!local||!validInputs)return
    const myId=++reqIdRef.current
    setError(false);setBusy(true)
    try{
      const next=await post<Path>('project',{version:data.version,age,pos,volume:metric==='roster'?0:volume,games})
      if(reqIdRef.current===myId)setPath(next)
    }catch{
      if(reqIdRef.current===myId)setError(true)
    }finally{
      if(reqIdRef.current===myId)setBusy(false)
    }
  }

  // Local Edition debounced live evaluation (350ms)
  useEffect(()=>{
    if(!local||!validInputs)return
    const timer=window.setTimeout(()=>{void evaluate()},350)
    return ()=>window.clearTimeout(timer)
  },[local,validInputs,data.version,pos,age,games,volume,metric])

  const drillValidation=useMemo(()=>{
    let hasInvalid=false
    const validDrills:Partial<Record<CombineDrillKey,number>>={}
    for(const spec of COMBINE_SPECS){
      const raw=drillText[spec.key].trim()
      if(!raw)continue
      const usVal=drillsUs[spec.key]
      if(usVal==null||!Number.isFinite(usVal)||usVal<spec.min||usVal>spec.max){
        hasInvalid=true
      }else{
        validDrills[spec.key]=usVal
      }
    }
    return {hasInvalid,validDrills}
  },[drillText,drillsUs])

  const drillGauges=useMemo(()=>{
    const pool=draft.value
    if(!pool?.length)return []
    return COMBINE_SPECS.flatMap(spec=>{
      const val=drillValidation.validDrills[spec.key]
      if(val==null)return []
      const posSample=pool.filter(row=>row.pos===pos&&row[spec.key]!=null).map(row=>row[spec.key]!)
      const usePos=posSample.length>=5
      const sample=usePos?posSample:pool.filter(row=>row[spec.key]!=null).map(row=>row[spec.key]!)
      if(sample.length<5)return []
      const better=sample.filter(other=>spec.higherBetter?other<val:other>val).length
      return [{
        key:spec.key,
        label:cn?spec.zh:spec.en,
        short:cn?spec.shortZh:spec.shortEn,
        val,
        pct:Math.round((better/sample.length)*100),
        n:sample.length,
        posScoped:usePos
      }]
    })
  },[draft.value,drillValidation.validDrills,pos,cn])

  const compositeRas=drillGauges.length
    ? Math.round(drillGauges.reduce((sum,g)=>sum+g.pct,0)/drillGauges.length)
    : null

  const activeDrillKeys=useMemo(
    ()=>COMBINE_SPECS.map(s=>s.key).filter(k=>drillValidation.validDrills[k]!=null),
    [drillValidation.validDrills]
  )

  const peers=useMemo(()=>{
    if(activeDrillKeys.length<2||!draft.value)return undefined
    const minOverlap=Math.min(2,activeDrillKeys.length)
    const scored=draft.value.filter(row=>row.pos===pos).flatMap(row=>{
      const shared=activeDrillKeys.filter(k=>row[k]!=null)
      if(shared.length<minOverlap)return []
      const dist=shared.reduce((sum,k)=>sum+Math.abs((row[k]!-drillValidation.validDrills[k]!)/SPEC_BY_KEY[k].scale),0)/shared.length
      return [{row,dist,shared}]
    }).sort((a,b)=>a.dist-b.dist||b.shared.length-a.shared.length)
    return scored.slice(0,3)
  },[activeDrillKeys,draft.value,pos,drillValidation.validDrills])

  const gridEstimate=useMemo(
    ()=>!local?interpolateProspectGrid(grid.value?.[pos],age,games,volume,metric,scale):null,
    [local,grid.value,pos,age,games,volume,metric,scale]
  )

  const template=useMemo(()=>templates.value?.[pos]?.slice().sort((first,second)=>{
    const score=(entry:GridEntry)=>Math.abs(entry.age-age)/4+Math.abs(games-entry.games)/17+Math.abs(volume-entry.volume)/scale
    return score(first)-score(second)
  })[0],[templates.value,pos,age,games,volume,scale])

  const result=local?path:(gridEstimate?.path??template?.path)

  function addProspect(){
    const valid=drillValidation.validDrills
    const row:Pick={
      name:name.trim(),pos,school:tr('Manual entry','手动录入'),
      testing:compositeRas,
      ht:valid.ht!=null?Math.round(valid.ht*10)/10:undefined,
      wt:valid.wt!=null?Math.round(valid.wt):undefined,
      forty:valid.forty!=null?Math.round(valid.forty*100)/100:undefined,
      bench:valid.bench!=null?Math.round(valid.bench):undefined,
      vertical:valid.vertical!=null?Math.round(valid.vertical*10)/10:undefined,
      broad_jump:valid.broad_jump!=null?Math.round(valid.broad_jump):undefined,
      cone:valid.cone!=null?Math.round(valid.cone*100)/100:undefined,
      shuttle:valid.shuttle!=null?Math.round(valid.shuttle*100)/100:undefined,
      drills:activeDrillKeys.length
    }
    const list=manualClass(data.latestDraft+1)
    localStorage.setItem('atlas-class-'+(data.latestDraft+1),JSON.stringify([...list.filter(other=>other.name!==row.name||other.pos!==pos),row]))
    setAdded(true)
  }

  function drillInput(key:CombineDrillKey){
    const spec=SPEC_BY_KEY[key]
    const unitTag=spec.unitKind==='height'?(isMetric?tr('cm','厘米'):tr('in','英寸'))
      :spec.unitKind==='weight'?(isMetric?tr('kg','公斤'):tr('lb','磅'))
      :spec.unitKind==='inches'?(isMetric?tr('cm','厘米'):tr('in','英寸'))
      :spec.unitKind==='sec'?tr('s','秒')
      :tr('reps','次')
    const minAttr=isMetric&&(spec.unitKind==='height'||spec.unitKind==='inches')?Math.floor(spec.min*2.54)
      :isMetric&&spec.unitKind==='weight'?Math.floor(spec.min*0.45359237)
      :spec.min
    const maxAttr=isMetric&&(spec.unitKind==='height'||spec.unitKind==='inches')?Math.ceil(spec.max*2.54)
      :isMetric&&spec.unitKind==='weight'?Math.ceil(spec.max*0.45359237)
      :spec.max
    const ph=isMetric&&spec.placeholderMetric?spec.placeholderMetric:spec.placeholderUs
    const canonical=drillsUs[key]
    const altHint=canonical!=null&&Number.isFinite(canonical)&&(key==='ht'||key==='wt')
      ?(key==='ht'?fmtHeight(canonical,isMetric):fmtWeight(canonical,isMetric))
      :''
    return <label key={key}>
      <span>{cn?spec.zh:spec.en} ({unitTag}){altHint?` · ${altHint}`:''}</span>
      <input
        type="number"
        placeholder={ph}
        min={minAttr}
        max={maxAttr}
        step={isMetric&&(spec.unitKind==='height'||spec.unitKind==='weight'||spec.unitKind==='inches')?'0.5':spec.step}
        value={drillText[key]}
        onChange={event=>updateDrill(key,event.target.value)}
      />
    </label>
  }

  const extraFilledCount=(['ht','wt','bench','broad_jump','cone','shuttle'] as CombineDrillKey[]).filter(k=>drillValidation.validDrills[k]!=null).length

  return <article className="page"><h1>{tr('Custom prospect','自定义新秀')}</h1>
    <p>{tr('Enter an expected NFL rookie workload. College totals are not automatically converted to NFL performance.','输入预计 NFL 新秀赛季数据。大学数据不会自动换算为 NFL 成绩。')}</p>
    <section className="panel stack">
      <form className="stack" onSubmit={event=>{event.preventDefault();if(local)void evaluate()}}>
        <div className="stack">
          <h3>{tr('Player & role','球员与位置')}</h3>
          <div className="inputs">
            <label>{tr('Prospect name','姓名')}<input maxLength={65} placeholder={tr('Your prospect','新秀')} value={name} onChange={event=>{setName(event.target.value);setAdded(false)}}/></label>
            <label>{tr('Position','位置')}<select value={pos} onChange={event=>{const nextPos=event.target.value;setPos(nextPos);setVolume(Math.round(data.roles[nextPos][1]*.6));setAdded(false)}}>{Object.keys(data.roles).map(key=><option key={key}>{key}</option>)}</select></label>
            <label>{tr('Age','年龄')}<input type="number" required min="18" max="55" value={age} onChange={event=>{setAge(Number(event.target.value));setAdded(false)}}/></label>
          </div>
        </div>
        <div className="stack">
          <h3>{tr('Projected rookie workload','预计新秀赛季负荷')}</h3>
          <div className="inputs">
            <label>{label('active_weeks',cn)}<input type="number" required min="0" max="17" value={games} onChange={event=>{setGames(Number(event.target.value));setAdded(false)}}/></label>
            {metric!=='roster'&&<label>{label(metric,cn)}<input type="number" required min="0" max={scale*3} step="any" value={volume} onChange={event=>{setVolume(Number(event.target.value));setAdded(false)}}/></label>}
          </div>
        </div>
        <div className="stack">
          <h3>{tr('Testing measurements','体测数据')} <InfoTip term="ras"/></h3>
          <div className="inputs">
            {drillInput('forty')}
            {drillInput('vertical')}
          </div>
          <details>
            <summary>{tr('More Combine drills (RAS)','更多联合试训项目 (RAS)')}{extraFilledCount>0?` · ${extraFilledCount}/6`:''}</summary>
            <div className="inputs" style={{marginTop:10}}>
              {drillInput('ht')}
              {drillInput('wt')}
              {drillInput('bench')}
              {drillInput('broad_jump')}
              {drillInput('cone')}
              {drillInput('shuttle')}
            </div>
          </details>
          {compositeRas!=null&&<div className="stack" style={{gap:10}}>
            <div className="peer-card stack" style={{borderColor:'color-mix(in srgb,var(--gold) 45%,var(--line))'}}>
              <div className="line">
                <div className="inline">
                  <strong>{tr('Composite RAS percentile','综合 RAS 百分位')} ({pos})</strong>
                  <span className="tag">{drillGauges.length}/8 {tr('drills','项')}</span>
                </div>
                <strong className="gold" style={{fontSize:22}}><AnimNum value={compositeRas} suffix="th"/></strong>
              </div>
              <div className="pct-bar"><div className="pct-fill" style={{width:`${compositeRas}%`,background:'linear-gradient(90deg,var(--mint),var(--gold))'}}/></div>
              <small>{tr(`Measured against ${data.latestDraft} Combine class peers`,`参考 ${data.latestDraft} 届联合试训同位置样本`)}</small>
            </div>
            <div className="peer-grid">
              {drillGauges.map(g=><div className="peer-card stack" key={g.key}>
                <div className="line">
                  <small>{g.label} · {formatDrillVal(g.key,g.val,isMetric,cn)}</small>
                  <strong><AnimNum value={g.pct} suffix="th"/></strong>
                </div>
                <div className="pct-bar"><div className="pct-fill" style={{width:`${g.pct}%`}}/></div>
                <small>n = {g.n}{!g.posScoped?` · ${tr('all positions','全位置样本')}`:` · ${pos}`}</small>
              </div>)}
            </div>
          </div>}
        </div>
        <div className="actions">
          {local&&<button className="primary" disabled={busy||!validInputs}>{tr('Evaluate','评估')}<ChevronRight/></button>}
          {local&&busy&&<span className="inline" role="status"><i className="live-dot"/><small>{tr('Live updating…','实时模拟中…')}</small></span>}
          <button type="button" disabled={!name.trim()||added||!draft.value||drillValidation.hasInvalid} onClick={addProspect}>{added?tr('Added on this device','已保存到本设备'):tr('Save to upcoming board','保存到下届选秀榜')} · {data.latestDraft+1}</button>
        </div>
      </form>
      {activeDrillKeys.length>=2&&<div className="stack">
        <h3>{tr('Nearest testing profiles (not model inputs)','体测近似球员（不作为模型输入）')}</h3>
        {peers&&peers.length>0?<div className="peer-grid">
          {peers.map(({row,shared},index)=>{
            const match=row.id?find.get(row.id):undefined
            const sharedDesc=shared.slice(0,4).map(k=>`${cn?SPEC_BY_KEY[k].shortZh:SPEC_BY_KEY[k].shortEn} ${formatDrillVal(k,row[k]!,isMetric,cn)}`).join(' · ')
            return <div className="peer-card stack" key={`${row.name}-${index}`}>
              <div className="line">
                {match?<button type="button" className="text" onClick={()=>open(row.id!)}><Emblem row={match}/>{row.name}<TierBadge tier={tierAt(match)} compact/></button>:<strong>{row.name}</strong>}
                <span>{row.pos}</span>
              </div>
              <small>{row.school||'—'} · {sharedDesc}{row.testing!=null?` · RAS ${row.testing}th`:''}</small>
            </div>
          })}
        </div>:<p>—</p>}
      </div>}
      {!local&&gridEstimate&&<p>{gridEstimate.exact
        ? tr('Web estimate · exact model grid match','网页估计 · 精确匹配模型网格点')
        : tr(`Web estimate · inverse-distance interpolation across ${gridEstimate.count} nearest model grid points`,`网页估计 · 基于 ${gridEstimate.count} 个最近模型网格点反距离加权插值`)} · {age} {tr('years','岁')} · {games} {label('active_weeks',cn)} {metric!=='roster'?'· '+fmt(volume)+' '+label(metric,cn):''}</p>}
      {!local&&!gridEstimate&&template&&<p>{tr('Web estimate · nearest preset, not a live prediction','网页估计 · 使用最接近的预设，并非实时预测')} · {template.age} {tr('years','岁')} · {template.games} {label('active_weeks',cn)} {metric!=='roster'?'· '+fmt(template.volume)+' '+label(metric,cn):''}</p>}
      {(error||(templates.error&&!gridEstimate))&&<p role="alert">{tr('Forecast not available. Check the inputs and local edition.','预测不可用，请检查输入与本地服务。')}</p>}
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
      <ReviewButton evidence={{name,pos,age,games,volume,metric,combine:drillValidation.validDrills,ras:compositeRas,basis:local?'live simulation':gridEstimate?'multi-grid IDW interpolation':'nearest template, not individual inference',result:outlook(result)}}/></section>}
  </article>
}

function manualClass(year:number):Pick[]{
  try{return JSON.parse(localStorage.getItem('atlas-class-'+year)||'[]')}catch{return []}
}

export function Draft(){
  const {data,cn,units,tr,go,open,find}=useAtlas()
  const isMetric=units==='metric'
  const [year,setYear]=useState(data.boards[0])
  const [pos,setPos]=useState('')
  const [query,setQuery]=useState('')
  const [reveal,setReveal]=useState(false)
  const [club,setClub]=useState('')
  const [sort,setSort]=useState<{key:SortKey;dir:'asc'|'desc'}|null>(null)
  const [inspectedPick,setInspectedPick]=useState<Pick|null>(null)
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

  const classAnalytics=useMemo(()=>{
    if(!reveal||!rows?.length)return null
    const drafted=rows.filter(r=>r.pick!=null)
    if(!drafted.length)return null
    const evaluated=drafted.filter(r=>r.firstFive!=null)
    const hitCount=evaluated.filter(r=>r.firstFive!>=3).length
    const hitRate=evaluated.length?hitCount/evaluated.length:null
    const avgFirstFive=evaluated.length?evaluated.reduce((sum,r)=>sum+r.firstFive!,0)/evaluated.length:null
    const withSlot=evaluated.filter(r=>r.slot!=null).map(r=>({row:r,diff:r.firstFive!-r.slot!}))
    const beatSlot=withSlot.length?withSlot.filter(x=>x.diff>=0).length/withSlot.length:null
    const topSteal=withSlot.sort((a,b)=>b.diff-a.diff||(b.row.pick??0)-(a.row.pick??0))[0]
    return {
      draftedCount:drafted.length,
      evaluatedCount:evaluated.length,
      hitRate,
      hitCount,
      avgFirstFive,
      beatSlot,
      topSteal:topSteal&&topSteal.diff>0?topSteal:null
    }
  },[reveal,rows])

  return <article className="page">
    <h1>{tr('Draft board','选秀榜')}</h1>
    <p>{tr('8-drill RAS testing composite (height, weight, 40-yd, bench, vertical, broad jump, 3-cone, shuttle) ranked against positional peers up to the selected year. Not a career grade.','8 项联合试训 RAS 综合百分位（身高、体重、40 码、卧推、纵跳、立定跳远、三锥、折返），按所选年份及之前同位置样本排名，不代表生涯评级。')} <InfoTip term="ras"/></p>
    <section className="panel stack"><div className="actions">
      <select aria-label={tr('Draft year','选秀年份')} value={year} onChange={event=>{setYear(Number(event.target.value));setReveal(false);setClub('');setSort(null);setInspectedPick(null)}}>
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
        <div><small>{tr('Top RAS %ile','最高 RAS 百分位')}</small><strong>{topTest!=null?<AnimNum value={topTest}/>:'—'}</strong></div>
        {classAnalytics&&<>
          <div>
            <small>{tr('5-Yr active hit rate (≥3 yrs)','五年留存达标率（≥3 季）')}</small>
            <strong>{classAnalytics.hitRate!=null?<AnimNum value={classAnalytics.hitRate} asPct/>:'—'}</strong>
            <span>{classAnalytics.evaluatedCount?`${classAnalytics.hitCount}/${classAnalytics.evaluatedCount}`:tr('5-yr window open','五年窗口未满')}</span>
          </div>
          <div>
            <small>{tr('Avg first-5-yr seasons','前五季平均在册')}</small>
            <strong>{classAnalytics.avgFirstFive!=null?<AnimNum value={classAnalytics.avgFirstFive} decimals={2}/>:'—'}</strong>
            {classAnalytics.beatSlot!=null&&<span>{tr('Beat slot','超出顺位基准')}: {pct(classAnalytics.beatSlot)}</span>}
          </div>
          <div>
            <small>{tr('Top steal (Years vs. Slot)','最佳捡漏（超出基准年数）')}</small>
            {classAnalytics.topSteal?<>
              <div className="inline" style={{gap:6,flexWrap:'wrap'}}>
                {classAnalytics.topSteal.row.id&&find.has(classAnalytics.topSteal.row.id)
                  ?<button type="button" className="text" style={{minHeight:26,padding:0,fontWeight:750}} onClick={()=>open(classAnalytics.topSteal!.row.id!)}>{classAnalytics.topSteal.row.name}</button>
                  :<strong style={{fontSize:16}}>{classAnalytics.topSteal.row.name}</strong>}
                <span className="delta-pill is-up">{fmtDelta(classAnalytics.topSteal.diff,1)}</span>
              </div>
              <span>#{classAnalytics.topSteal.row.pick} · {classAnalytics.topSteal.row.pos} · {classAnalytics.topSteal.row.team||'—'}</span>
            </>:<strong>—</strong>}
          </div>
        </>}
      </div>
      <p>{fmt(rows.length)} {tr('records · Hover or click Test %ile badge for all recorded Combine drills. Slot baseline is median roster years in the first five seasons of nearby picks from older classes.','条记录 · 悬停或点击体测百分位徽章查看 8 项体测明细。顺位基准为往届相邻顺位前五季在册年数中位数。')}
        {usage&&(' · '+club+' '+(year-1)+' '+tr('fit proxy: positional share of pass attempts (QB) or carries plus targets per offensive play.','适配参考：每档进攻该位置传球出手或冲球及目标占比。'))}</p>
      {inspectedPick&&<div className="peer-card stack" style={{gap:8,borderColor:'color-mix(in srgb,var(--gold) 45%,var(--line))'}}>
        <div className="line">
          <div className="inline">
            <strong>{inspectedPick.name} · {inspectedPick.pos}</strong>
            {inspectedPick.testing!=null&&<span className="tag">RAS {fmt(inspectedPick.testing)}th</span>}
            <span className="rank-pill">{drillCountOf(inspectedPick)}/8</span>
          </div>
          <button type="button" style={{minHeight:30,padding:'3px 10px',fontSize:12}} onClick={()=>setInspectedPick(null)}>{tr('Close','关闭')}</button>
        </div>
        <div className="actions" style={{gap:8}}>
          {COMBINE_SPECS.map(spec=>{
            const val=inspectedPick[spec.key]
            return <span key={spec.key} className="tag" style={{background:val!=null?'var(--tint)':'var(--hover)',color:val!=null?'var(--mint)':'var(--muted)'}}>
              {cn?spec.shortZh:spec.shortEn}: {val!=null?formatDrillVal(spec.key,val,isMetric,cn):'—'}
            </span>
          })}
        </div>
      </div>}
      <div className="tablewrap" tabIndex={0}><table><thead><tr>
        {sortHeader('name',tr('Player','球员'))}
        {sortHeader('pos',tr('Pos','位置'))}
        {sortHeader('school',tr('College','学校'))}
        {sortHeader('forty',tr('40 yd','40 码'))}
        {sortHeader('vertical',isMetric?tr('Vertical (cm)','纵跳 (cm)'):tr('Vertical','纵跳'))}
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
          const drills=drillCountOf(row)
          const drillBreakdown=formatCombineSummary(row,isMetric,cn)
          const vertDisplay=row.vertical==null?'—':isMetric?fmt(row.vertical*2.54,1):fmt(row.vertical,1)
          return <tr key={`${row.name}-${row.pos}-${index}`}>
            <td>{reveal&&row.id?<button className="text" onClick={()=>open(row.id!)}>{find.has(row.id)&&<Emblem row={find.get(row.id)!}/>}{row.name}{find.has(row.id)&&<TierBadge tier={tierAt(find.get(row.id)!)} compact/>}</button>:row.name}</td>
            <td>{row.pos}</td>
            <td>{row.school||'—'}</td>
            <td>{fmt(row.forty,2)}</td>
            <td>{vertDisplay}</td>
            <td className="gold" title={drillBreakdown||undefined}>
              {row.testing!=null?<div className="stack" style={{gap:4}}>
                <div className="line" style={{gap:6,flexWrap:'nowrap'}}>
                  <span>{fmt(row.testing)}</span>
                  {drills>0&&<button type="button" className="rank-pill" style={{fontSize:11,padding:'1px 6px',minWidth:'auto',minHeight:22}} title={drillBreakdown||undefined} onClick={()=>setInspectedPick(prev=>prev===row?null:row)}>{drills}/8</button>}
                </div>
                <div className="pct-bar"><div className="pct-fill" style={{width:`${Math.min(100,Math.max(0,row.testing))}%`}}/></div>
              </div>:(drills>0?<button type="button" className="rank-pill" style={{fontSize:11,padding:'1px 6px',minWidth:'auto',minHeight:22}} title={drillBreakdown} onClick={()=>setInspectedPick(prev=>prev===row?null:row)}>{drills}/8</button>:'—')}
            </td>
            <td>{fmt(capital[row.pos],1)}</td>
            {usage&&<td>{pct(usage[row.pos])}</td>}
            {reveal&&<>
              <td>{fmt(row.pick)}</td>
              <td>{row.team||'—'}</td>
              <td>{fmt(row.firstFive)}</td>
              <td>{fmt(row.slot,1)}</td>
              <td>{diff!=null?<span className={`delta-pill ${deltaClass(diff)}`}>{fmtDelta(diff,1)}</span>:'—'}</td>
            </>}
          </tr>
        })}
      </tbody></table></div></>}
    </section>
  </article>
}

// ============================================================================
// Team War Room helpers (11-man Offense / Defense Formation Mapping)
// ============================================================================
function isDefenseGroup(group:string){return /\bD$/i.test(group)||/def/i.test(group)}
function isSpecialGroup(group:string){return /special/i.test(group)}

function normalizeFormationRole(posAbb:string,side:'offense'|'defense'):{pos:string;role:string}{
  const up=(posAbb||'').toUpperCase()
  if(side==='offense'){
    if(up==='LT'||up==='RT'||up==='T'||up==='OT')return {pos:'OT',role:up==='LT'||up==='RT'?up:'OT'}
    if(up==='LG'||up==='RG'||up==='OG'||up==='G')return {pos:'G',role:up==='LG'||up==='RG'?up:'G'}
    if(up==='C'||up==='OC')return {pos:'C',role:'C'}
    if(up==='QB')return {pos:'QB',role:'QB'}
    if(up==='RB'||up==='HB')return {pos:'RB',role:'RB'}
    if(up==='FB')return {pos:'FB',role:'FB'}
    if(up==='TE')return {pos:'TE',role:'TE'}
    if(up==='WR'||up==='LWR'||up==='RWR'||up==='SWR')return {pos:'WR',role:'WR'}
    return {pos:up||'WR',role:up||'WR'}
  }
  if(up==='LDE'||up==='RDE'||up==='DE'||up==='EDGE')return {pos:'EDGE',role:'DE'}
  if(up==='LDT'||up==='RDT'||up==='DT'||up==='IDL')return {pos:'DT',role:'DT'}
  if(up==='NT')return {pos:'DT',role:'NT'}
  if(up==='MLB')return {pos:'LB',role:'MLB'}
  if(up==='LILB'||up==='RILB'||up==='ILB')return {pos:'LB',role:'ILB'}
  if(up==='WLB'||up==='SLB'||up==='OLB'||up==='LB')return {pos:'LB',role:'OLB'}
  if(up==='LCB'||up==='RCB'||up==='NB'||up==='CB')return {pos:'CB',role:'CB'}
  if(up==='FS')return {pos:'S',role:'FS'}
  if(up==='SS')return {pos:'S',role:'SS'}
  return {pos:'DB',role:'DB'}
}

type FieldSlotSpec = {key:string;label:string;match:string[];row:number;col:number}

const OFFENSE_2D_SLOTS:readonly FieldSlotSpec[] = [
  {key:'WR1',label:'WR',match:['WR','LWR'],row:1,col:1},
  {key:'LT',label:'LT',match:['LT','OT','T'],row:1,col:2},
  {key:'LG',label:'LG',match:['LG','G','OG'],row:1,col:3},
  {key:'C',label:'C',match:['C','OC'],row:1,col:4},
  {key:'RG',label:'RG',match:['RG','G','OG'],row:1,col:5},
  {key:'RT',label:'RT',match:['RT','OT','T'],row:1,col:6},
  {key:'TE',label:'TE',match:['TE'],row:1,col:7},
  {key:'WR2',label:'WR',match:['WR','RWR'],row:1,col:8},
  {key:'SL',label:'WR/FB',match:['WR','SWR','TE','FB','RB'],row:2,col:2},
  {key:'QB',label:'QB',match:['QB'],row:2,col:4},
  {key:'RB',label:'RB',match:['RB','HB','FB'],row:2,col:6}
]

const DEFENSE_2D_SLOTS:readonly FieldSlotSpec[] = [
  {key:'LDE',label:'EDGE',match:['LDE','DE','EDGE','OLB'],row:1,col:2},
  {key:'LDT',label:'DT',match:['LDT','DT','NT','IDL'],row:1,col:3},
  {key:'RDT',label:'DT',match:['RDT','DT','NT','IDL'],row:1,col:5},
  {key:'RDE',label:'EDGE',match:['RDE','DE','EDGE','OLB'],row:1,col:6},
  {key:'WLB',label:'LB',match:['WLB','LILB','OLB','LB'],row:2,col:2},
  {key:'MLB',label:'MLB',match:['MLB','ILB','RILB','LB'],row:2,col:4},
  {key:'SLB',label:'NB/LB',match:['NB','SLB','OLB','CB','LB'],row:2,col:6},
  {key:'LCB',label:'LCB',match:['LCB','CB','DB'],row:3,col:1},
  {key:'FS',label:'FS',match:['FS','S','DB'],row:3,col:3},
  {key:'SS',label:'SS',match:['SS','S','DB'],row:3,col:5},
  {key:'RCB',label:'RCB',match:['RCB','CB','DB'],row:3,col:7}
]

const TIER_RING_COLORS:Record<number,string> = {
  0:'var(--edge)',1:'var(--muted)',2:'var(--sky)',3:'var(--mint)',
  4:'color-mix(in srgb,var(--mint) 55%,var(--gold))',5:'var(--gold)'
}

type WarRoomStarter = {
  club:Club;rank:number;player?:Row;tierLevel:number;starter:FormationStarter
}

type RoleSimPreview = {
  key:string;name:string;pos:string;gsisId:string;oldRank:number;newRank:number;
  oldShare:number;newShare:number;factor:number;path?:Path;busy:boolean;error:boolean
}

export function Depth(){
  const {tr,cn,find,open,current,data,local,initialTeam,syncUrl}=useAtlas()
  const {value,error}=useFile<DepthData>('teams')
  const [team,setTeam]=useState(()=>initialTeam||(current.last===data.end?current.team:'KC'))
  const [changes,setChanges]=useState<Record<string,number>>({})
  const [unit,setUnit]=useState('__ALL__')
  const [viewMode,setViewMode]=useState<'table'|'field'|'3d'>('table')
  const [fieldSide,setFieldSide]=useState<'offense'|'defense'>('offense')
  const [simPreview,setSimPreview]=useState<RoleSimPreview|null>(null)

  const teamList=useMemo(()=>value?[...new Set(value.depth.map(row=>row.team))].sort():[],[value])
  const activeTeam=teamList.length?(teamList.includes(team)?team:(teamList.includes('KC')?'KC':teamList[0])):team

  const roster=useMemo(()=>value?value.depth.filter(entry=>entry.team===activeTeam):[],[value,activeTeam])
  const groups=useMemo(()=>[...new Set(roster.map(entry=>entry.pos_grp))],[roster])

  const rowKey=(row:Club)=>row.player_name+row.pos_abb+row.pos_slot+row.pos_grp
  const rankOf=(row:Club)=>changes[rowKey(row)]??(Number(row.pos_rank)||1)

  const {starters,assigned2d}=useMemo(()=>{
    const candidates=roster.filter(row=>fieldSide==='defense'?isDefenseGroup(row.pos_grp):(!isDefenseGroup(row.pos_grp)&&!isSpecialGroup(row.pos_grp)))
    const sorted=[...candidates].sort((a,b)=>{
      const ra=rankOf(a),rb=rankOf(b)
      if(ra!==rb)return ra-rb
      const sa=Number(a.pos_slot)||99,sb=Number(b.pos_slot)||99
      return sa-sb||a.player_name.localeCompare(b.player_name)
    })
    const seen=new Set<string>()
    const deduped:Club[]=[]
    for(const item of sorted){
      const idKey=item.gsis_id||item.player_name
      if(seen.has(idKey))continue
      seen.add(idKey)
      deduped.push(item)
      if(deduped.length>=14)break
    }

    const slotSpecs=fieldSide==='defense'?DEFENSE_2D_SLOTS:OFFENSE_2D_SLOTS
    const usedSlots=new Set<number>()
    const placed:{slot:FieldSlotSpec;item:WarRoomStarter}[]=[]
    const overflow:WarRoomStarter[]=[]

    const toStarter=(clubRow:Club):WarRoomStarter=>{
      const player=find.get(clubRow.gsis_id)
      const tierLevel=player?tierAt(player).level:2
      const norm=normalizeFormationRole(clubRow.pos_abb,fieldSide)
      const metricKey=player?data.roles[player.pos]?.[0]:undefined
      const statStr=player&&player.value!=null&&metricKey&&metricKey!=='roster'?`${fmt(player.value)} ${label(metricKey,cn)}`:undefined
      return {
        club:clubRow,
        rank:rankOf(clubRow),
        player,
        tierLevel,
        starter:{
          name:clubRow.player_name,
          pos:norm.pos,
          role:norm.role,
          tierLevel,
          rank:rankOf(clubRow),
          id:player?clubRow.gsis_id:undefined,
          number:player?.number||undefined,
          stat:statStr
        }
      }
    }

    for(const clubRow of deduped){
      const item=toStarter(clubRow)
      const up=(clubRow.pos_abb||'').toUpperCase()
      const idx=slotSpecs.findIndex((s,i)=>!usedSlots.has(i)&&(s.match.includes(up)||s.match.includes(item.starter.pos)))
      if(idx>=0){
        usedSlots.add(idx)
        placed.push({slot:slotSpecs[idx],item})
      }else{
        overflow.push(item)
      }
    }
    for(const item of overflow){
      const idx=slotSpecs.findIndex((_,i)=>!usedSlots.has(i))
      if(idx<0)break
      usedSlots.add(idx)
      placed.push({slot:slotSpecs[idx],item})
    }

    return {
      starters:placed.map(p=>p.item.starter),
      assigned2d:placed
    }
  },[roster,fieldSide,changes,find,data.roles,cn])

  const changedRows=useMemo(()=>{
    if(!local||!Object.keys(changes).length)return []
    const byGroup=new Map<string,Club[]>()
    for(const r of roster){
      const arr=byGroup.get(r.pos_grp)
      if(arr)arr.push(r)
      else byGroup.set(r.pos_grp,[r])
    }
    const items:{row:Club;key:string;oldRank:number;newRank:number;oldShare:number;newShare:number;factor:number}[]=[]
    for(const r of roster){
      const key=rowKey(r)
      const newRank=changes[key]
      const oldRank=Number(r.pos_rank)||1
      if(newRank==null||newRank===oldRank)continue
      const peers=(byGroup.get(r.pos_grp)||[]).filter(o=>o.pos_abb===r.pos_abb&&o.pos_slot===r.pos_slot)
      const baseWeight=peers.reduce((s,p)=>s+1/(Number(p.pos_rank)||1),0)
      const newWeight=peers.reduce((s,p)=>s+1/rankOf(p),0)
      const oldShare=(1/oldRank)/Math.max(baseWeight,1e-6)
      const newShare=(1/newRank)/Math.max(newWeight,1e-6)
      const factor=Math.min(2,Math.max(0.25,newShare/Math.max(oldShare,0.05)))
      items.push({row:r,key,oldRank,newRank,oldShare,newShare,factor})
    }
    return items
  },[local,changes,roster])

  if(!value)return <Waiting error={error}/>

  const activeUnit=unit==='__ALL__'||groups.includes(unit)?unit:'__ALL__'
  const visibleGroups=activeUnit==='__ALL__'?groups:[activeUnit]
  const ratio=value.style[data.end]?.[activeTeam]
  const origin=value.style[data.end]?.[current.team]
  const relevant=['QB','RB','WR','TE','FB'].includes(current.pos)&&current.last===data.end
  const compatibility=relevant&&origin&&ratio?Math.max(0,1-Math.abs(origin[0]-ratio[0])*2-Math.abs(origin[1]-ratio[1])*.05):null
  const passRatePct=ratio?.[0]!=null?Math.min(100,Math.max(0,ratio[0]*100)):0
  const compatPct=compatibility!=null?Math.min(100,Math.max(0,compatibility*100)):0

  const teamMetric=(():TeamMetric|undefined=>{
    if(!value.metrics)return undefined
    if(value.metrics[data.end]?.[activeTeam])return value.metrics[data.end][activeTeam]
    const yrs=Object.keys(value.metrics).map(Number).filter(y=>y<=data.end&&value.metrics![y]?.[activeTeam]).sort((a,b)=>b-a)
    return yrs.length?value.metrics[yrs[0]][activeTeam]:undefined
  })()

  const capUnits=teamMetric?.capByUnit
    ? CAP_UNIT_ORDER.map(u=>({unit:u,val:teamMetric.capByUnit![u]??0})).filter(entry=>entry.val>0)
    : []
  const capTotal=capUnits.reduce((sum,entry)=>sum+entry.val,0)

  const passEpaPerPlay=teamMetric?.passEpa!=null&&Math.abs(teamMetric.passEpa)<=2
  const rushEpaPerPlay=teamMetric?.rushEpa!=null&&Math.abs(teamMetric.rushEpa)<=2

  function selectTeam(nextTeam:string){
    setTeam(nextTeam)
    setChanges({})
    setUnit('__ALL__')
    setSimPreview(null)
    syncUrl({view:'teams',team:nextTeam})
  }

  async function simulateNewRole(item:(typeof changedRows)[number]){
    const matched=find.get(item.row.gsis_id)
    if(!matched){
      setSimPreview({
        key:item.key,name:item.row.player_name,pos:item.row.pos_abb,gsisId:item.row.gsis_id,
        oldRank:item.oldRank,newRank:item.newRank,oldShare:item.oldShare,newShare:item.newShare,
        factor:item.factor,busy:false,error:true
      })
      return
    }
    setSimPreview({
      key:item.key,name:matched.name,pos:matched.pos,gsisId:matched.id,
      oldRank:item.oldRank,newRank:item.newRank,oldShare:item.oldShare,newShare:item.newShare,
      factor:item.factor,busy:true,error:false
    })
    try{
      const resultPath=await post<Path>('project',{
        version:data.version,
        player:matched.id,
        opportunity:Number(item.factor.toFixed(2))
      })
      setSimPreview(prev=>prev&&prev.key===item.key?{...prev,path:resultPath,busy:false}:prev)
    }catch{
      setSimPreview(prev=>prev&&prev.key===item.key?{...prev,busy:false,error:true}:prev)
    }
  }

  const teamTint=colors[activeTeam]||'#00a3ff'

  return <article className="page">
    <div className="line">
      <h1>{tr('Depth charts','阵容深度表')}</h1>
      <div className="actions">
        <div className="segments" role="tablist" aria-label={tr('War Room view mode','视图模式')}>
          <button type="button" role="tab" aria-selected={viewMode==='table'} className={viewMode==='table'?'selected':''} onClick={()=>setViewMode('table')}><Table2 size={15}/>{tr('Table','表格')}</button>
          <button type="button" role="tab" aria-selected={viewMode==='field'} className={viewMode==='field'?'selected':''} onClick={()=>setViewMode('field')}><LayoutGrid size={15}/>{tr('2D Field','2D 球场')}</button>
          <button type="button" role="tab" aria-selected={viewMode==='3d'} className={viewMode==='3d'?'selected':''} onClick={()=>setViewMode('3d')}><Layers size={15}/>{tr('3D / WebXR Stadium','3D / WebXR 球场')}</button>
        </div>
        <select aria-label="Team" value={activeTeam} onChange={event=>selectTeam(event.target.value)}>
          {teamList.map(club=><option key={club}>{club}</option>)}
        </select>
      </div>
    </div>
    <p>{tr('Snapshot','数据日期')} · {roster[0]?.dt.slice(0,10)} · {tr('Last listed team approximates team totals for traded players.','转队球员数据归入最后列出的球队，结果为估计值。')}</p>
    <section className="panel stack" style={{'--team-tint':teamTint,borderTop:`3px solid var(--team-tint)`} as CSSProperties}>
      <div className="line">
        <div>
          <h2>{teamNames[activeTeam]||activeTeam}</h2>
          <small>{current.name} → {activeTeam}</small>
        </div>
        <button onClick={()=>open(current.id)}>{tr('Profile','球员档案')}</button>
      </div>
      <div className="kpi-strip">
        <div className="stack" style={{gap:5}}>
          <small>{tr('Pass rate','传球比率')}</small>
          <strong><AnimNum value={ratio?.[0]} asPct/></strong>
          <div className="pct-bar"><div className="pct-fill" style={{width:`${passRatePct}%`}}/></div>
        </div>
        <div className="stack" style={{gap:5}}>
          <small>{tr('Yards / target','每次目标码数')}</small>
          <strong><AnimNum value={ratio?.[1]} decimals={2}/></strong>
        </div>
        <div className="stack" style={{gap:5}}>
          <small>{tr('Scheme similarity','体系相似度')}</small>
          <strong><AnimNum value={compatibility} asPct/></strong>
          {compatibility!=null&&<div className="pct-bar"><div className="pct-fill" style={{width:`${compatPct}%`}}/></div>}
        </div>
        {teamMetric&&<>
          <div className="stack" style={{gap:5}}>
            <small>{passEpaPerPlay?tr('Pass EPA / play','传球 EPA/档'):tr('Pass EPA','传球 EPA')} <InfoTip term="epa"/></small>
            {teamMetric.passEpa!=null
              ? <strong className={teamMetric.passEpa>0?'gold':''}><AnimNum value={teamMetric.passEpa} decimals={passEpaPerPlay?2:1} signed/></strong>
              : <strong>—</strong>}
          </div>
          <div className="stack" style={{gap:5}}>
            <small>{rushEpaPerPlay?tr('Rush EPA / play','冲球 EPA/档'):tr('Rush EPA','冲球 EPA')}</small>
            {teamMetric.rushEpa!=null
              ? <strong><AnimNum value={teamMetric.rushEpa} decimals={rushEpaPerPlay?2:1} signed/></strong>
              : <strong>—</strong>}
          </div>
          <div className="stack" style={{gap:5}}>
            <small>{tr('Avg starter age','平均首发年龄')}</small>
            <strong>{teamMetric.avgAge!=null?<AnimNum value={teamMetric.avgAge} decimals={1} suffix={cn?' 岁':' yrs'}/>:'—'}</strong>
          </div>
        </>}
      </div>
      {capUnits.length>0&&capTotal>0&&<div className="stack" style={{gap:6}}>
        <div className="line">
          <small>{tr('Cap spend by unit (share of active contract cap %)','各单元薪资占比（现役合约薪资帽份额）')} <InfoTip term="contract"/></small>
          <small>{capUnits.slice(0,3).map(u=>`${u.unit} ${Math.round((u.val/capTotal)*100)}%`).join(' · ')}</small>
        </div>
        <div className="weight-stack" aria-label={tr('Cap spend by unit','各单元薪资占比')}>
          {capUnits.map(entry=>{
            const share=(entry.val/capTotal)*100
            return <div
              key={entry.unit}
              className="weight-seg"
              title={`${entry.unit}: ${share.toFixed(1)}% (${pct(entry.val)} cap)`}
              style={{width:`${share}%`,background:CAP_UNIT_COLORS[entry.unit]||'#64dac9'}}
            />
          })}
        </div>
        <div className="tier-odds-legend">
          {capUnits.map(entry=><span key={entry.unit}>
            <i style={{display:'inline-block',width:8,height:8,borderRadius:99,background:CAP_UNIT_COLORS[entry.unit]||'#64dac9'}}/>
            {entry.unit} <b>{Math.round((entry.val/capTotal)*100)}%</b>
          </span>)}
        </div>
      </div>}
      <p>{tr('Offensive fit proxy: compares pass rate and yards per target with the selected player’s latest offense. Not a performance grade. Defense and older roles lack equivalent evidence.','进攻适配参考值：与球员当前球队的传球比例和每次目标码数比较，并非实力评级。防守和旧赛季暂无同等证据。')} <InfoTip term="opportunity"/></p>
      {local&&<div className="line">
        <p>{tr('Adjust rank to model a share of opportunities by position. Ability is unchanged.','调整排名估计各位置的机会份额，不改变实力。')}</p>
        <div className="actions">
          <button onClick={()=>{setChanges({});setSimPreview(null)}}><RefreshCw/>{tr('Reset','重置')}</button>
        </div>
      </div>}
      {local&&changedRows.length>0&&<div className="stack" style={{gap:10,padding:'12px 14px',background:'var(--field)',border:'1px solid var(--line)',borderRadius:12}}>
        <div className="line">
          <strong>{tr('Role change adjustments','阵容排名调整')} ({changedRows.length})</strong>
          <small>{tr('Run a live opportunity simulation without leaving the War Room','在战术室内直接运行机会占比变化模拟')}</small>
        </div>
        <div className="actions">
          {changedRows.map(item=><div key={item.key} className="inline" style={{gap:8,padding:'6px 10px',borderRadius:10,background:'var(--panel)',border:'1px solid var(--line)',flexWrap:'wrap'}}>
            <strong>{item.row.player_name}</strong>
            <small>{item.row.pos_abb} #{item.oldRank}→#{item.newRank} ({pct(item.oldShare)}→{pct(item.newShare)})</small>
            <button type="button" className="primary" style={{minHeight:32,padding:'4px 10px',fontSize:12.5}} onClick={()=>void simulateNewRole(item)}>
              <Sparkles size={14}/>{tr('Simulate new role','模拟新角色')}
            </button>
            {find.has(item.row.gsis_id)&&<button type="button" style={{minHeight:32,padding:'4px 10px',fontSize:12.5}} onClick={()=>open(item.row.gsis_id)}>{tr('Open profile','打开档案')}</button>}
          </div>)}
        </div>
        {simPreview&&<div className="stack" style={{gap:8,paddingTop:8,borderTop:'1px solid var(--line)'}}>
          <div className="line">
            <div className="inline">
              <strong>{simPreview.name} · {simPreview.pos}</strong>
              <span className={`delta-pill ${deltaClass(simPreview.factor-1,0.03)}`}>{tr('Opportunity','机会倍率')} ×{simPreview.factor.toFixed(2)}</span>
            </div>
            {find.has(simPreview.gsisId)&&<button type="button" className="text" onClick={()=>open(simPreview.gsisId)}>{tr('Full What-If lab','前往情景模拟')}<ArrowUpRight size={14}/></button>}
          </div>
          {simPreview.busy&&<p role="status">{tr('Simulating updated opportunity path…','正在计算新角色机会预测…')}</p>}
          {simPreview.error&&<p role="alert">{tr('Live simulation unavailable for this roster entry. Open player profile to model manually.','该名单记录暂不支持实时模拟，可前往球员档案手动调整。')}</p>}
          {simPreview.path&&(()=>{
            const prodMetric=data.roles[simPreview.pos]?.[0]||'roster'
            return <div className="kpi-strip">
              <div><small>{tr('10Y roster seasons','未来十年在册')}</small><strong><AnimNum value={rosterYears(simPreview.path)} decimals={1}/></strong></div>
              {[1,3,5].map(h=>{
                const step=simPreview.path![h-1]
                const showProd=prodMetric!=='roster'&&step[5]!=null
                return <div key={h}>
                  <small>+{h}{tr('Y median','年中位数')} · {showProd?label(prodMetric,cn):label('active_weeks',cn)}</small>
                  <strong>{showProd?fmt(step[5],0):fmt(step[2],1)}</strong>
                  <span>{tr('Roster','留队')}: {pct(step[0])}</span>
                </div>
              })}
            </div>
          })()}
        </div>}
      </div>}
    </section>

    {viewMode==='table'&&<>
      <div className="unit-tabs" role="tablist" aria-label={tr('Unit filter','组别筛选')}>
        <button type="button" role="tab" aria-selected={activeUnit==='__ALL__'} className={activeUnit==='__ALL__'?'chosen':''} onClick={()=>setUnit('__ALL__')}>{tr('All','全部')} ({roster.length})</button>
        {groups.map(group=><button key={group} type="button" role="tab" aria-selected={activeUnit===group} className={activeUnit===group?'chosen':''} onClick={()=>setUnit(group)}>{group} ({roster.filter(r=>r.pos_grp===group).length})</button>)}
      </div>
      {visibleGroups.map(group=>{
        const groupRows=roster.filter(row=>row.pos_grp===group)
        const id=(row:Club)=>rowKey(row)
        const rank=(row:Club)=>rankOf(row)
        return <section className="panel stack" key={group}><h2>{group}</h2><div className="tablewrap"><table><thead><tr><th>{tr('Role','位置')}</th><th>{tr('Player','球员')}</th><th>{tr('Rank','排名')}</th><th>{tr('Opportunity proxy','机会占比估算')} <InfoTip term="opportunity"/></th></tr></thead><tbody>{groupRows.map((row,index)=>{
          const r=rank(row)
          const weight=groupRows.filter(other=>other.pos_abb===row.pos_abb&&other.pos_slot===row.pos_slot).reduce((total,peer)=>total+1/rank(peer),0)
          const share=(1/r)/weight
          const rankBadge=<span className={`rank-pill ${r===1?'rank-1':r===2?'rank-2':''}`}>{r}</span>
          return <tr key={index}><td>{row.pos_abb}</td><td>{find.has(row.gsis_id)?<button className="text" onClick={()=>open(row.gsis_id)}><Emblem row={find.get(row.gsis_id)!}/>{row.player_name}<TierBadge tier={tierAt(find.get(row.gsis_id)!)} compact/></button>:row.player_name}</td><td>{local?<div className="actions">{rankBadge}<select aria-label={row.player_name} value={r} onChange={event=>setChanges({...changes,[id(row)]:Number(event.target.value)})}>{Array.from({length:Math.max(8,r)},(_,slot)=><option key={slot}>{slot+1}</option>)}</select></div>:rankBadge}</td><td><div className="actions"><span>{pct(share)}</span><div className="pct-bar" style={{minWidth:72}}><div className="pct-fill" style={{width:`${Math.min(100,share*100)}%`}}/></div></div></td></tr>
        })}</tbody></table></div></section>
      })}
    </>}

    {viewMode==='field'&&<section className="panel stack">
      <div className="line">
        <div className="inline">
          <h2>{tr('2D Formation War Room','2D 球场阵型')}</h2>
          <span className="tag">{starters.length} {tr('starters','首发')}</span>
        </div>
        <div className="segments" role="group" aria-label={tr('Side of ball','攻防组')}>
          <button type="button" className={fieldSide==='offense'?'selected':''} onClick={()=>setFieldSide('offense')}>{tr('Offense (11)','进攻组 (11)')}</button>
          <button type="button" className={fieldSide==='defense'?'selected':''} onClick={()=>setFieldSide('defense')}>{tr('Defense (11)','防守组 (11)')}</button>
        </div>
      </div>
      <div className="formation-field" style={{'--team-tint':teamTint} as CSSProperties}>
        <div className="line" style={{borderBottom:'2px dashed color-mix(in srgb,var(--sky) 65%,transparent)',paddingBottom:8}}>
          <small style={{fontWeight:700,color:'var(--sky)'}}>{tr('LINE OF SCRIMMAGE','开球线 LOS')} · {activeTeam}</small>
          <small>{fieldSide==='offense'?tr('11-Personnel Starting Alignment','11 人进攻首发站位'):tr('Base / Nickel Starting Defense','常规 / 镍卫防守首发站位')}</small>
        </div>
        {(fieldSide==='offense'?[1,2]:[1,2,3]).map(rowNum=>{
          const rowItems=assigned2d.filter(p=>p.slot.row===rowNum).sort((a,b)=>a.slot.col-b.slot.col)
          if(!rowItems.length)return null
          return <div key={rowNum} style={{display:'flex',flexWrap:'wrap',justifyContent:'space-around',alignItems:'center',gap:10,padding:'6px 2px'}}>
            {rowItems.map(({slot,item})=>{
              const ringColor=TIER_RING_COLORS[item.tierLevel]||'var(--edge)'
              const canOpen=!!item.player
              const lastName=item.club.player_name.split(' ').slice(-1)[0]||item.club.player_name
              return <div className="formation-slot" key={slot.key}>
                <small style={{fontSize:11,fontWeight:750,letterSpacing:'.04em'}}>{item.club.pos_abb||slot.label}</small>
                <button
                  type="button"
                  className={`formation-node${item.player?.id===current.id?' is-selected':''}`}
                  style={{borderColor:ringColor,boxShadow:`0 0 0 2px color-mix(in srgb,${ringColor} 28%,transparent)`}}
                  disabled={!canOpen}
                  title={[item.club.player_name,`${item.club.pos_abb} #${item.rank}`,item.starter.stat].filter(Boolean).join(' · ')}
                  onClick={()=>{if(item.player)open(item.player.id)}}
                >
                  {item.player&&<Emblem row={item.player} team={activeTeam}/>}
                  <span style={{display:'grid',textAlign:'left',lineHeight:1.2}}>
                    <span>{lastName}</span>
                    <small>#{item.rank}{item.player?.number?` · No. ${item.player.number}`:''}</small>
                  </span>
                  {item.player&&<TierBadge tier={tierAt(item.player)} compact/>}
                </button>
              </div>
            })}
          </div>
        })}
        <div className="tier-odds-legend" style={{paddingTop:6,borderTop:'1px solid var(--line)'}}>
          <small>{tr('Ring color = production tier · Click any player pill to open profile','边框颜色代表产量等级 · 点击球员标签查看档案')}</small>
        </div>
      </div>
    </section>}

    {viewMode==='3d'&&<section className="panel stack">
      <div className="line">
        <div className="inline">
          <h2>{tr('3D / WebXR Stadium','3D / WebXR 球场')} <InfoTip term="webxr"/></h2>
          <span className="tag">{activeTeam} · {fieldSide==='offense'?tr('Offense','进攻组'):tr('Defense','防守组')}</span>
        </div>
        <div className="segments" role="group" aria-label={tr('Side of ball','攻防组')}>
          <button type="button" className={fieldSide==='offense'?'selected':''} onClick={()=>setFieldSide('offense')}>{tr('Offense (11)','进攻组 (11)')}</button>
          <button type="button" className={fieldSide==='defense'?'selected':''} onClick={()=>setFieldSide('defense')}>{tr('Defense (11)','防守组 (11)')}</button>
        </div>
      </div>
      <Suspense fallback={<Waiting/>}>
        <Stadium3D
          mode="formation"
          team={activeTeam}
          unit={fieldSide}
          starters={starters}
          onSelectPlayer={selectedId=>{if(find.has(selectedId))open(selectedId)}}
        />
      </Suspense>
    </section>}
  </article>
}

// ============================================================================
// Model Lab Visualizations (10-Year Career Replay + Calibration + Local Sync)
// ============================================================================
function VisualCareerReplay({file}:{file:CareerReplayFile}){
  const {cn,tr,find,open,data}=useAtlas()
  const cohorts=file.cohorts
  const [cohort,setCohort]=useState<number>(()=>cohorts[0]??2015)
  const [posFilter,setPosFilter]=useState('')
  const [selectedId,setSelectedId]=useState<string>('')
  const [hoverIdx,setHoverIdx]=useState<number|null>(null)
  const [revealStep,setRevealStep]=useState<number>(10)
  const [playing,setPlaying]=useState(false)

  const activeCohort=cohorts.includes(cohort)?cohort:(cohorts[0]??2015)

  const cohortCases=useMemo(()=>{
    const list=file.cases.filter(c=>c.origin===activeCohort)
    return list.sort((a,b)=>{
      const ra=find.get(a.id),rb=find.get(b.id)
      const ta=ra?tierAt(ra).level:0,tb=rb?tierAt(rb).level:0
      if(tb!==ta)return tb-ta
      const scaleA=data.roles[a.pos]?.[1]||18,scaleB=data.roles[b.pos]?.[1]||18
      const peakA=Math.max(a.baseline,...a.future.map(f=>f.actual??0))/scaleA
      const peakB=Math.max(b.baseline,...b.future.map(f=>f.actual??0))/scaleB
      return (peakB-peakA)||a.name.localeCompare(b.name)
    })
  },[file.cases,activeCohort,find,data.roles])

  const cohortPositions=useMemo(()=>[...new Set(cohortCases.map(c=>c.pos))].sort(),[cohortCases])
  const visibleCases=useMemo(
    ()=>posFilter?cohortCases.filter(c=>c.pos===posFilter):cohortCases,
    [cohortCases,posFilter]
  )

  const activeCase:CareerReplayCase|undefined=visibleCases.find(c=>c.id===selectedId)||visibleCases[0]
  const maxSteps=activeCase?.future.length??0

  useEffect(()=>{
    setPlaying(false)
    setHoverIdx(null)
    setRevealStep(maxSteps)
  },[activeCohort,activeCase?.id,maxSteps])

  useEffect(()=>{
    if(!playing||isReducedMotion()||maxSteps<=1)return
    const id=window.setInterval(()=>{
      setRevealStep(prev=>{
        if(prev>=maxSteps){
          setPlaying(false)
          return maxSteps
        }
        return prev+1
      })
    },520)
    return ()=>window.clearInterval(id)
  },[playing,maxSteps])

  if(!activeCase)return null

  const summary=file.summary[String(activeCohort)]
  const obsSteps=activeCase.future.filter(step=>step.actual!=null)
  const playerMae=obsSteps.length?obsSteps.reduce((s,step)=>s+Math.abs(step.pred[1]-step.actual!),0)/obsSteps.length:null
  const playerLastMae=obsSteps.length?obsSteps.reduce((s,step)=>s+Math.abs(step.last-step.actual!),0)/obsSteps.length:null
  const playerGain=playerMae!=null&&playerLastMae!=null?playerLastMae-playerMae:null
  const bandHits=obsSteps.filter(step=>step.actual!>=step.pred[0]&&step.actual!<=step.pred[2]).length
  const bandHitRate=obsSteps.length?bandHits/obsSteps.length:null

  const shownCount=isReducedMotion()?maxSteps:Math.max(1,Math.min(maxSteps,revealStep))
  const shownFuture=activeCase.future.slice(0,shownCount)

  // Chart layout: x index 0 = cutoff origin, 1..maxSteps = +1..+maxSteps
  const W=720,H=270,PL=54,PR=22,PT=22,PB=34
  const chartW=W-PL-PR,chartH=H-PT-PB
  const totalSlots=maxSteps+1
  const xAt=(slot:number)=>PL+(totalSlots<=1?chartW/2:(slot/(totalSlots-1))*chartW)

  const allVals=[
    activeCase.baseline,
    ...activeCase.future.flatMap(step=>[step.pred[0],step.pred[1],step.pred[2],step.last,step.actual].filter((v):v is number=>v!=null))
  ]
  const rawMax=Math.max(1,...allVals)
  const maxY=Math.ceil(rawMax*1.12)
  const yAt=(val:number)=>PT+chartH-(Math.max(0,Math.min(maxY,val))/maxY)*chartH
  const yTicks=[0,0.25,0.5,0.75,1].map(f=>maxY*f)

  // Forecast P10-P90 band anchored from origin baseline -> shownFuture
  const bandD=shownFuture.length
    ? `M${xAt(0).toFixed(1)},${yAt(activeCase.baseline).toFixed(1)} `
      +shownFuture.map((s,i)=>`L${xAt(i+1).toFixed(1)},${yAt(s.pred[2]).toFixed(1)}`).join(' ')
      +' '+[...shownFuture].reverse().map((s,ri)=>`L${xAt(shownFuture.length-ri).toFixed(1)},${yAt(s.pred[0]).toFixed(1)}`).join(' ')
      +' Z'
    : ''

  const predLineD=`M${xAt(0).toFixed(1)},${yAt(activeCase.baseline).toFixed(1)} `
    +shownFuture.map((s,i)=>`L${xAt(i+1).toFixed(1)},${yAt(s.pred[1]).toFixed(1)}`).join(' ')

  const lastLineD=`M${xAt(0).toFixed(1)},${yAt(activeCase.baseline).toFixed(1)} `
    +shownFuture.map((s,i)=>`L${xAt(i+1).toFixed(1)},${yAt(s.last).toFixed(1)}`).join(' ')

  // Actual solid segments (break cleanly across inactive/null gaps while connecting from cutoff)
  const actualSegments:string[]=[]
  let currentSeg:string[]=[`M${xAt(0).toFixed(1)},${yAt(activeCase.baseline).toFixed(1)}`]
  shownFuture.forEach((step,i)=>{
    if(step.actual!=null){
      currentSeg.push(`${currentSeg.length?'L':'M'}${xAt(i+1).toFixed(1)},${yAt(step.actual).toFixed(1)}`)
    }else if(currentSeg.length>1){
      actualSegments.push(currentSeg.join(' '))
      currentSeg=[]
    }else{
      currentSeg=[]
    }
  })
  if(currentSeg.length>1)actualSegments.push(currentSeg.join(' '))

  function onChartMove(event:MouseEvent<SVGSVGElement>){
    const rect=event.currentTarget.getBoundingClientRect()
    const svgX=((event.clientX-rect.left)/rect.width)*W
    const ratio=Math.max(0,Math.min(1,(svgX-PL)/chartW))
    const slot=Math.round(ratio*(totalSlots-1))
    setHoverIdx(Math.min(shownCount,Math.max(0,slot)))
  }

  const hoveredStep=hoverIdx!=null&&hoverIdx>0?shownFuture[hoverIdx-1]:null
  const matchedPlayer=find.get(activeCase.id)

  return <section className="panel stack">
    <div className="line">
      <div className="stack" style={{gap:4}}>
        <h2>{tr('Visual 10-year career replay','十年历史生涯可视回放')} <InfoTip term="range"/></h2>
        <small>{tr('Cutoff-only forecast frozen at the origin season versus actual future outcomes (+1 to +10 years).','仅使用截止赛季信息的冻结预测与真实未来表现对比（+1 至 +10 年）。')}</small>
      </div>
      <div className="segments" role="tablist" aria-label={tr('Replay cohort cutoff','回放截止赛季')}>
        {cohorts.map(c=><button key={c} type="button" role="tab" aria-selected={activeCohort===c} className={activeCohort===c?'selected':''} onClick={()=>{setCohort(c);setPosFilter('');setSelectedId('')}}>{c}</button>)}
      </div>
    </div>

    <div className="replay-stage">
      <div className="line">
        <div className="actions">
          <select aria-label={tr('Replay position','回放位置')} value={posFilter} onChange={event=>{setPosFilter(event.target.value);setSelectedId('')}}>
            <option value="">{tr('All positions','全部位置')} ({cohortCases.length})</option>
            {cohortPositions.map(p=><option key={p} value={p}>{p}</option>)}
          </select>
          <select aria-label={tr('Replay player','回放球员')} value={activeCase.id} onChange={event=>setSelectedId(event.target.value)}>
            {visibleCases.map(c=><option key={c.id} value={c.id}>{c.name} · {c.pos} · {c.team} ({tr('Age','年龄')} {c.age})</option>)}
          </select>
          {matchedPlayer&&<button type="button" className="text" onClick={()=>open(matchedPlayer.id)}>
            <Emblem row={matchedPlayer} team={activeCase.team||matchedPlayer.team}/>
            {activeCase.name}
            <TierBadge tier={tierAt(matchedPlayer)} compact/>
          </button>}
        </div>
        {!isReducedMotion()&&maxSteps>1&&<div className="actions">
          <button type="button" style={{minHeight:34,padding:'5px 11px',fontSize:13}} onClick={()=>{
            if(playing){setPlaying(false)}
            else{if(revealStep>=maxSteps)setRevealStep(1);setPlaying(true)}
          }}>
            {playing?<Pause size={14}/>:<Play size={14}/>}
            {playing?tr('Pause','暂停'):tr('Animate replay','动态回放')}
          </button>
          {revealStep<maxSteps&&<button type="button" style={{minHeight:34,padding:'5px 10px',fontSize:13}} onClick={()=>{setPlaying(false);setRevealStep(maxSteps)}}><RotateCcw size={14}/>{tr('Full','全部')}</button>}
        </div>}
      </div>

      <div className="kpi-strip">
        <div>
          <small>{tr('Player MAE vs Last','球员 MAE 较 Last 基准')}</small>
          <div className="inline" style={{gap:6,flexWrap:'wrap'}}>
            <strong>{playerMae!=null?<AnimNum value={playerMae} decimals={1}/>:'—'}</strong>
            {playerGain!=null&&<span className={`delta-pill ${deltaClass(playerGain,0.05)}`}>{fmtDelta(playerGain,1)}</span>}
          </div>
          <span>Last MAE: {fmt(playerLastMae,1)} · {label(activeCase.metric,cn)}</span>
        </div>
        <div>
          <small>{tr('80% band hit rate','80% 区间命中率')}</small>
          <strong>{bandHitRate!=null?<AnimNum value={bandHitRate} asPct/>:'—'}</strong>
          <span>{obsSteps.length?`${bandHits}/${obsSteps.length} ${tr('active seasons','个有数据赛季')}`:'—'}</span>
        </div>
        <div>
          <small>{tr('Cohort MAE vs baseline','队列标准 MAE 较基准')} ({activeCohort})</small>
          <div className="inline" style={{gap:6,flexWrap:'wrap'}}>
            <strong>{summary?<AnimNum value={summary.mae} decimals={3}/>:'—'}</strong>
            {summary&&<span className={`delta-pill ${deltaClass(summary.baseline-summary.mae,0.001)}`}>{fmtDelta(summary.baseline-summary.mae,3)}</span>}
          </div>
          <span>{summary?`n = ${fmt(summary.n)} · Last ${fmt(summary.baseline,3)}`:'—'}</span>
        </div>
        <div>
          <small>{tr('Cohort 80% coverage','队列 80% 覆盖率')}</small>
          <strong>{summary?<AnimNum value={summary.coverage} asPct/>:'—'}</strong>
          <span>{summary?`Brier: ${fmt(summary.brier,4)}`:'—'}</span>
        </div>
      </div>

      <div className="chartwrap" onMouseLeave={()=>setHoverIdx(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${activeCase.name} ${activeCohort} career replay`} onMouseMove={onChartMove}>
          {yTicks.map(tick=><g key={tick}>
            <line x1={PL} x2={W-PR} y1={yAt(tick)} y2={yAt(tick)} stroke="currentColor" strokeOpacity="0.11" strokeDasharray="3 4"/>
            <text x={PL-8} y={yAt(tick)+4} textAnchor="end" fontSize="11" fill="currentColor" opacity="0.65">{fmt(tick,tick<10?1:0)}</text>
          </g>)}
          <line x1={xAt(0)} x2={xAt(0)} y1={PT} y2={PT+chartH} stroke="var(--gold)" strokeWidth="1.2" strokeDasharray="4 4" opacity="0.65"/>
          <text x={xAt(0)} y={PT-6} textAnchor="middle" fontSize="10.5" fill="var(--gold)" fontWeight="700">{activeCohort}</text>
          {activeCase.future.map((step,i)=><text key={step.year} x={xAt(i+1)} y={H-10} textAnchor="middle" fontSize="11" fill="currentColor" opacity={i<shownCount?0.72:0.3}>+{i+1}</text>)}
          <text x={xAt(0)} y={H-10} textAnchor="middle" fontSize="11" fill="var(--gold)" fontWeight="700">0</text>
          {bandD&&<path className="curve-band" d={bandD} fill="color-mix(in srgb,var(--gold) 20%,transparent)"/>}
          <path d={lastLineD} fill="none" stroke="var(--muted)" strokeWidth="1.3" strokeDasharray="2 4" opacity="0.5"/>
          <path className="curve-proj" d={predLineD} fill="none" stroke="var(--gold)" strokeWidth="2.4" strokeDasharray="7 5" strokeLinecap="round"/>
          {actualSegments.map((seg,i)=><path key={`${activeCase.id}-${activeCohort}-${i}`} className="curve-obs" pathLength={100} d={seg} fill="none" stroke="var(--mint)" strokeWidth="2.8" strokeLinejoin="round" strokeLinecap="round"/>)}
          <circle cx={xAt(0)} cy={yAt(activeCase.baseline)} r="4.5" fill="var(--gold)" stroke="var(--panel)" strokeWidth="1.6"/>
          {hoverIdx!=null&&<line className="chart-guide" x1={xAt(hoverIdx)} x2={xAt(hoverIdx)} y1={PT} y2={PT+chartH}/>}
          {shownFuture.map((step,i)=>{
            const slot=i+1
            const cx=xAt(slot)
            const inBand=step.actual!=null&&step.actual>=step.pred[0]&&step.actual<=step.pred[2]
            return <g key={step.year}>
              <circle cx={cx} cy={yAt(step.pred[1])} r={hoverIdx===slot?4.5:2.8} fill="var(--gold)" opacity="0.88"/>
              {step.actual!=null
                ? <circle cx={cx} cy={yAt(step.actual)} r={hoverIdx===slot?6:4.2} fill="var(--mint)" stroke={inBand?'var(--panel)':'var(--bad)'} strokeWidth="1.8" tabIndex={0} onFocus={()=>setHoverIdx(slot)} onBlur={()=>setHoverIdx(null)}/>
                : <circle cx={cx} cy={yAt(0)} r={hoverIdx===slot?5:3.2} fill="var(--panel)" stroke="var(--muted)" strokeWidth="1.5" strokeDasharray="2 2" tabIndex={0} onFocus={()=>setHoverIdx(slot)} onBlur={()=>setHoverIdx(null)}/>}
            </g>
          })}
        </svg>
        {hoverIdx!=null&&<div className="chart-tooltip" style={{left:`${Math.min(82,Math.max(18,(xAt(hoverIdx)/W)*100))}%`}}>
          {hoverIdx===0?<>
            <strong>{activeCohort} · {tr('Cutoff baseline','截止基准年')}</strong>
            <span>{label(activeCase.metric,cn)}: {fmt(activeCase.baseline,1)}</span>
            <span className="chart-tooltip-band">{activeCase.team} · {tr('Age','年龄')} {activeCase.age}</span>
          </>:hoveredStep&&<>
            <strong>{hoveredStep.year} (+{hoverIdx}{tr('Y','年')})</strong>
            <span>{tr('Actual','实际')}: {hoveredStep.actual!=null?fmt(hoveredStep.actual,1):tr('Inactive / N/A','未出场 / 无数据')}</span>
            <span>{tr('Forecast median','中位预测')}: {fmt(hoveredStep.pred[1],1)}</span>
            <span className="chart-tooltip-band">P10–P90: <b>{fmt(hoveredStep.pred[0],1)} – {fmt(hoveredStep.pred[2],1)}</b></span>
            <span className="chart-tooltip-band">Last: <b>{fmt(hoveredStep.last,1)}</b> · {tr('Stay','留队')}: <b>{pct(hoveredStep.roster)}</b></span>
          </>}
        </div>}
      </div>

      <div className="legend">
        <span>{tr('Actual observed','真实表现')} ({label(activeCase.metric,cn)})</span>
        <span>{tr('Cutoff median forecast','截止冻结中位预测')}</span>
        <span>{tr('Cutoff P10–P90 band','截止 P10–P90 区间')}</span>
      </div>
    </div>
  </section>
}

function CalibrationDiagram({deciles}:{deciles:CalibrationDecile[]}){
  const {tr}=useAtlas()
  const [hover,setHover]=useState<number|null>(null)
  const totalN=deciles.reduce((s,d)=>s+d.n,0)
  const ece=totalN?deciles.reduce((s,d)=>s+d.n*Math.abs(d.actual-d.pred),0)/totalN:0
  const maxN=Math.max(1,...deciles.map(d=>d.n))

  const W=460,H=276,PL=48,PR=22,PT=18,PB=38
  const chartW=W-PL-PR,chartH=H-PT-PB
  const xAt=(p:number)=>PL+Math.max(0,Math.min(1,p))*chartW
  const yAt=(a:number)=>PT+chartH-Math.max(0,Math.min(1,a))*chartH
  const ticks=[0,0.2,0.4,0.6,0.8,1]
  const lineD=deciles.map((d,i)=>`${i?'L':'M'}${xAt(d.pred).toFixed(1)},${yAt(d.actual).toFixed(1)}`).join(' ')
  const active=hover!=null?deciles[hover]:null

  return <section className="panel stack">
    <div className="line">
      <div className="stack" style={{gap:4}}>
        <h2>{tr('Calibration reliability diagram','概率校准可靠性图')} <InfoTip term="brier"/></h2>
        <small>{tr('Predicted vs. observed roster retention deciles across held-out horizons against the y = x perfect-calibration diagonal.','样本外留队概率十分位预测值与实际留队率对比，虚线 y = x 代表完美校准。')}</small>
      </div>
      <div className="actions">
        <span className="tag">ECE · {pct(ece)}</span>
        <span className="count">n = {fmt(totalN)}</span>
      </div>
    </div>
    <div className="calibration-chart">
      <div className="chartwrap" onMouseLeave={()=>setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={tr('Roster retention calibration reliability diagram','留队概率校准图')} style={{maxWidth:560,margin:'0 auto'}}>
          {ticks.map(t=><g key={t}>
            <line x1={PL} x2={W-PR} y1={yAt(t)} y2={yAt(t)} stroke="currentColor" strokeOpacity="0.1" strokeDasharray="3 4"/>
            <line x1={xAt(t)} x2={xAt(t)} y1={PT} y2={PT+chartH} stroke="currentColor" strokeOpacity="0.08" strokeDasharray="3 4"/>
            <text x={PL-8} y={yAt(t)+4} textAnchor="end" fontSize="11" fill="currentColor" opacity="0.65">{Math.round(t*100)}%</text>
            <text x={xAt(t)} y={PT+chartH+16} textAnchor="middle" fontSize="11" fill="currentColor" opacity="0.65">{Math.round(t*100)}%</text>
          </g>)}
          <line x1={xAt(0)} y1={yAt(0)} x2={xAt(1)} y2={yAt(1)} stroke="var(--gold)" strokeWidth="1.6" strokeDasharray="6 5" opacity="0.8"/>
          <path d={lineD} fill="none" stroke="var(--mint)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"/>
          {deciles.map((d,i)=>{
            const r=4.5+5.5*Math.sqrt(d.n/maxN)
            const isActive=hover===i
            return <circle
              key={i}
              cx={xAt(d.pred)}
              cy={yAt(d.actual)}
              r={isActive?r+2:r}
              fill={isActive?'var(--gold)':'var(--mint)'}
              fillOpacity="0.88"
              stroke="var(--panel)"
              strokeWidth="1.6"
              tabIndex={0}
              onMouseEnter={()=>setHover(i)}
              onFocus={()=>setHover(i)}
              onBlur={()=>setHover(null)}
            />
          })}
          <text x={PL+chartW/2} y={H-4} textAnchor="middle" fontSize="11.5" fill="currentColor" opacity="0.72">{tr('Predicted retention probability','预测留队概率')}</text>
          <text x={14} y={PT+chartH/2} textAnchor="middle" fontSize="11.5" fill="currentColor" opacity="0.72" transform={`rotate(-90 14 ${PT+chartH/2})`}>{tr('Observed rate','实际留队率')}</text>
        </svg>
        {active&&<div className="chart-tooltip" style={{left:`${Math.min(82,Math.max(18,(xAt(active.pred)/W)*100))}%`}}>
          <strong>{tr('Decile','十分位')} #{hover!+1}</strong>
          <span>{tr('Predicted','预测')}: {pct(active.pred)}</span>
          <span>{tr('Observed','实际')}: {pct(active.actual)}</span>
          <span className="chart-tooltip-band">{tr('Gap','偏差')}: <b>{fmtDelta((active.actual-active.pred)*100,1,' pp')}</b> · n = {fmt(active.n)}</span>
        </div>}
      </div>
      <div className="legend">
        <span>{tr('Observed deciles (size = n)','实际留队十分位（圆径 = 样本量）')}</span>
        <span>{tr('Perfect calibration (y = x)','完美校准对角线 (y = x)')}</span>
      </div>
    </div>
  </section>
}

function LocalDataSyncPanel({defaultThrough}:{defaultThrough:number}){
  const {tr}=useAtlas()
  const [through,setThrough]=useState(()=>Math.min(2035,Math.max(2020,defaultThrough)))
  const [status,setStatus]=useState<SyncStatus|null>(null)
  const [reqErr,setReqErr]=useState(false)

  async function fetchStatus(){
    try{
      const resp=await fetch('/api/sync/status')
      if(!resp.ok)return
      const body=await resp.json() as SyncStatus
      setStatus(body)
      setReqErr(false)
    }catch{
      // Ignore transient polling failures
    }
  }

  useEffect(()=>{void fetchStatus()},[])

  useEffect(()=>{
    if(!status?.running)return
    const timer=window.setInterval(()=>{void fetchStatus()},1500)
    return ()=>window.clearInterval(timer)
  },[status?.running])

  async function triggerSync(){
    setReqErr(false)
    try{
      const body=await post<SyncStatus&{started?:boolean}>('sync',{through})
      setStatus(body)
    }catch{
      setReqErr(true)
    }
  }

  const stageTone=status?.running?'is-flat':status?.ok===true?'is-up':status?.ok===false?'is-down':'is-flat'

  return <section className="panel stack">
    <div className="line">
      <div className="inline">
        <Database size={18}/>
        <h2>{tr('Local data sync','本地数据同步')}</h2>
        {status?.running&&<i className="live-dot" aria-hidden="true"/>}
        {status&&<span className={`delta-pill ${stageTone}`}>{status.stage}</span>}
      </div>
      <div className="actions">
        <label className="inline" style={{gap:6}}>
          <small>{tr('Through season','同步至赛季')}</small>
          <input type="number" min={2020} max={2035} value={through} style={{width:86,minHeight:36,padding:'5px 8px'}} disabled={!!status?.running} onChange={event=>setThrough(Number(event.target.value))}/>
        </label>
        <button type="button" className="primary" disabled={!!status?.running} onClick={()=>void triggerSync()}>
          <RefreshCw size={15}/>{status?.running?tr('Syncing…','同步中…'):tr('Refresh nflverse data','刷新 nflverse 数据')}
        </button>
        {status?.ok===true&&<button type="button" onClick={()=>location.reload()}>{tr('Reload app','重新加载页面')}</button>}
      </div>
    </div>
    <p>{tr('Safely runs local ingest.py and build.py on loopback to pull current-season nflverse feeds and rebuild snapshots.','仅在本地回环安全执行 ingest.py 与 build.py，拉取最新 nflverse 赛季数据并重建快照。')}</p>
    {reqErr&&<p role="alert">{tr('Unable to start local sync. Ensure the local FastAPI server is running.','无法启动本地同步，请确认本地 FastAPI 服务正在运行。')}</p>}
    {status?.error&&<p role="alert">{status.error}</p>}
    {status?.log&&status.log.length>0&&<details open={status.running}>
      <summary>{tr('Sync log','同步日志')} ({status.log.length})</summary>
      <pre style={{maxHeight:200,padding:12,borderRadius:10,background:'var(--field)',border:'1px solid var(--line)',fontSize:12}}>{status.log.slice(-40).join('\n')}</pre>
    </details>}
  </section>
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
  const {data,local,tr,find,open,cn,current}=useAtlas()
  const [pos,setPos]=useState(current.pos)
  const [horizon,setHorizon]=useState(1)
  const [query,setQuery]=useState('')
  const {value,error}=useFile<LabData>('lab')
  const replay=useFile<Record<string,[string,number,number,number|null,number|null,number,number|null]>>('replay-'+horizon)
  const careerReplays=useFile<CareerReplayFile>('career-replays')
  if(!value)return <Waiting error={error}/>
  const report=value.reports[horizon]
  const rows=Object.entries(replay.value||{}).filter(([key,line])=>line[0]===pos&&find.get(key)?.name.toLowerCase().includes(query.toLowerCase()))
  const stayedRate=rows.length?rows.filter(([,line])=>line[2]).length/rows.length:null
  const weekErrors=rows.filter(([,line])=>line[6]!=null).map(([,line])=>Math.abs(line[6]!-line[5]))
  const avgWeeksErr=weekErrors.length?weekErrors.reduce((a,b)=>a+b,0)/weekErrors.length:null
  const deciles=value.calibration?.deciles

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
    {careerReplays.value&&careerReplays.value.cases.length>0&&<VisualCareerReplay file={careerReplays.value}/>}
    {deciles&&deciles.length>0&&<CalibrationDiagram deciles={deciles}/>}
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
    {local&&<LocalDataSyncPanel defaultThrough={Math.max(data.end,2026)}/>}
    <details className="panel"><summary>{tr('Data coverage and sources','数据覆盖与来源')}</summary><div className="tablewrap" tabIndex={0}><table><thead><tr>{[tr('Season','赛季'),tr('Players','球员'),tr('Teams','球队'),tr('Stats','统计'),tr('Weekly coverage','周名单覆盖'),tr('Fallback IDs','临时 ID'),tr('Unmatched stats','未匹配统计'),tr('Unmatched weekly','未匹配周名单')].map(title=><th key={title}>{title}</th>)}</tr></thead><tbody>{value.audit.map(row=><tr key={row.year}><td>{row.year}</td><td>{row.players}</td><td>{row.teams}</td><td>{row.stats||'—'}</td><td>{row.weekly||'—'}</td><td>{row.unresolved}</td><td>{row.unmatched}</td><td>{row.weeklyUnmatched}</td></tr>)}</tbody></table></div>
    {value.feeds.map(([name,url,count,date])=><p key={name}><a href={url}>{name}</a> · {fmt(count)} · {date.slice(0,10)}</p>)}</details>
  </article>
}
