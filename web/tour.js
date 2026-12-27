// An opt-in walk-through. Every step changes the real plan, never a staged counter.
export function installTour(api) {
  const el = id => document.getElementById(id)
  const bar = el('walk')
  const next = el('coachNext')
  const watch = el('coachWatch')
  const launch = el('guideStart')
  let session = 0
  let running = false
  let highlights = []
  let shortcut = null
  const qs = new URLSearchParams(location.search)

  function stop() {
    session++
    running = false
    bar.hidden = true
    document.body.classList.remove('coached')
    highlights.forEach(item => item.classList.remove('coach-mark'))
    launch.removeAttribute('aria-pressed')
    launch.title = '开始引导演练'
    if (qs.has('guide') && location.protocol !== 'file:') {
      qs.delete('guide')
      const params = qs.toString()
      history.replaceState(null,'',location.pathname+(params?'?'+params:'')+location.hash)
    }
  }
  function render(stage, title, desc, label, action, focus) {
    el('coachStep').textContent = '步骤 0'+stage+' / 04'
    el('coachDots').innerHTML = [1,2,3,4].map(i=>'<b class="'+(stage>=i?'done':'')+'"></b>').join('')
    el('coachTitle').textContent = title
    el('coachDesc').textContent = desc
    next.disabled = false
    next.textContent = label
    next.onclick = action
    watch.hidden = stage !== 4 || !api.getPlan().moved
    shortcut = focus.split(',')[0]
    highlights.forEach(n => n.classList.remove('coach-mark'))
    highlights = Array.from(document.querySelectorAll(focus))
    shortcut = focus.split(',')[0]
    highlights.forEach(n => n.classList.add('coach-mark'))
    if (window.innerWidth <= 980) window.scrollTo({top:0,behavior:'smooth'})
  }
  function start() {
    api.reset()
    api.closeOverlay()
    session++
    running = true
    bar.hidden = false
    document.body.classList.add('coached')
    launch.setAttribute('aria-pressed','true')
    launch.title = '退出引导，保留当前方案'
    const p = api.getPlan()
    const add = p.extraDrivers
    render(1, '车位够了，司机来得及吗？',
      '15 名司机要在 4 小时内转移 300 辆车。司机每趟还要坐接驳车返回，按预设车程只能送达 '+p.moved+' 辆。',
      '试算增派 '+add+' 名司机',()=>{
        api.change('增加'+add+'名司机')
        const plus = api.getPlan()
        render(1, '多安排 '+add+' 名司机，预计多转移 '+(plus.moved-p.moved)+' 辆',
          '这还是按预设车程推算的结果。接下来恢复 15 名司机，只改变路线用时，比较运力差异。',
          api.sync?'恢复 15 人并同步千舆':'恢复 15 人，核对路线',checkRoutes,'#sync, #drivers')
      },'#boost, .result')
  }
  async function checkRoutes() {
    const current = session
    api.reset()
    const before = api.getPlan().moved
    next.disabled = true
    next.textContent = '复核路线中…'
    el('coachTitle').textContent = '正在核对三条路线的往返用时'
    el('coachDesc').textContent = '读取驾车里程、路线折线和单程用时，司机、库存、预算和接驳车数量保持不变。'
    if (api.sync) await api.sync()
    if (!running || current !== session) return
    const lines = api.getConfig().lots
    const online = lines.filter(l=>l.source.startsWith('高德')).length
    let label = '已复核 '+online+' 条高德路线'
    if (!online) {
      label = api.sync?'算路未成功，改用样例时长':'离线演练 · 样例时长'
      // Keep the original schematic routes. Only replace the minutes, as in the proposal.
      lines.forEach((l,i)=>{l.minutes=[10,12,20][i]; l.source='样例时长'})
      api.change('')
    }
    const after = api.getPlan().moved
    const times = lines.map(l=>l.minutes).join(' / ')
    const fine = online===3?'':online?'其余线路保留预设值。':'路径仍为示意线。'
    render(2, label+'，预计抵达 '+before+' → '+after+' 辆',
      'A、B、C 单程分别为 '+times+' 分钟。'+fine+'车程越长，司机能跑的趟数就越少。试试让 A 线中断。',
      '模拟 A 线积水',simulateFlood,'#incident,#source')
  }
  function simulateFlood() {
    const prev = api.getPlan().moved
    api.flood()
    api.closeOverlay()
    const p = api.getPlan()
    const blocked = p.lots.filter(l=>l.blocked).map(l=>l.id).join('、')
    render(3, blocked+' 线受阻，预计抵达 '+prev+' → '+p.moved+' 辆',
      '保持积水区不变。假设 B 场能多开 60 个车位，同时把司机增至 42 人、接驳车增至 6 辆，再排一次。',
      '试算增援方案',rescue,'#gap, #lots')
  }
  function rescue() {
    const prev = api.getPlan().moved
    api.change('B车位增加60个，司机增至42名，接驳车增至6辆')
    const p = api.getPlan()
    const note = p.left?'仍差 '+p.left+' 辆，可退出引导继续调整。':'可在窗口内完成，出车前仍需复核路况和车位。'
    render(4, '预计抵达 '+prev+' → '+p.moved+' 辆，分 '+p.batches.length+' 批转移',
      '预计停车费 ¥'+p.cost.toLocaleString('zh-CN')+'。'+note+'打开报告可导出每组司机的发车清单。',
      '查看调度报告',()=>{stop();api.showReport()},'#play,#report')
    watch.textContent = '播放推演'
    watch.onclick = () => {api.play();stop()}
  }
  launch.onclick = ()=>{
    if (running) {stop();return}
    const c = api.getConfig()
    const modified = c.cars!==300||c.drivers!==15||c.shuttles!==3||c.start!==840||c.end!==1080||
      c.budget!==6000||c.lots.some((l,i)=>l.blocked||!l.enabled||l.source!=='模拟'||
        l.capacity!==[110,120,120][i]||l.price!==[18,20,16][i])
    if (modified && !confirm('引导将恢复厦门演练的初始条件。要放弃当前更改并开始吗？')) return
    start()
  }
  el('coachExit').onclick = stop
  document.addEventListener('keydown',e=>{
    if(running && e.key==='Escape' && !el('modal').open) stop()
  })
  // Keep the dashboard usable. Switching to manual controls never leaves stale guidance on screen.
  const leave = e=>{
    if(!running||!e.isTrusted||!e.target.closest('main, .topbar, #modal')||
       e.target.closest('#guideStart, #help, #close')) return
    if (e.type === 'click' && shortcut !== '#play' && e.target.closest(shortcut)?.matches('button')) {
      e.preventDefault()
      e.stopPropagation()
      if (!next.disabled) next.click()
      return
    }
    if(e.target.closest('button, input, textarea, a')) stop()
  }
  document.addEventListener('click',leave,true)
  document.addEventListener('input',leave,true)
  if(qs.get('guide')==='1') start()
}
