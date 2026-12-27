// BeforeRain｜坐标为 GCJ-02，经度在前。样例点、路网、容量及停车价格均为演练参数。
const origin = [118.1425,24.5098]
const catalogue = [
  ['A','火炬园停车场','#5057eb',110,18,5,2.8,
    [origin,[118.1421,24.5115],[118.1352,24.5129],[118.1311,24.5148],[118.1293,24.5185],[118.1289,24.5213],[118.1233,24.5224]]],
  ['B','五缘湾停车场','#00a88c',120,20,7,4.2,
    [origin,[118.1433,24.5069],[118.1513,24.5055],[118.153,24.5108],[118.1561,24.5141],[118.1564,24.5196],[118.1627,24.5198],[118.1664,24.5211],[118.1672,24.5247]]],
  ['C','湖边水库停车场','#ee872c',120,16,8,3.9,
    [origin,[118.1406,24.5038],[118.1391,24.5015],[118.1385,24.4982],[118.1479,24.4966],[118.1538,24.4969],[118.1587,24.4958],[118.1627,24.4937]]],
]
export function defaults() {
  return {
    cars:300, drivers:15, shuttles:3, budget:6000, start:840, end:1080,
    origin:{name:'湖里库存中心',coord:[...origin]},
    lots:catalogue.map(([id,name,color,capacity,price,minutes,km,path])=>({
      id,name,color,capacity,price,minutes,km,coord:[...path.at(-1)],path:path.map(p=>[...p]),
      enabled:true,blocked:false,source:'模拟',
    })),
  }
}

export function time(mins) {
  const t=Math.round(mins)
  return [Math.floor(t/60), t%60].map(n=>String(n).padStart(2,'0')).join(':')
}
export function amapUri(from,to) {
  const point=p=>p.coord.join(',')+','+encodeURIComponent(p.name)
  return 'https://uri.amap.com/navigation?from='+point(from)+'&to='+point(to)+'&mode=car&policy=0&src=BeforeRain&callnative=0'
}

const limit=(v,max=1e6,min=0)=>Math.min(max,Math.max(min,Math.floor(Number(v)||0)))
const SEATS=7
// 接驳车辆自带专职驾驶员，每车最多带回七名移车司机；固定编组，部分满载时仍整组同行。
function simulate(c, policy) {
  const n=Math.min(c.shuttles,c.drivers)
  const teams=Array.from({length:n},(_,i)=>({
    id:i+1, ready:c.start, size:Math.min(SEATS,Math.floor(c.drivers/n)+(i<c.drivers%n?1:0))
  }))
  const lots=c.lots.map(l=>({...l,moved:0}))
  const batches=[]
  let moved=0,cost=0,finish=c.start
  while (moved<c.cars) {
    let team=null
    for(const t of teams) if(!team || t.ready<team.ready || (t.ready===team.ready && t.size>team.size)) team=t
    if(!team || team.ready>=c.end) break
    const depart=team.ready
    let choice=null
    for(const lot of lots) {
      const {capacity,price,minutes}=lot
      if(!lot.enabled || lot.blocked || depart+minutes>c.end) continue
      const count=Math.min(team.size,c.cars-moved,capacity-lot.moved,price?Math.floor((c.budget-cost)/price):Infinity)
      if(count<=0) continue
      const utilization=lot.moved/capacity
      // 不足一组的余位需要同样的周转时间。均衡策略保护较短路线在窗口末段的可用容量。
      const rank=(depart===c.start && lot.moved ? 1e6 : 0)+[
        (2*minutes+2)/count,
        price+0.1*minutes/count,
        (2*minutes+2)*(1+utilization)/count,
        (2*minutes+2)*(price+1)/count,
        -minutes*count,
        ((team.id-1)%lots.length===lots.indexOf(lot)?0:1000)+(2*minutes+2)/count,
      ][policy]
      if(!choice || rank<choice.rank) choice={lot,count,rank}
    }
    if(!choice) break
    const {lot,count}=choice
    const arrive=depart+lot.minutes
    team.ready=arrive+2+lot.minutes
    batches.push({lotId:lot.id,count,depart,arrive,back:team.ready,team:team.id})
    lot.moved+=count
    cost+=count*lot.price
    moved+=count
    finish=Math.max(finish,arrive)
  }
  const left=c.cars-moved
  const rate=c.cars ? Math.min(left?99:100, Math.round(moved/c.cars*100)) : 0
  return {moved,left,rate,cost,finish,batches,lots}
}

function select(c) {
  return [0,1,2,3,4,5].map(p=>simulate(c,p))
    .sort((a,b)=>b.moved-a.moved || a.cost-b.cost || a.finish-b.finish)[0]
}
// 在同一小组内交错中间批次，分散站点到达压力。首尾不动，中间周转总时长不变。
function spreadLoads(p) {
  const queues=new Map()
  const byId=new Map(p.lots.map(l=>[l.id,l]))
  for(const b of p.batches) {
    if(!queues.has(b.team)) queues.set(b.team,[])
    queues.get(b.team).push(b)
  }
  for(const [id,queue] of queues) {
    if(queue.length<4) continue
    const middle=queue.slice(1,-1)
    const lanes=p.lots.map(l=>middle.filter(b=>b.lotId===l.id))
    let t=queue[0].back
    let cursor=id%lanes.length
    while(lanes.some(l=>l.length)) {
      const b=lanes[cursor].shift()
      cursor=(cursor+1)%lanes.length
      if(!b) continue
      const minutes=byId.get(b.lotId).minutes
      b.depart=t
      b.arrive=t+minutes
      b.back=t+minutes*2+2
      t=b.back
    }
  }
  p.batches.sort((a,b)=>a.depart-b.depart || a.team-b.team)
}

export function plan(config) {
  const c={cars:limit(config.cars,10000), drivers:limit(config.drivers,1000),
    shuttles:limit(config.shuttles,100), start:limit(config.start,1440),
    end:limit(config.end,1440), budget:limit(config.budget,1e9),
    lots:config.lots.map(l=>({...l,capacity:limit(l.capacity),minutes:limit(l.minutes,1440,1),price:limit(l.price)}))}
  const p=select(c)
  spreadLoads(p)
  const available=c.lots.filter(l=>l.enabled&&!l.blocked&&l.capacity>0)
  const capacity=available.reduce((a,b)=>a+b.capacity,0)
  let demand=c.cars,minCost=0
  for(const l of available.sort((a,b)=>a.price-b.price)) {
    const take=Math.min(demand,l.capacity)
    minCost+=take*l.price
    demand-=take
  }
  p.extraDrivers=p.left?null:0
  p.capacity=capacity
  p.minCost=demand ? null : minCost
  if(!c.cars) p.suggestion='请先设置待转移的库存车辆数量。'
  else if(!p.left) p.suggestion='预计 '+time(p.finish)+' 全部抵达，距截止还剩 '+(c.end-p.finish)+' 分钟。请在出发前复核车位与通行条件。'
  else if(c.start>=c.end) p.suggestion='截止时间须晚于出发时间，请调整作业窗口。'
  else if(!available.length) p.suggestion='没有可用停车场。请确认风险范围或启用其他场地。'
  else if(!c.shuttles) p.suggestion='请至少安排 1 辆接驳车，将移车司机接回库存中心。'
  else if(capacity<c.cars) p.suggestion='可用车位仅 '+capacity+' 个，至少缺 '+demand+' 个。仅增加司机无法补齐，请先协调新增车位。'
  else if(minCost>c.budget) p.suggestion='全部转移的停车费至少为 '+minCost+' 元，请先增加 '+(minCost-c.budget)+' 元预算。'
  else {
    // 用最快往返周期给出司机数下界；只跳过理论上都来不及的配置。
    const fastest=Math.min(...available.map(l=>l.minutes))
    const cycles=1+Math.floor((c.end-c.start-fastest)/(2*fastest+2))
    const lower=cycles>0 ? Math.ceil(c.cars/cycles) : Infinity
    for(let d=Math.max(c.drivers+1,lower); d<=Math.min(c.shuttles*SEATS,c.cars); d++) {
      if(!select({...c,drivers:d}).left) {p.extraDrivers=d-c.drivers;break}
    }
    if(p.extraDrivers) p.suggestion='增派 '+p.extraDrivers+' 名司机至 '+(c.drivers+p.extraDrivers)+' 名，按当前条件预计可全部按时转移。'
    else if(c.end-c.start<fastest) p.suggestion='当前窗口短于最短单程用时，请延长演练窗口。'
    else p.suggestion='仅增加司机无法补齐 '+p.left+' 辆缺口。请同步增加接驳车和司机，或调整演练窗口。'
  }
  return p
}

// 可解释的本地中文指令解析器，不依赖外部大模型，也不上传库存输入。
function toNumber(word) {
  const digits='零一二三四五六七八九'
  const units={'十':10,'百':100,'千':1000,'万':10000}
  const s=word.replaceAll('两','二').replaceAll('〇','零')
  if(!/[十百千万]/.test(s)) return [...s].map(d=>digits.indexOf(d)).join('')
  let total=0,section=0,d=0
  for(const char of s) {
    if(char==='万') {total+=(section+d||1)*10000;section=d=0}
    else if(units[char]) {section+=(d||1)*units[char];d=0}
    else d=digits.indexOf(char)
  }
  return String(total+section+d)
}
export function parse(text,config=defaults()) {
  const str=String(text).slice(0,1000).normalize('NFKC').toUpperCase().replace(/\s|(?<=\d),(?=\d{3}(?:\D|$))/g,'')
    .replace(/(\d+(?:\.\d+)?)(千|万)/g,(_,n,u)=>String(Math.round(+n*(u==='千'?1000:10000))))
    .replaceAll('五缘湾','B')
    .replace(/(停用|关闭|启用|打开|恢复|重新开放|禁用)([ABC])(?:和|及|、|,)([ABC])/g,'$1$2,$1$3')
    .replace(/[零〇一二三四五六七八九十百千万两]+/g,toNumber)
    .replace(/(增加|新增|增派|减少|减去|增设|增调)(\d+[^,。;、!?0-9]{1,8}?)(?:和|及|以及|、)(?=\d)/g,'$1$2,$1')
    .replaceAll('半小时','30分钟')
    .replace(/[—–~～]/g,'-')
  const c=/恢复默认|重置|重新开始/.test(str)?defaults():{...config,lots:config.lots.map(l=>({...l}))}
  const clauses=str.split(/[,。;、!?\n]|然后|同时|并且/)
  const delta=(old,n,prefix)=>{
    if(/到|至|改为|设为|调整为|变为|控制在|改成|变成|不超过|上限|限制在/.test(prefix)) return +n
    if(/减|撤|少|取消|降|砍|扣|去掉|移除|-/.test(prefix)) return old-n
    if(/增|补|加|多|再派|调来|调派|扩|提高|提升|\+/.test(prefix)) return +old+(+n)
    return +n
  }
  for(const part of clauses) {
    for(const l of c.lots) {
      const ref='(?:'+l.id+'|'+l.name.replace('停车场','')+'|全部停车场|所有停车场)'
      if(!new RegExp(ref).test(part)) continue
      const off='(?:停用|关闭|禁用|封闭|移除|排除|不去|不可用|不用|封锁|关掉|积水|失效|停掉)'
      const on='(?:启用|打开|开放|恢复|重新启用|开启|解封|重新开放)'
      if(new RegExp(off+'(?:停车场|场地|路线)?'+ref+'|'+ref+'(?:停车场|场地|路线|线|点|场)?'+off).test(part)) l.enabled=false
      else if(new RegExp(on+'(?:停车场|场地|路线)?'+ref+'|'+ref+'(?:停车场|场地|路线|线|点|场)?'+on).test(part)) l.enabled=true
      const cap=part.match(new RegExp(ref+'(?:停车场|场|点)?(?:容量|车位|泊位|剩余|可停|还有|空位)([^0-9]{0,6})([0-9]+)'))
        ||part.match(new RegExp(ref+'(?:停车场|场|点)?([^0-9]{0,5})([0-9]+)(?:个)?(?:车位|泊位|空位)'))
      if(cap) l.capacity=limit(delta(l.capacity,+cap[2],cap[1]),10000)
    }
    for(const match of part.matchAll(/(上午|早上|中午|下午|晚上|傍晚)?(\d{1,2})(?:[:点时])(半|\d{1,2})?分?/g)) {
      let hour=+match[2]
      if(/下午|晚上|傍晚|中午/.test(match[1]) && hour<12) hour+=12
      const minute=match[3]==='半'?30:+match[3]||0
      if(hour*60+minute>1440 || minute>59) continue
      const prefix=part.slice(Math.max(0,match.index-5),match.index)
      const suffix=part.slice(match.index+match[0].length)
      const isStart=/从|出发|开始|启动/.test(prefix)&&!/[到至-]$/.test(prefix) || /^(?:到|至|-|开始|出发|启动)/.test(suffix)
      c[isStart?'start':'end']=hour*60+minute
    }
    const shift=part.match(/(提前|缩短|推迟|延后|延长|后延|延迟)(\d+)(分钟|小时)/)
    if(shift) c.end=limit(c.end+(shift[1]==='提前'||shift[1]==='缩短'?-1:1)*Number(shift[2])*(shift[3]==='小时'?60:1),1440)
    // 先截取每个数字附近的动作词；“接驳车 3 辆”不可覆盖待转移车辆数。
    for(const match of part.matchAll(/\d+/g)) {
      const before=part.slice(0,match.index).split(/[0-9]/).at(-1)
      const after=part.slice(match.index+match[0].length)
      if(/^[:点时]|^(?:个)?(?:分钟|小时|车位|泊位|空位)|^分(?!配)/.test(after)||/[:点]$/.test(before)) continue
      let key
      if(/^(?:位|名|个|人)?(?:移车)?(?:司机|驾驶员|驾驶人)/.test(after)) key='drivers'
      else if(/^(?:辆|台|部)?(?:接驳|摆渡|回程车|班车|面包车)/.test(after)) key='shuttles'
      else if(/^(?:元|块|人民币)/.test(after)) key='budget'
      else if(/(?:司机|驾驶员|驾驶人|人手)[^辆车元]{0,6}$/.test(before)) key='drivers'
      else if(/(?:接驳车?|摆渡车?|班车|面包车)[^人元]{0,6}$/.test(before)) key='shuttles'
      else if(/(?:预算|经费|费用|资金|停车费)[^车人]{0,8}$/.test(before)) key='budget'
      else if(/^(?:辆|台|部)(?!接驳|摆渡|班车)/.test(after)||/(?:库存|车辆|待转移|汽车)[^人元]{0,5}$/.test(before)) key='cars'
      else if(/^人/.test(after) && /派|增|减|加|少|多|撤|补|调/.test(before)) key='drivers'
      if(!key) continue
      c[key]=limit(delta(c[key],+match[0],before),{cars:10000,drivers:1000,shuttles:100,budget:1e9}[key])
    }
  }
  return c
}

// 线段交叉 + 点在多边形内：包含接触边界的情况，不能只检测折线顶点。
const cross=(a,b,p)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])
const sign=x=>Math.abs(x)<1e-12 ? 0 : Math.sign(x)
function intersects(a,b,c,d) {
  for(const i of [0,1]) {
    if(Math.max(a[i],b[i])<Math.min(c[i],d[i]) || Math.max(c[i],d[i])<Math.min(a[i],b[i])) return false
  }
  return sign(cross(a,b,c))*sign(cross(a,b,d))<=0 && sign(cross(c,d,a))*sign(cross(c,d,b))<=0
}
export function blockedBy(path,polygon=[]) {
  if(!polygon || polygon.length<3 || !path.length) return false
  let inside=false
  const [x,y]=path[0]
  for(let i=0;i<polygon.length;i++) {
    const a=polygon[i],b=polygon[(i+1)%polygon.length]
    if((a[1]>y)!==(b[1]>y) && x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]) inside=!inside
    for(let j=1;j<path.length;j++) if(intersects(a,b,path[j-1],path[j])) return true
  }
  return inside
}

export async function routes(config,polygon=[]) {
  polygon=polygon||[]
  let received=[],notice=''
  try {
    const response=await fetch('./api/routes',{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({polygon}),
      signal:AbortSignal.timeout(12000),
    })
    const data=await response.json()
    if(!response.ok && !data.notice) throw Error('Unavailable')
    received=data.routes||[]
    notice=data.notice||''
  } catch {
    notice='未接通高德服务，沿用现有路线并进行本地相交排查。'
  }
  const lots=config.lots.map(l=>{
    const r=received.find(route=>route.id===l.id)
    const next=r ? {...l,...r} : {...l}
    // 即使高德返回了推荐路线，也要再次检查是否穿越标记区。
    next.blocked=blockedBy([config.origin.coord,...next.path,next.coord],polygon)
    return next
  })
  return {...config,lots,notice}
}

// 仅为本次推演的业务假设。概率差按百分点录入，金额按元展示。
export function preventionDefaults() {
  return {cap:20, drop:0.1, severity:50000, extra:0}
}

export function prevention(plan, assumptions=preventionDefaults()) {
  const {cap, drop, severity, extra}=assumptions
  const subsidy=plan.lots.reduce((n,l)=>n+l.moved*Math.min(l.price,cap),0)
  const spend=subsidy+extra
  const gross=Math.round(plan.moved*drop*severity/100)
  const net=gross-spend
  const threshold=plan.moved && severity ? spend*100/(plan.moved*severity) : null
  return {subsidy, spend, gross, net, threshold}
}
