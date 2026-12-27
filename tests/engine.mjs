// 运行：node --test tests/engine.mjs （Node.js 22.7+；不发出网络请求）
import test from 'node:test'
import assert from 'node:assert/strict'
import { prevention, preventionDefaults, defaults, plan, parse, time, blockedBy, routes, amapUri } from '../web/engine.js'

test('基准场景与增派司机', () => {
  const config=defaults()
  const p=plan(config)
  assert.deepEqual([p.moved,p.rate,p.cost,p.extraDrivers,p.batches.length,time(p.finish)],[255,85,4780,4,51,'18:00'])
  assert.deepEqual(p.lots.map(l=>l.moved),[110,120,25])
  const next=plan(parse('增派4名司机',config))
  assert.deepEqual([next.moved,next.rate,next.cost,next.extraDrivers,time(next.finish)],[300,100,5448,0,'17:54'])
  assert.deepEqual(config,defaults())
  assert.equal(plan(parse('关闭A停车场')).lots[0].moved,0)
  for(const key of ['drivers','shuttles','budget','cars','end']) assert.equal(plan({...config,[key]:0}).moved,0)
})

test('中文指令提取，绝对量、相对量与时间', () => {
  const c=parse('库存二百八十辆，18位司机，四辆接驳车，预算5,600元，下午两点半开始，17:45前完成')
  assert.deepEqual([c.cars,c.drivers,c.shuttles,c.budget,c.start,c.end],[280,18,4,5600,870,1065])
  const n=parse('减少三名司机和1辆接驳车，延长半小时，关闭五缘湾停车场，A车位调整为80',c)
  assert.deepEqual([n.drivers,n.shuttles,n.end,n.lots[1].enabled,n.lots[0].capacity],[15,3,1095,false,80])
  assert.deepEqual(parse('恢复默认配置',n),defaults())
  assert.equal(parse('司机改为20人').drivers,20)
  assert.equal(parse('司机增加到20人').drivers,20)
  assert.equal(parse('增加2名司机').drivers,17)
  assert.equal(parse('预算改为4000元').budget,4000)
})

test('风险区包含、贴边、穿越、无交点与空区域', () => {
  const p=[[0,0],[2,0],[2,2],[0,2]]
  assert.equal(blockedBy([[1,1],[1,1.5]],p),true)
  assert.equal(blockedBy([[-10,0],[10,0]],p),true)
  assert.equal(blockedBy([[-5,1],[5,1]],p),true)
  assert.equal(blockedBy([[-5,3],[5,3]],p),false)
  assert.equal(blockedBy([[-5,1],[5,1]],[]),false)
})

test('高德 URI 与异步算路合并、断网降级', async () => {
  const c=defaults()
  const url=new URL(amapUri(c.origin,c.lots[0]))
  assert.equal(url.hostname,'uri.amap.com')
  assert.equal(url.searchParams.get('mode'),'car')
  assert.equal(url.searchParams.get('to'),'118.1233,24.5224,火炬园停车场')
  const polygon=[[118.12,24.52],[118.125,24.52],[118.125,24.53],[118.12,24.53]]
  const fetch0=globalThis.fetch
  try {
    globalThis.fetch=async()=>({ok:true, json:async()=>({routes:[{id:'A',minutes:10,source:'高德千舆',path:[c.origin.coord,c.lots[0].coord]}]})})
    const n=await routes(c,polygon)
    assert.equal(n.lots[0].minutes,10)
    assert.ok(n.lots[0].blocked)
    assert.equal(n.lots[0].source,'高德千舆')
    assert.equal(n.lots[1].source,'模拟')
    assert.equal(plan(n).lots[0].moved,0)
    globalThis.fetch=async()=>{throw Error('offline')}
    const offline=await routes(c,polygon)
    assert.ok(offline.lots[0].blocked)
    assert.equal(offline.lots[0].source,'模拟')
    assert.match(offline.notice,/未接通/)
  } finally {globalThis.fetch=fetch0}
})

test('随机 500 场：库存、预算、车位、司机、班次与截止约束', () => {
  let seed=20261227
  const rand=n=>((seed=(seed*1664525+1013904223)>>>0) % n)
  for(let i=0;i<500;i++) {
    const c={...defaults(),cars:rand(450),drivers:rand(50),shuttles:rand(8),budget:rand(9000),end:840+rand(390)}
    for(const l of c.lots) Object.assign(l,{enabled:rand(6)!==0,blocked:rand(7)===0,minutes:rand(25)+1,price:rand(40),capacity:rand(180)})
    const p=plan(c), teams=new Map()
    assert.equal(p.moved+p.left,c.cars)
    assert.ok(p.left>=0)
    assert.ok(p.cost<=c.budget)
    assert.equal(p.moved,p.batches.reduce((s,b)=>s+b.count,0))
    assert.equal(p.cost,p.lots.reduce((s,l)=>s+l.price*l.moved,0))
    assert.equal(p.finish,Math.max(c.start,...p.batches.map(b=>b.arrive)))
    for(const l of p.lots) {
      assert.ok(l.moved<=l.capacity)
      if(l.blocked||!l.enabled) assert.equal(l.moved,0)
      assert.equal(l.moved,p.batches.filter(b=>b.lotId===l.id).reduce((s,b)=>s+b.count,0))
    }
    for(const b of p.batches) {
      const t=teams.get(b.team)||{ready:c.start,size:0}
      assert.ok(b.depart>=t.ready)
      assert.ok(b.arrive<=c.end)
      assert.ok(b.count>0&&b.count<=7)
      assert.equal(b.arrive-b.depart,p.lots.find(l=>l.id===b.lotId).minutes)
      assert.equal(b.back-b.arrive,b.arrive-b.depart+2)
      teams.set(b.team,{ready:b.back,size:Math.max(t.size,b.count)})
    }
    assert.ok(teams.size<=c.shuttles)
    assert.ok([...teams.values()].reduce((s,t)=>s+t.size,0)<=c.drivers)
    if(p.extraDrivers) assert.equal(plan({...c,drivers:c.drivers+p.extraDrivers}).left,0)
  }
})

test('险企只按实际分配补贴，超出单车上限部分由车行承担',()=>{
  const p=plan(defaults())
  assert.deepEqual(prevention(p),{spend:4780,subsidy:4780,gross:12750,net:7970,threshold:4780*100/(255*50000)})
  const limited=prevention(p,{...preventionDefaults(),cap:17,extra:880})
  assert.equal(limited.subsidy,230*17+25*16)
  assert.equal(limited.spend,limited.subsidy+880)
  assert.equal(limited.net,12750-limited.spend)
  assert.equal(p.cost,4780)
})

test('录屏方案的减损与临界点；零降幅时不虚增收益',()=>{
  const c=parse('B车位增加60个，司机增至42名，接驳车增至6辆',defaults())
  c.lots.forEach((l,i)=>l.minutes=[10,12,20][i])
  c.lots[0].blocked=true
  const p=plan(c)
  assert.deepEqual([p.moved,p.cost,time(p.finish),p.batches.length],[300,5520,'17:54',44])
  assert.deepEqual(prevention(p),{spend:5520,subsidy:5520,gross:15000,net:9480,threshold:0.0368})
  assert.equal(prevention(p,{...preventionDefaults(),drop:0}).net,-5520)
  assert.equal(prevention(p,{...preventionDefaults(),drop:0.0368}).net,0)
})

test('无可转移车时不计算临界点，保留额外增援费用',()=>{
  const p=plan({...defaults(),drivers:0})
  const v=prevention(p,{...preventionDefaults(),extra:800})
  assert.deepEqual(v,{spend:800,subsidy:0,gross:0,net:-800,threshold:null})
})
