import {lazy, Suspense, useState, useEffect, useMemo, useRef} from 'react'
import {createRoot} from 'react-dom/client'
import {UsersRound, Columns3, UserRoundPlus, ListOrdered, Network, Fingerprint, ChartNoAxesCombined, Bot, Search, X, Menu, Globe2, ChevronRight, Database, PanelLeft, Check, Settings} from 'lucide-react'
import {Context,read,fmt,Emblem,TierBadge,tierAt,Waiting,type Atlas,type View,type Evidence,type Row,type UrlPatch} from './data'
import {Player, Compare} from './players'
import './style.css'

const Draft = lazy(()=>import('./tools').then(m=>({default:m.Draft})))
const Depth = lazy(()=>import('./tools').then(m=>({default:m.Depth})))
const Lab = lazy(()=>import('./tools').then(m=>({default:m.Lab})))
const Prospect = lazy(()=>import('./tools').then(m=>({default:m.Prospect})))
const FootballDNA = lazy(()=>import('./dna').then(m=>({default:m.FootballDNA})))
const Agent = lazy(()=>import('./agent').then(m=>({default:m.Agent})))

const sections = [
  ['player','Player explorer','球员库',UsersRound],
  ['compare','Compare arena','球员对比',Columns3],
  ['prospect','Custom prospect','自定义新秀',UserRoundPlus],
  ['draft','Draft board','选秀榜',ListOrdered],
  ['teams','Depth charts','球队阵容',Network],
  ['dna','Football DNA','橄榄球 DNA',Fingerprint],
  ['lab','Model lab','模型实验室',ChartNoAxesCombined],
  ['agent','AI workspace','AI 工作台',Bot]
] as const

const themes=[
  ['war','Dark War-Room','战术室'],['slate','Soft Slate','柔和石板'],['pine','Sideline Pine','场边松绿'],
  ['blue','Pacific Blue','太平洋蓝'],['night','After Hours','深夜紫'],['rock','Red Rock','红岩'],
  ['day','Daylight','日光白'],['paper','Playbook Paper','战术纸'],['ice','Glacier','冰川蓝'],
  ['carbon','High Contrast','高对比'],['turf','Sunday Turf','草场绿']
]
const savedTheme=localStorage.getItem('atlas-theme')
document.documentElement.dataset.theme=themes.find(([key])=>key===savedTheme)?.[0]||'war'
const savedDensity=localStorage.getItem('atlas-density')==='compact'?'compact':'comfortable'
document.documentElement.dataset.density=savedDensity
const savedMotion=(():'on'|'reduced'=>{
  const stored=localStorage.getItem('atlas-motion')
  if(stored==='reduced'||stored==='on')return stored
  return typeof matchMedia!=='undefined'&&matchMedia('(prefers-reduced-motion: reduce)').matches?'reduced':'on'
})()
document.documentElement.dataset.motion=savedMotion

const validViews = new Set<View>(sections.map(entry=>entry[0]))

function replaceUrl(params:URLSearchParams){
  try{
    const qs=params.toString()
    history.replaceState(null,'',qs?'?'+qs:location.pathname)
  }catch{
    // Ignore history API restrictions in sandboxed frames
  }
}

function App({data,local}:{data:Atlas;local:boolean}){
  const [cn,setCN]=useState(localStorage.getItem('atlas-language')==='zh')
  const tr=(en:string,zh:string)=>cn?zh:en
  const initialParams=useMemo(()=>new URLSearchParams(location.search),[])
  const rawView=initialParams.get('view') as View|null
  const initialView:View=rawView&&validViews.has(rawView)?rawView:'player'
  const initialTeam=useMemo(()=>{
    const raw=initialParams.get('team')?.trim().toUpperCase()
    return raw&&/^[A-Z]{2,3}$/.test(raw)?raw:undefined
  },[initialParams])
  const initialYear=useMemo(()=>{
    const raw=initialParams.get('year')
    const parsed=raw?Number(raw):NaN
    return Number.isInteger(parsed)&&parsed>=1991&&parsed<=data.end+2?parsed:undefined
  },[initialParams,data.end])
  const [view,setView]=useState<View>(initialView)
  const [menu,setMenu]=useState(false)
  const [dialog,setDialog]=useState<'search'|'help'|'settings'|null>(null)
  const [theme,setTheme]=useState(document.documentElement.dataset.theme!)
  const [density,setDensity]=useState<'comfortable'|'compact'>(savedDensity)
  const [units,setUnits]=useState<'us'|'metric'>(localStorage.getItem('atlas-units')==='metric'?'metric':'us')
  const [motion,setMotion]=useState<'on'|'reduced'>(savedMotion)
  const [photos,setPhotos]=useState(localStorage.getItem('atlas-photos')!=='off')
  const box=useRef<HTMLDialogElement>(null)
  const resultsRef=useRef<HTMLDivElement>(null)
  const [query,setQuery]=useState('')
  const [activeIdx,setActiveIdx]=useState(0)
  const find=useMemo(()=>new Map(data.players.map(row=>[row.id,row])),[data])
  const leaders=useMemo(()=>[...data.players].sort((left,right)=>right.last-left.last || tierAt(right).level-tierAt(left).level || (tierAt(right).percentile??-1)-(tierAt(left).percentile??-1) || (right.value??-1)/(data.roles[right.pos][1])-(left.value??-1)/data.roles[left.pos][1] || left.name.localeCompare(right.name)),[data])
  const requested=initialParams.get('player')
  const [id,setId]=useState(requested && find.has(requested)?requested:(leaders.find(row=>row.name==='Patrick Mahomes')||leaders[0]).id)
  const current=find.get(id)!
  const [compareIds,setCompareIds]=useState<string[]>(()=>{
    const raw=initialParams.get('players')
    if(!raw)return []
    return [...new Set(raw.split(',').map(item=>item.trim()).filter(item=>find.has(item)))].slice(0,3)
  })
  const [capture,setCapture]=useState<{id:number;evidence:Evidence}|undefined>(()=>
    initialView==='agent'?{id:0,evidence:{task:'style',player:current.name,position:current.pos,team:current.team,unit:current.unit,playerId:current.id}}:undefined
  )
  function syncUrl(patch:UrlPatch){
    const params=new URLSearchParams(location.search)
    const nextView=patch.view??view
    if(nextView==='player'){
      params.delete('view')
      params.delete('players')
      const nextPlayer=patch.player===undefined?id:patch.player
      if(nextPlayer)params.set('player',nextPlayer)
      else params.delete('player')
    }else{
      params.set('view',nextView)
      if(patch.player!==undefined){
        if(patch.player)params.set('player',patch.player)
        else params.delete('player')
      }
      if(nextView==='compare'){
        const list=patch.players===undefined?compareIds:patch.players
        if(list&&list.length)params.set('players',list.join(','))
        else params.delete('players')
      }else if(patch.players===null){
        params.delete('players')
      }else if(patch.players&&patch.players.length){
        params.set('players',patch.players.join(','))
      }
    }
    if(patch.year!==undefined){
      if(patch.year==null||patch.year==='')params.delete('year')
      else params.set('year',String(patch.year))
    }
    if(patch.team!==undefined){
      if(patch.team==null||patch.team==='')params.delete('team')
      else params.set('team',patch.team)
    }
    replaceUrl(params)
  }
  function updateCompareIds(next:string[]){
    const clean=[...new Set(next.filter(item=>find.has(item)))].slice(0,3)
    setCompareIds(clean)
    if(view==='compare')syncUrl({view:'compare',players:clean.length?clean:null})
  }
  function go(page:View){
    if(page==='agent'&&!capture)setCapture(previous=>previous??{id:0,evidence:{task:'style',player:current.name,position:current.pos,team:current.team,unit:current.unit,playerId:current.id}})
    setView(page)
    setMenu(false)
    setDialog(null)
    if(page==='player')syncUrl({view:'player',player:id,players:null,year:null,team:null})
    else if(page==='compare')syncUrl({view:'compare',player:null,players:compareIds.length?compareIds:null,year:null,team:null})
    else syncUrl({view:page,player:null,players:null,year:null,team:null})
    window.scrollTo({top:0,behavior:'instant'})
  }
  function open(player:string){
    if(!find.has(player))return
    setId(player)
    setView('player')
    setMenu(false)
    setDialog(null)
    syncUrl({view:'player',player,players:null,year:null,team:null})
    window.scrollTo({top:0,behavior:'instant'})
  }
  function compare(player:string){
    const next=[...new Set([player,...compareIds])].slice(0,3)
    setCompareIds(next)
    setView('compare')
    setMenu(false)
    setDialog(null)
    syncUrl({view:'compare',player:null,players:next,year:null,team:null})
    window.scrollTo({top:0,behavior:'instant'})
  }
  function review(evidence:Evidence){setCapture(previous=>({id:(previous?.id||0)+1,evidence}));go('agent')}
  function search(){setQuery('');setActiveIdx(0);setDialog('search')}
  useEffect(()=>{
    document.documentElement.dataset.theme=theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content',getComputedStyle(document.documentElement).getPropertyValue('--bg').trim())
    localStorage.setItem('atlas-theme',theme)
    localStorage.setItem('atlas-photos',photos?'on':'off')
  },[theme,photos])
  useEffect(()=>{
    document.documentElement.dataset.density=density
    localStorage.setItem('atlas-density',density)
  },[density])
  useEffect(()=>{
    localStorage.setItem('atlas-units',units)
  },[units])
  useEffect(()=>{
    document.documentElement.dataset.motion=motion
    localStorage.setItem('atlas-motion',motion)
  },[motion])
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
  useEffect(()=>{if(dialog){box.current?.showModal();if(dialog==='search')box.current?.querySelector('input')?.focus()}else box.current?.close()},[dialog])
  const trimmed=query.toLowerCase().trim()
  const filtered=dialog==='search'?leaders.filter(row=>(row.name+' '+row.team+' '+row.pos).toLowerCase().includes(trimmed)):[]
  const matches=filtered.slice(0,30)
  useEffect(()=>{
    if(dialog!=='search')return
    const btn=resultsRef.current?.querySelector<HTMLButtonElement>(`[data-idx="${activeIdx}"]`)
    btn?.scrollIntoView({block:'nearest'})
  },[activeIdx,dialog])
  function handleSearchKey(event:React.KeyboardEvent<HTMLInputElement>){
    if(event.key==='ArrowDown'){
      event.preventDefault()
      if(matches.length)setActiveIdx(i=>(i+1)%matches.length)
    }else if(event.key==='ArrowUp'){
      event.preventDefault()
      if(matches.length)setActiveIdx(i=>(i-1+matches.length)%matches.length)
    }else if(event.key==='Enter'&&matches.length){
      event.preventDefault()
      open((matches[activeIdx]||matches[0]).id)
    }
  }
  const section=sections.find(entry=>entry[0]===view)!
  return <Context.Provider value={{data,local,photos,cn,units,tr,find,current,open,go,review,compare,initialTeam,initialYear,syncUrl}}>
    {menu&&<button className="scrim" aria-label="Close" onClick={()=>setMenu(false)}/>}
    <aside className={menu?'rail shown':'rail'}>
      <button className="brand" onClick={()=>go('player')}><img src={new URL('../mark.svg',import.meta.url).href} alt=""/><span>Gridiron<b>Atlas</b></span></button>
      <nav>{sections.map(([key,en,zh,Icon],index)=><div key={key}>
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
        <button className="icon" onClick={()=>setDialog('settings')} aria-label={tr('Settings','设置')} title={tr('Settings','设置')}><Settings/></button>
      </header>
      {view!=='agent'&&<div key={view} className="view-stage">
        {view==='player'&&<Player leaders={leaders}/>}
        {view==='compare'&&<Compare ids={compareIds} setIds={updateCompareIds} players={leaders}/>}
        {view!=='player'&&view!=='compare'&&<Suspense fallback={<Waiting/>}>
          {view==='draft'&&<Draft/>}
          {view==='teams'&&<Depth/>}
          {view==='lab'&&<Lab/>}
          {view==='prospect'&&<Prospect/>}
          {view==='dna'&&<FootballDNA/>}
        </Suspense>}
      </div>}
      {capture&&<div hidden={view!=='agent'} className="view-stage"><Suspense fallback={<Waiting/>}><Agent key={capture.id} evidence={capture.evidence}/></Suspense></div>}
    </main>
    <dialog ref={box} aria-labelledby="dialog-title" onClose={()=>setDialog(null)} onClick={event=>{if(event.target===box.current)setDialog(null)}}>
      <div className="modal">
        <div className="line"><h2 id="dialog-title">{dialog==='search'?tr('Find a player','搜索球员'):dialog==='settings'?tr('Settings','设置'):tr('Data & sources','数据与来源')}</h2><button className="icon" aria-label={tr('Close','关闭')} onClick={()=>setDialog(null)}><X/></button></div>
        {dialog==='settings'?<>
          <h3>{tr('Theme','主题')}</h3>
          <div className="palette">{themes.map(([key,en,zh])=><button key={key} aria-pressed={theme===key} onClick={()=>setTheme(key)}>
            <span className="swatch" data-theme={key} aria-hidden="true"><i/><i/><i/></span>{tr(en,zh)}{theme===key&&<Check/>}
          </button>)}</div>
          <div className="two" style={{gap:12}}>
            <div className="stack" style={{gap:8}}>
              <h3>{tr('Density','显示密度')}</h3>
              <div className="segments" role="group" aria-label={tr('Density','显示密度')}>
                <button type="button" className={density==='comfortable'?'selected':''} aria-pressed={density==='comfortable'} onClick={()=>setDensity('comfortable')}>{tr('Comfortable','舒适')}</button>
                <button type="button" className={density==='compact'?'selected':''} aria-pressed={density==='compact'} onClick={()=>setDensity('compact')}>{tr('Compact','紧凑')}</button>
              </div>
            </div>
            <div className="stack" style={{gap:8}}>
              <h3>{tr('Measurement units','计量单位')}</h3>
              <div className="segments" role="group" aria-label={tr('Measurement units','计量单位')}>
                <button type="button" className={units==='us'?'selected':''} aria-pressed={units==='us'} onClick={()=>setUnits('us')}>{tr('US (ft/in, lb)','英制 (ft/in, lb)')}</button>
                <button type="button" className={units==='metric'?'selected':''} aria-pressed={units==='metric'} onClick={()=>setUnits('metric')}>{tr('Metric (cm, kg)','公制 (cm, kg)')}</button>
              </div>
            </div>
          </div>
          <div className="stack" style={{gap:8}}>
            <h3>{tr('Motion','动态效果')}</h3>
            <div className="segments" role="group" aria-label={tr('Motion','动态效果')}>
              <button type="button" className={motion==='on'?'selected':''} aria-pressed={motion==='on'} onClick={()=>setMotion('on')}>{tr('Real-time','实时动画')}</button>
              <button type="button" className={motion==='reduced'?'selected':''} aria-pressed={motion==='reduced'} onClick={()=>setMotion('reduced')}>{tr('Reduced','减弱动画')}</button>
            </div>
          </div>
          <label className="inline"><input type="checkbox" checked={photos} onChange={event=>setPhotos(event.target.checked)}/>{tr('Show player photos','显示球员照片')}</label>
          <p>{tr('Photos load from the NFL image service. Turn them off to use team graphics instead.','照片由 NFL 图片服务提供，关闭后显示球队图标。')}</p>
        </>:dialog==='search'?<>
          <div className="field">
            <Search/>
            <input placeholder={tr('Name, team or position','球员、球队或位置')} value={query} onChange={event=>{setQuery(event.target.value);setActiveIdx(0)}} onKeyDown={handleSearchKey}/>
            {query&&<button type="button" className="field-clear" aria-label={tr('Clear search','清除搜索')} onClick={()=>{setQuery('');setActiveIdx(0)}}><X/></button>}
          </div>
          <div className="line" style={{fontSize:12,color:'var(--muted)'}}>
            <span>{fmt(filtered.length)} {tr('matches','个匹配结果')}{filtered.length>matches.length?` (${tr('showing top','显示前')} ${matches.length})`:''}</span>
          </div>
          <div className="results" ref={resultsRef}>{matches.map((row:Row,index)=>{
            const statPreview=row.value!=null?fmt(row.value):row.years.length?row.years.length+' '+tr('yrs','季'):''
            return <button key={row.id} data-idx={index} className={index===activeIdx?'search-active':''} onMouseEnter={()=>setActiveIdx(index)} onClick={()=>open(row.id)}>
              <Emblem row={row}/>
              <span className="search-player">{row.name}<small>{row.pos} · {row.team} · {row.last}</small><TierBadge tier={tierAt(row)} compact/></span>
              {statPreview&&<span className="search-stat">{statPreview}</span>}
              {row.id===id&&<Check/>}
            </button>
          })}
          {!matches.length&&<p>{tr('No matching players','未找到球员')}</p>}</div>
          <div className="search-footer">
            <span><kbd>↑</kbd><kbd>↓</kbd> {tr('Navigate','切换')}</span>
            <span><kbd>Enter</kbd> {tr('Open','打开')}</span>
            <span><kbd>Esc</kbd> {tr('Close','关闭')}</span>
          </div>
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
