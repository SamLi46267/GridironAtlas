import {useEffect,useRef,useState} from 'react'
import {ArrowLeft, ArrowRight, ChevronDown, ChevronUp, Download, Maximize2, Minimize2, Pause, Play, RotateCcw} from 'lucide-react'
import {card, Emblem, InfoTip, isReducedMotion, TierBadge, tierAt, fmt, pct, ReviewButton, useAtlas} from './data'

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
  G:['The tackle twists inside. Pick your response.','对方锋线交叉内切，你如何应对？','Call a switch','呼叫换防','Anchor in the A gap','稳守 A 区','Drive the penetrator','推开突入者','Track the looper','跟踪绕行者'],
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
const offensive=[[13,23],[15,73],[23,36],[24,43],[24,50],[24,57],[23,64],[20,81],[11,50],[5,56],[8,32]]
const defensive=[[74,14],[58,85],[42,38],[40,46],[40,54],[42,62],[51,28],[51,50],[51,72],[68,42],[68,62]]
function Playbook({play,answer,role}:{play:number;answer:number;role:string}){
  const {tr}=useAtlas()
  const [motion,setMotion]=useState(()=>!isReducedMotion())
  const [speed,setSpeed]=useState<0.5|1|1.5>(1)
  const [progress,setProgress]=useState(()=>isReducedMotion()?0.65:0)
  const lastRef=useRef<number|null>(null)
  const reverse=play%2===1
  const focus=roles.indexOf(role)
  const defense=focus>=8&&focus<=12
  const special=focus>=13
  const highlight=[8,9,10,0,7,2,3,4,2,4,7,1,9,9,9,4,0,0][focus]??8
  const branch=answer<0?play%4:answer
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
  },[motion,speed,play,branch])
  useEffect(()=>{
    if(isReducedMotion()){setMotion(false);setProgress(0.65)}
  },[play,branch])
  const ease=(u:number)=>u<0.5?2*u*u:1-Math.pow(-2*u+2,2)/2
  const runFrac=progress<0.15?0:progress>0.85?1:ease((progress-0.15)/0.7)
  const phaseLabel=progress<0.15?tr('Pre-snap','开球前'):progress<0.85?tr('Live play','战术执行'):tr('Read','阅读结果')
  const sampleRoute=(from:number,top:number,to:number,end:number,u:number)=>{
    const midX=(from+to)/2
    if(u<=0.5){
      const k=u*2
      return [from+(midX-from)*k,top] as const
    }
    const k=(u-0.5)*2
    return [midX+(to-midX)*k,top+(end-top)*k] as const
  }
  const activeBall=(()=>{
    if(special||runFrac<=0)return null
    const qbX=28+offensive[8][0]+(play%3)*1.5
    const qbY=reverse?100-offensive[8][1]:offensive[8][1]
    const targetIdx=defense?0:highlight
    const [ac,dw]=offensive[targetIdx]??offensive[0]
    const from=28+ac+(play%3)*1.5
    const top=reverse?100-dw:dw
    const travel=targetIdx===highlight?([24,9,42,13][branch]):9+targetIdx
    const to=Math.max(16,Math.min(144,from+travel))
    const end=Math.max(8,Math.min(92,top+((targetIdx+play+branch)%5-2)*7))
    const [tx,ty]=sampleRoute(from,top,to,end,runFrac)
    const u=Math.max(0,Math.min(1,(runFrac-0.28)/0.52))
    if(u<=0)return {x:qbX,y:qbY}
    return {x:qbX+(tx-qbX)*u,y:qbY+(ty-qbY)*u-Math.sin(u*Math.PI)*6}
  })()
  return <div className="play">
    <div className="line">
      <small>{tr('Play','战术')} {String(play+1).padStart(2,'0')} · {role}</small>
      <div className="actions">
        <button type="button" className="icon" aria-label={tr('Replay','重播')} onClick={()=>{setProgress(0);lastRef.current=null;setMotion(true)}}><RotateCcw/></button>
        <button type="button" className="icon" aria-label={tr('Play / pause','播放 / 暂停')} onClick={()=>setMotion(m=>!m)}>{motion?<Pause/>:<Play/>}</button>
      </div>
    </div>
    <svg role="img" aria-label={tr('11 offense and 11 defense. Gold marks your assignment.','进攻防守各十一人，金色代表你的任务。')} viewBox="0 0 160 100">
      <defs>
        <marker id="pb-arrow-gold" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="4.5" markerHeight="4.5" orient="auto">
          <path d="M0 1 L7 4 L0 7 Z" fill="#ffc059"/>
        </marker>
        <marker id="pb-arrow-teal" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="4" markerHeight="4" orient="auto">
          <path d="M0 1 L7 4 L0 7 Z" fill="#7fcac3"/>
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
      {Array.from({length:10},(_,index)=>{
        const x=26+index*12
        return <g key={index}>
          <path d={'M'+x+' 2v96'} stroke="#30605d" strokeWidth=".4" opacity=".8"/>
          <path d={'M'+x+' 31v3m0 32v3'} stroke="#7ca399" strokeWidth=".45" opacity=".7"/>
          {index<9&&<>
            <text x={x} y="14" textAnchor="middle" fill="#9bc2b8" fontSize="4.2" opacity=".42" fontWeight="600">{yardLabels[index]}</text>
            <text x={x} y="90" textAnchor="middle" fill="#9bc2b8" fontSize="4.2" opacity=".42" fontWeight="600">{yardLabels[index]}</text>
          </>}
        </g>
      })}
      {/* Field sidelines */}
      <rect x="1" y="1" width="158" height="98" fill="none" stroke="#7ca399" strokeWidth=".45" opacity=".35" rx="3.5"/>
      {/* Glowing line of scrimmage */}
      <path d="M59 0V100" stroke="#7ccbe7" strokeWidth="1.4" opacity=".35" filter="url(#pb-glow)"/>
      <path d="M59 0V100" stroke="#a6e2f7" strokeWidth=".65" opacity=".95"/>
      {[...offensive,...defensive].map(([across,down],index)=>{
        const attack=index<11
        const slot=index%11
        const active=slot===highlight&&attack!==defense
        const from=28+across+(play%3)*1.5+(special&&slot===9?-18:0)
        const top=reverse?100-down:down
        const travel=active?([24,9,42,13][branch]):attack?(slot<2?31+play%7:9+slot):-(8+(slot*play)%12)
        const to=Math.max(16,Math.min(144,from+travel*(attack?1:active?-1:1)))
        const end=Math.max(8,Math.min(92,top+((slot+play+branch)%5-2)*7))
        const midX=(from+to)/2
        const route='M'+from+' '+top+' L'+midX+' '+top+' L'+to+' '+end
        const [px,py]=sampleRoute(from,top,to,end,runFrac)
        const trail=runFrac<=0?'':runFrac<=0.5
          ?'M'+from+' '+top+' L'+px.toFixed(1)+' '+top
          :'M'+from+' '+top+' L'+midX+' '+top+' L'+px.toFixed(1)+' '+py.toFixed(1)
        return <g key={index}>
          {(active||(attack&&slot<2))&&<path d={route} fill="none" stroke={active?'#ffc059':'#7fcac3'} strokeWidth={active?'1.05':'.8'} strokeDasharray={active?'2.2 1':'1.8 1.2'} markerEnd={active?'url(#pb-arrow-gold)':'url(#pb-arrow-teal)'} opacity={active?.42:.55}/>}
          {active&&trail&&<path d={trail} fill="none" stroke="#ffc059" strokeWidth="1.55" strokeLinecap="round" opacity=".95"/>}
          <g transform={`translate(${px.toFixed(2)} ${py.toFixed(2)})`}>
            {active&&<circle className="curve-beacon" r="4.8" fill="none" stroke="#ffc059" strokeWidth=".75"/>}
            {attack?<circle r={active?'3.1':'2.5'} fill={active?'#ffc059':'#7ce6ce'} stroke={active?'#1a1408':'none'} strokeWidth=".4"/>:<rect x={active?'-3':'-2.4'} y={active?'-3':'-2.4'} width={active?'6':'4.8'} height={active?'6':'4.8'} rx=".6" fill={active?'#ffc059':'#eee'} stroke={active?'#1a1408':'none'} strokeWidth=".4"/>}
            {active&&<>
              <circle r="4.8" fill="none" stroke="#ffc059" strokeWidth=".65" opacity=".85"/>
              <text y="-6.2" textAnchor="middle" fill="#ffc059" fontSize="3.8" fontWeight="800" stroke="#082425" strokeWidth="1.2" paintOrder="stroke">{role}</text>
            </>}
          </g>
        </g>
      })}
      {activeBall&&<ellipse cx={activeBall.x} cy={activeBall.y} rx="1.7" ry="1.1" fill="#d9873b" stroke="#fff" strokeWidth=".35" transform={`rotate(-18 ${activeBall.x} ${activeBall.y})`}/>}
    </svg>
    <div className="play-hud">
      <span className="tag">{phaseLabel}</span>
      <span className="play-clock">{(progress*4).toFixed(1)}s</span>
      <input type="range" min={0} max={100} value={Math.round(progress*100)} aria-label={tr('Play timeline','战术时间轴')} onChange={event=>{setMotion(false);setProgress(Number(event.target.value)/100)}}/>
      <button type="button" className="play-speed" aria-label={tr('Playback speed','播放速度')} onClick={()=>setSpeed(s=>s===1?1.5:s===1.5?0.5:1)}>{speed}×</button>
    </div>
    <small>{tr('Circles: offense · Squares: defense · Gold: your role','圆点：进攻 · 方块：防守 · 金色：你的位置')}</small>
  </div>
}
function TraitRadar({traits,total,names}:{traits:readonly number[];total:number;names:string[]}){
  const [reveal,setReveal]=useState(()=>isReducedMotion()?1:0)
  useEffect(()=>{
    if(isReducedMotion()){setReveal(1);return}
    let raf=0
    const start=performance.now()
    const tick=(now:number)=>{
      const raw=Math.min(1,(now-start)/520)
      setReveal(1-Math.pow(1-raw,3))
      if(raw<1)raf=requestAnimationFrame(tick)
    }
    raf=requestAnimationFrame(tick)
    return ()=>cancelAnimationFrame(raf)
  },[traits[0],traits[1],traits[2],traits[3],total])
  const cx=110,cy=95,r=62
  const axes=[
    {x:0,y:-1,label:names[0],lx:cx,ly:cy-r-14,anchor:'middle'},
    {x:1,y:0,label:names[1],lx:cx+r+10,ly:cy+3,anchor:'start'},
    {x:0,y:1,label:names[2],lx:cx,ly:cy+r+20,anchor:'middle'},
    {x:-1,y:0,label:names[3],lx:cx-r-10,ly:cy+3,anchor:'end'}
  ] as const
  const scale=(value:number)=>Math.max(0.08,Math.min(1,(value/total)*2))*reveal
  const poly=axes.map((a,i)=>{
    const k=scale(traits[i])
    return (cx+a.x*r*k).toFixed(1)+','+(cy+a.y*r*k).toFixed(1)
  }).join(' ')
  return <svg className="dna-radar" role="img" viewBox="0 0 220 190" aria-label={names.map((n,i)=>n+' '+pct(traits[i]/total)).join(', ')}>
    {[0.25,0.5,0.75,1].map(ring=><polygon key={ring} points={axes.map(a=>(cx+a.x*r*ring).toFixed(1)+','+(cy+a.y*r*ring).toFixed(1)).join(' ')} fill="none" stroke="var(--line, #3b4b54)" strokeWidth={ring===1?'1.1':'.65'} opacity={ring===1?.8:.45}/>)}
    {axes.map((a,i)=><line key={i} x1={cx} y1={cy} x2={cx+a.x*r} y2={cy+a.y*r} stroke="var(--line, #3b4b54)" strokeWidth=".7" opacity=".55"/>)}
    <polygon points={poly} fill="var(--accent, #ffc059)" fillOpacity=".24" stroke="var(--accent, #ffc059)" strokeWidth="2"/>
    {axes.map((a,i)=>{
      const k=scale(traits[i])
      const px=cx+a.x*r*k
      const py=cy+a.y*r*k
      return <g key={i}>
        <circle cx={px} cy={py} r="3.6" fill="var(--accent, #ffc059)"/>
        <text x={a.lx} y={a.ly} textAnchor={a.anchor} fill="currentColor" fontSize="9.5" fontWeight="600">{a.label}</text>
        <text x={a.lx} y={a.ly+10.5} textAnchor={a.anchor} fill="var(--muted, #8ea0a8)" fontSize="8.5">{pct(traits[i]/total)}</text>
      </g>
    })}
  </svg>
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
  const lang=cn?1:0
  useEffect(()=>{localStorage.setItem(cacheKey,JSON.stringify(answers))},[answers])
  const score=roles.map(role=>families.reduce((total,group,slot)=>total+Number(group[answers['d'+slot]?.[0]]?.split(' ').includes(role)||false),0))
  const role=override||roles[score.indexOf(Math.max(...score))]
  const keyFor=(slot:number)=>slot<10?'d'+slot:role+slot
  const ranked=(slot:number)=>slot>=10&&slot%7===0
  const done=(slot:number)=>answers[keyFor(slot)]?.length===(ranked(slot)?4:1)
  const slots=Array.from({length},(_,slot)=>slot)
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
    const picked=ranked(index)?selection.includes(choice)?selection.filter(value=>value!==choice):[...selection,choice]:[choice]
    setAnswers({...answers,[active]:picked})
    if(auto&&index<length-1&&(!ranked(index)||picked.length===4))setIndex(index+1)
  }
  function reset(){
    if(!confirm(tr('Clear saved answers for all roles?','清除所有位置的答案？')))return
    setAnswers({});setIndex(0);setOverride('')
  }
  const [traits,total]=(()=>{
    const traits=[0,0,0,0]
    for(const slot of slots.slice(10)){
      const order=answers[keyFor(slot)]||[]
      order.forEach((value,rank)=>traits[value]+=order.length===4?(4-rank)/10:1)
    }
    return [traits,Math.max(1,traits.reduce((sum,value)=>sum+value,0))] as const
  })()
  const traitNames=[tr('Communication','沟通'),tr('Discipline','纪律'),tr('Aggression','进取'),tr('Awareness','观察')]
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
  const pool=finished?data.players.filter(row=>(role==='KR'?row.kick>0:role==='PR'?row.punt>0:row.pos===role)&&row.last>=era&&row.years.length>=2):[]
  const matches=pool.map(row=>{
    const intensity=Math.min(1,(row.peak||0)/data.roles[row.pos][1])
    const longevity=Math.min(1,row.years.length/12)
    const participation=Math.min(1,(row.games||0)/(row.years.length*16))
    const production=role==='PR'?Math.min(1,row.punt/100):role==='KR'?Math.min(1,row.kick/100):intensity
    const distance=Math.abs(longevity-(traits[0]+traits[3])/total)+Math.abs(participation-(traits[1]+traits[3])/total)+(row.peak==null?0:Math.abs(production-2*traits[2]/total))
    return {row,distance}
  }).sort((first,second)=>first.distance-second.distance).slice(0,5)
  return <article className={'page'+(focus&&!finished?' dna-focus':'')}>
    <div className="line">
      <h1 className="inline">{tr('Football DNA','橄榄球 DNA')} <InfoTip term="dna"/></h1>
      <div className="actions">
        {!finished&&<button type="button" className="icon" aria-pressed={focus} aria-label={tr('Focus mode','专注模式')} onClick={()=>setFocus(f=>!f)}>{focus?<Minimize2/>:<Maximize2/>}</button>}
        <button className="icon" aria-label={tr('Reset','重置')} onClick={reset}><RotateCcw/></button>
      </div>
    </div>
    {(!focus||finished)&&<section className="panel stack">
      <div className="line"><div className="segments">{[30,50,100].map((size,slot)=><button className={length===size?'selected':''} key={size} onClick={()=>{setLength(size);setIndex(0)}}>{[tr('Express','快速'),tr('Balanced','标准'),tr('Full','完整')][slot]} {size}</button>)}</div>
      <select aria-label="Role" value={override} onChange={event=>{setOverride(event.target.value);setIndex(Math.min(index,10))}}><option value="">{tr('Discover position','自动匹配')}</option>{roles.map(item=><option key={item}>{item}</option>)}</select></div>
      <div className="line"><span>{completed} / {length} · {tr('Saved on this device','已保存在本设备')}</span><label className="inline"><input type="checkbox" checked={auto} onChange={event=>setAuto(event.target.checked)}/>{tr('Auto advance','自动下一题')}</label></div>
      <progress max={length} value={completed}/>
      {completed===length&&!finished&&<button onClick={()=>setIndex(length)}>{tr('View my matches','查看我的匹配')}</button>}
    </section>}
    {finished?<section className="panel stack">
      <div className="line"><h2>{role} · {traitNames[traits.indexOf(Math.max(...traits))]}</h2>
        <select aria-label="Era" value={era} onChange={event=>setEra(Number(event.target.value))}>{[1991,2000,2010,2020].map(season=><option key={season} value={season}>{season}+</option>)}</select>
      </div>
      <div className="dna-radar-grid">
        <TraitRadar traits={traits} total={total} names={traitNames}/>
        <div className="stack">
          {traits.map((value,slot)=><label key={slot}><span className="line"><span>{traitNames[slot]}</span><strong>{pct(value/total)}</strong></span><progress max={total} value={value}/></label>)}
        </div>
      </div>
      <p>{tr('Illustrative comparisons use participation, peak output and longevity, not measured personality or a prediction of ability.','相似球员依据出场、巅峰数据和生涯长度匹配，不代表真实性格或能力预测。')}</p>
      <div className="peer-grid">
        {matches.map(({row})=><button type="button" className="peer-card" key={row.id} onClick={()=>open(row.id)}>
          <Emblem row={row}/>
          <div>
            <strong>{row.name}</strong>
            <small>{row.pos} · {row.first}–{row.last}{row.peak!=null?' · '+fmt(row.peak,1):''}</small>
          </div>
          <TierBadge tier={tierAt(row)} compact/>
        </button>)}
      </div>
      <button onClick={()=>card('Football DNA',role+'   /   '+length,[...traits.map((value,slot)=>traitNames[slot]+'    '+pct(value/total)),matches[0]?.row.name||'—'])}><Download/>{tr('Export scouting card','导出球探卡')}</button>
      <ReviewButton title={tr('Analyze my Football DNA','分析我的橄榄球 DNA')} evidence={{
        task:'quiz',role,roleSource:override?'chosen':'discovered',assignment:assignments[role][lang],length,era,
        traits:Object.fromEntries(traitNames.map((name,slot)=>[name,pct(traits[slot]/total)])),
        comparisons:matches.map(({row})=>({name:row.name,position:row.pos,seasons:row.years.length,metric:data.roles[row.pos][0],peak:row.peak})),
        answers:slots.map(slot=>{
          const item=questionAt(slot)
          return {situation:slot<10?undefined:situations[Math.floor((slot-10)/9)][lang],question:item[lang],
            choicesInOrder:answers[keyFor(slot)].map(choice=>item[2+choice*2+lang])}
        })
      }}/>
      <button onClick={()=>setIndex(0)}>{tr('Review answers','查看答案')}</button>
    </section>:<section className="panel stack">
      <div className="line">
        <span className="tag">{stage?tr('Position discovery','位置发现'):role+' · '+assignments[role][lang]}</span>
        <div className="actions">
          <button type="button" aria-expanded={navOpen} onClick={()=>setNavOpen(o=>!o)}>{fmt(completed)}/{length} {navOpen?<ChevronUp/>:<ChevronDown/>}</button>
          <select aria-label="Question" value={index} onChange={event=>setIndex(Number(event.target.value))}>{slots.map(slot=><option key={slot} value={slot}>{done(slot)?'✓ ':''}{fmt(slot+1)} / {length}</option>)}</select>
        </div>
      </div>
      {navOpen&&<div className="quiz-nav-grid" role="navigation" aria-label={tr('Question navigator','题号导航')}>
        {slots.map(slot=><button type="button" key={slot} className={'quiz-nav-btn'+(done(slot)?' is-done':'')+(slot===index?' is-now':'')} onClick={()=>setIndex(slot)}>{slot+1}</button>)}
      </div>}
      <div className={stage?'':'two'}>
        {!stage&&<Playbook play={play} answer={hoverChoice??selection[0]??-1} role={role}/>}
        <div className="stack">{!stage&&<strong className="gold">{context[lang]}</strong>}<h2>{question[lang]}</h2>
          {ranked(index)&&<p>{tr('Rank all four in order. Click again to remove.','按顺序选择四项，再次点击可取消。')}</p>}
          {[0,1,2,3].map(slot=><button className={'answer '+(selection.includes(slot)?'chosen':'')} key={slot} onMouseEnter={()=>setHoverChoice(slot)} onMouseLeave={()=>setHoverChoice(null)} onFocus={()=>setHoverChoice(slot)} onBlur={()=>setHoverChoice(null)} onClick={()=>choose(slot)}><b>{ranked(index)&&selection.includes(slot)?selection.indexOf(slot)+1:'ABCD'[slot]}</b>{question[2+2*slot+lang]}</button>)}
        </div>
      </div>
      <div className="quiz-keys">
        <span><kbd>A–D</kbd> / <kbd>1–4</kbd> {tr('Select','选择')}</span>
        <span><kbd>←</kbd> / <kbd>→</kbd> {tr('Navigate','切题')}</span>
      </div>
      <div className="line"><button disabled={!index} onClick={()=>setIndex(index-1)}><ArrowLeft/>{tr('Previous','上一题')}</button>
        <button className="primary" onClick={next} disabled={!done(index)}>{index===length-1?tr('Finish','完成'):tr('Next','下一题')}<ArrowRight/></button></div>
    </section>}
  </article>
}
