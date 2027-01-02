import {createContext, useContext, useEffect, useRef, useState} from 'react'
import {CircleHelp} from 'lucide-react'

export type Row = {
  photo?:string|null;
  grades:([level:number, thousandths:number, rookie:number, workload:number, limited:number] | null)[];
  id:string; name:string; pos:string; team:string; first:number; last:number; unit:string; value:number|null; peak:number|null;
  games:number|null; number:string; status:string; teams:string[][]; roles:string[]; returns:Record<string,number[]>; years:number[]; age?:number; kick:number; punt:number; chance:number
}
export type CombineData = {
  ht?:number|null; wt?:number|null; forty?:number|null; bench?:number|null; vertical?:number|null;
  broad_jump?:number|null; cone?:number|null; shuttle?:number|null; ras?:number|null; drills?:number
}
export type ContractData = {
  apy?:number|null; capPct?:number|null; guaranteed?:number|null; years?:number|null; signed?:number|null; active?:boolean
}
export type ForecastDriver = {key:string; en:string; zh:string; delta:number}
export type CareerReplayStep = {year:number; actual:number|null; active:number; pred:[number,number,number]; roster:number; last:number}
export type CareerReplayCase = {origin:number; id:string; name:string; pos:string; team:string; age:number; metric:string; unit:string; baseline:number; future:CareerReplayStep[]}
export type CareerReplaySummary = {n:number; mae:number; baseline:number; coverage:number; brier:number}
export type CareerReplayFile = {cohorts:number[]; cases:CareerReplayCase[]; summary:Record<string,CareerReplaySummary>}
export type DnaDim = {key:string; en:string; zh:string; shortEn:string; shortZh:string}
export const DNA_DIMS:readonly DnaDim[] = [
  {key:'volume',en:'Volume',zh:'产量规模',shortEn:'Vol',shortZh:'产量'},
  {key:'efficiency',en:'Efficiency',zh:'进攻效率',shortEn:'Eff',shortZh:'效率'},
  {key:'explosiveness',en:'Explosiveness',zh:'爆发力',shortEn:'Expl',shortZh:'爆发'},
  {key:'durability',en:'Durability',zh:'耐战出勤',shortEn:'Dur',shortZh:'耐久'},
  {key:'playmaking',en:'Playmaking',zh:'关键制造',shortEn:'Play',shortZh:'造球'},
  {key:'discipline',en:'Discipline',zh:'控误纪律',shortEn:'Disc',shortZh:'纪律'},
  {key:'athleticism',en:'Athleticism',zh:'体测运动',shortEn:'Ath',shortZh:'体测'},
  {key:'versatility',en:'Versatility',zh:'多面兼容',shortEn:'Vers',shortZh:'全能'}
] as const
export type Tier = {level:number; basis?:string; percentile?:number; peers?:number; per?:string; floor?:number; workload?:boolean; limited?:boolean; rookie?:number; debut?:boolean}
export type Season = {year:number; age?:number; team:string; teams:string[]; pos:string; number:string; status:string; stats:Record<string,number>; active:number; tier:Tier; ngs?:Record<string,number>; adv?:Record<string,number>}
export type Path = [roster:number,lowWeeks:number,weeks:number,highWeeks:number,low:number|null,median:number|null,high:number|null,...models:number[]][]
export const rosterYears=(path:Path)=>path.reduce((sum,step)=>sum+step[0],0)
export function outlook(path:Path){
  return [1,3,5,10].map(year=>{
    const step=path[year-1]
    return {yearAhead:year,rosterProbability:step[0],activeWeeksP10_50_90:step.slice(1,4),productionP10_50_90:step.slice(4,7)}
  })
}
export type Profile = {
  id:string; name:string; college:string; height:number|null; weight:number|null; draft:number|null; pick:number|null;
  history:Season[]; forecast:Path; whatIf:Path[]; version:string;
  combine?:CombineData; contract?:ContractData; tierOdds?:number[]; drivers?:ForecastDriver[]; dna?:(number|null)[]
}
export type Atlas = {
  players:Row[]; roles:Record<string,[string,number]>; boards:number[]; latestDraft:number; end:number; methods:string[]; horizons:number[]; trainingEnd:number; version:string
  weekPresets:number[]; capital:Record<number,Record<string,number>>
}
export type Evidence = Record<string,unknown>
export type View = 'player'|'compare'|'prospect'|'draft'|'teams'|'dna'|'lab'|'agent'
export type UrlPatch = {view?:View; player?:string|null; players?:string[]|null; year?:number|string|null; team?:string|null}
export const Context = createContext({} as {
  data:Atlas; local:boolean; photos:boolean; cn:boolean; units:'us'|'metric'; tr:(en:string,zh:string)=>string; find:Map<string,Row>; current:Row;
  open:(id:string)=>void; go:(page:View)=>void; review:(evidence:Evidence)=>void; compare:(id:string)=>void;
  initialTeam?:string; initialYear?:number; syncUrl:(patch:UrlPatch)=>void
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
export function fmtMoney(millions?:number|null):string{
  if(millions==null||!Number.isFinite(millions))return '—'
  const sign=millions<0?'−':''
  const abs=Math.abs(millions)
  if(abs>0&&abs<1)return `${sign}$${Math.round(abs*1000)}K`
  return `${sign}$${abs.toFixed(1)}M`
}
export type HelpTerm = 'tier' | 'active_weeks' | 'roster' | 'range' | 'testing' | 'opportunity' | 'brier' | 'dna' | 'epa' | 'cpoe' | 'wopr' | 'ras' | 'tier_odds' | 'drivers' | 'contract' | 'webxr'
const helpCopy:Record<HelpTerm,[enTitle:string,zhTitle:string,enBody:string,zhBody:string]>={
  tier:['Production tier','产量等级','Percentile tier compared against peers at the same position and season (70% total output + 30% rate where applicable). Not an official award or lineup label.','同赛季同位置百分位评级（适用时按总量 70% + 效率 30% 计算）。非官方荣誉或首发认定。'],
  active_weeks:['Active game weeks','比赛周激活次数','Number of regular-season weeks a player appeared on the active game-day roster. Used as a consistent availability signal across positions.','常规赛进入比赛日激活名单的周数，用作跨位置的稳定出勤指标。'],
  roster:['Roster retention','留队概率','Estimated probability that a player remains on an NFL roster in a future season, including reserve and practice/development roles.','预测球员未来赛季继续留在 NFL 阵容中的概率，包含储备及训练阵容。'],
  range:['P10–P90 forecast band','P10–P90 预测区间','Shaded fan represents the 10th to 90th percentile outcome range around the median projection. Wider bands indicate greater career uncertainty.','阴影区间代表中位预测周围的第 10 至第 90 百分位结果范围，区间越宽表示不确定性越高。'],
  testing:['Testing percentile','体测百分位','Combine athletic testing score (40-yd dash, vertical jump, etc.) ranked against historical peers at the same position.','联合试训体测表现（40 码冲刺、纵跳等）在同位置历史样本中的百分位排名。'],
  opportunity:['Opportunity share','机会占比','Player’s share of team snaps, targets, or carries within their unit on the depth chart, reflecting current workload role.','球员在球队对应位置单元中的上场档数、接球目标或冲球占比，反映当前角色负荷。'],
  brier:['Brier score & calibration','Brier 分数与校准度','Measures probabilistic forecast accuracy (lower is better; 0 is perfect). Interval coverage tracks how often actual outcomes fall inside the P10–P90 band.','衡量概率预测准确度（越低越好，0 为完美）。区间覆盖率表示实际结果落入 P10–P90 区间的比例。'],
  dna:['Football DNA match','橄榄球 DNA 匹配','Interactive style quiz mapping your preferences to historical and active player archetypes using normalized trait vectors.','通过交互式风格问答将你的偏好映射到标准化特征向量，匹配现役与历史球员模板。'],
  epa:['Expected Points Added (EPA)','预期得分增量 (EPA)','Play-by-play value added above expected scoring baseline given down, distance, and field position. Positive EPA indicates above-average efficiency.','基于档数、码数与场区位置计算的单档预期得分净增量。正值表示效率高于联盟平均水平。'],
  cpoe:['Completion % Over Expected (CPOE)','超预期传球成功率 (CPOE)','Difference between actual completion rate and the expected rate given throw depth, pressure, and defender separation.','实际传球成功率与基于传球深度、施压及摆脱距离估算的预期成功率之差。'],
  wopr:['Weighted Opportunity Rating (WOPR)','加权机会评分 (WOPR)','Composite receiver usage metric combining target share and air-yards share (1.5 × target share + 0.7 × air-yards share).','结合接球目标占比与空中码数占比的外接手综合机会指标（1.5 × 目标占比 + 0.7 × 空中码占比）。'],
  ras:['Relative Athletic Score (RAS)','相对运动能力分 (RAS)','Composite Combine athletic percentile (0–100) averaged across available drills (height, weight, 40-yd, bench, vertical, broad, 3-cone, shuttle) versus positional peers.','联合试训多项目综合百分位（0–100），对同位置已测项目（身高、体重、40 码、卧推、纵跳、立定跳远、三锥、折返）求均值。'],
  tier_odds:['5-year career tier odds','未来五年等级概率','Time-separated classifier probabilities for a player’s peak production tier across the next five seasons (Superstar through Out of league).','基于时间切分分类模型预测球员未来五个赛季可能达到的最高产量等级分布（从超级巨星到离队）。'],
  drivers:['Forecast drivers','预测驱动因子','Feature-group ablation showing how timeline, production, workload, efficiency, and draft/contract context shift the +3Y median forecast relative to baseline.','通过特征组消融展示年龄经历、产量、出勤负荷、效率及选秀/合约背景相对基准对 +3 年中位预测的影响方向与幅度。'],
  contract:['Contract snapshot','合约快照','Historical Over The Cap / nflverse contract terms (APY, signing cap %, guaranteed money, years). Reflects reported deal structure, not live cap accounting.','来自 nflverse 历史合约库的年均薪、签约薪资帽占比、保障金额与年限，反映签约结构而非实时薪资帽账面。'],
  webxr:['WebXR VR / Passthrough AR','WebXR 虚拟现实 / 混合现实','Interactive 3D stadium view supporting desktop orbit, VR headsets, and passthrough AR tabletop mode on compatible WebXR browsers.','支持桌面环绕、VR 头显及透视 AR 桌面全息模式的交互式 3D 球场视图（需兼容 WebXR 的浏览器）。']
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
  defense_snaps:['Def. snaps','防守档数'],st_snaps:['ST snaps','特勤档数'],appearances:['Games with snaps','有上场档数的比赛'],
  // Expanded nflfastR regular-season stats
  passing_epa:['Passing EPA','传球 EPA'],passing_cpoe:['CPOE','超预期传球率'],
  rushing_epa:['Rushing EPA','冲球 EPA'],receiving_epa:['Receiving EPA','接球 EPA'],
  target_share:['Target share','目标占比'],air_yards_share:['Air yards share','空中码占比'],
  wopr:['WOPR','加权机会 WOPR'],pacr:['PACR','传球空中转化率'],racr:['RACR','接球空中转化率'],
  completions:['Completions','传球命中'],sacks_suffered:['Sacks taken','被擒杀'],
  passing_air_yards:['Passing air yards','传球空中码数'],passing_yards_after_catch:['Passing YAC','传球接后推进'],
  receiving_air_yards:['Receiving air yards','接球空中码数'],receiving_yards_after_catch:['Receiving YAC','接球接后推进'],
  passing_first_downs:['Pass 1st downs','传球首攻'],rushing_first_downs:['Rush 1st downs','冲球首攻'],receiving_first_downs:['Rec 1st downs','接球首攻'],
  passing_20:['20+ yd passes','20+ 码传球'],passing_40:['40+ yd passes','40+ 码传球'],
  rushing_10:['10+ yd rushes','10+ 码冲球'],rushing_20:['20+ yd rushes','20+ 码冲球'],rushing_fumbles_lost:['Rush fumbles lost','冲球掉球失误'],
  receiving_20:['20+ yd catches','20+ 码接球'],receiving_40:['40+ yd catches','40+ 码接球'],
  def_tackles_with_assist:['Assisted tackles','协同擒抱'],def_tackles_for_loss:['Tackles for loss','损码擒抱 TFL'],
  def_qb_hits:['QB hits','撞击四分卫'],def_fumbles_forced:['Forced fumbles','制造掉球'],def_tds:['Defensive TD','防守达阵'],
  fg_long:['Longest FG','最远射门'],gwfg_made:['Game-winning FG','制胜射门'],
  fg_made_0_19:['FG made 0–19','0–19 码命中'],fg_made_20_29:['FG made 20–29','20–29 码命中'],
  fg_made_30_39:['FG made 30–39','30–39 码命中'],fg_made_40_49:['FG made 40–49','40–49 码命中'],
  fg_made_50_59:['FG made 50–59','50–59 码命中'],fg_made_60_:['FG made 60+','60+ 码命中'],
  fg_missed_0_19:['FG missed 0–19','0–19 码未进'],fg_missed_20_29:['FG missed 20–29','20–29 码未进'],
  fg_missed_30_39:['FG missed 30–39','30–39 码未进'],fg_missed_40_49:['FG missed 40–49','40–49 码未进'],
  fg_missed_50_59:['FG missed 50–59','50–59 码未进'],fg_missed_60_:['FG missed 60+','60+ 码未进'],
  pat_made:['PAT made','附加分命中'],pat_att:['PAT attempts','附加分尝试'],
  pt_inside_20:['Punts inside 20','20 码内弃踢'],pt_net_yards:['Net punt yards','净弃踢码数'],
  fantasy_points_ppr:['Fantasy PPR','范特西 PPR'],
  // Next Gen Stats compact keys
  ttt:['Time to throw','出手时间'],iay:['Intended air yards','目标空中码数'],cay:['Completed air yards','完成空中码数'],
  agg:['Aggressiveness %','强传率'],cpoe:['CPOE','超预期传球率'],ays:['Air yards to sticks','首攻线差'],
  eff:['Rush efficiency','冲球效率比'],box8:['8+ box rate','8 人防箱率'],tlos:['Time to LOS','达开球线时间'],
  ryoe:['RYOE / att','每次冲球超预期码'],roep:['Rush % over exp.','冲球超预期率'],
  cush:['Avg cushion','平均防守间距'],sep:['Avg separation','平均摆脱距离'],ay_share:['Air yards share','空中码占比'],yacoe:['YAC over expected','接后超预期码'],
  // PFR Advanced compact keys
  pocket:['Pocket time','口袋时间'],press_pct:['Pressure %','受压率'],on_tgt:['On-target %','精准传球率'],
  bad_pct:['Bad throw %','失准传球率'],drop_pct:['Drop %','脱手率'],pa_att:['Play-action att','假跑真传'],
  rpo:['RPO plays','RPO 战术'],scrambles:['Scrambles','逃逸冲球'],
  ybc:['Yards before contact','接触前码数'],yac:['Yards after contact','接触后码数'],brk_tkl:['Broken tackles','挣脱擒抱'],
  adot:['aDOT','平均目标深度'],rat:['Passer rating','传球评分'],
  prss:['Pressures','施压次数'],hrry:['Hurries','仓促出手'],qbkd:['QB knockdowns','击倒四分卫'],
  bltz:['Blitzes','突袭次数'],mtkl:['Missed tackles','漏擒抱'],mtkl_pct:['Missed tackle %','漏擒抱率'],
  // Combine & contract fields
  forty:['40-yd dash','40 码冲刺'],bench:['Bench press','卧推次数'],vertical:['Vertical jump','纵跳'],
  broad_jump:['Broad jump','立定跳远'],cone:['3-cone drill','三锥折返'],shuttle:['20-yd shuttle','20 码折返'],
  ras:['RAS testing %ile','RAS 体测综合'],apy:['Contract APY','合约年均薪'],capPct:['Cap % at signing','签约薪资帽占比'],guaranteed:['Guaranteed','保障金额']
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
export type CardSparkline = {obs:number[]; med:number[]; low:number[]; high:number[]}
export type CardOptions = {team?:string; tierLabel?:string; sparkline?:CardSparkline; badge?:string}

export function card(name:string,sub:string,lines:string[],opts?:CardOptions){
  const canvas=document.createElement('canvas')
  canvas.width=1200
  canvas.height=675
  const ctx=canvas.getContext('2d')!
  const teamCode=opts?.team?.toUpperCase()
  const teamHex=(teamCode&&colors[teamCode])||'#64dac9'
  const spark=opts?.sparkline
  const hasSpark=!!spark&&(spark.obs.length+spark.med.length)>=2

  const hexToRgba=(hex:string,alpha:number)=>{
    const clean=hex.replace('#','')
    const num=parseInt(clean.length===3?clean.split('').map(c=>c+c).join(''):clean,16)
    if(!Number.isFinite(num))return `rgba(100,218,201,${alpha})`
    return `rgba(${(num>>16)&255},${(num>>8)&255},${num&255},${alpha})`
  }
  const roundRect=(x:number,y:number,w:number,h:number,r:number)=>{
    const radius=Math.min(r,w/2,h/2)
    ctx.beginPath()
    ctx.moveTo(x+radius,y)
    ctx.lineTo(x+w-radius,y)
    ctx.quadraticCurveTo(x+w,y,x+w,y+radius)
    ctx.lineTo(x+w,y+h-radius)
    ctx.quadraticCurveTo(x+w,y+h,x+w-radius,y+h)
    ctx.lineTo(x+radius,y+h)
    ctx.quadraticCurveTo(x,y+h,x,y+h-radius)
    ctx.lineTo(x,y+radius)
    ctx.quadraticCurveTo(x,y,x+radius,y)
    ctx.closePath()
  }

  const bg=ctx.createLinearGradient(0,0,1200,675)
  bg.addColorStop(0,'#07101c')
  bg.addColorStop(0.55,'#0d1c30')
  bg.addColorStop(1,'#091422')
  ctx.fillStyle=bg
  ctx.fillRect(0,0,1200,675)

  const glow=ctx.createRadialGradient(1020,120,40,1020,120,480)
  glow.addColorStop(0,hexToRgba(teamHex,0.24))
  glow.addColorStop(0.55,'rgba(255,195,97,0.07)')
  glow.addColorStop(1,'rgba(7,16,28,0)')
  ctx.fillStyle=glow
  ctx.fillRect(0,0,1200,675)

  ctx.save()
  ctx.beginPath()
  ctx.rect(620,0,580,675)
  ctx.clip()
  ctx.strokeStyle='rgba(204,248,255,0.07)'
  ctx.lineWidth=2
  for(let x=640;x<1380;x+=88){
    ctx.beginPath()
    ctx.moveTo(x,-20)
    ctx.lineTo(x-160,695)
    ctx.stroke()
  }
  ctx.strokeStyle='rgba(204,248,255,0.1)'
  for(let x=600;x<1360;x+=22){
    ctx.beginPath()
    ctx.moveTo(x-64,330)
    ctx.lineTo(x-70,352)
    ctx.stroke()
  }
  ctx.restore()

  const topBar=ctx.createLinearGradient(0,0,1200,0)
  topBar.addColorStop(0,teamHex)
  topBar.addColorStop(0.45,'#ffc361')
  topBar.addColorStop(1,'#64dac9')
  ctx.fillStyle=topBar
  ctx.fillRect(0,0,1200,8)

  const headerMaxW=hasSpark?628:1040
  let eyebrowX=64
  if(teamCode){
    // Team-accented top crest
    ctx.save()
    const cx=90,cy=62,cr=26
    const crestGrad=ctx.createLinearGradient(cx-cr,cy-cr,cx+cr,cy+cr)
    crestGrad.addColorStop(0,teamHex)
    crestGrad.addColorStop(1,'#091422')
    ctx.beginPath()
    ctx.arc(cx,cy,cr,0,Math.PI*2)
    ctx.fillStyle=crestGrad
    ctx.fill()
    ctx.lineWidth=2.5
    ctx.strokeStyle='#ffc361'
    ctx.stroke()
    ctx.fillStyle='#ffffff'
    ctx.font='800 17px Inter, Segoe UI, Arial, sans-serif'
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    ctx.fillText(teamCode.slice(0,3),cx,cy+1)
    ctx.restore()
    eyebrowX=130
  }

  ctx.fillStyle='#ffc361'
  ctx.font='700 20px Inter, Segoe UI, Arial, sans-serif'
  ctx.fillText('GRIDIRON ATLAS   /   SCOUTING REPORT',eyebrowX,69,headerMaxW-(eyebrowX-64))

  ctx.fillStyle='#f4f8ff'
  ctx.font=`800 ${hasSpark?54:62}px Inter, Segoe UI, Arial, sans-serif`
  ctx.fillText(name,64,hasSpark?144:156,headerMaxW)

  ctx.fillStyle='#64dac9'
  ctx.font=`600 ${hasSpark?24:28}px Inter, Segoe UI, Arial, sans-serif`
  ctx.fillText(sub,64,hasSpark?186:202,headerMaxW)

  // Tier & optional badge pills
  const pills:[string,string,string][] = []
  if(opts?.tierLabel)pills.push([opts.tierLabel,'rgba(255,195,97,0.16)','#ffc361'])
  if(opts?.badge)pills.push([opts.badge,hexToRgba(teamHex,0.22),'#e9f8ff'])
  if(pills.length){
    ctx.save()
    ctx.font='700 16px Inter, Segoe UI, Arial, sans-serif'
    let px=64
    const py=hasSpark?203:216
    for(const [text,fillCol,strokeCol] of pills){
      const tw=Math.min(300,ctx.measureText(text).width)
      const pw=tw+28
      if(px+pw>64+headerMaxW)break
      roundRect(px,py,pw,30,15)
      ctx.fillStyle=fillCol
      ctx.fill()
      ctx.strokeStyle=strokeCol
      ctx.lineWidth=1.4
      ctx.stroke()
      ctx.fillStyle=strokeCol
      ctx.fillText(text,px+14,py+20,tw)
      px+=pw+10
    }
    ctx.restore()
  }

  // Embedded mini P10–P90 forecast fan chart in top-right panel
  if(hasSpark&&spark){
    const fx=722,fy=34,fw=414,fh=198
    ctx.save()
    roundRect(fx,fy,fw,fh,16)
    ctx.fillStyle='rgba(12,21,34,0.88)'
    ctx.fill()
    ctx.strokeStyle=hexToRgba(teamHex,0.48)
    ctx.lineWidth=1.5
    ctx.stroke()

    ctx.fillStyle='#ffc361'
    ctx.font='700 14px Inter, Segoe UI, Arial, sans-serif'
    ctx.fillText('FORECAST · P10–P90 BAND',fx+18,fy+28)
    ctx.fillStyle='#9eb0c7'
    ctx.font='600 12px Inter, Segoe UI, Arial, sans-serif'
    ctx.textAlign='right'
    ctx.fillText('OBS / MED / P10–90',fx+fw-18,fy+28)
    ctx.textAlign='left'

    const px0=fx+22,py0=fy+46,pw=fw-44,ph=fh-70
    const obs=spark.obs.filter(v=>Number.isFinite(v))
    const med=spark.med.filter(v=>Number.isFinite(v))
    const low=spark.low.slice(0,med.length)
    const high=spark.high.slice(0,med.length)
    const totalPts=Math.max(2,obs.length+med.length)
    const allNums=[...obs,...med,...low,...high].filter(v=>Number.isFinite(v))
    const minVal=Math.min(0,...allNums)
    const maxVal=Math.max(1,...allNums)*1.08
    const span=Math.max(1e-6,maxVal-minVal)
    const xAt=(idx:number)=>px0+(idx/Math.max(1,totalPts-1))*pw
    const yAt=(val:number)=>py0+ph-((val-minVal)/span)*ph

    // Horizontal subtle guide lines
    ctx.strokeStyle='rgba(161,176,196,0.16)'
    ctx.lineWidth=1
    ctx.setLineDash([4,4])
    for(const frac of [0,0.5,1]){
      const gy=py0+ph*frac
      ctx.beginPath()
      ctx.moveTo(px0,gy)
      ctx.lineTo(px0+pw,gy)
      ctx.stroke()
    }
    ctx.setLineDash([])

    const splitIdx=Math.max(0,obs.length-1)
    const anchorY=obs.length?yAt(obs[obs.length-1]):(med.length?yAt(med[0]):py0+ph/2)
    const anchorX=xAt(splitIdx)

    // Shaded P10–P90 fan polygon
    if(med.length&&high.length===med.length&&low.length===med.length&&high.every(Number.isFinite)&&low.every(Number.isFinite)){
      ctx.beginPath()
      if(obs.length)ctx.moveTo(anchorX,anchorY)
      else ctx.moveTo(xAt(0),yAt(high[0]))
      for(let i=0;i<med.length;i++){
        ctx.lineTo(xAt(obs.length+i),yAt(high[i]))
      }
      for(let i=med.length-1;i>=0;i--){
        ctx.lineTo(xAt(obs.length+i),yAt(low[i]))
      }
      if(obs.length)ctx.lineTo(anchorX,anchorY)
      ctx.closePath()
      const fanGrad=ctx.createLinearGradient(0,py0,0,py0+ph)
      fanGrad.addColorStop(0,'rgba(255,195,97,0.34)')
      fanGrad.addColorStop(1,'rgba(255,195,97,0.05)')
      ctx.fillStyle=fanGrad
      ctx.fill()
    }

    // Observed area + mint line
    if(obs.length>=2){
      ctx.beginPath()
      ctx.moveTo(xAt(0),py0+ph)
      for(let i=0;i<obs.length;i++)ctx.lineTo(xAt(i),yAt(obs[i]))
      ctx.lineTo(xAt(obs.length-1),py0+ph)
      ctx.closePath()
      const obsGrad=ctx.createLinearGradient(0,py0,0,py0+ph)
      obsGrad.addColorStop(0,'rgba(100,218,201,0.24)')
      obsGrad.addColorStop(1,'rgba(100,218,201,0.01)')
      ctx.fillStyle=obsGrad
      ctx.fill()
    }
    if(obs.length){
      ctx.beginPath()
      obs.forEach((v,i)=>{if(i===0)ctx.moveTo(xAt(i),yAt(v));else ctx.lineTo(xAt(i),yAt(v))})
      ctx.strokeStyle='#64dac9'
      ctx.lineWidth=3
      ctx.lineJoin='round'
      ctx.stroke()
    }

    // Now divider
    if(obs.length&&med.length){
      ctx.strokeStyle='rgba(161,176,196,0.38)'
      ctx.lineWidth=1
      ctx.setLineDash([3,3])
      ctx.beginPath()
      ctx.moveTo(anchorX,py0)
      ctx.lineTo(anchorX,py0+ph)
      ctx.stroke()
      ctx.setLineDash([])
    }

    // Median forecast line
    if(med.length){
      ctx.beginPath()
      if(obs.length){
        ctx.moveTo(anchorX,anchorY)
        med.forEach((v,i)=>ctx.lineTo(xAt(obs.length+i),yAt(v)))
      }else{
        med.forEach((v,i)=>{if(i===0)ctx.moveTo(xAt(i),yAt(v));else ctx.lineTo(xAt(i),yAt(v))})
      }
      ctx.strokeStyle='#ffc361'
      ctx.lineWidth=3
      ctx.setLineDash([7,4])
      ctx.stroke()
      ctx.setLineDash([])

      // Endpoint dot & value
      const endX=xAt(obs.length+med.length-1)
      const endY=yAt(med[med.length-1])
      ctx.beginPath()
      ctx.arc(endX,endY,4.5,0,Math.PI*2)
      ctx.fillStyle='#ffc361'
      ctx.fill()
    }
    if(obs.length){
      ctx.beginPath()
      ctx.arc(anchorX,anchorY,5,0,Math.PI*2)
      ctx.fillStyle='#64dac9'
      ctx.fill()
      ctx.lineWidth=2
      ctx.strokeStyle='#0c1522'
      ctx.stroke()
    }

    ctx.fillStyle='#8fa2ba'
    ctx.font='600 11.5px Inter, Segoe UI, Arial, sans-serif'
    ctx.fillText(obs.length?'HISTORY':'NOW',px0,fy+fh-8)
    ctx.textAlign='right'
    ctx.fillText(med.length?`+${med.length}Y HORIZON`:'',px0+pw,fy+fh-8)
    ctx.textAlign='left'
    ctx.restore()
  }

  const items=lines.slice(0,6)
  const tileW=522
  const tileH=94
  const gapX=28
  const gapY=18
  const startY=pills.length||hasSpark?256:252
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

    ctx.fillStyle=col===0?'#ffc361':teamHex
    ctx.fillRect(x,y+20,4,tileH-40)

    const split=line.match(/^([^:·]+)[:·]\s*(.+)$/)||line.match(/^(.+?)\s{3,}(.+)$/)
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
