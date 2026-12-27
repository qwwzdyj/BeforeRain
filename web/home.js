const $ = id=>document.getElementById(id)
const svg = name=>'<svg class="ico" aria-hidden="true"><use href="icons.svg#'+name+'"></use></svg>'
document.querySelectorAll('[data-icon]').forEach(el=>el.outerHTML=svg(el.dataset.icon))
const controls = Array.from(document.querySelectorAll('[role=tab]'))
const entries = [
  ['还有多少辆没安排？','车行报备 300 辆承保车和 350 个车位。司机每趟还得坐接驳车返回，按预设车程只能转移 255 辆，还有 45 辆待安排。','点击「试算车行增派 4 名司机」，看缺口如何变化。','复核路线'],
  ['核实车行的转移能力','恢复 15 名司机，点击「同步千舆路线」。高德提供单程驾车用时，沙盘再计入司机返场和交接，重算转移批次。','比较计划覆盖率。高德提供的是查询时的路线参考，不是未来路况预测。','模拟积水'],
  ['如果最近的路被淹了？','点击「模拟积水」，沙盘将排除穿过风险区的路线。与被保车行商量，能否增派司机、接驳车并协调更多车位？','保留积水区，输入「B车位增加60个，司机增至42名，接驳车增至6辆」。','测算减损'],
  ['补贴多少，能减少多少损失？','点击「调整假设」，对比预期赔款减少额、停车补贴和增援费。负数表示在这组假设下，投入超过预期减赔。','防损建议书供保险公司内部复核。导出车行 CSV，只交接补贴试算和批次安排。','']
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
  $('nextStep').innerHTML=(next?'下一步：'+next:'开始防损演练')+svg('arrow-right')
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
  $('mediaTitle').textContent=film?'BeforeRain · 保险防损演练  /  02:12':entries[step][0]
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

// 300 辆增援情景：B 场 180 辆、C 场 120 辆；与沙盘采用相同的试算口径。
import {prevention,preventionDefaults} from './engine.js'
const examplePlan={moved:300,lots:[{moved:180,price:20},{moved:120,price:16}]}
$('drop').oninput=()=>{
  const drop=$('drop').valueAsNumber
  const v=prevention(examplePlan,{...preventionDefaults(),drop})
  const label=Number(drop.toFixed(4)).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:4})+' 个百分点'
  $('dropValue').textContent=label
  $('drop').setAttribute('aria-valuetext',label)
  $('gross').textContent='¥'+v.gross.toLocaleString('zh-CN')
  $('potential').textContent=(v.net<0?'−':'')+'¥'+Math.abs(v.net).toLocaleString('zh-CN')
  $('potential').classList.toggle('deficit',v.net<0)
}
$('drop').oninput()
