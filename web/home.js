const $ = id=>document.getElementById(id)
const svg = name=>'<svg class="ico" aria-hidden="true"><use href="icons.svg#'+name+'"></use></svg>'
document.querySelectorAll('[data-icon]').forEach(el=>el.outerHTML=svg(el.dataset.icon))
const controls = Array.from(document.querySelectorAll('[role=tab]'))
const entries = [
  ['车位够，时间够吗？','先看左侧资源配置。每转移一批车，司机都要坐接驳车返回。按预设车程，15 名司机在 4 小时内只能转移 255 辆。','点击「采纳建议」，增派 4 名司机，看看能否按时完成。','复核路线'],
  ['把预估换成高德车程','重置到 15 名司机，点击「同步千舆路线」。系统读取三条驾车路线和用时，再按往返周期安排下一批。','对比右侧预计转移数。录屏中从 255 辆降至 160 辆，实际结果随查询时间变化。','模拟积水'],
  ['近处的路被淹了怎么办？','点击「模拟积水」或亲手绘制风险区。穿过该区域的路线会被排除，车辆改由其余停车场接收。','保持积水区不变，在指令框输入「B车位增加60个，司机增至42名，接驳车增至6辆」。','交付计划'],
  ['把结果交给每一组司机','播放推演，拖动时间轴查看到场进度。打开「批次计划」，核对司机分组、目的地、发车时间和返场时间。','点击「生成报告」导出 CSV。和场地方确认车位与通行条件，再决定是否出车。','']
]
let step=0
function select(i) {
  step=i
  controls.forEach((button,j)=>{
    button.setAttribute('aria-selected',String(i===j))
    button.tabIndex=i===j?0:-1
  })
  $('example').setAttribute('aria-labelledby',controls[i].id)
  const [title,description,hint,next]=entries[i]
  $('stepNumber').textContent='0'+(i+1)+' / 04'
  $('stepTitle').textContent=title
  $('stepCopy').textContent=description
  $('tip').textContent=hint
  $('shot').src='guide/'+(i+1)+'.webp'
  $('shot').alt=title+' · 沙盘操作截图'
  $('nextStep').innerHTML=(next?'下一步：'+next:'开始引导演练')+svg('arrow-right')
}
controls.forEach((button,i)=>{
  button.onclick=()=>select(i)
  button.onkeydown=e=>{
    const dest={ArrowLeft:(i+3)%4,ArrowRight:(i+1)%4,Home:0,End:3}[e.key]
    if(dest===undefined)return
    e.preventDefault()
    select(dest)
    controls[dest].focus()
  }
})
$('nextStep').onclick=()=>{ if(step===3) location.assign('sandbox.html?guide=1'); else select(step+1) }
const media=$('media'), video=$('player')
function openMedia(film) {
  $('mediaTitle').textContent=film?'BeforeRain · 操作演示  /  02:12':entries[step][0]
  video.hidden=!film
  $('chapters').hidden=!film
  $('large').hidden=film
  $('unavailable').hidden=true
  if(!film) $('large').src=$('shot').src
  media.showModal()
  if(film){
    if(!video.hasAttribute('src')) video.src=video.querySelector('source').dataset.src
    video.play().catch(()=>{})
  }
}
video.onerror=()=>{ if(!video.hidden) $('unavailable').hidden=false }
const jumps=[...document.querySelectorAll('[data-jump]')]
jumps.forEach(button=>button.onclick=()=>{
  video.currentTime=Number(button.dataset.jump)
  video.play().catch(()=>{})
})
video.ontimeupdate=()=>{
  const index=jumps.filter(el=>Number(el.dataset.jump)<=video.currentTime).length-1
  jumps.forEach((el,i)=>el.classList.toggle('playing',i===index))
}
document.querySelectorAll('[data-play]').forEach(button=>button.onclick=()=>openMedia(true))
$('showShot').onclick=()=>openMedia(false)
$('close').onclick=()=>media.close()
media.onclick=e=>{if(e.target===media){
  const r=media.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)media.close()
}}
media.onclose=()=>video.pause()
const nav=[...document.querySelectorAll('nav a')]
function current(){
  const active=nav.filter(link=>document.querySelector(link.hash).getBoundingClientRect().top<innerHeight*.43).at(-1)||nav[0]
  nav.forEach(n=>n===active?n.setAttribute('aria-current','location'):n.removeAttribute('aria-current'))
}
window.addEventListener('scroll',current,{passive:true})
current()
if(location.hash==='#demo')openMedia(true)
