import {lazy, Suspense, useEffect, useMemo, useRef, useState} from 'react'
import {ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Box, ChevronDown, ChevronUp, Download, GripVertical, Layers, Maximize2, Minimize2, Pause, Play, RotateCcw, Sparkles, X} from 'lucide-react'
import {card, DNA_DIMS, Emblem, InfoTip, isReducedMotion, read, TierBadge, tierAt, fmt, pct, ReviewButton, useAtlas, Waiting, type Profile, type Row} from './data'
import {getPlay, resolvePlayState, sampleRoute} from './playbooks'

const LazyStadium3D = lazy(() => import('./stadium3d').then(m => ({default: m.Stadium3D})))

const roles = ['QB','RB','FB','WR','TE','OT','G','C','EDGE','DT','LB','CB','S','K','P','LS','KR','PR']
const discovery = [
  ['Which assignment feels natural?','哪项任务最自然？','Read the front','阅读防守','Attack space','冲击空当','Disrupt the play','破坏进攻','Execute a precise strike','精准击球'],
  ['Where do you start your scan?','你先观察哪里？','Safety rotation','安全卫轮转','Open grass','场上空当','Blocking leverage','阻挡角度','Wind and field position','风向和场地'],
  ['How do you win a matchup?','你如何赢得对位？','Anticipation','预判','Separation','摆脱','Power at contact','接触力量','Repeatable technique','稳定技术'],
  ['What do you enjoy practicing?','你最喜欢的训练？','Timing routes','路线时机','Cuts and releases','变向起动','Hand fighting','手部对抗','Snap or kick rhythm','长传开球或踢球节奏'],
  ['Choose a critical fourth-down role.','四档关键球你选什么职责？','Call the adjustment','指挥调整','Take the ball','持球突破','Protect the line','保护锋线','Manage the kick','执行踢球'],
  ['A runner breaks free. What do you see?','持球人突破，你先看到什么？','A pursuit angle','追击角度','A return lane','回攻路线','A chance to tackle','擒抱机会','The boundary','边界位置'],
  ['Which pressure situation suits you?','你喜欢哪种高压场景？','Two-minute drive','两分钟进攻','One-on-one outside','外侧一对一','Goal-line stand','门线防守','Final field goal','绝杀射门'],
  ['What strength defines you?','你的核心优势是？','Communication','沟通','Acceleration','加速','Balance under contact','对抗平衡','Accuracy','精准'],
  ['Choose your ideal starting point.','你理想的起始位置？','Behind the line','锋线之后','Wide or deep','外侧或深区','In the trenches','锋线正面','Special teams','特勤组'],
  ['What earns your trust on film?','录像中你最看重什么？','Correct reads','正确阅读','Explosive gains','爆发推进','Consistent leverage','稳定控制','Clean execution','干净执行']
]
const families = [
  ['QB C S LB','WR RB TE KR','DT EDGE G OT','K P LS'],
  ['QB S CB','WR KR PR','OT G LB FB','K P'],
  ['QB S CB','WR RB PR','G DT FB','LS K C'],
  ['QB WR TE','RB CB KR','EDGE OT DT','LS K P'],
  ['C QB LB','TE RB WR','G OT FB','LS K P'],
  ['S LB','KR PR','DT EDGE CB','P CB'],
  ['QB C','CB WR','DT LB G','K LS'],
  ['LB C S','RB KR PR','FB TE OT','K P LS'],
  ['QB RB FB','S WR CB','EDGE C G OT','K P LS KR PR'],
  ['LB S QB','TE WR RB','DT G OT','LS P K']
]
const situations=[
  ['First and 10 at midfield','中场一档 10 码'],['Second and 3 against pressure','二档 3 码，对手施压'],['Third and 8 on the road','客场三档 8 码'],
  ['Fourth and 1 at the 35','35 码线四档 1 码'],['Goal line, two timeouts','门线前，剩两次暂停'],['Backed up at your own 5','己方 5 码线'],
  ['After a sudden turnover','攻守突然转换后'],['Two-minute warning','两分钟暂停后'],['Tied in overtime','加时赛打平'],['Protecting a late lead','终场前保持领先']
]
const decisions=[
  ['The front shifts late. What comes first?','防线最后时刻移动。先做什么？','Call the change','呼叫调整','Trust the original angle','坚持原路线','Attack the opening','抢占空当','Delay and confirm','等待确认'],
  ['The near lane closes. Which risk do you take?','近侧通道关闭。如何应对？','Follow support','跟随支援','Protect the inside','守住内侧','Break outside','突破外侧','Wait for pursuit','观察追击'],
  ['A teammate loses leverage. Pick a response.','队友失去对位优势。怎么做？','Signal help','呼叫支援','Hold your assignment','保持职责','Slide across early','提前补位','Read the second level','观察第二层'],
  ['Your opponent shows a tell. What matters?','对手露出意图。如何处理？','Alert the unit','提醒队友','Keep your technique','维持技术','Jump the tendency','抢先行动','Verify after the snap','开球后确认'],
  ['The clock is running. Where is the edge?','计时继续。如何争取优势？','Coordinate tempo','协调节奏','Avoid mistakes','避免失误','Force a big play','争取大码数','Study the alignment','研究站位'],
  ['The field is wet. Choose your priority.','场地湿滑。优先考虑什么？','Communicate footing','交流场地情况','Short controlled steps','小步控制','Accelerate early','提前加速','React to the opponent','观察对手'],
  ['A second threat appears. How do you adjust?','出现第二个威胁。如何调整？','Trade assignments','交换职责','Seal your gap','守住缺口','Close aggressively','主动逼近','Stay square','保持正面对抗'],
  ['After contact, what do you prioritize?','发生对抗后，优先考虑什么？','Find help','寻找支援','Reset your base','稳住重心','Drive through','持续发力','Locate the ball','观察球的位置'],
  ['The play extends. What guides your next move?','战术延续。下一步取决于什么？','A teammate’s signal','队友指令','Field position','场上位置','The open lane','可利用的空当','The last defender','最后一名防守者']
]
const assignments:Record<string,string[]>={
  QB:['Work through your progression','按顺序阅读接球点'],RB:['Press the inside gap','冲击内侧缺口'],FB:['Lead the runner','为跑卫开路'],
  WR:['Win outside leverage','赢得外侧空间'],TE:['Read the seam','阅读接缝区'],OT:['Protect the edge','保护外侧'],G:['Secure the interior','保护中路'],
  C:['Set protection','调整保护方案'],EDGE:['Contain the edge','封锁外侧'],DT:['Control the A gap','控制 A 区'],LB:['Track the back','追踪跑卫'],
  CB:['Mirror the receiver','紧跟接球手'],S:['Protect deep space','保护深区'],K:['Complete the placekick','执行定点踢球'],P:['Place a directional punt','定向弃踢'],
  LS:['Snap to the target','精准长开球'],KR:['Read the kick coverage','阅读开球覆盖'],PR:['Judge the punt','判断弃踢落点']
}
const reads:Record<string,string[]>={
  QB:['A safety rolls down over the slot. How do you respond?','安全卫下压至槽位，如何应对？','Reset the protection','重设保护','Take the checkdown','短传安全点','Attack the seam','攻击接缝','Read the deep rotation','观察深区轮转'],
  RB:['The cutback lane opens. What is your move?','反切通道出现，你怎么做？','Stay with the lead block','跟随领挡','Protect the ball inside','护球推进','Plant and cut back','蹬地反切','Track the backside end','观察弱侧端锋'],
  FB:['An unblocked linebacker fills the gap. What comes first?','线卫补入空当，你先做什么？','Point out the threat','提示威胁','Square up in the hole','正面迎挡','Kick him outside','向外封挡','Read the runner’s track','判断跑卫路线'],
  WR:['Your corner presses with outside leverage. Choose a release.','角卫外侧贴防，如何起动？','Signal an adjustment','示意调整','Stay on the route stem','坚持路线','Split release inside','分步内切','Read the safety','观察安全卫'],
  TE:['An edge rusher widens. How do you release?','边缘冲传手外移，如何脱离？','Coordinate with the tackle','与截锋沟通','Chip before releasing','协防后再跑','Burst through the seam','冲入接缝','Watch the hook defender','观察钩区防守者'],
  OT:['A wide rusher threatens the corner. Choose your set.','外侧冲传手威胁边缘，如何保护？','Ask for a chip','呼叫协防','Stay square and deep','保持正面后撤','Jump set','主动近身','Mirror the first move','跟随第一步'],
  G:['The tackle twists inside. Pick your response.','对方锋线交叉内切，如何应对？','Call a switch','呼叫换防','Anchor in the A gap','稳守 A 区','Drive the penetrator','推开突入者','Track the looper','跟踪绕行者'],
  C:['Two linebackers crowd the A gaps. Set the line.','双线卫压迫 A 区，如何布置？','Declare the protection','宣布保护方向','Keep the snap clean','确保开球稳定','Fire into the nose','主动顶防鼻锋','Check for a bluff','识别假突袭'],
  EDGE:['The tackle blocks down. Choose a pursuit path.','截锋内压，选择追击路线。','Call the puller','提示拉动球员','Set the edge','守住外沿','Squeeze the gap','压缩空间','Read the mesh','阅读交接球'],
  DT:['A double team forms. What is your priority?','面对双人包夹，你优先做什么？','Alert the linebacker','提醒线卫','Anchor low','降低重心','Split the double','突破夹击','Find the ball carrier','寻找持球人'],
  LB:['A guard pulls across the formation. What do you key?','护锋横向拉动，关注哪里？','Call the direction','提示方向','Fit the assigned gap','守住责任区','Shoot the front side','突入强侧','Check play action','防范假跑真传'],
  CB:['A receiver stacks behind the slot. How do you defend?','接球手叠站在槽位后方，如何防守？','Arrange a switch','协调换防','Keep outside leverage','保留外侧优势','Press the release','压迫起动','Read both stems','阅读两条路线'],
  S:['Two vertical routes split your zone. Where do you go?','两条纵深路线分开，如何覆盖？','Pass one route off','交接路线','Stay deeper than both','保持最深位','Break on the seam','抢断接缝','Read the quarterback','观察四分卫'],
  K:['A crosswind picks up before the kick. Adjust how?','踢球前横风增强，如何调整？','Confirm the spot','确认放球点','Keep your approach','维持助跑','Drive a lower strike','降低出球角度','Read the flags','观察风旗'],
  P:['An overloaded rush threatens the punt. Your choice?','对方集中冲击弃踢，如何应对？','Reset the protection','重设保护','Shorten the steps','缩短步伐','Drive to the boundary','大力踢向边线','Check the returner','观察回攻手'],
  LS:['Pressure stacks over one shoulder. What do you prioritize?','一侧压力集中，如何应对？','Signal the overload','提示人多一侧','Repeat your snap','稳定开球','Attack after release','出球后主动阻挡','Track the inside lane','观察内侧通道'],
  KR:['Coverage closes the middle. Choose your return.','中路被封锁，如何回攻？','Follow the wedge','跟随前方阻挡','Secure possession','先稳住球权','Bounce outside','加速绕外','Wait for a crease','等待缺口'],
  PR:['A gunner closes as the punt drops. What is the call?','弃踢落下时追击手逼近，如何选择？','Warn teammates away','提醒队友避开','Signal fair catch','示意公平接球','Field and accelerate','接球并加速','Judge the bounce','判断落点']
}

// Choice-to-8D DNA weight vectors aligned to DNA_DIMS:
// [Volume, Efficiency, Explosiveness, Durability, Playmaking, Discipline, Athleticism, Versatility]
const CHOICE_DNA_WEIGHTS: readonly (readonly number[])[] = [
  [0.35, 0.85, -0.15, 0.45, 0.25, 0.65, -0.10, 0.90], // A: Communication / Read / Coordinate
  [0.55, 0.60, -0.35, 0.95, -0.10, 1.00, 0.10, 0.25], // B: Discipline / Technique / Durability
  [0.80, 0.15, 1.00, 0.10, 0.95, -0.45, 0.90, 0.15],  // C: Aggression / Explosiveness / Playmaking
  [0.25, 0.90, 0.45, 0.50, 0.80, 0.55, 0.55, 0.85],   // D: Awareness / Read & React / Versatility
]
const DISCOVERY_DNA_WEIGHTS: readonly (readonly number[])[] = [
  [0.45, 0.85, 0.25, 0.55, 0.60, 0.70, 0.20, 0.75], // 0: Read / Anticipation / Leadership
  [0.70, 0.45, 0.95, 0.25, 0.85, 0.15, 0.95, 0.60], // 1: Space / Separation / Acceleration
  [0.80, 0.40, 0.55, 0.90, 0.45, 0.50, 0.65, 0.30], // 2: Trench Power / Contact / Disruption
  [0.20, 0.80, 0.15, 0.70, 0.35, 0.95, 0.25, 0.65], // 3: Precision / Rhythm / Special Teams
]
const RANK_DECAY = [1.0, 0.45, -0.25, -0.85] as const

function computeUserDna8(
  slots: number[],
  answers: Record<string, number[]>,
  keyFor: (slot: number) => string,
  ranked: (slot: number) => boolean,
): number[] {
  const sums = new Array<number>(8).fill(0)
  const caps = new Array<number>(8).fill(0)

  for (const slot of slots) {
    const order = answers[keyFor(slot)] || []
    if (!order.length) continue
    const table = slot < 10 ? DISCOVERY_DNA_WEIGHTS : CHOICE_DNA_WEIGHTS
    const slotBoostDim = slot < 10 ? slot % 8 : (slot - 10) % 8

    if (ranked(slot) && order.length === 4) {
      order.forEach((choice, rankIdx) => {
        const w = RANK_DECAY[rankIdx] ?? 0
        const vec = table[choice] || table[0]
        for (let d = 0; d < 8; d++) {
          const mod = d === slotBoostDim ? 0.18 : 0
          sums[d] += w * (vec[d] + mod)
        }
      })
      for (let d = 0; d < 8; d++) caps[d] += 1.45
    } else {
      const vec = table[order[0]] || table[0]
      const scale = slot < 10 ? 0.65 : 1.0
      for (let d = 0; d < 8; d++) {
        const mod = d === slotBoostDim ? 0.15 : 0
        sums[d] += scale * (vec[d] + mod)
        caps[d] += scale
      }
    }
  }

  return sums.map((sum, d) => {
    const norm = caps[d] > 0 ? sum / caps[d] : 0
    // Map normalized [-0.65..+1.05] smoothly into expressive 14..96 range
    const raw = 50 + norm * 44
    return Math.round(Math.max(14, Math.min(96, raw)))
  })
}

function derivePlayerDna8(row: Row, scale: number): number[] {
  const safeScale = Math.max(1, scale)
  const years = Math.max(1, row.years.length)
  const peakNorm = Math.min(1, (row.peak ?? row.value ?? 0) / safeScale)
  const latestNorm = Math.min(1, (row.value ?? row.peak ?? 0) / safeScale)
  const longevity = Math.min(1, years / 12)
  const participation = Math.min(1, (row.games ?? years * 12) / (years * 16.5))

  const validGrades = (row.grades || []).filter((g): g is NonNullable<typeof g> => g != null)
  const pcts = validGrades.map(g => g[1] / 1000)
  const avgPct = pcts.length ? pcts.reduce((a, b) => a + b, 0) / pcts.length : peakNorm * 0.7
  const maxPct = pcts.length ? Math.max(...pcts) : peakNorm
  const variance = pcts.length > 1
    ? pcts.reduce((a, p) => a + Math.abs(p - avgPct), 0) / pcts.length
    : 0.12
  const uniqueRoles = new Set(row.roles || [row.pos]).size
  const returnBonus = (row.kick > 0 ? 0.18 : 0) + (row.punt > 0 ? 0.18 : 0)
  const clamp = (v: number) => Math.round(Math.max(12, Math.min(98, v * 100)))

  return [
    clamp(0.65 * peakNorm + 0.35 * latestNorm),                                 // Volume
    clamp(0.6 * avgPct + 0.4 * maxPct),                                         // Efficiency
    clamp(0.7 * maxPct + 0.3 * Math.min(1, peakNorm * 1.15)),                   // Explosiveness
    clamp(0.55 * longevity + 0.45 * participation),                             // Durability
    clamp(0.65 * maxPct + 0.35 * peakNorm),                                     // Playmaking
    clamp(Math.max(0.15, 0.82 - variance * 1.6 + 0.18 * participation)),        // Discipline
    clamp(0.5 * peakNorm + 0.3 * maxPct + 0.2 * Math.min(1, 0.55 + returnBonus)), // Athleticism
    clamp(0.38 + (uniqueRoles - 1) * 0.22 + returnBonus + 0.22 * longevity),    // Versatility
  ]
}

function mergeMeasuredDna(measured: (number | null)[] | undefined, fallback: number[]): {values: number[]; measuredCount: number} {
  if (!measured || measured.length !== 8) return {values: fallback, measuredCount: 0}
  let measuredCount = 0
  const values = measured.map((val, i) => {
    if (val != null && Number.isFinite(val)) {
      measuredCount++
      return Math.round(Math.max(0, Math.min(100, val)))
    }
    return fallback[i]
  })
  return {values, measuredCount}
}

function dnaMatchPercent(a: readonly number[], b: readonly number[]): number {
  let diffSum = 0
  for (let i = 0; i < 8; i++) diffSum += Math.abs(a[i] - b[i])
  const meanDiff = diffSum / 8
  return Math.round(Math.max(45, Math.min(99, 100 - meanDiff * 1.15)))
}

function buildPolylinePoints(route: readonly [number, number][]): string {
  return route.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
}

function buildProgressTrail(route: readonly [number, number][], u: number): string {
  if (route.length < 2 || u <= 0.01) return ''
  const steps = 16
  const pts: string[] = []
  for (let i = 0; i <= steps; i++) {
    const [px, py] = sampleRoute(route, (i / steps) * u)
    pts.push(`${i === 0 ? 'M' : 'L'}${px.toFixed(1)} ${py.toFixed(1)}`)
  }
  return pts.join(' ')
}

function Playbook({play,answer,role}:{play:number;answer:number;role:string}){
  const {tr}=useAtlas()
  const [viewMode,setViewMode]=useState<'2d'|'3d'>('2d')
  const [motion,setMotion]=useState(()=>!isReducedMotion())
  const [speed,setSpeed]=useState<0.5|1|1.5>(1)
  const [progress,setProgress]=useState(()=>isReducedMotion()?0.65:0)
  const lastRef=useRef<number|null>(null)

  const concept=useMemo(()=>getPlay(play),[play])
  const branch=answer<0?play%4:answer
  const resolved=useMemo(()=>resolvePlayState(concept,role,branch),[concept,role,branch])
  const yardLabels=['10','20','30','40','50','40','30','20','10']

  useEffect(()=>{
    if(!motion||isReducedMotion()){lastRef.current=null;return}
    let raf=0
    const cycleMs=4000
    const tick=(now:number)=>{
      const prev=lastRef.current??now
      lastRef.current=now
      const dt=Math.min(80,now-prev)
      setProgress(p=>(p+(dt*speed)/cycleMs)%1)
      raf=requestAnimationFrame(tick)
    }
    raf=requestAnimationFrame(tick)
    return ()=>{cancelAnimationFrame(raf);lastRef.current=null}
  },[motion,speed,play])

  useEffect(()=>{
    if(isReducedMotion()){setMotion(false);setProgress(0.65)}
  },[play,branch])

  const ease=(u:number)=>u<0.5?2*u*u:1-Math.pow(-2*u+2,2)/2
  const runFrac=progress<0.14?0:progress>0.88?1:ease((progress-0.14)/0.74)
  const phaseLabel=progress<0.14?tr('Pre-snap','开球前'):progress<0.88?tr('Live play','战术执行'):tr('Read','阅读结果')

  const activeBall=(()=>{
    if(resolved.ballAction==='none'||runFrac<=0)return null
    const [sx,sy]=resolved.ballStart
    const [tx,ty]=resolved.ballTarget
    const releaseAt=resolved.ballAction==='handoff'||resolved.ballAction==='run'?0.16:0.28
    const landAt=resolved.ballAction==='handoff'||resolved.ballAction==='run'?0.92:0.86
    const u=Math.max(0,Math.min(1,(runFrac-releaseAt)/Math.max(0.05,landAt-releaseAt)))
    if(u<=0)return {x:sx,y:sy,inFlight:false}
    const arcLift=resolved.ballAction==='handoff'||resolved.ballAction==='run'?1.5:resolved.ballAction==='punt'||resolved.ballAction==='kick'?11:6.5
    return {
      x:sx+(tx-sx)*u,
      y:sy+(ty-sy)*u-Math.sin(u*Math.PI)*arcLift,
      inFlight:true,
    }
  })()

  const sideTag=concept.side==='offense'?tr('Offense','进攻'):concept.side==='defense'?tr('Defense','防守'):tr('Special Teams','特勤组')
  const branchLetter='ABCD'[resolved.branchIndex]

  return <div className="play stack" style={{gap:10}}>
    <div className="line" style={{gap:8}}>
      <div style={{display:'grid',gap:2,minWidth:0}}>
        <div className="inline" style={{gap:6,flexWrap:'wrap'}}>
          <span className="tag" style={{padding:'2px 7px',fontSize:11}}>{sideTag} · #{String(play+1).padStart(2,'0')}</span>
          <strong style={{fontSize:13.5,color:'var(--text)'}}>{tr(concept.nameEn,concept.nameZh)}</strong>
        </div>
        <small style={{fontSize:11.5}}>{tr(concept.formationEn,concept.formationZh)} · <b className="gold">{branchLetter}: {tr(resolved.branch.labelEn,resolved.branch.labelZh)}</b></small>
      </div>
      <div className="inline" style={{gap:6,marginLeft:'auto'}}>
        <div className="segments" role="tablist" aria-label={tr('Playbook view mode','战术视图模式')}>
          <button type="button" role="tab" aria-selected={viewMode==='2d'} className={viewMode==='2d'?'selected':''} onClick={()=>setViewMode('2d')}>
            <Layers size={13}/>{tr('2D Playbook','2D 战术板')}
          </button>
          <button type="button" role="tab" aria-selected={viewMode==='3d'} className={viewMode==='3d'?'selected':''} onClick={()=>setViewMode('3d')}>
            <Box size={13}/>3D / WebXR
          </button>
        </div>
        <InfoTip term="webxr"/>
      </div>
    </div>

    {viewMode==='3d' ? (
      <Suspense fallback={<Waiting/>}>
        <LazyStadium3D
          mode="play"
          play={concept}
          playIndex={play}
          role={role}
          branch={branch}
          progress={progress}
          onProgressChange={p=>{setMotion(false);setProgress(p)}}
        />
      </Suspense>
    ) : (
      <svg role="img" aria-label={tr(`${concept.nameEn}: 11 offense and 11 defense. Gold marks your assignment.`,`${concept.nameZh}：进攻防守各十一人，金色代表你的任务。`)} viewBox="0 0 160 100">
        <defs>
          <marker id="pb-arrow-gold" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="4.6" markerHeight="4.6" orient="auto">
            <path d="M0 1 L7 4 L0 7 Z" fill="#ffc059"/>
          </marker>
          <marker id="pb-arrow-teal" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="4" markerHeight="4" orient="auto">
            <path d="M0 1 L7 4 L0 7 Z" fill="#7fcac3"/>
          </marker>
          <marker id="pb-arrow-sky" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="3.8" markerHeight="3.8" orient="auto">
            <path d="M0 1 L7 4 L0 7 Z" fill="#7ccbe7"/>
          </marker>
          <filter id="pb-glow" x="-50%" y="-10%" width="200%" height="120%">
            <feGaussianBlur stdDeviation="1.1" result="blur"/>
            <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
        </defs>
        <rect width="160" height="100" fill="#0b3939" rx="4"/>
        {/* Shaded endzones */}
        <rect x="0" y="0" width="14" height="100" fill="#06282a" rx="4"/>
        <rect x="146" y="0" width="14" height="100" fill="#06282a" rx="4"/>
        <rect x="10" y="0" width="4" height="100" fill="#06282a"/>
        <rect x="146" y="0" width="4" height="100" fill="#06282a"/>
        {/* Mowed turf stripes */}
        {Array.from({length:11},(_,i)=><rect key={'s'+i} x={14+i*12} y="0" width="12" height="100" fill={i%2===0?'rgba(255,255,255,0.035)':'rgba(0,0,0,0.035)'}/>)}
        {/* Endzone border & subtle text */}
        <line x1="14" y1="0" x2="14" y2="100" stroke="#7ca399" strokeWidth=".6" opacity=".65"/>
        <line x1="146" y1="0" x2="146" y2="100" stroke="#7ca399" strokeWidth=".6" opacity=".65"/>
        <text x="7" y="50" textAnchor="middle" fill="#7ca399" fontSize="5" fontWeight="700" opacity=".45" transform="rotate(-90 7 50)">END ZONE</text>
        <text x="153" y="50" textAnchor="middle" fill="#7ca399" fontSize="5" fontWeight="700" opacity=".45" transform="rotate(90 153 50)">END ZONE</text>
        {/* Yard lines & hash marks */}
        {Array.from({length:10},(_,idx)=>{
          const x=26+idx*12
          return <g key={idx}>
            <path d={'M'+x+' 2v96'} stroke="#30605d" strokeWidth=".4" opacity=".8"/>
            <path d={'M'+x+' 31v3m0 32v3'} stroke="#7ca399" strokeWidth=".45" opacity=".7"/>
            {idx<9&&<>
              <text x={x} y="14" textAnchor="middle" fill="#9bc2b8" fontSize="4.2" opacity=".42" fontWeight="600">{yardLabels[idx]}</text>
              <text x={x} y="90" textAnchor="middle" fill="#9bc2b8" fontSize="4.2" opacity=".42" fontWeight="600">{yardLabels[idx]}</text>
            </>}
          </g>
        })}
        {/* Field sidelines */}
        <rect x="1" y="1" width="158" height="98" fill="none" stroke="#7ca399" strokeWidth=".45" opacity=".35" rx="3.5"/>
        {/* First-down marker line */}
        {concept.firstDownX!=null&&concept.firstDownX>14&&concept.firstDownX<146&&(
          <path d={`M${concept.firstDownX} 1V99`} stroke="#facc15" strokeWidth=".65" opacity=".78"/>
        )}
        {/* Glowing blue line of scrimmage */}
        <path d={`M${concept.losX} 0V100`} stroke="#7ccbe7" strokeWidth="1.5" opacity=".38" filter="url(#pb-glow)"/>
        <path d={`M${concept.losX} 0V100`} stroke="#a6e2f7" strokeWidth=".65" opacity=".95"/>

        {/* Pass / kick trajectory preview arc */}
        {resolved.ballAction!=='none'&&(
          <path
            d={`M${resolved.ballStart[0]} ${resolved.ballStart[1]} Q${((resolved.ballStart[0]+resolved.ballTarget[0])/2).toFixed(1)} ${(Math.min(resolved.ballStart[1],resolved.ballTarget[1])-6).toFixed(1)} ${resolved.ballTarget[0]} ${resolved.ballTarget[1]}`}
            fill="none"
            stroke="#ffd27d"
            strokeWidth=".55"
            strokeDasharray="1.8 1.5"
            opacity=".45"
          />
        )}

        {/* 11 Offense & 11 Defense authentic routes & animated players */}
        {[...resolved.offense.map((pl,i)=>({pl,side:'offense' as const,i})),...resolved.defense.map((pl,i)=>({pl,side:'defense' as const,i}))].map(({pl,side,i})=>{
          const attack=side==='offense'
          const active=resolved.highlightSide===side&&resolved.highlightIndex===i
          const lastPt=pl.route[pl.route.length-1]??[pl.x,pl.y]
          const dist=Math.hypot(lastPt[0]-pl.x,lastPt[1]-pl.y)
          const showRoute=active||(attack&&dist>7)||(!attack&&dist>9)
          const [px,py]=sampleRoute(pl.route,runFrac)
          const trail=active?buildProgressTrail(pl.route,runFrac):''
          return <g key={`${side}-${i}`}>
            {showRoute&&(
              <polyline
                points={buildPolylinePoints(pl.route)}
                fill="none"
                stroke={active?'#ffc059':attack?'#7fcac3':'#7ccbe7'}
                strokeWidth={active?'1.1':'.72'}
                strokeDasharray={active?'2.2 1':'1.8 1.2'}
                markerEnd={active?'url(#pb-arrow-gold)':attack?'url(#pb-arrow-teal)':'url(#pb-arrow-sky)'}
                opacity={active?.58:attack?.58:.42}
              />
            )}
            {active&&trail&&<path d={trail} fill="none" stroke="#ffc059" strokeWidth="1.6" strokeLinecap="round" opacity=".95"/>}
            <g transform={`translate(${px.toFixed(2)} ${py.toFixed(2)})`}>
              {active&&<circle className="curve-beacon" r="4.8" fill="none" stroke="#ffc059" strokeWidth=".75"/>}
              {attack
                ? <circle r={active?'3.2':'2.4'} fill={active?'#ffc059':'#7ce6ce'} stroke={active?'#1a1408':'#082425'} strokeWidth=".4"/>
                : <rect x={active?'-3.1':'-2.3'} y={active?'-3.1':'-2.3'} width={active?'6.2':'4.6'} height={active?'6.2':'4.6'} rx=".65" fill={active?'#ffc059':'#eee'} stroke={active?'#1a1408':'#082425'} strokeWidth=".4"/>
              }
              {active&&<>
                <circle r="4.8" fill="none" stroke="#ffc059" strokeWidth=".65" opacity=".85"/>
                <text y="-6.2" textAnchor="middle" fill="#ffc059" fontSize="3.8" fontWeight="800" stroke="#082425" strokeWidth="1.2" paintOrder="stroke">{pl.role}·{pl.tag}</text>
              </>}
            </g>
          </g>
        })}

        {activeBall&&<ellipse cx={activeBall.x} cy={activeBall.y} rx="1.8" ry="1.15" fill="#d9873b" stroke="#fff" strokeWidth=".35" transform={`rotate(-18 ${activeBall.x} ${activeBall.y})`}/>}
      </svg>
    )}

    <div className="play-hud">
      <button type="button" className="icon" style={{minHeight:28,height:28,width:28}} aria-label={tr('Replay','重播')} onClick={()=>{setProgress(0);lastRef.current=null;setMotion(true)}}><RotateCcw size={14}/></button>
      <button type="button" className="icon" style={{minHeight:28,height:28,width:28}} aria-label={tr('Play / pause','播放 / 暂停')} onClick={()=>setMotion(m=>!m)}>{motion?<Pause size={14}/>:<Play size={14}/>}</button>
      <span className="tag">{phaseLabel}</span>
      <span className="play-clock">{(progress*4).toFixed(1)}s</span>
      <input type="range" min={0} max={100} value={Math.round(progress*100)} aria-label={tr('Play timeline','战术时间轴')} onChange={event=>{setMotion(false);setProgress(Number(event.target.value)/100)}}/>
      <button type="button" className="play-speed" aria-label={tr('Playback speed','播放速度')} onClick={()=>setSpeed(s=>s===1?1.5:s===1.5?0.5:1)}>{speed}×</button>
    </div>
    <small>{resolved.branch.noteEn?tr(resolved.branch.noteEn,resolved.branch.noteZh||resolved.branch.noteEn):tr('Circles: offense · Squares: defense · Gold: your role','圆点：进攻 · 方块：防守 · 金色：你的位置')}</small>
  </div>
}

function DualTraitRadar({
  userDna,
  playerDna,
  playerName,
  activeAxis,
  onHoverAxis,
}:{
  userDna:readonly number[];
  playerDna?:readonly number[];
  playerName?:string;
  activeAxis:number|null;
  onHoverAxis:(axis:number|null)=>void;
}){
  const {cn,tr}=useAtlas()
  const [reveal,setReveal]=useState(()=>isReducedMotion()?1:0)
  const sig=userDna.join(',')+'|'+(playerDna?.join(',')??'')
  useEffect(()=>{
    if(isReducedMotion()){setReveal(1);return}
    let raf=0
    const start=performance.now()
    const tick=(now:number)=>{
      const raw=Math.min(1,(now-start)/540)
      setReveal(1-Math.pow(1-raw,3))
      if(raw<1)raf=requestAnimationFrame(tick)
    }
    raf=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(raf)
  },[sig])

  const cx=175,cy=155,r=96
  const axes=DNA_DIMS.map((dim,i)=>{
    const angle=-Math.PI/2+(i*Math.PI*2)/8
    const ux=Math.cos(angle),uy=Math.sin(angle)
    const lx=cx+ux*(r+28)
    const ly=cy+uy*(r+24)
    const anchor:'middle'|'start'|'end'=Math.abs(ux)<0.18?'middle':ux>0?'start':'end'
    return {dim,i,ux,uy,lx,ly,anchor}
  })

  const polyOf=(vals:readonly number[])=>axes.map(({i,ux,uy})=>{
    const k=Math.max(0.08,Math.min(1,(vals[i]??50)/100))*reveal
    return `${(cx+ux*r*k).toFixed(1)},${(cy+uy*r*k).toFixed(1)}`
  }).join(' ')

  return <div className="dna-radar-dual">
    <svg
      className="dna-radar"
      role="img"
      viewBox="0 0 350 312"
      aria-label={DNA_DIMS.map((d,i)=>`${cn?d.zh:d.en} ${userDna[i]}`).join(', ')}
      onMouseLeave={()=>onHoverAxis(null)}
    >
      {/* Concentric octagon rings */}
      {[0.25,0.5,0.75,1].map(ring=>(
        <polygon
          key={ring}
          points={axes.map(a=>`${(cx+a.ux*r*ring).toFixed(1)},${(cy+a.uy*r*ring).toFixed(1)}`).join(' ')}
          fill="none"
          stroke="var(--line, #3b4b54)"
          strokeWidth={ring===1?'1.15':'.7'}
          opacity={ring===1?.85:.48}
        />
      ))}
      {/* Axis spokes */}
      {axes.map(a=>(
        <line
          key={a.i}
          x1={cx} y1={cy}
          x2={cx+a.ux*r} y2={cy+a.uy*r}
          stroke={activeAxis===a.i?'var(--gold, #ffc361)':'var(--line, #3b4b54)'}
          strokeWidth={activeAxis===a.i?'1.4':'.75'}
          opacity={activeAxis===a.i?.95:.55}
        />
      ))}
      {/* Matched NFL Player Statistical DNA layer (mint dashed) */}
      {playerDna&&(
        <polygon
          points={polyOf(playerDna)}
          fill="var(--mint, #64dac9)"
          fillOpacity=".16"
          stroke="var(--mint, #64dac9)"
          strokeWidth="2"
          strokeDasharray="5 3"
          strokeLinejoin="round"
        />
      )}
      {/* User Football DNA layer (gold solid) */}
      <polygon
        points={polyOf(userDna)}
        fill="var(--gold, #ffc361)"
        fillOpacity=".24"
        stroke="var(--gold, #ffc361)"
        strokeWidth="2.3"
        strokeLinejoin="round"
      />
      {/* Vertices & bilingual axis labels */}
      {axes.map(a=>{
        const uk=Math.max(0.08,Math.min(1,userDna[a.i]/100))*reveal
        const ux=cx+a.ux*r*uk, uy=cy+a.uy*r*uk
        const pk=playerDna?Math.max(0.08,Math.min(1,playerDna[a.i]/100))*reveal:null
        const px=pk!=null?cx+a.ux*r*pk:0, py=pk!=null?cy+a.uy*r*pk:0
        const isHot=activeAxis===a.i
        return <g
          key={a.i}
          style={{cursor:'pointer'}}
          onMouseEnter={()=>onHoverAxis(a.i)}
          tabIndex={0}
          onFocus={()=>onHoverAxis(a.i)}
          onBlur={()=>onHoverAxis(null)}
        >
          {pk!=null&&<circle cx={px} cy={py} r={isHot?4.5:3.2} fill="var(--mint, #64dac9)" stroke="var(--bg, #090f18)" strokeWidth="1.2"/>}
          <circle cx={ux} cy={uy} r={isHot?5.2:3.8} fill="var(--gold, #ffc361)" stroke="var(--bg, #090f18)" strokeWidth="1.2"/>
          <text
            x={a.lx}
            y={a.ly}
            textAnchor={a.anchor}
            fill={isHot?'var(--gold, #ffc361)':'currentColor'}
            fontSize="10.5"
            fontWeight="700"
          >
            {cn?a.dim.shortZh:a.dim.shortEn}
          </text>
          <text
            x={a.lx}
            y={a.ly+12}
            textAnchor={a.anchor}
            fill="var(--muted, #8ea0a8)"
            fontSize="9"
          >
            {userDna[a.i]}{playerDna?` / ${playerDna[a.i]}`:''}
          </text>
        </g>
      })}
    </svg>
    <div className="inline" style={{justifyContent:'center',gap:18,flexWrap:'wrap',fontSize:12,color:'var(--muted)'}}>
      <span className="inline" style={{gap:7}}>
        <i aria-hidden="true" style={{display:'inline-block',width:18,borderTop:'3px solid var(--gold)'}}/>
        <span style={{color:'var(--gold)',fontWeight:650}}>{tr('Your DNA','你的 DNA')}</span>
      </span>
      {playerDna&&<span className="inline" style={{gap:7}}>
        <i aria-hidden="true" style={{display:'inline-block',width:18,borderTop:'3px dashed var(--mint)'}}/>
        <span style={{color:'var(--mint)',fontWeight:650}}>{playerName||tr('Top NFL Match','最佳 NFL 模板')}</span>
      </span>}
    </div>
  </div>
}

type Responses=Record<string,number[]>
const cacheKey='atlas-dna-1'
function stored():Responses{
  try{return JSON.parse(localStorage.getItem(cacheKey)||'{}')||{}}catch{return {}}
}

export function FootballDNA(){
  const {data,tr,cn,open}=useAtlas()
  const [answers,setAnswers]=useState<Responses>(stored)
  const [length,setLength]=useState(50)
  const [index,setIndex]=useState(0)
  const [override,setOverride]=useState('')
  const [auto,setAuto]=useState(false)
  const [era,setEra]=useState(1991)
  const [navOpen,setNavOpen]=useState(false)
  const [focus,setFocus]=useState(false)
  const [hoverChoice,setHoverChoice]=useState<number|null>(null)
  const [dragRankIdx,setDragRankIdx]=useState<number|null>(null)
  const [overRankIdx,setOverRankIdx]=useState<number|null>(null)
  const [selectedMatchId,setSelectedMatchId]=useState<string>('')
  const [activeAxis,setActiveAxis]=useState<number|null>(null)
  const [loadedProfiles,setLoadedProfiles]=useState<Record<string,Profile>>({})
  const fetchedUnitsRef=useRef(new Set<string>())

  const lang=cn?1:0
  useEffect(()=>{localStorage.setItem(cacheKey,JSON.stringify(answers))},[answers])

  const score=roles.map(r=>families.reduce((sum,group,slot)=>sum+Number(group[answers['d'+slot]?.[0]]?.split(' ').includes(r)||false),0))
  const role=override||roles[score.indexOf(Math.max(...score))]
  const keyFor=(slot:number)=>slot<10?'d'+slot:role+slot
  const ranked=(slot:number)=>slot>=10&&slot%7===0
  const done=(slot:number)=>answers[keyFor(slot)]?.length===(ranked(slot)?4:1)
  const slots=useMemo(()=>Array.from({length},(_,slot)=>slot),[length])
  const completed=slots.filter(done).length
  const stage=index<10
  const active=keyFor(index)
  const selection=answers[active]||[]
  const questionAt=(slot:number)=>slot<10?discovery[slot]:(slot-10)%9===0?reads[role]:decisions[(slot-10)%9]
  const question=questionAt(index)
  const context=situations[Math.floor((index-10)/9)]
  const plays=length===30?12:length===50?17:24
  const play=Math.max(0,index-10)%plays

  function next(){
    const missing=slots.find(slot=>!done(slot))
    setIndex(index+1<length?index+1:missing??length)
  }

  function choose(choice:number){
    const isRanked=ranked(index)
    const currSnap=answers[active]||[]
    const willBeDone=!isRanked||(!currSnap.includes(choice)&&currSnap.length+1===4)
    setAnswers(prev=>{
      const curr=prev[active]||[]
      const picked=isRanked
        ? (curr.includes(choice)?curr.filter(value=>value!==choice):[...curr,choice])
        : [choice]
      return {...prev,[active]:picked}
    })
    if(auto&&index<length-1&&willBeDone)setIndex(index+1)
  }

  function moveRanked(fromPos:number,toPos:number){
    setAnswers(prev=>{
      const curr=prev[active]||[]
      if(fromPos===toPos||fromPos<0||toPos<0||fromPos>=curr.length||toPos>=curr.length)return prev
      const nextOrder=[...curr]
      const [moved]=nextOrder.splice(fromPos,1)
      nextOrder.splice(toPos,0,moved)
      return {...prev,[active]:nextOrder}
    })
  }

  function removeRanked(choice:number){
    setAnswers(prev=>({...prev,[active]:(prev[active]||[]).filter(v=>v!==choice)}))
  }

  function reset(){
    if(!confirm(tr('Clear saved answers for all roles?','清除所有位置的答案？')))return
    setAnswers({});setIndex(0);setOverride('');setSelectedMatchId('')
  }

  // Classic 4-trait distribution (retained for AI evidence compatibility)
  const [traits,total]=(()=>{
    const t=[0,0,0,0]
    for(const slot of slots.slice(10)){
      const order=answers[keyFor(slot)]||[]
      order.forEach((value,rank)=>t[value]+=order.length===4?(4-rank)/10:1)
    }
    return [t,Math.max(1,t.reduce((sum,value)=>sum+value,0))] as const
  })()
  const traitNames=[tr('Communication','沟通'),tr('Discipline','纪律'),tr('Aggression','进取'),tr('Awareness','观察')]

  // 8-Dimension Statistical Football DNA
  const userDna=useMemo(()=>computeUserDna8(slots,answers,keyFor,ranked),[slots,answers,role])
  const finished=completed===length&&index===length

  useEffect(()=>{
    if(finished)return
    function onKey(event:KeyboardEvent){
      if(event.ctrlKey||event.metaKey||event.altKey)return
      const target=event.target as HTMLElement|null
      if(target&&(target.tagName==='INPUT'||target.tagName==='SELECT'||target.tagName==='TEXTAREA'||target.isContentEditable))return
      const key=event.key.toLowerCase()
      const pick='abcd'.indexOf(key)
      const num='1234'.indexOf(key)
      if(pick>=0||num>=0){
        event.preventDefault()
        choose(pick>=0?pick:num)
      }else if(event.key==='ArrowLeft'&&index>0){
        event.preventDefault()
        setIndex(index-1)
      }else if(event.key==='ArrowRight'&&done(index)){
        event.preventDefault()
        next()
      }
    }
    window.addEventListener('keydown',onKey)
    return ()=>window.removeEventListener('keydown',onKey)
  },[finished,index,active,answers,auto,length,role])

  // Match against NFL player pool using 8-dimension DNA vectors
  const matches=useMemo(()=>{
    if(!finished)return []
    const pool=data.players.filter(row=>(role==='KR'?row.kick>0:role==='PR'?row.punt>0:row.pos===role)&&row.last>=era&&row.years.length>=2)
    return pool.map(row=>{
      const scale=data.roles[row.pos]?.[1]??1000
      const derived=derivePlayerDna8(row,scale)
      const prof=loadedProfiles[row.id]
      const {values:dna,measuredCount}=mergeMeasuredDna(prof?.dna,derived)
      let dist=0
      for(let i=0;i<8;i++)dist+=Math.abs(userDna[i]-dna[i])
      return {row,dna,measuredCount,distance:dist,matchPct:dnaMatchPercent(userDna,dna)}
    }).sort((a,b)=>a.distance-b.distance).slice(0,5)
  },[finished,data,role,era,userDna,loadedProfiles])

  // Fetch actual player profile buckets (for statistical `profile.dna`) once finished
  useEffect(()=>{
    if(!finished||!matches.length)return
    const missingUnits=[...new Set(matches.filter(m=>!fetchedUnitsRef.current.has(m.row.unit)).map(m=>m.row.unit))]
    if(!missingUnits.length)return
    missingUnits.forEach(u=>fetchedUnitsRef.current.add(u))
    const controller=new AbortController()
    Promise.all(
      missingUnits.map(u=>read<Record<string,Profile>>('players/'+u,controller.signal).catch(()=>null))
    ).then(buckets=>{
      if(controller.signal.aborted)return
      const updates:Record<string,Profile>={}
      for(const bucket of buckets){
        if(!bucket)continue
        for(const m of matches){
          if(bucket[m.row.id])updates[m.row.id]=bucket[m.row.id]
        }
      }
      if(Object.keys(updates).length){
        setLoadedProfiles(prev=>({...prev,...updates}))
      }
    })
    return ()=>controller.abort()
  },[finished,matches])

  const activeMatch=matches.find(m=>m.row.id===selectedMatchId)||matches[0]
  const topDimIdx=userDna.indexOf(Math.max(...userDna))
  const topDimName=cn?DNA_DIMS[topDimIdx].zh:DNA_DIMS[topDimIdx].en

  // Shared Traits & Key Difference callouts between User DNA and active matched NFL player
  const comparisonInsights=useMemo(()=>{
    if(!activeMatch)return null
    const items=DNA_DIMS.map((dim,i)=>({
      dim,
      i,
      userVal:userDna[i],
      playerVal:activeMatch.dna[i],
      diff:userDna[i]-activeMatch.dna[i],
      absDiff:Math.abs(userDna[i]-activeMatch.dna[i]),
      sharedStrength:(userDna[i]+activeMatch.dna[i])/2-Math.abs(userDna[i]-activeMatch.dna[i])*1.6,
    }))
    const shared=[...items].sort((a,b)=>b.sharedStrength-a.sharedStrength).slice(0,3)
    const keyDiff=[...items].sort((a,b)=>b.absDiff-a.absDiff)[0]
    return {shared,keyDiff}
  },[userDna,activeMatch])

  return <article className={'page'+(focus&&!finished?' dna-focus':'')}>
    <div className="line">
      <h1 className="inline">{tr('Football DNA','橄榄球 DNA')} <InfoTip term="dna"/></h1>
      <div className="actions">
        {!finished&&<button type="button" className="icon" aria-pressed={focus} aria-label={tr('Focus mode','专注模式')} onClick={()=>setFocus(f=>!f)}>{focus?<Minimize2/>:<Maximize2/>}</button>}
        <button className="icon" aria-label={tr('Reset','重置')} onClick={reset}><RotateCcw/></button>
      </div>
    </div>

    {(!focus||finished)&&<section className="panel stack">
      <div className="line">
        <div className="segments">
          {[30,50,100].map((size,slot)=><button className={length===size?'selected':''} key={size} onClick={()=>{setLength(size);setIndex(0)}}>{[tr('Express','快速'),tr('Balanced','标准'),tr('Full','完整')][slot]} {size}</button>)}
        </div>
        <select aria-label="Role" value={override} onChange={event=>{setOverride(event.target.value);setIndex(Math.min(index,10))}}>
          <option value="">{tr('Discover position','自动匹配')}</option>
          {roles.map(item=><option key={item}>{item}</option>)}
        </select>
      </div>
      <div className="line">
        <span>{completed} / {length} · {tr('Saved on this device','已保存在本设备')}</span>
        <label className="inline"><input type="checkbox" checked={auto} onChange={event=>setAuto(event.target.checked)}/>{tr('Auto advance','自动下一题')}</label>
      </div>
      <progress max={length} value={completed}/>
      {completed===length&&!finished&&<button onClick={()=>setIndex(length)}>{tr('View my matches','查看我的匹配')}</button>}
    </section>}

    {finished ? <section className="panel stack">
      <div className="line">
        <div className="inline" style={{flexWrap:'wrap',gap:8}}>
          <h2>{role} · {topDimName}</h2>
          {activeMatch&&<span className="leader-badge"><Sparkles size={12}/>{activeMatch.matchPct}% {tr('Match','契合度')}</span>}
        </div>
        <select aria-label="Era" value={era} onChange={event=>setEra(Number(event.target.value))}>
          {[1991,2000,2010,2020].map(season=><option key={season} value={season}>{season}+</option>)}
        </select>
      </div>

      {/* 8-Axis Dual-Layer Radar + Breakdown */}
      <div className="dna-radar-grid">
        <DualTraitRadar
          userDna={userDna}
          playerDna={activeMatch?.dna}
          playerName={activeMatch?.row.name}
          activeAxis={activeAxis}
          onHoverAxis={setActiveAxis}
        />
        <div className="stack" style={{gap:9}}>
          {DNA_DIMS.map((dim,i)=>{
            const pVal=activeMatch?.dna[i]
            const isHot=activeAxis===i
            return <div
              key={dim.key}
              onMouseEnter={()=>setActiveAxis(i)}
              onMouseLeave={()=>setActiveAxis(null)}
              style={{
                display:'grid',
                gap:4,
                padding:'4px 8px',
                borderRadius:8,
                background:isHot?'var(--tint)':'transparent',
                transition:'background .15s',
              }}
            >
              <div className="line" style={{fontSize:13}}>
                <span style={{color:isHot?'var(--gold)':'var(--text)',fontWeight:600}}>{cn?dim.zh:dim.en}</span>
                <span className="inline" style={{gap:8,fontSize:12.5}}>
                  <strong className="gold">{userDna[i]}</strong>
                  {pVal!=null&&<span style={{color:'var(--mint)'}}>{tr('vs','对')} {pVal}</span>}
                </span>
              </div>
              <div className="pct-bar" style={{height:7}}>
                <div className="pct-fill" style={{width:`${userDna[i]}%`,background:'var(--gold)'}}/>
              </div>
            </div>
          })}
        </div>
      </div>

      {/* Shared Traits & Key Difference Callouts */}
      {activeMatch&&comparisonInsights&&(
        <div className="kpi-strip">
          <div>
            <small>{tr('Top 3 shared traits with ','与模板最契合的三项特质 · ')}{activeMatch.row.name}</small>
            <div className="actions" style={{marginTop:4,gap:6}}>
              {comparisonInsights.shared.map(item=>(
                <span key={item.dim.key} className="chip">
                  {cn?item.dim.zh:item.dim.en} · {item.userVal} / {item.playerVal}
                </span>
              ))}
            </div>
          </div>
          <div>
            <small>{tr('Key difference','核心差异')}</small>
            <strong style={{fontSize:16}}>
              {cn?comparisonInsights.keyDiff.dim.zh:comparisonInsights.keyDiff.dim.en}
            </strong>
            <small>
              {comparisonInsights.keyDiff.diff>=0
                ? tr(`You +${comparisonInsights.keyDiff.diff} higher`,`你高出 +${comparisonInsights.keyDiff.diff}`)
                : tr(`${activeMatch.row.name.split(' ').slice(-1)[0]} +${Math.abs(comparisonInsights.keyDiff.diff)} higher`,`模板高出 +${Math.abs(comparisonInsights.keyDiff.diff)}`)}
            </small>
          </div>
        </div>
      )}

      <p>{tr(
        activeMatch&&activeMatch.measuredCount>=4
          ? `Overlay compares your 8-dimension Football DNA against ${activeMatch.row.name}’s measured NFL statistical profile (${activeMatch.measuredCount}/8 recorded dimensions). Illustrative style matching, not a talent prediction.`
          : 'Illustrative 8-dimension comparisons use career participation, peak output, consistency, and longevity, not measured personality or a prediction of ability.',
        activeMatch&&activeMatch.measuredCount>=4
          ? `双层雷达将你的 8 维橄榄球 DNA 与 ${activeMatch.row.name} 的真实 NFL 统计画像（${activeMatch.measuredCount}/8 项实测维度）叠加对比，仅作风格参考而非能力预测。`
          : '8 维相似球员依据出场、巅峰产量、稳定性与生涯长度匹配，不代表真实性格或能力预测。',
      )}</p>

      {/* Matched NFL Archetypes with Radar Switch + Profile Open */}
      <div className="peer-grid">
        {matches.map(({row,matchPct})=>(
          <div className={'peer-card'+(activeMatch?.row.id===row.id?' on':'')} key={row.id}>
            <button type="button" className="text" style={{width:'100%',gap:10,padding:0}} onClick={()=>open(row.id)}>
              <Emblem row={row}/>
              <div style={{display:'grid',gap:2,textAlign:'left',flex:1,minWidth:0}}>
                <strong style={{color:'var(--text)'}}>{row.name}</strong>
                <small>{row.pos} · {row.first}–{row.last}{row.peak!=null?' · '+fmt(row.peak,1):''}</small>
              </div>
              <TierBadge tier={tierAt(row)} compact/>
            </button>
            <div className="line" style={{marginTop:4}}>
              <span className="delta-pill is-up">{matchPct}% {tr('match','匹配')}</span>
              <button
                type="button"
                className={activeMatch?.row.id===row.id?'chosen':''}
                style={{minHeight:30,padding:'3px 10px',fontSize:12}}
                onClick={()=>setSelectedMatchId(row.id)}
              >
                {activeMatch?.row.id===row.id?tr('On radar','雷达对比中'):tr('Overlay radar','雷达叠加')}
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="actions">
        <button onClick={()=>card(
          'Football DNA',
          `${role} · ${topDimName} / ${length}`,
          [
            ...DNA_DIMS.slice(0,4).map((d,i)=>`${cn?d.zh:d.en}: ${userDna[i]}/100`),
            `${tr('Top Match','最佳模板')}: ${activeMatch?.row.name||'—'}`,
            `${tr('Similarity','风格契合')}: ${activeMatch?activeMatch.matchPct+'%':'—'}`,
          ],
          {
            team:activeMatch?.row.team,
            tierLabel:`${role} · ${topDimName}`,
            badge:activeMatch?`${activeMatch.matchPct}% DNA Match`:undefined,
          },
        )}><Download/>{tr('Export scouting card','导出球探卡')}</button>

        <ReviewButton title={tr('Analyze my Football DNA','分析我的橄榄球 DNA')} evidence={{
          task:'quiz',role,roleSource:override?'chosen':'discovered',assignment:assignments[role][lang],length,era,
          traits:Object.fromEntries(traitNames.map((name,slot)=>[name,pct(traits[slot]/total)])),
          dna8:Object.fromEntries(DNA_DIMS.map((d,i)=>[cn?d.zh:d.en,userDna[i]])),
          topMatch:activeMatch?{
            name:activeMatch.row.name,
            pos:activeMatch.row.pos,
            matchPct:activeMatch.matchPct,
            dna8:Object.fromEntries(DNA_DIMS.map((d,i)=>[cn?d.zh:d.en,activeMatch.dna[i]])),
          }:undefined,
          comparisons:matches.map(({row,matchPct})=>({name:row.name,position:row.pos,seasons:row.years.length,metric:data.roles[row.pos][0],peak:row.peak,matchPct})),
          answers:slots.map(slot=>{
            const item=questionAt(slot)
            return {situation:slot<10?undefined:situations[Math.floor((slot-10)/9)][lang],question:item[lang],
              choicesInOrder:(answers[keyFor(slot)]||[]).map(choice=>item[2+choice*2+lang])}
          })
        }}/>

        <button onClick={()=>setIndex(0)}>{tr('Review answers','查看答案')}</button>
      </div>
    </section> : <section className="panel stack">
      <div className="line">
        <span className="tag">{stage?tr('Position discovery','位置发现'):role+' · '+assignments[role][lang]}</span>
        <div className="actions">
          <button type="button" aria-expanded={navOpen} onClick={()=>setNavOpen(o=>!o)}>{fmt(completed)}/{length} {navOpen?<ChevronUp/>:<ChevronDown/>}</button>
          <select aria-label="Question" value={index} onChange={event=>setIndex(Number(event.target.value))}>
            {slots.map(slot=><option key={slot} value={slot}>{done(slot)?'✓ ':''}{fmt(slot+1)} / {length}</option>)}
          </select>
        </div>
      </div>

      {navOpen&&<div className="quiz-nav-grid" role="navigation" aria-label={tr('Question navigator','题号导航')}>
        {slots.map(slot=><button type="button" key={slot} className={'quiz-nav-btn'+(done(slot)?' is-done':'')+(slot===index?' is-now':'')} onClick={()=>setIndex(slot)}>{slot+1}</button>)}
      </div>}

      <div className={stage?'':'two'}>
        {!stage&&<Playbook play={play} answer={hoverChoice??selection[0]??-1} role={role}/>}
        <div className="stack">
          {!stage&&<strong className="gold">{context[lang]}</strong>}
          <h2>{question[lang]}</h2>
          {ranked(index)&&<p>{tr('Rank all four in order (click to add, then drag cards or use arrows to reorder).','按优先级排序四项（点击选项加入，随后可拖拽卡片或使用箭头调整顺序）。')}</p>}

          {/* Stable 0..3 choice buttons (.answer) for clicks, keyboard A-D/1-4, and hover branch preview */}
          {[0,1,2,3].map(slot=>(
            <button
              type="button"
              className={'answer '+(selection.includes(slot)?'chosen':'')}
              key={slot}
              onMouseEnter={()=>setHoverChoice(slot)}
              onMouseLeave={()=>setHoverChoice(null)}
              onFocus={()=>setHoverChoice(slot)}
              onBlur={()=>setHoverChoice(null)}
              onClick={()=>choose(slot)}
            >
              <b>{ranked(index)&&selection.includes(slot)?selection.indexOf(slot)+1:'ABCD'[slot]}</b>
              {question[2+2*slot+lang]}
            </button>
          ))}

          {/* Interactive Drag-and-Drop Priority Ranker for ranked questions */}
          {ranked(index)&&selection.length>0&&(
            <div className="order-ranker" role="list" aria-label={tr('Ranked priority order','当前优先级排序')}>
              <small>{tr('Priority order — drag or tap arrows to refine','优先级队列 — 拖拽或点击箭头微调顺序')} ({selection.length}/4)</small>
              {selection.map((choiceIdx,rankIdx)=>(
                <div
                  key={choiceIdx}
                  role="listitem"
                  draggable
                  data-dragging={dragRankIdx===rankIdx}
                  className={'order-card'+(dragRankIdx===rankIdx?' is-dragging':'')+(overRankIdx===rankIdx&&dragRankIdx!==rankIdx?' is-over':'')}
                  onMouseEnter={()=>setHoverChoice(choiceIdx)}
                  onMouseLeave={()=>setHoverChoice(null)}
                  onDragStart={ev=>{
                    setDragRankIdx(rankIdx)
                    ev.dataTransfer.effectAllowed='move'
                    ev.dataTransfer.setData('text/plain',String(rankIdx))
                  }}
                  onDragOver={ev=>{
                    ev.preventDefault()
                    ev.dataTransfer.dropEffect='move'
                    if(overRankIdx!==rankIdx)setOverRankIdx(rankIdx)
                  }}
                  onDragLeave={()=>{if(overRankIdx===rankIdx)setOverRankIdx(null)}}
                  onDrop={ev=>{
                    ev.preventDefault()
                    const from=dragRankIdx??Number(ev.dataTransfer.getData('text/plain'))
                    if(Number.isFinite(from))moveRanked(from,rankIdx)
                    setDragRankIdx(null)
                    setOverRankIdx(null)
                  }}
                  onDragEnd={()=>{setDragRankIdx(null);setOverRankIdx(null)}}
                >
                  <span className="order-handle" aria-hidden="true"><GripVertical size={15}/></span>
                  <b>{rankIdx+1}</b>
                  <span>{question[2+2*choiceIdx+lang]}</span>
                  <div className="order-actions">
                    <button
                      type="button"
                      disabled={rankIdx===0}
                      aria-label={tr('Move up','上移')}
                      onClick={()=>moveRanked(rankIdx,rankIdx-1)}
                    ><ArrowUp size={13}/></button>
                    <button
                      type="button"
                      disabled={rankIdx===selection.length-1}
                      aria-label={tr('Move down','下移')}
                      onClick={()=>moveRanked(rankIdx,rankIdx+1)}
                    ><ArrowDown size={13}/></button>
                    <button
                      type="button"
                      aria-label={tr('Remove','移除')}
                      onClick={()=>removeRanked(choiceIdx)}
                    ><X size={13}/></button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="quiz-keys">
        <span><kbd>A–D</kbd> / <kbd>1–4</kbd> {tr('Select','选择')}</span>
        <span><kbd>←</kbd> / <kbd>→</kbd> {tr('Navigate','切题')}</span>
      </div>
      <div className="line">
        <button disabled={!index} onClick={()=>setIndex(index-1)}><ArrowLeft/>{tr('Previous','上一题')}</button>
        <button className="primary" onClick={next} disabled={!done(index)}>{index===length-1?tr('Finish','完成'):tr('Next','下一题')}<ArrowRight/></button>
      </div>
    </section>}
  </article>
}
