import {createContext, useContext, useEffect, useRef, useState} from 'react'
import {CircleHelp} from 'lucide-react'

export type Row = {
  photo?:string|null;
  grades:([level:number, thousandths:number, rookie:number, workload:number, limited:number] | null)[];
  id:string; name:string; pos:string; team:string; first:number; last:number; unit:string; value:number|null; peak:number|null;
  games:number|null; number:string; status:string; teams:string[][]; roles:string[]; returns:Record<string,number[]>; years:number[]; age?:number; kick:number; punt:number; chance:number
}
export type Tier = {level:number; basis?:string; percentile?:number; peers?:number; per?:string; floor?:number; workload?:boolean; limited?:boolean; rookie?:number; debut?:boolean}
export type Season = {year:number; age?:number; team:string; teams:string[]; pos:string; number:string; status:string; stats:Record<string,number>; active:number; tier:Tier}
export type Path = [roster:number,lowWeeks:number,weeks:number,highWeeks:number,low:number|null,median:number|null,high:number|null,...models:number[]][]
export const rosterYears=(path:Path)=>path.reduce((sum,step)=>sum+step[0],0)
export function outlook(path:Path){
  return [1,3,5,10].map(year=>{
    const step=path[year-1]
    return {yearAhead:year,rosterProbability:step[0],activeWeeksP10_50_90:step.slice(1,4),productionP10_50_90:step.slice(4,7)}
  })
}
export type Profile = {id:string; name:string; college:string; height:number|null; weight:number|null; draft:number|null; pick:number|null; history:Season[]; forecast:Path; whatIf:Path[]; version:string}
export type Atlas = {
  players:Row[]; roles:Record<string,[string,number]>; boards:number[]; latestDraft:number; end:number; methods:string[]; horizons:number[]; trainingEnd:number; version:string
  weekPresets:number[]; capital:Record<number,Record<string,number>>
}
export type Evidence = Record<string,unknown>
export type View = 'player'|'compare'|'prospect'|'draft'|'teams'|'dna'|'lab'|'agent'
export const Context = createContext({} as {
  data:Atlas; local:boolean; photos:boolean; cn:boolean; units:'us'|'metric'; tr:(en:string,zh:string)=>string; find:Map<string,Row>; current:Row;
  open:(id:string)=>void; go:(page:View)=>void; review:(evidence:Evidence)=>void; compare:(id:string)=>void
})
export const useAtlas = () => useContext(Context)
export const fmt = (value?:number|null, decimals=0) => value == null ? '—' : value.toLocaleString('en-US',{maximumFractionDigits:decimals})
export const pct = (value?:number|null) => value == null ? '—' : fmt(100 * value,1)+'%'
export function isReducedMotion():boolean{
  if(typeof document!=='undefined'&&document.documentElement.dataset.motion==='reduced')return true
  return typeof matchMedia!=='undefined'&&matchMedia('(prefers-reduced-motion: reduce)').matches
}
export function useAnimatedNumber(target:number|null|undefined, duration=420):number|null|undefined{
  const [display,setDisplay]=useState<number|null|undefined>(target)
  const prevRef=useRef<number|null|undefined>(target)
  useEffect(()=>{
    if(target==null||!Number.isFinite(target)||isReducedMotion()){
      prevRef.current=target
      setDisplay(target)
      return
    }
    const from=prevRef.current!=null&&Number.isFinite(prevRef.current)?prevRef.current:target*0.86
    if(Math.abs(target-from)<0.0005){
      prevRef.current=target
      setDisplay(target)
      return
    }
    let raf=0
    const start=performance.now()
    const step=(now:number)=>{
      const t=Math.min(1,(now-start)/duration)
      const eased=1-Math.pow(1-t,3)
      const next=from+(target-from)*eased
      prevRef.current=next
      setDisplay(t>=1?target:next)
      if(t<1)raf=requestAnimationFrame(step)
      else prevRef.current=target
    }
    raf=requestAnimationFrame(step)
    return ()=>cancelAnimationFrame(raf)
  },[target,duration])
  if(target==null||!Number.isFinite(target)||isReducedMotion())return target
  return display
}
export function AnimNum({value,decimals=0,asPct=false,signed=false,suffix=''}:{value?:number|null;decimals?:number;asPct?:boolean;signed?:boolean;suffix?:string}){
  const n=useAnimatedNumber(value)
  if(value==null||n==null||!Number.isFinite(n))return <>—</>
  if(asPct)return <>{pct(n)}</>
  if(signed)return <>{fmtDelta(n,decimals,suffix)}</>
  return <>{fmt(n,decimals)+suffix}</>
}
export function fmtHeight(inches?:number|null, metric=false):string{
  if(inches==null||inches<=0||!Number.isFinite(inches))return ''
  if(metric)return Math.round(inches*2.54)+' cm'
  const total=Math.round(inches)
  return Math.floor(total/12)+"'"+(total%12)+'"'
}
export function fmtWeight(lbs?:number|null, metric=false):string{
  if(lbs==null||lbs<=0||!Number.isFinite(lbs))return ''
  if(metric)return Math.round(lbs*0.45359237)+' kg'
  return Math.round(lbs)+' lb'
}
export function fmtDelta(value:number, decimals=1, suffix=''):string{
  if(!Number.isFinite(value))return '—'
  const rounded=Number(value.toFixed(decimals))
  const abs=Math.abs(rounded).toLocaleString('en-US',{minimumFractionDigits:decimals,maximumFractionDigits:decimals})
  const sign=rounded>0?'+':rounded<0?'−':''
  return `${sign}${abs}${suffix}`
}
export type HelpTerm = 'tier' | 'active_weeks' | 'roster' | 'range' | 'testing' | 'opportunity' | 'brier' | 'dna'
const helpCopy:Record<HelpTerm,[enTitle:string,zhTitle:string,enBody:string,zhBody:string]>={
  tier:['Production tier','产量等级','Percentile tier compared against peers at the same position and season (70% total output + 30% rate where applicable). Not an official award or lineup label.','同赛季同位置百分位评级（适用时按总量 70% + 效率 30% 计算）。非官方荣誉或首发认定。'],
  active_weeks:['Active game weeks','比赛周激活次数','Number of regular-season weeks a player appeared on the active game-day roster. Used as a consistent availability signal across positions.','常规赛进入比赛日激活名单的周数，用作跨位置的稳定出勤指标。'],
  roster:['Roster retention','留队概率','Estimated probability that a player remains on an NFL roster in a future season, including reserve and practice/development roles.','预测球员未来赛季继续留在 NFL 阵容中的概率，包含储备及训练阵容。'],
  range:['P10–P90 forecast band','P10–P90 预测区间','Shaded fan represents the 10th to 90th percentile outcome range around the median projection. Wider bands indicate greater career uncertainty.','阴影区间代表中位预测周围的第 10 至第 90 百分位结果范围，区间越宽表示不确定性越高。'],
  testing:['Testing percentile','体测百分位','Combine athletic testing score (40-yd dash, vertical jump, etc.) ranked against historical peers at the same position.','联合试训体测表现（40 码冲刺、纵跳等）在同位置历史样本中的百分位排名。'],
  opportunity:['Opportunity share','机会占比','Player’s share of team snaps, targets, or carries within their unit on the depth chart, reflecting current workload role.','球员在球队对应位置单元中的上场档数、接球目标或冲球占比，反映当前角色负荷。'],
  brier:['Brier score & calibration','Brier 分数与校准度','Measures probabilistic forecast accuracy (lower is better; 0 is perfect). Interval coverage tracks how often actual outcomes fall inside the P10–P90 band.','衡量概率预测准确度（越低越好，0 为完美）。区间覆盖率表示实际结果落入 P10–P90 区间的比例。'],
  dna:['Football DNA match','橄榄球 DNA 匹配','Interactive style quiz mapping your preferences to historical and active player archetypes using normalized trait vectors.','通过交互式风格问答将你的偏好映射到标准化特征向量，匹配现役与历史球员模板。']
}
export function InfoTip({term}:{term:HelpTerm}){
  const {tr}=useAtlas()
  const [open,setOpen]=useState(false)
  const wrap=useRef<HTMLSpanElement>(null)
  const [enTitle,zhTitle,enBody,zhBody]=helpCopy[term]
  useEffect(()=>{
    if(!open)return
    const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape')setOpen(false)}
    const onDown=(event:PointerEvent)=>{if(wrap.current&&!wrap.current.contains(event.target as Node))setOpen(false)}
    window.addEventListener('keydown',onKey)
    window.addEventListener('pointerdown',onDown)
    return ()=>{window.removeEventListener('keydown',onKey);window.removeEventListener('pointerdown',onDown)}
  },[open])
  const title=tr(enTitle,zhTitle)
  return <span className="infotip" ref={wrap}>
    <button type="button" className="infotip-btn" aria-expanded={open} aria-label={tr('Help: '+enTitle,'说明：'+zhTitle)} title={title} onClick={event=>{event.stopPropagation();setOpen(v=>!v)}}>
      <CircleHelp/>
    </button>
    {open&&<span className="infotip-pop" role="tooltip">
      <strong>{title}</strong>
      <span>{tr(enBody,zhBody)}</span>
    </span>}
  </span>
}
export const teams:Record<string,string> = {
  ARI:'Arizona Cardinals', ATL:'Atlanta Falcons', BAL:'Baltimore Ravens', BUF:'Buffalo Bills', CAR:'Carolina Panthers',
  CHI:'Chicago Bears', CIN:'Cincinnati Bengals', CLE:'Cleveland Browns', DAL:'Dallas Cowboys', DEN:'Denver Broncos',
  DET:'Detroit Lions', GB:'Green Bay Packers', HOU:'Houston Texans', IND:'Indianapolis Colts', JAX:'Jacksonville Jaguars',
  KC:'Kansas City Chiefs', LA:'Los Angeles Rams', LAC:'Los Angeles Chargers', LV:'Las Vegas Raiders', MIA:'Miami Dolphins',
  MIN:'Minnesota Vikings', NE:'New England Patriots', NO:'New Orleans Saints', NYG:'New York Giants', NYJ:'New York Jets',
  PHI:'Philadelphia Eagles', PIT:'Pittsburgh Steelers', SEA:'Seattle Seahawks', SF:'San Francisco 49ers', TB:'Tampa Bay Buccaneers',
  TEN:'Tennessee Titans', WAS:'Washington', OAK:'Oakland Raiders', STL:'St. Louis Rams', SD:'San Diego Chargers', PHO:'Phoenix Cardinals'
}
export const colors:Record<string,string> = {
  ARI:'#c42745', ATL:'#be2840', BAL:'#6d45b1', BUF:'#235acc', CAR:'#008ebf', CHI:'#e6672c', CIN:'#ff7122', CLE:'#e36226',
  DAL:'#497599', DEN:'#fa6a32', DET:'#218ac1', GB:'#207858', HOU:'#c6284b', IND:'#285f9d', JAX:'#219c97', KC:'#e0283f',
  LA:'#225ddd', LAC:'#2bade0', LV:'#687382', MIA:'#199c9c', MIN:'#7748b1', NE:'#25567f', NO:'#c09f60', NYG:'#20499e',
  NYJ:'#008966', PHI:'#097976', PIT:'#e7ae26', SEA:'#2a6696', SF:'#d1323d', TB:'#ca3434', TEN:'#439add', WAS:'#a3294e'
}
const labels:Record<string,[string,string]> = {
  active_weeks:['Active game weeks','比赛周激活次数'],
  kickoff_returns:['Kick returns','开球回攻次数'],punt_returns:['Punt returns','弃踢回攻次数'],
  passing_yards:['Passing yards','传球码数'],rushing_yards:['Rushing yards','冲球码数'],receiving_yards:['Receiving yards','接球码数'],
  roster:['Roster retention','留队概率'],def_sacks:['Sacks','擒杀'],def_tackles_solo:['Solo tackles','单人擒抱'],
  def_pass_defended:['Passes defended','破坏传球'],fg_made:['Field goals made','射门命中'],pt_yards:['Punt yards','弃踢码数'],
  kickoff_return_yards:['Kick return yards','开球回攻码数'],punt_return_yards:['Punt return yards','弃踢回攻码数'],games:['Games','出场'],
  passing_tds:['Pass TD','传球达阵'],passing_interceptions:['INT','被抄截'],attempts:['Pass attempts','传球次数'],carries:['Carries','冲球次数'],
  rushing_tds:['Rush TD','冲球达阵'],receiving_tds:['Rec TD','接球达阵'],receptions:['Receptions','接球次数'],targets:['Targets','接球目标'],
  def_interceptions:['INT','抄截'],fg_att:['FG tries','射门次数'],pt_att:['Punts','弃踢次数'],offense_snaps:['Off. snaps','进攻档数'],
  defense_snaps:['Def. snaps','防守档数'],st_snaps:['ST snaps','特勤档数'],appearances:['Games with snaps','有上场档数的比赛']
}
export const label = (stat:string,cn:boolean) => labels[stat]?.[cn?1:0] ?? stat
export const tierLabels=[['Unrated','未评级'],['Reserve','替补'],['Starter','首发'],['Pro Bowl caliber','明星级'],['Star','球星'],['Superstar','超级巨星']]
const rookieLabels=[['Elite','顶级'],['Standout','亮眼'],['Starter','首发'],['Rotation','轮换'],['Developing','培养']]
export function tierAt(row:Row,year?:number):Tier{
  const index=year?row.years.indexOf(year):row.years.length-1
  const grade=row.grades?.[index]
  if(!grade)return {level:0}
  const [level,thousandths,rookie,workload,limited]=grade
  return {level,percentile:thousandths/1000,rookie:rookie||undefined,workload:!!workload,limited:!!limited,debut:index===0&&!rookie}
}
export function TierBadge({tier,compact=false}:{tier?:Tier;compact?:boolean}){
  const {cn,tr}=useAtlas()
  const grade=tier||{level:0}
  const level=grade.level
  const name=grade.workload?(level===2?tr('Starter workload','首发工作量'):tr('Reserve workload','替补工作量')):tierLabels[level][cn?1:0]
  const method=grade.workload?name:tr('Production tier','产量等级')+' · '+name
  const basis=grade.basis?label(grade.basis,cn):tr('See season log for evidence','详见赛季记录')
  const rate=grade.per?tr('70% total + 30% rate','总量 70% + 效率 30%')+' · '+label(grade.per,cn)+tr(' floor ',' 下限 ')+fmt(grade.floor,1):''
  const hint=level?[method,basis,rate,tr('Position/season percentile','同赛季同位置百分位')+' '+fmt(grade.percentile,3),
    grade.peers&&'n='+grade.peers,grade.limited&&tr('Limited game sample','出场样本有限'),
    tr('Not an official award or lineup designation','非官方荣誉或首发认定')].filter(Boolean).join(' · '):tr('Insufficient recorded evidence','记录证据不足')
  return <span className="tiergroup" title={hint}>
    <span className={'tier tier-'+level}>{compact||!level?name:method}{grade.limited&&<span aria-label={tr('Limited sample','样本有限')}>*</span>}</span>
    {grade.debut&&<span className="tier" title={tr('Rookie status not confirmed','未确认新秀资格')}>{tr('First recorded','首次记录')}</span>}
    {grade.rookie&&<span className={'tier rookie tier-'+(6-grade.rookie)} title={'R'+grade.rookie+' · '+rookieLabels[grade.rookie-1][cn?1:0]}>{'R'+grade.rookie}{compact?'':' · '+rookieLabels[grade.rookie-1][cn?1:0]}</span>}
  </span>
}
export const statList = (pos:string) => {
  if(pos==='QB')return ['passing_yards','passing_tds','passing_interceptions','attempts']
  if(['RB','FB'].includes(pos))return ['rushing_yards','carries','rushing_tds','receiving_yards']
  if(['WR','TE'].includes(pos))return ['receiving_yards','receiving_tds','receptions','targets']
  if(['C','OT','G','OL','LS','ST','OTHER'].includes(pos))return ['appearances','offense_snaps','st_snaps','defense_snaps']
  if(pos==='K')return ['fg_made','fg_att','st_snaps','appearances']
  if(pos==='P')return ['pt_yards','pt_att','st_snaps','appearances']
  if(['PR','KR'].includes(pos))return ['kickoff_return_yards','punt_return_yards','st_snaps','appearances']
  return ['def_tackles_solo','def_sacks','def_pass_defended','def_interceptions']
}

export async function read<Result>(path:string, signal?:AbortSignal):Promise<Result>{
  const response = await fetch('./data/'+path+'.json',{signal})
  if(!response.ok)throw new Error('File unavailable: '+path)
  return response.json()
}
export async function post<Result>(path:string, body:Evidence):Promise<Result>{
  const response=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
  if(!response.ok)throw new Error(String(response.status))
  return response.json()
}
export function useFile<Result>(path:string):{value?:Result,error?:boolean}{
  const [state,setState]=useState<{path:string,value?:Result,error?:boolean}>()
  useEffect(()=>{
    const controller=new AbortController()
    read<Result>(path,controller.signal).then(value=>setState({path,value})).catch(()=>{
      if(!controller.signal.aborted)setState({path,error:true})
    })
    return ()=>controller.abort()
  },[path])
  return state?.path===path ? state : {}
}
export function Waiting({error}:{error?:boolean}){
  const {tr}=useAtlas()
  if(error)return <p className="empty" role="status">{tr('Unable to read this snapshot. Reload to retry.','无法读取数据，请刷新。')}</p>
  return <div className="skeleton-wrap" role="status" aria-label={tr('Loading…','加载中…')}>
    <div className="skeleton-card" style={{height:170}}/>
    <div className="skeleton-card" style={{height:76}}/>
    <div className="skeleton-line" style={{width:'42%'}}/>
    <div className="skeleton-card" style={{height:220}}/>
    <div className="skeleton-line" style={{width:'88%'}}/>
    <div className="skeleton-line" style={{width:'74%'}}/>
  </div>
}
export function Portrait({row,large=false}:{row:Row;large?:boolean}){
  const {photos}=useAtlas()
  const [failed,setFailed]=useState('')
  if(!photos||!row.photo||row.photo===failed)return null
  const [folder,identifier]=row.photo.split('/')
  return <img key={row.photo} className={large?'portrait':'headshot'} alt="" loading={large?'eager':'lazy'} decoding="async" referrerPolicy="no-referrer"
    src={'https://static.www.nfl.com/image/'+folder+'/f_auto,q_auto,w_'+(large?600:128)+'/league/'+identifier}
    onLoad={event=>event.currentTarget.classList.add('loaded')} onError={()=>setFailed(row.photo!)}/>
}
export function Emblem({row,team=row.team}:{row:Row;team?:string}){
  return <span className="emblem" aria-hidden="true" style={{backgroundColor:colors[team]||'#477490'}}><span>{team}</span><Portrait row={row}/></span>
}
export function ReviewButton({evidence,title}:{evidence:Evidence;title?:string}){
  const {review,tr}=useAtlas()
  return <button onClick={()=>review(evidence)}>{title||tr('Review with AI','AI 分析')}</button>
}
export function download(name:string,url:string){
  const link=document.createElement('a')
  link.download=name
  link.href=url
  link.click()
}
export function card(name:string,sub:string,lines:string[]){
  const canvas=document.createElement('canvas')
  canvas.width=1200
  canvas.height=675
  const ctx=canvas.getContext('2d')!
  const bg=ctx.createLinearGradient(0,0,1200,675)
  bg.addColorStop(0,'#07101c')
  bg.addColorStop(0.55,'#0d1c30')
  bg.addColorStop(1,'#091422')
  ctx.fillStyle=bg
  ctx.fillRect(0,0,1200,675)

  const glow=ctx.createRadialGradient(1020,120,40,1020,120,440)
  glow.addColorStop(0,'rgba(100,218,201,0.16)')
  glow.addColorStop(0.55,'rgba(255,195,97,0.06)')
  glow.addColorStop(1,'rgba(7,16,28,0)')
  ctx.fillStyle=glow
  ctx.fillRect(0,0,1200,675)

  ctx.save()
  ctx.beginPath()
  ctx.rect(620,0,580,675)
  ctx.clip()
  ctx.strokeStyle='rgba(204,248,255,0.08)'
  ctx.lineWidth=2
  for(let x=640;x<1380;x+=88){
    ctx.beginPath()
    ctx.moveTo(x,-20)
    ctx.lineTo(x-160,695)
    ctx.stroke()
  }
  ctx.strokeStyle='rgba(204,248,255,0.11)'
  for(let x=600;x<1360;x+=22){
    ctx.beginPath()
    ctx.moveTo(x-64,330)
    ctx.lineTo(x-70,352)
    ctx.stroke()
  }
  ctx.restore()

  const topBar=ctx.createLinearGradient(0,0,1200,0)
  topBar.addColorStop(0,'#ffc361')
  topBar.addColorStop(0.65,'#e5b864')
  topBar.addColorStop(1,'#64dac9')
  ctx.fillStyle=topBar
  ctx.fillRect(0,0,1200,8)

  ctx.fillStyle='#ffc361'
  ctx.font='700 22px Inter, Segoe UI, Arial, sans-serif'
  ctx.fillText('GRIDIRON ATLAS   /   SCOUTING REPORT',64,68)

  ctx.fillStyle='#f4f8ff'
  ctx.font='800 62px Inter, Segoe UI, Arial, sans-serif'
  ctx.fillText(name,64,158,1072)

  ctx.fillStyle='#64dac9'
  ctx.font='600 28px Inter, Segoe UI, Arial, sans-serif'
  ctx.fillText(sub,64,206,1072)

  const roundRect=(x:number,y:number,w:number,h:number,r:number)=>{
    ctx.beginPath()
    ctx.moveTo(x+r,y)
    ctx.lineTo(x+w-r,y)
    ctx.quadraticCurveTo(x+w,y,x+w,y+r)
    ctx.lineTo(x+w,y+h-r)
    ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h)
    ctx.lineTo(x+r,y+h)
    ctx.quadraticCurveTo(x,y+h,x,y+h-r)
    ctx.lineTo(x,y+r)
    ctx.quadraticCurveTo(x,y,x+r,y)
    ctx.closePath()
  }

  const items=lines.slice(0,6)
  const tileW=522
  const tileH=94
  const gapX=28
  const gapY=20
  const startY=252
  items.forEach((line,index)=>{
    const col=index%2
    const row=Math.floor(index/2)
    const x=64+col*(tileW+gapX)
    const y=startY+row*(tileH+gapY)
    roundRect(x,y,tileW,tileH,14)
    ctx.fillStyle='rgba(17,28,42,0.84)'
    ctx.fill()
    ctx.strokeStyle='rgba(161,176,196,0.2)'
    ctx.lineWidth=1.5
    ctx.stroke()

    ctx.fillStyle=col===0?'#ffc361':'#64dac9'
    ctx.fillRect(x,y+20,4,tileH-40)

    const split=line.match(/^([^:·]+)[:·]\s*(.+)$/)
    if(split){
      ctx.fillStyle='#9eb0c7'
      ctx.font='600 18px Inter, Segoe UI, Arial, sans-serif'
      ctx.fillText(split[1].trim().toUpperCase(),x+24,y+37,tileW-44)
      ctx.fillStyle='#f2f6fc'
      ctx.font='700 28px Inter, Segoe UI, Arial, sans-serif'
      ctx.fillText(split[2].trim(),x+24,y+72,tileW-44)
    }else{
      ctx.fillStyle='#e5ecf6'
      ctx.font='600 24px Inter, Segoe UI, Arial, sans-serif'
      ctx.fillText(line,x+24,y+55,tileW-44)
    }
  })

  ctx.strokeStyle='rgba(161,176,196,0.18)'
  ctx.lineWidth=1
  ctx.beginPath()
  ctx.moveTo(64,606)
  ctx.lineTo(1136,606)
  ctx.stroke()

  ctx.fillStyle='#8fa2ba'
  ctx.font='500 18px Inter, Segoe UI, Arial, sans-serif'
  ctx.fillText('GridironAtlas · Independent NFL Scouting & Career Forecast',64,642)
  ctx.fillStyle='#ffc361'
  ctx.font='600 18px Inter, Segoe UI, Arial, sans-serif'
  ctx.textAlign='right'
  ctx.fillText('GRIDIRONATLAS',1136,642)
  ctx.textAlign='left'

  download(name+'.png',canvas.toDataURL())
}
