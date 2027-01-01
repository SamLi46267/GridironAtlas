import {useEffect,useState} from 'react'
import {ChevronRight,Download,ArrowUpRight,RefreshCw} from 'lucide-react'
import {download,Emblem,fmt,label,pct,post,ReviewButton,rosterYears,useAtlas,useFile,Waiting,type Evidence,type Path,type Row} from './data'

type Pick = {name:string;pos:string;school:string;team?:string;pick?:number;id?:string;testing:number|null;firstFive?:number;slot?:number;forty?:number;vertical?:number}
type Club = {dt:string;team:string;player_name:string;gsis_id:string;pos_grp:string;pos_abb:string;pos_slot:string;pos_rank:string}
type DepthData = {depth:Club[];style:Record<number,Record<string,[number,number,Record<string,number>]>>}
type Scores = {mae:number;rmse:number;baseline:number;n:number;brier?:number;coverage?:number;actual?:number;predicted?:number;methods:number[];weights:number[];calibration:number;training:number}
type LabData = {reports:Record<number,Record<string,Record<string,Scores>>>;audit:{year:number;players:number;teams:number;stats:number;unresolved:number;unmatched:number;weekly:number;weeklyUnmatched:number}[];feeds:[string,string,number,string][]}
type Templates = Record<string,{volume:number;age:number;games:number;path:Path}[]>

export function Prospect(){
  const {local,data,cn,tr}=useAtlas()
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
  const peers=draft.value?.filter(row=>row.pos===pos&&row.forty&&row.vertical).sort((first,second)=>{
    const distance=(row:Pick)=>Math.abs((row.forty!-Number(forty))*15)+Math.abs(row.vertical!-Number(vertical))
    return distance(first)-distance(second)
  }).slice(0,3)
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
    <section className="panel stack"><form className="inputs" onSubmit={event=>{event.preventDefault();if(local)evaluate()}} onChange={()=>{setPath(undefined);setAdded(false)}}>
      <label>{tr('Prospect name','姓名')}<input maxLength={65} placeholder={tr('Your prospect','新秀')} value={name} onChange={event=>setName(event.target.value)}/></label>
      <label>{tr('Position','位置')}<select value={pos} onChange={event=>{setPos(event.target.value);setVolume(Math.round(data.roles[event.target.value][1]*.6))}}>{Object.keys(data.roles).map(key=><option key={key}>{key}</option>)}</select></label>
      <label>{tr('Age','年龄')}<input type="number" required min="18" max="55" value={age} onChange={event=>setAge(Number(event.target.value))}/></label>
      <label>{label('active_weeks',cn)}<input type="number" required min="0" max="17" value={games} onChange={event=>setGames(Number(event.target.value))}/></label>
      {metric!=='roster'&&<label>{label(metric,cn)}<input type="number" required min="0" max={scale*3} step="any" value={volume} onChange={event=>setVolume(Number(event.target.value))}/></label>}
      <label>{tr('40-yard dash (s)','40 码跑（秒）')}<input placeholder="4.70" min="3" max="9" type="number" step=".01" value={forty} onChange={event=>setForty(event.target.value)}/></label>
      <label>{tr('Vertical (in)','纵跳（英寸）')}<input placeholder="34" min="5" max="60" type="number" step=".5" value={vertical} onChange={event=>setVertical(event.target.value)}/></label>
      {local&&<button className="primary" disabled={busy}>{tr('Evaluate','评估')}<ChevronRight/></button>}
    </form>
    {forty&&vertical&&<p>{tr('Nearest testing profiles (not model inputs)','体测近似球员（不作为模型输入）')}: {peers?.map(row=>row.name).join(' · ')||'—'}</p>}
    <button disabled={!name.trim()||added||!draft.value||(!!forty&&(+forty<3||+forty>9))||(!!vertical&&(+vertical<5||+vertical>60))} onClick={addProspect}>{added?tr('Added on this device','已保存到本设备'):tr('Save to upcoming board','保存到下届选秀榜')} · {data.latestDraft+1}</button>
    {!local&&template&&<p>{tr('Web estimate · nearest preset, not a live prediction','网页估计 · 使用最接近的预设，并非实时预测')} · {template.age} {tr('years','岁')} · {template.games} {label('active_weeks',cn)} {metric!=='roster'?'· '+fmt(template.volume)+' '+label(metric,cn):''}</p>}
    {(error||templates.error)&&<p role="alert">{tr('Forecast not available. Check the inputs and local edition.','预测不可用，请检查输入与本地服务。')}</p>}
    </section>
    {result&&<section className="panel stack"><h2>{name||tr('Prospect','新秀')} · {pos}</h2>
      <p>{tr('Expected roster seasons · next 10','未来十年预计在册赛季')} · {fmt(rosterYears(result),1)} · {tr('Ranges assume roster presence.','区间以在册为条件。')}</p>
      <div className="tablewrap" tabIndex={0}><table><thead><tr>{[tr('Year','年份'),label('active_weeks',cn)+' · P10 / 50 / 90',...(metric!=='roster'?[label(metric,cn)+' · P10 / 50 / 90']:[]),tr('Roster','留队概率')].map(item=><th key={item}>{item}</th>)}</tr></thead><tbody>{data.horizons.map(year=>{
        const row=result[year-1]
        return <tr key={year}><td>+{year}</td><td>{row.slice(1,4).map(value=>fmt(value,1)).join(' / ')}</td>{metric!=='roster'&&<td>{row[5]==null?'—':row.slice(4,7).map(value=>fmt(value,1)).join(' / ')}</td>}<td>{pct(row[0])}</td></tr>
      })}</tbody></table></div>
      <ReviewButton evidence={{name,pos,age,games,volume,metric,result}}/></section>}
  </article>
}

function manualClass(year:number):Pick[]{
  try{return JSON.parse(localStorage.getItem('atlas-class-'+year)||'[]')}catch{return []}
}

export function Draft(){
  const {data,tr,go,open}=useAtlas()
  const [year,setYear]=useState(data.boards[0])
  const [pos,setPos]=useState('')
  const [query,setQuery]=useState('')
  const [reveal,setReveal]=useState(false)
  const [club,setClub]=useState('')
  const teams=useFile<DepthData>('teams')
  const styles=teams.value?.style[year-1]
  const usage=styles?.[club]?.[2]
  const capital=data.capital[year]||data.capital[data.latestDraft]
  const {value,error}=useFile<Pick[]>('draft-'+Math.min(year,data.boards[0]))
  const upcoming=year>data.latestDraft
  const manual=upcoming?manualClass(year):[]
  const pending=year>data.boards[0]&&!manual.length
  const filtered=(year>data.boards[0]?manual:value?.concat(manual))?.filter(row=>(!pos||row.pos===pos)&&row.name.toLowerCase().includes(query.toLowerCase()))
  if(!reveal)filtered?.sort((left,right)=>(right.testing??-1)-(left.testing??-1)||left.name.localeCompare(right.name))
  return <article className="page">
    <h1>{tr('Draft board','选秀榜')}</h1>
    <p>{tr('Testing rank uses only the 40-yard dash and vertical jump relative to the same position up to the selected year. Not a career grade.','体测排名仅使用所选年份及之前同位置的 40 码跑和纵跳表现，不代表生涯评级。')}</p>
    <section className="panel stack"><div className="actions">
      <select aria-label={tr('Draft year','选秀年份')} value={year} onChange={event=>{setYear(Number(event.target.value));setReveal(false);setClub('')}}>
        <option value={data.latestDraft+1}>{data.latestDraft+1} · {tr('Upcoming','即将到来')}</option>
        {data.boards.filter(season=>season<=data.latestDraft).map(season=><option key={season}>{season}</option>)}
      </select>
      <select aria-label="Position" value={pos} onChange={event=>setPos(event.target.value)}><option value="">{tr('All positions','全部位置')}</option>{Object.keys(data.roles).map(item=><option key={item}>{item}</option>)}</select>
      <input placeholder={tr('Search class','搜索新秀')} value={query} onChange={event=>setQuery(event.target.value)}/>
      {styles&&<select aria-label={tr('Team fit','球队适配')} value={club} onChange={event=>setClub(event.target.value)}><option value="">{tr('Team fit','球队适配')}</option>{Object.keys(styles).sort().map(name=><option key={name}>{name}</option>)}</select>}
      {!upcoming?<button className={reveal?'chosen':''} onClick={()=>setReveal(!reveal)}>{reveal?tr('Hide outcomes','隐藏结果'):tr('Reveal outcomes','显示选秀结果')}</button>:<button onClick={()=>go('prospect')}>{tr('Add prospect','添加新秀')}</button>}
    </div>
    {pending?<div className="empty"><h3>{tr('Awaiting open prospect data','等待公开新秀数据')}</h3><p>{tr('This class has no verified records yet. Evaluate a prospect manually.','此届暂无已验证名单。可手动评估新秀。')}</p><button onClick={()=>go('prospect')}>{tr('Custom prospect','自定义新秀')}<ArrowUpRight/></button></div>:!filtered?<Waiting error={error}/>:<>
      <p>{fmt(filtered.length)} {tr('records · Missing tests are unranked. Manual entries use the latest drafted class as reference. Slot baseline is median roster years in the first five seasons of nearby picks from older classes.','条记录 · 体测缺失不排名，手动录入参考最近一届。顺位基准为往届相邻顺位前五季在册年数中位数。')}</p>
      <p>{tr('Position value: median pick in the previous five classes with at least five selections. Lower means earlier.','位置价值：前五届至少五次入选的同位置顺位中位数，越低越靠前。')}
        {usage&&(' '+club+' · '+(year-1)+' · '+tr('Fit proxy: positional share of pass attempts (QB) or carries plus targets (backs and receivers) per offensive play. Not a player grade.','适配参考：每档进攻中该位置的传球出手（四分卫）或冲球及接球目标占比，不代表个人能力。'))}</p>
      <div className="tablewrap" tabIndex={0}><table><thead><tr>{[tr('Player','球员'),tr('Pos','位置'),tr('College','学校'),tr('40 yd','40 码'),tr('Vertical','纵跳'),tr('Test %ile','体测百分位'),tr('Position value','位置价值'),...(usage?[club+' '+tr('usage','使用率')]:[]),...(reveal?[tr('Pick','顺位'),tr('Club','球队'),tr('Years','年数'),tr('Slot baseline','顺位基准'),tr('Years vs. slot','超出基准年数')]:[])].map(title=><th key={title}>{title}</th>)}</tr></thead><tbody>
        {filtered.map((row,index)=><tr key={index}><td>{reveal&&row.id?<button className="text" onClick={()=>open(row.id!)}>{row.name}</button>:row.name}</td><td>{row.pos}</td><td>{row.school||'—'}</td><td>{fmt(row.forty,2)}</td><td>{fmt(row.vertical,1)}</td><td className="gold">{fmt(row.testing)}</td><td>{fmt(capital[row.pos],1)}</td>{usage&&<td>{pct(usage[row.pos])}</td>}
          {reveal&&<><td>{fmt(row.pick)}</td><td>{row.team||'—'}</td><td>{fmt(row.firstFive)}</td><td>{fmt(row.slot,1)}</td><td>{row.firstFive!=null&&row.slot!=null?fmt(row.firstFive-row.slot,1):'—'}</td></>}</tr>)}
      </tbody></table></div></>}
    </section>
  </article>
}

export function Depth(){
  const {tr,find,open,current,data,local}=useAtlas()
  const {value,error}=useFile<DepthData>('teams')
  const [team,setTeam]=useState(current.last===data.end?current.team:'KC')
  const [changes,setChanges]=useState<Record<string,number>>({})
  if(!value)return <Waiting error={error}/>
  const roster=value.depth.filter(entry=>entry.team===team)
  const groups=[...new Set(roster.map(entry=>entry.pos_grp))]
  const ratio=value.style[data.end][team]
  const origin=value.style[data.end][current.team]
  const relevant=['QB','RB','WR','TE','FB'].includes(current.pos)&&current.last===data.end
  const compatibility=relevant&&origin&&ratio?Math.max(0,1-Math.abs(origin[0]-ratio[0])*2-Math.abs(origin[1]-ratio[1])*.05):null
  return <article className="page">
    <div className="line"><h1>{tr('Depth charts','阵容深度表')}</h1><select aria-label="Team" value={team} onChange={event=>{setTeam(event.target.value);setChanges({})}}>{[...new Set(value.depth.map(row=>row.team))].sort().map(club=><option key={club}>{club}</option>)}</select></div>
    <p>{tr('Snapshot','数据日期')} · {roster[0]?.dt.slice(0,10)} · {tr('Last listed team approximates team totals for traded players.','转队球员数据归入最后列出的球队，结果为估计值。')}</p>
    <section className="panel stack"><div className="line"><h2>{current.name} → {team}</h2><button onClick={()=>open(current.id)}>{tr('Profile','球员档案')}</button></div>
      <div className="summary"><div><small>{tr('Pass rate','传球比率')}</small><strong>{pct(ratio?.[0])}</strong></div><div><small>{tr('Yards / target','每次目标码数')}</small><strong>{fmt(ratio?.[1],2)}</strong></div>
        <div><small>{tr('Scheme similarity','体系相似度')}</small><strong>{pct(compatibility)}</strong></div></div>
      <p>{tr('Offensive fit proxy: compares pass rate and yards per target with the selected player’s latest offense. Not a performance grade. Defense and older roles lack equivalent evidence.','进攻适配参考值：与球员当前球队的传球比例和每次目标码数比较，并非实力评级。防守和旧赛季暂无同等证据。')}</p>
      {local&&<div className="line"><p>{tr('Adjust rank to model a share of opportunities by position. Ability is unchanged.','调整排名估计各位置的机会份额，不改变实力。')}</p><button onClick={()=>setChanges({})}><RefreshCw/>{tr('Reset','重置')}</button></div>}
    </section>
    {groups.map(group=>{
      const groupRows=roster.filter(row=>row.pos_grp===group)
      const id=(row:Club)=>row.player_name+row.pos_abb+row.pos_slot+group
      const rank=(row:Club)=>changes[id(row)]??(Number(row.pos_rank)||1)
      return <section className="panel stack" key={group}><h2>{group}</h2><div className="tablewrap"><table><thead><tr><th>{tr('Role','位置')}</th><th>{tr('Player','球员')}</th><th>{tr('Rank','排名')}</th><th>{tr('Opportunity proxy','机会占比估算')}</th></tr></thead><tbody>{groupRows.map((row,index)=>{
        const weight=groupRows.filter(other=>other.pos_abb===row.pos_abb&&other.pos_slot===row.pos_slot).reduce((total,peer)=>total+1/rank(peer),0)
        return <tr key={index}><td>{row.pos_abb}</td><td>{find.has(row.gsis_id)?<button className="text" onClick={()=>open(row.gsis_id)}>{row.player_name}</button>:row.player_name}</td><td>{local?<select aria-label={row.player_name} value={rank(row)} onChange={event=>setChanges({...changes,[id(row)]:Number(event.target.value)})}>{Array.from({length:Math.max(8,rank(row))},(_,slot)=><option key={slot}>{slot+1}</option>)}</select>:rank(row)}</td><td>{pct(1/rank(row)/weight)}</td></tr>
      })}</tbody></table></div></section>
    })}
  </article>
}

function Score({scores,title}:{scores:Scores|undefined;title:string}){
  const {data,tr}=useAtlas()
  if(!scores)return <section className="panel"><h2>{title}</h2><p>{tr('Insufficient observations for this target.','此指标观测数据不足。')}</p></section>
  return <section className="panel stack"><h2>{title}</h2>
    <div className="summary">{Object.entries({N:scores.n,MAE:scores.mae,RMSE:scores.rmse,[tr('Baseline MAE','基准 MAE')]:scores.baseline}).map(([name,value])=><div key={name}><small>{name}</small><strong>{fmt(value,3)}</strong></div>)}</div>
    <p>{scores.coverage!=null?tr('80% interval coverage: ','80% 区间实际覆盖率：')+pct(scores.coverage):'Brier: '+fmt(scores.brier,4)+' · '+tr('Predicted / observed ','预测 / 实际 ')+pct(scores.predicted)+' / '+pct(scores.actual)}</p>
    <p>{tr('Live component weights · Holdout component MAE','当前模型权重 · 测试集组件 MAE')} · {tr('Training / calibration','训练 / 校准')} {fmt(scores.training)} / {fmt(scores.calibration)}</p>
    {(scores.training<35||scores.calibration<35)&&<p>{tr('Sparse role: shared estimates or residual ranges are pooled across positions.','该位置样本稀少，使用跨位置共享估计或残差区间。')}</p>}
    {data.methods.map((method,index)=><div className="weight" key={method}><span>{method}</span><progress max={1} value={scores.weights[index]}/><span>{pct(scores.weights[index])}</span><span>{fmt(scores.methods[index],3)}</span></div>)}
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
  return <article className="page">
    <div className="line"><h1>{tr('Model lab','模型实验室')}</h1>
      <div className="actions"><select aria-label="Position" value={pos} onChange={event=>setPos(event.target.value)}>{Object.keys(data.roles).map(key=><option key={key}>{key}</option>)}</select>
      <select aria-label="Horizon" value={horizon} onChange={event=>setHorizon(Number(event.target.value))}>{data.horizons.map(year=><option key={year} value={year}>{year}{tr('Y','年')}</option>)}</select></div></div>
    <p>{tr('Held-out replay','样本外回测')} · {data.trainingEnd-horizon} → {data.trainingEnd} · {tr('Training labels precede the two calibration seasons. Lower error is better. Last repeats the previous observation or uses the age curve if missing.','训练标签早于两个校准赛季。误差越小越好；Last 沿用上季数值，缺失时使用年龄曲线。')}</p>
    <p>{tr('Inputs: age, observed experience, active game weeks, roster status, position, current and prior production, and evidence availability. Weekly ACT status excludes byes and is not proof of snaps.','输入：年龄、在册经历、比赛周激活次数、名单状态、位置、当前和过去产量及数据可用性。激活次数排除轮空周，并非实际出场。')}</p>
    <Score title={tr('Roster retention','留队概率')} scores={report.roster[pos]}/>
    <Score title={label('active_weeks',cn)} scores={report.workload[pos]}/>
    {data.roles[pos][0]!=='roster'&&<Score title={label(data.roles[pos][0],cn)} scores={report.production[pos]}/>}
    <section className="panel stack"><div className="line"><h2>{tr('Career replay','生涯回测')} · {rows.length}</h2><input value={query} onChange={event=>setQuery(event.target.value)} placeholder={tr('Find a player','搜索球员')}/></div>
      {!replay.value?<Waiting error={replay.error}/>:<div className="tablewrap replay" tabIndex={0}><table><thead><tr>{[tr('Player','球员'),tr('Stay %','留队率'),tr('Stayed','留队结果'),tr('Weeks forecast','激活周预测'),tr('Weeks observed','激活周实际'),tr('Production forecast','产量预测'),tr('Production observed','产量实际')].map(name=><th key={name}>{name}</th>)}</tr></thead><tbody>{rows.map(([key,line])=><tr key={key}>
        <td><button className="text" onClick={()=>open(key)}>{find.get(key)?.name}</button></td><td>{pct(line[1])}</td><td>{line[2]?tr('Yes','是'):tr('No','否')}</td><td>{fmt(line[5],1)}</td><td>{fmt(line[6],1)}</td><td>{fmt(line[3],1)}</td><td>{fmt(line[4],1)}</td>
      </tr>)}</tbody></table></div>}
      <ReviewButton evidence={{horizon,pos,report:report.roster[pos],sample:rows.slice(0,20)}}/>
    </section>
    <details className="panel"><summary>{tr('Data coverage and sources','数据覆盖与来源')}</summary><div className="tablewrap" tabIndex={0}><table><thead><tr>{[tr('Season','赛季'),tr('Players','球员'),tr('Teams','球队'),tr('Stats','统计'),tr('Weekly coverage','周名单覆盖'),tr('Fallback IDs','临时 ID'),tr('Unmatched stats','未匹配统计'),tr('Unmatched weekly','未匹配周名单')].map(title=><th key={title}>{title}</th>)}</tr></thead><tbody>{value.audit.map(row=><tr key={row.year}><td>{row.year}</td><td>{row.players}</td><td>{row.teams}</td><td>{row.stats||'—'}</td><td>{row.weekly||'—'}</td><td>{row.unresolved}</td><td>{row.unmatched}</td><td>{row.weeklyUnmatched}</td></tr>)}</tbody></table></div>
    {value.feeds.map(([name,url,count,date])=><p key={name}><a href={url}>{name}</a> · {fmt(count)} · {date.slice(0,10)}</p>)}</details>
  </article>
}

export function Agent({evidence}:{evidence:Evidence}){
  const {tr,current,data}=useAtlas()
  const packet=JSON.stringify({snapshot:data.version,...(Object.keys(evidence).length?evidence:{player:current})},null,2)
  const [model,setModel]=useState('')
  const [prompt,setPrompt]=useState(tr('Review this football projection. Distinguish observations from estimates and explain uncertainty.','请评估以下球员预测，区分实际数据和估计值，并说明不确定性。'))
  const [result,setResult]=useState('')
  const [busy,setBusy]=useState(false)
  async function run(){
    setBusy(true)
    try{setResult((await post<{review:string}>('review',{evidence:packet,model,prompt})).review)}
    catch{setResult(tr('Ollama unavailable. Verify the installed model name or export the packet.','无法访问 Ollama，请检查模型名或导出证据。'))}finally{setBusy(false)}
  }
  return <article className="page"><h1>{tr('AI agent','AI 助手')}</h1>
    <p>{tr('Independent local review. Your model weights and forecasts never change. Export to use another agent.','独立本地分析，不修改任何预测或模型权重。也可导出给其他助手。')}</p>
    <section className="panel stack"><label>{tr('Instructions','分析指令')}<textarea maxLength={2000} rows={4} value={prompt} onChange={event=>setPrompt(event.target.value)}/></label>
      <details><summary>{tr('Evidence','证据包')}</summary><pre>{packet}</pre></details>
      <div className="actions"><input placeholder={tr('Installed Ollama model','已安装的 Ollama 模型名')} value={model} onChange={event=>setModel(event.target.value)}/>
        <button className="primary" disabled={!model||!prompt||busy} onClick={run}>{busy?'…':tr('Review locally','本地分析')}</button>
        <button onClick={()=>download('scouting.json','data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify({prompt,evidence:JSON.parse(packet)},null,2)))}><Download/>{tr('Export packet','导出证据包')}</button></div>
      {result&&<pre>{result}</pre>}
    </section>
  </article>
}
