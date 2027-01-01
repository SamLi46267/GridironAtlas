import {createContext, useContext, useEffect, useState} from 'react'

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
  data:Atlas; local:boolean; photos:boolean; cn:boolean; tr:(en:string,zh:string)=>string; find:Map<string,Row>; current:Row;
  open:(id:string)=>void; go:(page:View)=>void; review:(evidence:Evidence)=>void; compare:(id:string)=>void
})
export const useAtlas = () => useContext(Context)
export const fmt = (value?:number|null, decimals=0) => value == null ? '—' : value.toLocaleString('en-US',{maximumFractionDigits:decimals})
export const pct = (value?:number|null) => value == null ? '—' : fmt(100 * value,1)+'%'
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
  return <p className="empty" role="status">{error?tr('Unable to read this snapshot. Reload to retry.','无法读取数据，请刷新。'):tr('Loading…','加载中…')}</p>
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
  ctx.fillStyle='#0d1725'
  ctx.fillRect(0,0,1200,675)
  ctx.fillStyle='#ffc462'
  ctx.font='bold 32px Arial'
  ctx.fillText('GRIDIRON ATLAS   /   SCOUTING',65,78)
  ctx.fillStyle='white'
  ctx.font='bold 66px Arial'
  ctx.fillText(name,65,183,1070)
  ctx.font='32px Arial'
  ctx.fillStyle='#57d4c2'
  ctx.fillText(sub,65,245,1070)
  ctx.fillStyle='#dae1ee'
  lines.slice(0,6).forEach((line,index)=>ctx.fillText(line,65,322+index*54,1070))
  download(name+'.png',canvas.toDataURL())
}
