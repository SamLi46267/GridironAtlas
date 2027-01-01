import {useState, useEffect, useMemo, useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {UsersRound, Columns3, UserRoundPlus, ListOrdered, Network, Fingerprint, ChartNoAxesCombined, Bot, Search, X, Menu, Globe2, ChevronRight, Database, PanelLeft, Check, CircleHelp} from 'lucide-react'
import {Context,read,fmt,Emblem,type Atlas,type View,type Evidence,type Row} from './data'
import {Player, Compare} from './players'
import {Draft,Depth,Lab,Prospect,Agent} from './tools'
import {FootballDNA} from './dna'
import './style.css'

const sections = [
  ['player','Player explorer','球员库',UsersRound],
  ['compare','Compare arena','球员对比',Columns3],
  ['prospect','Custom prospect','自定义新秀',UserRoundPlus],
  ['draft','Draft board','选秀榜',ListOrdered],
  ['teams','Depth charts','球队阵容',Network],
  ['dna','Football DNA','橄榄球 DNA',Fingerprint],
  ['lab','Model lab','模型实验室',ChartNoAxesCombined],
  ['agent','AI agent','AI 助手',Bot]
] as const

function App({data,local}:{data:Atlas;local:boolean}){
  const [cn,setCN]=useState(localStorage.getItem('atlas-language')==='zh')
  const tr=(en:string,zh:string)=>cn?zh:en
  const [view,setView]=useState<View>('player')
  const [menu,setMenu]=useState(false)
  const [dialog,setDialog]=useState<'search'|'help'|null>(null)
  const box=useRef<HTMLDialogElement>(null)
  const [query,setQuery]=useState('')
  const [evidence,setEvidence]=useState<Evidence>({})
  const find=useMemo(()=>new Map(data.players.map(row=>[row.id,row])),[data])
  const leaders=useMemo(()=>[...data.players].sort((left,right)=>right.last-left.last || (right.value??-1)/(data.roles[right.pos][1])-(left.value??-1)/data.roles[left.pos][1] || left.name.localeCompare(right.name)),[data])
  const requested=new URLSearchParams(location.search).get('player')
  const [id,setId]=useState(requested && find.has(requested)?requested:(leaders.find(row=>row.name==='Patrick Mahomes')||leaders[0]).id)
  const current=find.get(id)!
  const [compareIds,setCompareIds]=useState<string[]>([])
  function go(page:View){
    setView(page)
    setMenu(false)
    setDialog(null)
    window.scrollTo({top:0,behavior:'instant'})
  }
  function open(player:string){
    if(!find.has(player))return
    setId(player)
    history.replaceState(null,'','?player='+encodeURIComponent(player))
    go('player')
  }
  function compare(player:string){
    setCompareIds(previous=>[...new Set([player,...previous])].slice(0,3))
    go('compare')
  }
  function review(input:Evidence){setEvidence(input);go('agent')}
  function search(){setQuery('');setDialog('search')}
  useEffect(()=>{
    document.documentElement.lang=cn?'zh-CN':'en'
    localStorage.setItem('atlas-language',cn?'zh':'en')
  },[cn])
  useEffect(()=>{
    function shortcut(event:KeyboardEvent){
      if((event.metaKey||event.ctrlKey)&&event.key.toLowerCase()==='k'){event.preventDefault();search()}
      if(event.key==='Escape')setMenu(false)
    }
    window.addEventListener('keydown',shortcut)
    return ()=>window.removeEventListener('keydown',shortcut)
  },[])
  useEffect(()=>{if(dialog){box.current?.showModal();box.current?.querySelector('input')?.focus()}else box.current?.close()},[dialog])
  const matches=dialog==='search'?leaders.filter(row=>(row.name+' '+row.team+' '+row.pos).toLowerCase().includes(query.toLowerCase().trim())).slice(0,30):[]
  const section=sections.find(entry=>entry[0]===view)!
  return <Context.Provider value={{data,local,cn,tr,find,current,open,go,review,compare}}>
    {menu&&<button className="scrim" aria-label="Close" onClick={()=>setMenu(false)}/>}
    <aside className={menu?'rail shown':'rail'}>
      <button className="brand" onClick={()=>go('player')}><img src={new URL('../mark.svg',import.meta.url).href} alt=""/><span>Gridiron<b>Atlas</b></span></button>
      <nav>{sections.map(([key,en,zh,Icon],index)=>key==='agent'&&!local?null:<div key={key}>
        {index===0&&<small>{tr('Workspace','工作区')}</small>}
        {index===3&&<small>{tr('Scouting','球探工具')}</small>}
        {index===6&&<small>{tr('Research','研究')}</small>}
        <button className={view===key?'selected':''} aria-current={view===key?'page':undefined} onClick={()=>go(key)} title={tr(en,zh)}><Icon/><span>{tr(en,zh)}</span>{key==='compare'&&compareIds.length>0&&<b>{compareIds.length}</b>}</button>
      </div>)}</nav>
      <footer><button onClick={()=>setDialog('help')}><Database/><span>{tr('Data & sources','数据与来源')}</span></button>
        <div className="edition"><i/>{local?tr('Local edition','本地版'):tr('Web edition','网页版')}</div>
      </footer>
    </aside>
    <main>
      <header className="topbar">
        <button className="mobile icon" aria-label="Menu" onClick={()=>setMenu(true)}><Menu/></button>
        <div className="crumb"><PanelLeft/><ChevronRight/><strong>{tr(section[1],section[2])}</strong></div>
        <button className="quick" onClick={search}><Search/>{tr('Search players…','搜索球员…')}<kbd>Ctrl K</kbd></button>
        <button className="lang" onClick={()=>setCN(!cn)}><Globe2/>{cn?'EN':'中文'}</button>
        <button className="icon help" onClick={()=>setDialog('help')} aria-label={tr('About','关于')}><CircleHelp/></button>
      </header>
      {view==='player'&&<Player leaders={leaders}/>}
      {view==='compare'&&<Compare ids={compareIds} setIds={setCompareIds} players={leaders}/>}
      {view==='draft'&&<Draft/>}
      {view==='teams'&&<Depth/>}
      {view==='lab'&&<Lab/>}
      {view==='prospect'&&<Prospect/>}
      {view==='dna'&&<FootballDNA/>}
      {local&&view==='agent'&&<Agent evidence={evidence}/>}
    </main>
    <dialog ref={box} onClose={()=>setDialog(null)} onClick={event=>{if(event.target===box.current)setDialog(null)}}>
      <div className="modal">
        <div className="line"><h2>{dialog==='search'?tr('Find a player','搜索球员'):tr('Data & sources','数据与来源')}</h2><button className="icon" aria-label="Close" onClick={()=>setDialog(null)}><X/></button></div>
        {dialog==='search'?<>
          <input placeholder={tr('Name, team or position','球员、球队或位置')} value={query} onChange={event=>setQuery(event.target.value)} onKeyDown={event=>{if(event.key==='Enter'&&matches.length)open(matches[0].id)}}/>
          <div className="results">{matches.map((row:Row)=><button key={row.id} onClick={()=>open(row.id)}><Emblem row={row}/>{row.name}<span>{row.pos} · {row.last}</span>{row.id===id&&<Check/>}</button>)}
          {!matches.length&&<p>{tr('No matching players','未找到球员')}</p>}</div>
        </>:<>
          <p>{fmt(data.players.length)} {tr('player records','球员记录')} · 1991–{data.end} · {tr('regular seasons','常规赛')}</p>
          <p>{tr('Derived from nflverse season and weekly rosters, player records, Lee Sharpe’s schedules, nflfastR statistics, depth charts and Pro Football Reference draft, Combine and snap records via nflverse. Normalized, aggregated and modeled by GridironAtlas.','数据来源：nflverse 赛季和每周阵容、球员资料、Lee Sharpe 赛程、nflfastR 数据、球队深度表和经由 nflverse 提供的 Pro Football Reference 选秀、体测与上场档数。GridironAtlas 整理、汇总并建模。')}</p>
          <p><a href="https://nflverse.com/data.html" target="_blank" rel="noreferrer">nflverse</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></p>
          <p>{tr('Dash = unavailable. Older seasons have less detail. Roster retention includes reserve and development roles. Archived profiles use a modern model; use Model Lab for time-separated replays.','横线代表缺失，早期赛季数据较少。留队概率包括储备及训练阵容。历史档案使用现代模型，按时间回测请前往模型实验室。')}</p>
          <p>{tr('Independent project, not affiliated with the NFL.','独立项目，与 NFL 无隶属关系。')}</p>
          <button onClick={()=>go('lab')}>{tr('Inspect data and validation','数据与验证')}</button>
        </>}
      </div>
    </dialog>
  </Context.Provider>
}

const root=createRoot(document.getElementById('root')!)
root.render(<div className="loading">Gridiron<b>Atlas</b></div>)
const local=['127.0.0.1','localhost'].includes(location.hostname)?fetch('/api/edition').then(response=>response.json()).then(body=>body.local===true).catch(()=>false):false
Promise.all([read<Atlas>('index'),local]).then(([data,isLocal])=>root.render(<App data={data} local={isLocal}/>)).catch(()=>root.render(<p className="empty">Player data unavailable. Run build.py, then open the site over HTTP. · 请先生成数据并启动服务。</p>))
