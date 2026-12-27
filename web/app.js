import { defaults, plan, parse, time, amapUri, routes, blockedBy } from './engine.js'
import { installTour } from './tour.js'
const $=s=>document.getElementById(s)
const icon=n=>'<svg aria-hidden="true" class="ico"><use href="icons.svg#'+n+'"></use></svg>'
const escape=s=>String(s).replace(/[<>&"']/g,c=>'&#'+c.charCodeAt(0)+';')
const fmt=x=>Number(x).toLocaleString('zh-CN')
const text=(n,v)=>$(n).textContent=v, html=(n,v)=>$(n).innerHTML=v
const click=(n,fn)=>$(n).onclick=fn
document.querySelectorAll('[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i))
let c=defaults(), p, map, polygon=[], progress=0, speed=1, playing=false, frame, prevTime, drawing=false, resetting=false, toastTimer, requestId=0
const service=await fetch('./api/config', { signal: AbortSignal.timeout(6000) }).then(r=>r.json()).catch(()=>({}))
const modal=$('modal')
function toast(message,duration=3400){
  clearTimeout(toastTimer);text('toast',message);$('toast').hidden=false
  toastTimer=setTimeout(()=>$('toast').hidden=true,duration)
}
function modalShow(title,body,size=''){
  pause()
  modal.className=size; html('modalTitle',title);html('modalContent',body)
  if(!modal.open)modal.showModal()
  $('modalContent').scrollTop=0
}
click('close',()=>modal.close())
modal.onclick=e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()}}
modal.onclose=()=>html('modalContent','')
const letter=l=>'<span class="letter" style="--color:'+l.color+'">'+l.id+'</span>'
const lotName=l=>l.name.replace('停车场','')
const used=l=>l.enabled&&!l.blocked
const mission=()=>[c.cars+' 辆库存',c.drivers+' 名司机',c.shuttles+' 辆接驳车',time(c.start)+' – '+time(c.end)].join('  ·  ')
function source(){
  const kinds=[...new Set(c.lots.map(l=>l.source))]
  return kinds.length!==1?'混合路线':kinds[0]==='模拟'?'模拟路线':kinds[0]
}
function recalc(){
  pause()
  for(const l of c.lots)l.blocked=polygon.length>2&&blockedBy([c.origin.coord,...l.path,l.coord],polygon)
  p=plan(c)
  for(const k of ['cars','drivers','shuttles','budget'])$(k).value=c[k]
  $('cars').style.width=String(c.cars).length+'ch'
  $('start').value=time(c.start);$('end').value=time(c.end)
  const duration=c.end-c.start
  text('hours',(duration>=60?Math.floor(duration/60)+' 小时 ':'')+(duration%60?duration%60+' 分钟':''))
  text('seats','可用 '+p.capacity+' 个车位')
  html('lots',c.lots.map(l=>'<div class="lot '+(used(l)?'':'off')+'">'+letter(l)+'<div><button class="name" data-edit="'+l.id+'">'+l.name+icon('chevron-right')+'</button><div class="meta '+(l.blocked?'danger':'')+'">'+(l.blocked?'风险区阻断':l.capacity+' 车位 · ¥'+l.price+'/辆 · '+l.minutes+' 分钟')+'</div></div><button role="switch" class="switch" aria-label="启用'+l.name+'" aria-checked="'+l.enabled+'" data-lot="'+l.id+'"></button></div>').join(''))
  html('dist',p.lots.map(l=>'<div class="distribution" style="--color:'+l.color+'"><span class="dot"></span><button class="place" data-focus="'+l.id+'">'+l.name+'</button><div class="bar"><span style="width:'+100*l.moved/Math.max(1,l.capacity)+'%"></span></div><b>'+l.moved+' 辆</b></div>').join(''))
  text('moved',p.moved);text('rate',p.rate);$('arc').setAttribute('stroke-dasharray',p.rate+' 100')
  text('gap',p.left?'仍有 '+p.left+' 辆待安排':'全部可按时转移');$('gap').classList.toggle('ok',!p.left)
  text('cost','¥'+fmt(p.cost));text('finish',p.moved?time(p.finish):'—')
  text('source',source());$('source').classList.toggle('online',source().startsWith('高德'))
  text('adText',p.suggestion);text('adTitle',!p.left?'转移目标可达':p.extraDrivers?'增援建议':p.capacity<c.cars?'车位不足':'调度建议')
  let action,fn
  if(p.extraDrivers){const n=p.extraDrivers;action='采纳建议，增加 '+n+' 名司机';fn=()=>{c.drivers+=n;recalc();toast('已增派 '+n+' 名司机，预计转移 '+p.moved+' 辆')}}
  else if(!p.left){action='查看完整调度计划';fn=()=>report(false)}
  else if(!c.shuttles){action='安排 1 辆接驳车';fn=()=>{c.shuttles=1;recalc()}}
  else if(p.minCost!=null&&c.budget<p.minCost){action='调整预算至 ¥'+fmt(p.minCost);fn=()=>{c.budget=p.minCost;recalc()}}
  else if(p.capacity<c.cars){action='核验备用地址';fn=geo}
  else{action='试算多一组人车';fn=()=>{c.drivers=Math.min(1000,c.drivers+7);c.shuttles=Math.min(100,c.shuttles+1);recalc();toast('已试算增派 7 名司机、1 辆接驳车')}}
  html('boost',action+icon('arrow-right'));click('boost',fn)
  html('ticks',Array.from({length:5},(_,i)=>'<span>'+time(c.start+duration*i/4)+'</span>').join(''))
  $('incident').hidden=!!polygon.length;$('clear').hidden=!polygon.length
  $('mapHint').hidden=!polygon.length||drawing
  if(polygon.length){const excluded=c.lots.filter(l=>l.blocked).map(l=>l.id);text('mapHint',excluded.length?'模拟积水 · 已排除 '+excluded.join('、')+' 线，按新条件重排':'模拟积水 · 未与现有线路相交')}
  renderTime(0)
}
function renderTime(value){
  progress=Math.max(0,Math.min(1,value))
  const t=c.start+progress*(c.end-c.start)
  let total=0
  const projected=p.lots.map(l=>{
    const trips=[];let count=0
    for(const b of p.batches){
      if(b.lotId!==l.id)continue
      if(b.arrive<=t)count+=b.count
      else if(b.depart<=t)trips.push((t-b.depart)/(b.arrive-b.depart))
    }
    total+=count
    return {...l,count:!progress&&!playing?l.moved:count,trips:progress>0?trips:[]}
  })
  map.update(projected);map.progress(progress)
  text('clock',time(Math.floor(t)))
  html('counter','已抵达 <b>'+total+'</b> / '+c.cars+' 辆')
  $('timeline').value=progress*1000
  $('timeline').style.setProperty('--fill',progress*100+'%')
}
function pause(){
  cancelAnimationFrame(frame);playing=false
  html('play',icon('play')+(progress>0&&progress<1?'继续推演':'开始推演'))
}
function tick(now){
  if(!playing)return
  if(now-prevTime>=32){
    renderTime(progress+(now-prevTime)*speed/32000)
    prevTime=now
  }
  if(progress>=1){pause();toast('推演结束 · '+p.moved+' 辆抵达，'+p.left+' 辆未转移');return}
  frame=requestAnimationFrame(tick)
}
click('play',()=>{
  if(playing){pause();return}
  if(!p.moved){toast('当前无可执行批次，请先调整资源。');return}
  if(progress>=1)renderTime(0)
  playing=true;prevTime=performance.now()
  html('play',icon('pause')+'暂停推演');frame=requestAnimationFrame(tick)
})
click('speed',()=>{speed=speed===8?1:speed*2;html('speed',speed+'×'+icon('chevron-right'))})
click('rewind',()=>{renderTime(0);pause()})
$('timeline').oninput=e=>{renderTime(+e.target.value/1000);pause()}
map=window.createRainMap($('map'),{
  key:service.jsKey,securityJsCode:service.securityJsCode,
  onSelect:id=>{if(c.lots.some(l=>l.id===id))editLot(id)},
  onMode:mode=>{
    if(mode==='amap')return
    drawing=mode==='drawing';$('draw').classList.toggle('hot',drawing)
    html('draw',icon(drawing?'x':'vector-square')+(drawing?'取消绘制':'绘制风险区'))
    $('mapHint').hidden=drawing||!polygon.length
  },
  onError:toast,
  onBlock:(ids,poly)=>{
    polygon=poly
    if(resetting)return
    const before=p?.moved||0
    recalc()
    toast((poly.length?'风险区已更新':'风险区已清除')+' · 预计按时转移 '+before+' → '+p.moved+' 辆')
  }
})
click('draw',()=>{pause();drawing?map.cancel():map.draw()})
function applyFlood(){
  const path=c.lots[0].path
  const [x,y]=path[Math.floor(path.length*.57)]
  map.setPolygon([[x-.0025,y-.0016],[x-.0022,y+.001],[x+.0003,y+.0022],[x+.0032,y+.0008],[x+.0024,y-.0018],[x-.0003,y-.0021]])
}
click('incident',applyFlood)
click('clear',()=>map.clear())
click('overview',()=>{map.fit();if(drawing)map.cancel()})
async function syncPaths(quiet=false){
  const op=++requestId
  const button=$('sync');button.disabled=true;html('sync',icon('refresh-cw')+'正在算路…')
  const next=await routes(c,polygon)
  if(op!==requestId)return
  const before=p.moved
  c.lots=c.lots.map(l=>{
    const r=next.lots.find(q=>q.id===l.id)
    return {...r,enabled:l.enabled,capacity:l.capacity,price:l.price}
  })
  recalc();map.fit()
  button.disabled=false;html('sync',icon('refresh-cw')+'同步千舆路线')
  if(quiet)return next.notice
  if(!service.qianyu&&!service.web){showRoutes();return}
  toast(next.notice+' 预计转移 '+before+' → '+p.moved+' 辆',4800)
}
click('sync',()=>syncPaths())
function reset(silent=false){
  requestId++;$('sync').disabled=false;html('sync',icon('refresh-cw')+'同步千舆路线')
  resetting=true;map.clear();map.fit();resetting=false
  c=defaults();$('reply').hidden=true;$('prompt').value='';speed=1
  html('speed','1×'+icon('chevron-right'))
  recalc();if(!silent)toast('已恢复厦门演练初始条件')
}
click('reset',()=>reset())
function updateField(k){
  const field=$(k)
  if(k==='start'||k==='end'){
    const [h,m]=field.value.split(':').map(Number);const t=h*60+m
    if(!Number.isFinite(t)||(k==='end'?t<=c.start:t>=c.end)){field.value=time(c[k]);toast('截止时间要晚于开始时间');return}
    c[k]=t
  }else c[k]=Math.max(+field.min,Math.min(+field.max,Math.floor(+field.value)))
  recalc()
}
for(const k of ['cars','drivers','shuttles','budget','start','end']){
  $(k).onchange=()=>updateField(k)
  $(k).onkeydown=e=>{if(e.key==='Enter')$(k).blur()}
}
$('cars').onclick=e=>e.target.select()
document.querySelectorAll('[data-for]').forEach(el=>el.onclick=()=>{const k=el.dataset.for;$(k).value=c[k]+Number(el.dataset.step);updateField(k)})
$('lots').onclick=e=>{
  const b=e.target.closest('button');if(!b)return
  if(b.dataset.lot){const l=c.lots.find(m=>m.id===b.dataset.lot);l.enabled=!l.enabled;recalc()}
  else if(b.dataset.edit)editLot(b.dataset.edit)
}
$('dist').onclick=e=>{if(e.target.dataset.focus)map.focus(e.target.dataset.focus)}
function editLot(id){
  const l=c.lots.find(v=>v.id===id)
  modalShow(letter(l)+l.name,'<div class="formset"><p>'+l.source+' · '+l.km+' km · 单程 '+l.minutes+' 分钟'+(l.blocked?' · 当前风险区阻断':'')+'</p><label>可用车位（个）<input id="capacity" type="number" min="0" max="10000" value="'+l.capacity+'"></label><label>每辆停车费（元）<input type="number" min="0" max="100000" id="price" value="'+l.price+'"></label><div class="line"><button class="outline" id="review">'+icon('route')+'高德路线复核</button><button class="primary" id="saveLot">应用并重算</button></div></div>','small')
  click('review',()=>showRoutes(id))
  click('saveLot',()=>{
    if(['capacity','price'].some(k=>!$(k).value||!$(k).checkValidity())){toast('请填写有效的非负整数');return}
    l.price=+$('price').value;l.capacity=+$('capacity').value;modal.close();recalc()
  })
}
function runCommand(s){
  if(!s.trim()){toast('请输入资源数量、时间或停车场指令');return}
  if(/重置|恢复默认/.test(s)){reset();return}
  const nc=parse(s,c)
  if(nc.end<=nc.start||nc.end>1439||!nc.cars){toast('请检查库存和当日转移时间窗');return}
  if(JSON.stringify(nc)===JSON.stringify(c)&&!/[司机辆人分时点元车]/.test(s)){toast('试试“增加 2 名司机”或“停用 A 停车场”');return}
  const prev=p.moved;c=nc;recalc()
  $('prompt').value='';toast('已按指令重算 · 预计转移 '+prev+' → '+p.moved+' 辆')
}
document.querySelectorAll('[data-command]').forEach(b=>b.onclick=()=>runCommand(b.dataset.command))
click('send',()=>runCommand($('prompt').value))
$('prompt').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();runCommand($('prompt').value)}}
function geo(){
  modalShow(icon('search')+'千舆 · 候选地址核验','<p>输入厦门市内的地点或地址。核验坐标后，可从库存中心发起高德驾车路线复核。</p><div class="inline searchbar"><input id="address" value="火炬园地铁站" maxlength="60" aria-label="待核验的厦门地址"><button class="primary" id="lookup">核验地址</button></div><div id="geores"><small>仅核对地理位置，不代表场地开放、有余位或适宜停放。</small></div>','medium')
  $('address').onkeydown=e=>{if(e.key==='Enter')$('lookup').click()}
  click('lookup',async()=>{
    const target=$('geores'),q=$('address').value.trim()
    if(!q)return
    target.textContent='正在请求高德千舆…'
    $('lookup').disabled=true
    try{
      const data=await fetch('./api/geo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({address:q}),signal:AbortSignal.timeout(10000)}).then(r=>r.json())
      if(!target.isConnected)return
      if(!data.ok){target.textContent=data.notice;return}
      target.innerHTML='<div class="found"><b>'+escape(data.address)+'</b><p>'+escape(data.district)+' · '+escape(data.level)+' · GCJ-02</p><strong>'+data.coord.join(' , ')+'</strong><div class="line"><small>来源：高德千舆 · geo</small><button id="see" class="outline">查看抵达路线 '+icon('arrow-up-right')+'</button></div></div>'
      click('see',()=>showRoutes('',{name:q,coord:data.coord}))
    }catch{target.textContent='查询暂时不可用，请检查网络和千舆服务配置。'}
    finally{if(target.isConnected)$('lookup').disabled=false}
  })
}
click('geo',geo)
function showRoutes(id='A',candidate=null){
  const l=candidate||c.lots.find(x=>x.id===id)
  const point=p=>p.coord.join(',')+','+p.name
  const query=new URLSearchParams({from:point(c.origin),to:point(l),type:'car',policy:'1',platform:'pc',src:'BeforeRain'})
  const url='https://www.amap.com/ssr/embed/dir?'+query
  const tabs=candidate?'<b>'+escape(l.name)+'</b>':c.lots.map(t=>'<button data-route="'+t.id+'" class="'+(t.id===id?'chosen':'')+'">'+letter(t)+t.name+'</button>').join('')
  modalShow(icon('route')+'高德地图 · 驾车路线复核','<div class="tabs">'+tabs+'</div><iframe class="amap" title="高德嵌入路线" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen src="'+escape(url)+'"></iframe><div class="line routefooter"><a class="inline" href="'+escape(amapUri(c.origin,l))+'" target="_blank" rel="noopener">高德地图打开'+icon('external-link')+'</a>'+(candidate?'':'<label>复核单程 <input id="manualTime" type="number" value="'+l.minutes+'" min="1" max="720"> 分钟</label><button id="manual" class="primary">回填重算</button>')+'<button id="routeClose" class="outline">关闭</button></div><small>高德独立算路，不包含沙盘积水区。若内嵌地图未显示，可在高德地图中打开。</small>','wide')
  document.querySelectorAll('[data-route]').forEach(b=>b.onclick=()=>showRoutes(b.dataset.route))
  click('routeClose',()=>modal.close())
  if(!candidate)click('manual',()=>{
    const field=$('manualTime')
    if(!field.value||!field.reportValidity())return
    l.minutes=+field.value;l.source='人工复核';modal.close();recalc();toast('已更新 '+l.id+' 线单程时间，路径保持不变')
  })
}
click('routes',()=>showRoutes())
function batchRows(){
  return p.batches.map((b,i)=>[i+1,'第 '+b.team+' 组',time(b.depart),c.lots.find(l=>l.id===b.lotId).name,b.count,time(b.arrive),b.back<1440?time(b.back):'次日 '+time(b.back-1440)])
}
const columns=['批次','接驳组','出发','目的地','车辆数','抵达','预计返场']
const table=(head,rows)=>'<table><thead><tr>'+head.map(t=>'<th>'+escape(t)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(t=>'<td>'+escape(t)+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
function report(isReport){
  const overview='<div class="reportcap"><small>BEFORERAIN &nbsp; / &nbsp; 厦门 · 湖里库存中心</small><h2>'+p.moved+' 辆可按时抵达，'+p.left+' 辆待安排</h2>'+mission()+'</div>'
  const summary='<div class="summary"><span>完成率 <b>'+p.rate+'%</b></span><span>预计停车费 <b>¥'+fmt(p.cost)+'</b></span><span>执行批次 <b>'+p.batches.length+'</b></span><span>末批抵达 <b>'+(p.moved?time(p.finish):'—')+'</b></span></div>'
  const body=isReport?overview+summary+table(['接收停车场','路线来源','里程','单程','分配 / 车位','停车费'],p.lots.map(l=>[l.name,l.source,l.km+' km',l.minutes+' 分钟',l.blocked?'风险区阻断':l.enabled?l.moved+' / '+l.capacity:'已停用','¥'+fmt(l.price*l.moved)]))+'<p class="notebox">'+p.suggestion+'</p><p>预算 ¥'+fmt(c.budget)+'，按每辆接驳车最多 7 名移车司机、交接 2 分钟计算。该结果为演练建议，不代表现场可通行或实际可用车位。</p>':'<p>'+mission()+' · 共 '+p.batches.length+' 批</p><div class="scrolltable">'+table(columns,batchRows())+'</div>'
  modalShow(icon(isReport?'file-text':'clipboard-list')+(isReport?'雨前防损 · 调度报告':'车辆转移 · 批次计划'),body+'<div class="line foot"><button id="switchReport" class="outline">'+(isReport?'查看批次明细':'查看调度报告')+'</button><div class="inline"><button id="print" class="outline">打印 / PDF</button><button id="download" class="primary">'+icon('download')+'导出 CSV</button></div></div>','wide')
  click('switchReport',()=>report(!isReport));click('download',download);click('print',()=>window.print())
}
function download(){
  const rows=[['BeforeRain 雨前防损调度沙盘 · 厦门演练'],[mission()],['预计按时转移',p.moved,'未转移',p.left,'预计停车费',p.cost,'预算',c.budget],['场地','路线来源','公里','单程分钟','分配','容量','单价','状态'],...p.lots.map(l=>[l.name,l.source,l.km,l.minutes,l.moved,l.capacity,l.price,l.blocked?'阻断':l.enabled?'可用':'停用']),['风险区 GCJ-02',JSON.stringify(polygon)],[p.suggestion],[],columns,...batchRows()]
  const csv=rows.map(row=>row.map(cell=>'"'+String(cell).replaceAll('"','""')+'"').join(',')).join('\r\n')
  const a=document.createElement('a')
  a.download='BeforeRain-厦门调度批次.csv';a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'}))
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),8000)
}
click('report',()=>report(true));click('detail',()=>report(false));click('batches',()=>report(false))
click('help',()=>modalShow(icon('circle-help')+'操作说明','<div class="guide"><h3>01　设置作业条件</h3><p>直接修改库存、司机、接驳车、预算和时间。点停车场名称改容量与单价，用开关停用场地。指令框支持“增派 4 名司机”“停用 A”“预算改为 4500 元”等本地规则，无需上传库存数据。</p><h3>02　让路线参与计算</h3><p>初始为厦门模拟路网。同步千舆路线会拉取三组起终点的驾车距离、预计时长和折线。单程用时向上取整到分钟。也可用高德路线复核窗口手工回填时长。</p><h3>03　演练风险与增援</h3><p>点击模拟积水，或在地图逐点画区后确认。重算会从原始库存重新排程，不延续上一轮批次。分别测试六种启发式策略，依次优先转移量、低费用、早抵达，不保证全局最优。画区仅剔除相交路线，不等于实时路况。</p><h3>04　播放与交接</h3><p>推演前标签为计划分配，开始后为已抵达数量。每批按一辆接驳车、最多 7 名移车司机、往返等时和 2 分钟交接计；接驳专职司机另计。导出 CSV 交给复核人。</p><p class="notebox">演练坐标、车位、价格和灾情均为示例。使用前需核实场地、道路、天气和人员安全。千舆服务：'+(service.qianyu?'已配置':'未配置，可在服务端 .env 中设置 QIANYU_API_KEY')+'。</p></div>','medium'))
recalc()

installTour({
  getPlan:()=>p, getConfig:()=>c,
  reset:()=>reset(true),
  change:command=>{c=parse(command,c); recalc()},
  sync:service.qianyu||service.web ? ()=>syncPaths(true) : null,
  flood:applyFlood, showReport:()=>report(true),
  closeOverlay:()=>{if(drawing)map.cancel(); $('toast').hidden=true},
  play:()=>{if(!playing)$('play').click()}
})
