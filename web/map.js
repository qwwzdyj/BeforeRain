/* BeforeRain — 自绘演练示意背景，不请求第三方瓦片。
 * 有高德 JS API 配置时，使用原生地图和像素/经纬度变换，保留法定署名。 */
(function(){
  'use strict'
  const center=[118.1425,24.5098]
  const sx=.0000607, sy=.0000555
  const world=([x,y])=>[(x-center[0])/sx,(center[1]-y)/sy]
  const geo=([x,y])=>[center[0]+x*sx,center[1]-y*sy]
  const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
  const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
  const mix=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]
  const colors=['#5057eb','#00a88c','#ee872c']
  const routes=[
    [[0,0],[-6.6,-30.6],[-120,-56],[-188,-90],[-217.5,-156.8],[-224,-207.2],[-316.3,-227]],
    [[0,0],[13.2,52.3],[145,77.5],[173,-18],[224,-77.5],[229,-176.6],[333,-180],[394,-204],[407,-268.5]],
    [[0,0],[-31.3,108.1],[-56,149.5],[-66,209],[89,238],[186,232],[267,252],[333,290]]
  ]
  function path(points,close=false){
    const p=new Path2D()
    points.forEach(([x,y],i)=>i?p.lineTo(x,y):p.moveTo(x,y))
    if(close)p.closePath()
    return p
  }
  function stroke(c,p,color,width,dash=[]){
    c.strokeStyle=color;c.lineWidth=width;c.setLineDash(dash);c.stroke(p)
    if(dash.length)c.setLineDash([])
  }
  function fill(c,p,color){c.fillStyle=color;c.fill(p)}
  function dot(c,[x,y],r,color,border=0,bc='#fff'){
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill()
    if(border){c.lineWidth=border;c.strokeStyle=bc;c.stroke()}
  }
  function caption(c,x,y,s,size=11,color='#8391a7',rotation=0,weight=500,halo='#f7faffdb'){
    c.save();c.translate(x,y);c.rotate(rotation)
    c.font=weight+' '+size+'px "PingFang SC","Microsoft Yahei",sans-serif'
    c.textBaseline='middle';c.textAlign='center';c.strokeStyle=halo;c.lineWidth=2.8
    c.strokeText(s,0,0);c.fillStyle=color;c.fillText(s,0,0);c.restore()
  }
  // 分区生成街区、建筑轮廓和次干路。固定种子保证缩放时路网细节不漂移。
  function district(c,ring,angle,seed){
    c.save();c.clip(path(ring,true));c.rotate(angle)
    const rnd=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
    const corners=ring.map(([x,y])=>[x*Math.cos(angle)+y*Math.sin(angle),y*Math.cos(angle)-x*Math.sin(angle)])
    const xs=corners.map(p=>p[0]),ys=corners.map(p=>p[1])
    const [x0,y0,x1,y1]=[Math.min(...xs)-30,Math.min(...ys)-30,Math.max(...xs)+30,Math.max(...ys)+30]
    const range=(lo,hi,size)=>{const a=[];while(lo<hi+size*1.5){a.push(lo);lo+=size*(.57+rnd()*.88)}return a}
    const vx=range(x0,x1,81),vy=range(y0,y1,65)
    for(let i=1;i<vx.length;i++)for(let j=1;j<vy.length;j++){
      const x=vx[i-1],y=vy[j-1],w=vx[i]-x,h=vy[j]-y
      c.fillStyle=['#e7ebf1','#edf0f4','#e8edf2','#e9edf3','#e7ecf1','#e8ecf2','#e9eef2','#e9edf4','#daeade','#f1eded'][Math.floor(rnd()*10)]
      c.fillRect(x,y,w,h)
      const wx=w/Math.max(1,Math.round(w/(13+rnd()*14))),hy=h/Math.max(1,Math.round(h/(13+rnd()*13)))
      for(let a=x;a<x+w-1;a+=wx)for(let b=y;b<y+h-1;b+=hy){
        if(rnd()>.15){
          c.fillStyle=rnd()>.42?'rgba(203,213,225,.43)':'rgba(214,222,233,.56)'
          c.fillRect(a+4,b+4,wx-8,(hy-7)*(.42+rnd()*.54))
          if(wx>14&&rnd()>.64)c.fillRect(a+4,b+4,wx/3,hy-8)
        }
        if(a>x&&rnd()>.2){c.fillStyle='#f6f8fa';c.fillRect(a-1,b,2,hy)}
        if(b>y&&rnd()>.16){c.fillStyle='#fbfcfd';c.fillRect(a,b-1,wx,2)}
      }
    }
    for(const x of vx)stroke(c,path([[x,y0],[x,y1]]),'#fff',3+rnd()*3)
    for(const y of vy)stroke(c,path([[x0,y],[x1,y]]),'#fff',3+rnd()*3)
    c.restore()
  }
  const greens=[
    'M-472 18 Q-433 -32 -382 -7 Q-363 18 -317 15 C-235 -6 -242 55 -207 79 L-231 118 Q-294 118 -318 175 Q-347 193 -384 162 Q-389 103 -451 122 Q-496 103 -472 18Z',
    'M-407 47 Q-382 17 -357 36 C-315 17 -304 34 -285 61 Q-286 93 -344 126 Q-381 146 -387 94Z',
    'M-219 -313 L-144 -303 Q-118 -255 -167 -227 L-201 -233Z',
    'M-129 313 Q-72 315 -5 358 Q31 371 7 424 L-55 485 L-202 470 Q-259 402 -201 350Z',
    'M-577 -225 L-522 -249 Q-476 -218 -502 -186 L-592 -142Z',
    'M21 -200 L53 -222 L140 -194 Q156 -129 118 -115 L57 -122Z',
    'M244 -152 Q271 -173 294 -167 L309 -131 Q328 -97 304 -81 Q253 -75 247 -103Z',
    'M352 377 C278 312 391 214 400 163 Q425 93 522 79 L591 289 Q506 432 352 377Z',
    'M-9 183 L12 115 L74 140 L37 196Z',
    'M-695 274 C-638 265 -605 301 -547 274 C-462 278 -475 341 -429 393 L-558 492 L-680 468Z',
    'M-591 -550 L-230 -535 L-233 -464 L-523 -406Z',
    'M83 407 Q154 377 193 404 L226 473 L85 486Z',
    'M-879 -108 L-803 -108 L-779 53 L-823 68Z'
  ]
  const bays=[
    'M -2000 -1700 L 2100 -1700 L2100 1220 L1300 1060 Q1006 531 934 193 L811 45 Q775 -23 679 -3 Q619 4 587 -32 Q547 -62 523 -48 L473 -50 Q453 -21 476 4 Q484 16 521 33 L499 69 Q431 52 405 7 Q391 -9 359 4 Q309 9 299 -46 Q286 -78 326 -96 Q359 -108 351 -138 L389 -157 Q412 -153 401 -124 Q393 -99 429 -102 Q496 -109 485 -151 Q486 -184 518 -216 L494 -265 L450 -274 L465 -352 L354 -384 L283 -423 L99 -460 L-60 -492 L-125 -545 L-445 -604 L-722 -690 L-762 -623 L-838 -645 L-865 -630 L-940 -589 L-923 -553 L-983 -506 L-1007 -363 L-1098 -321 L-1182 127 L-1287 216 L-1326 752 L-2000 777Z',
    'M436 154 Q467 118 489 154 Q554 155 536 203 Q526 251 552 278 Q572 333 517 323 Q466 299 440 354 Q388 392 370 331 Q362 302 399 281 L416 223 Q383 197 436 154Z',
    'M-268 -380 Q-238 -381 -230 -355 L-232 -315 Q-283 -314 -288 -349Z',
    'M-299 39 Q-245 38 -258 68 Q-292 100 -311 88 Q-323 73 -299 39Z',
    'M257 -151 L287 -155 Q316 -112 283 -100 L259 -109Z',
    'M62 -173 Q108 -198 111 -155 L99 -139 L66 -146Z'
  ]
  const major=[
    'M-1284 -354 L-1073 -302 L-482 -263 L-316 -227 L-224 -207 L-118 -192 L-12 -193 L106 -215 L223 -237 L407 -269 L523 -283 L1310 -230',
    'M-1172 93 L-732 -37 C-515 -98 -479 -83 -351 -59 L-249 -77 L-188 -90 L-120 -56 L-7 -31 L173 -18 L344 40 L475 71 L632 92 L781 41 L1450 -132',
    'M-1070 -5 L-593 -164 L-362 -144 L-217 -157 L-78 -116 L10 -98 L224 -77 L392 -42 L788 247 L1257 239',
    'M-866 426 Q-775 212 -592 177 L-472 138 L-230 119 L-118 126 L-56 150 L69 185 L260 171 L350 142 L575 135 L1198 406',
    'M-1136 327 L-689 272 L-384 276 L-218 221 L-66 209 L89 238 L186 232 L267 252 L333 290 Q348 319 353 379 L478 570 L860 846',
    'M-664 -930 L-572 -446 Q-535 -359 -530 -254 L-482 -68 L-472 138 L-427 238 L-396 577 L-288 912',
    'M-337 -736 L-327 -397 L-316 -227 L-362 -144 L-351 -59 L-318 12 Q-258 32 -230 119 L-218 221 L-123 299 L-49 652',
    'M-241 -724 L-223 -390 L-224 -207 L-217 -157 L-188 -90 L-134 6 L-118 126 L-141 307 L-181 582',
    'M-94 -644 L-60 -418 L-29 -291 L-7 -31 L0 0 L-31 108 L-56 150 L-66 209 L-70 298 L-19 621',
    'M108 -556 L117 -273 L151 -106 L173 -18 L145 78 L133 117 L119 191 L89 238 L73 440 L121 784',
    'M280 -646 L242 -393 L229 -177 L224 -77 L173 -18 L226 59 L260 171 L267 252 L299 409 L312 727',
    'M492 -678 L463 -487 L407 -269 L394 -204 L389 -147 L344 40 L350 142 L310 225 L333 290 L315 396 L344 704',
    'M-406 397 L-252 331 L-70 298 L95 338 L299 409 L706 478 L939 476',
    'M-134 6 L13 52 L145 78 L226 59 L344 40',
    'M-578 -360 L-327 -397 L-70 -320 L100 -310 L243 -378',
    'M-351 -59 L-134 6 L-31 108 L13 52 L0 0',
    'M-354 266 L-318 175 L-230 119 L-188 -90 L-127 -285 L-80 -332',
    'M-224 -207 L-147 -252 L-29 -291 L65 -241 L229 -177 L333 -180 L394 -204'
  ]
  const expressways=[
    'M-1252 -443 C-927 -369 -828 -275 -615 -288 L-504 -303 C-382 -348 -186 -321 -101 -290 C-38 -262 7 -244 86 -251 L350 -295 C461 -324 512 -248 525 -188 Q603 204 650 343 L773 1021',
    'M-1050 609 L-627 340 L-510 239 Q-408 157 -342 197 Q-266 243 -176 258 L105 305 Q152 318 192 301 L245 278 Q284 257 283 197 L283 34 Q280 -8 294 -41 L353 -293 L370 -480',
    'M-575 -832 Q-468 -514 -437 -326 L-407 -131 Q-396 -66 -353 -47 L-127 37 Q-58 61 -16 73 L112 99 Q163 114 246 120 L387 105 Q506 95 673 47 L972 -88'
  ]
  function landscape(c,z){
    c.lineJoin='round';c.lineCap='round'
    c.fillStyle='#e9eef3';c.fillRect(-2400,-2000,4800,4000)
    district(c,[[-1330,-850],[-326,-850],[-316,-227],[-362,-144],[-350,-59],[-740,-38],[-1260,153]],.225,8)
    district(c,[[-330,-850],[244,-850],[229,-177],[225,-77],[-3,-31],[-188,-90],[-351,-59],[-362,-144],[-316,-227]],.178,456)
    district(c,[[244,-747],[1400,-750],[1333,256],[673,49],[280,110],[224,-77],[229,-177]],-.152,555)
    district(c,[[-1360,92],[-739,-39],[-352,-59],[-188,-90],[-121,-56],[-7,-31],[-31,108],[-56,150],[-66,209],[-219,221],[-386,276],[-1310,357]],-.253,403)
    district(c,[[-7,-31],[225,-77],[278,119],[281,221],[246,281],[105,306],[-66,209],[-56,150],[-31,109]],.229,12)
    district(c,[[279,107],[668,49],[1240,180],[1212,858],[300,854],[332,288],[275,239]],.32,105)
    district(c,[[-1300,331],[-386,276],[-219,221],[-66,209],[105,306],[278,219],[335,285],[310,864],[-1351,864]],.142,121)
    greens.forEach((d,i)=>fill(c,new Path2D(d),i%3===1?'#bfe3ce':'#cde9d9'))
    stroke(c,new Path2D('M-475 56 Q-389 19 -315 85 T-222 82 M-338 21 C-399 -7 -411 127 -338 152 M-145 361 Q-45 331 -16 436 M-188 326 Q-179 379 -157 435 M418 134 Q369 225 370 293 M54 -154 L137 -187 M-536 -468 L-284 -492'),'#eff8ef',3)
    for(const d of bays){const p=new Path2D(d);stroke(c,p,'#a9d5eb',4);fill(c,p,'#b5def1')}
    // 高崎跑道和平行滑行道。
    c.save();c.translate(-190,-426);c.rotate(.182)
    c.fillStyle='#e0e5eb';c.fillRect(-306,-43,618,87)
    c.fillStyle='#c3cedb';c.fillRect(-302,-22,598,15)
    stroke(c,path([[-286,-14],[275,-14]]),'white',1,[5,6])
    stroke(c,path([[-295,-20],[-267,18],[230,18],[275,-16]]),'#c9d2df',6)
    for(let i=-258;i<266;i+=71)stroke(c,path([[i,-15],[i+14,19]]),'#c9d2df',5)
    c.restore()
    const streets=major.map(p=>new Path2D(p)).concat(routes.map(r=>path(r)))
    streets.forEach(p=>stroke(c,p,'#d6dde6',11))
    streets.forEach(p=>stroke(c,p,'white',8.8))
    // 立交匝道
    ;['M-441 -319 C-483 -364 -504 -296 -457 -298 L-413 -306 C-354 -315 -417 -366 -431 -324 L-441 -280 C-433 -236 -374 -269 -417 -291 L-460 -308',
      'M283 82 Q270 139 243 122 C205 98 268 76 284 107 Q304 146 322 120 C347 84 297 72 286 116',
      'M-53 64 Q10 62 -12 90 C-31 115 -69 89 -30 72 C8 56 -1 13 -26 35 Q-37 46 -17 75',
      'M64 300 C-12 286 68 244 80 284 Q90 321 114 304 C158 269 88 261 76 311'].forEach(d=>{
        const p=new Path2D(d);stroke(c,p,'#d6dfe7',7);stroke(c,p,'#fff',5)
      })
    expressways.forEach(d=>{
      const p=new Path2D(d);stroke(c,p,'#d3dce6',16);stroke(c,p,'white',13.5)
      stroke(c,p,'#f9e4af',9);stroke(c,p,'#fffdf8',1.5)
    })
    const t=(x,y,text,size=10.5,angle=0,color='#8996a7',weight=500)=>caption(c,x,y,text,clamp(size/z,size*.66,size*1.64),color,angle,weight)
    ;[[-545,-33,'华 荣 路',-.17],[-404,-177,'华 光 路',.21],[-338,-300,'枋 钟 路',-.04],[-229,-34,'南 山 路',.36],[-253,231,'仙 岳 路',.3],[-143,144,'嘉 禾 路',1.67],[11,288,'仙 岳 路',.165],[80,102,'金 尚 路',.16],[283,37,'云 顶 北 路',1.56],[137,-196,'枋 湖 路',-.19],[157,45,'双 浦 路',-1.27],[365,106,'金 山 路',-.08],[-88,-162,'枋 湖 西 路',1.39],[-427,242,'湖 滨 东 路',1.44],[-54,377,'吕 岭 路',.19],[526,-115,'环 岛 干 道',1.39],[199,374,'金 边 路',.32],[282,-253,'枋 钟 路',-.18]].forEach(([x,y,s,a])=>t(x,y,s,10,a))
    ;[[-345,68,'仙岳公园'],[-156,407,'莲花公园'],[75,-146,'枋湖公园'],[423,365,'湖边公园']].forEach(([x,y,s])=>t(x,y,s,11,0,'#568d74'))
    ;[[454,-80,'五 缘 湾'],[472,234,'湖 边 水 库'],[633,-323,'厦  门  湾']].forEach(([x,y,s])=>t(x,y,s,12,0,'#5593ad',550))
    ;[[-530,-126,'湖里街道'],[-387,205,'塘边'],[-121,-225,'高殿'],[-89,205,'江头街道'],[262,204,'金山街道'],[139,-71,'枋湖'],[2,-310,'高崎'],[-635,203,'东渡'],[381,-309,'钟宅'],[-345,345,'松柏'],[145,418,'莲前街道'],[570,172,'五通'],[-131,-444,'厦门高崎国际机场'],[-112,35,'禾山街道'],[195,147,'金尚社区']].forEach(([x,y,s])=>t(x,y,s,11.5,0,'#79889e',540))
    t(-101,-116,'湖  里  区',16,0,'#70829a',600)
    ;[[-55,-215,'枋湖客运站'],[-353,-72,'火炬高新区'],[-455,58,'湖里公园'],[-184,156,'SM 城市广场'],[63,369,'莲花中学'],[53,148,'中医院'],[236,-317,'禾山中学'],[408,42,'五缘湾湿地公园'],[589,-176,'五缘湾帆船港']].forEach(([x,y,s])=>{
      dot(c,[x-(s.length*5+6)/Math.max(z,.6),y],3.2/Math.max(z,.6),'#a0afc3',1.5/Math.max(z,.6))
      t(x,y,s,10.3,0,'#7e90aa')
    })
  }
  // 检查整个折线，不仅检查终点。相切或沿多边形边缘行驶也视为受影响。
  const orient=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
  function hits(line,poly){
    if(poly.length<3)return false
    let inside=false
    const p=line[0]
    for(let i=0,j=poly.length-1;i<poly.length;j=i++){
      const a=poly[j],b=poly[i]
      if((a[1]>p[1])!==(b[1]>p[1]) && p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside
      for(let n=1;n<line.length;n++){
        const c=line[n-1],d=line[n]
        if([0,1].some(k=>Math.max(a[k],b[k])<Math.min(c[k],d[k])||Math.max(c[k],d[k])<Math.min(a[k],b[k])))continue
        if(orient(a,b,c)*orient(a,b,d)<=0&&orient(c,d,a)*orient(c,d,b)<=0)return true
      }
    }
    return inside
  }
  const routeOf=(l,i)=>l.path?.length>1?l.path:l.coord?[center,l.coord]:routes[i%3].map(geo)
  const pin=(l,i)=>l.blocked?'#e35558':l.enabled===false?'#8996a9':l.color||colors[i%3]
  function pointAlong(points,at){
    const lengths=points.map((p,i)=>i?dist(p,points[i-1]):0)
    let d=at*lengths.reduce((a,b)=>a+b,0)
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],len=lengths[i]
      if(len>0&&(d<=len||i===points.length-1))return [...mix(a,b,d/len),Math.atan2(b[1]-a[1],b[0]-a[0])]
      d-=len
    }
    return [...points.at(-1),0]
  }
  function drawRoute(c,points,color,inactive,compact){
    const line=path(points),w=compact?5:6
    c.save()
    if(inactive){
      stroke(c,line,'#ffffffd6',6)
      stroke(c,line,color,3.8,[7,7])
    }else{
      c.shadowColor='#283d6e38';c.shadowBlur=5;c.shadowOffsetY=1.5
      stroke(c,line,'white',w+3.5)
      c.shadowColor='transparent'
      stroke(c,line,color,w)
      const span=points.reduce((s,p,i)=>s+(i?dist(p,points[i-1]):0),0)
      const n=clamp(Math.round(span/54),2,32)
      for(let i=1;i<n;i++){
        const [x,y,a]=pointAlong(points,i/n)
        c.save();c.translate(x,y);c.rotate(a)
        stroke(c,path([[-1.5,-2.2],[1.3,0],[-1.5,2.2]]),'#fff',1.65)
        c.restore()
      }
    }
    c.restore()
  }
  function drawVehicle(c,points,color,t){
    const [x,y,a]=pointAlong(points,t)
    c.save();c.translate(x,y);c.rotate(a)
    c.shadowColor='#13274f4d';c.shadowBlur=5;c.shadowOffsetY=2
    dot(c,[0,0],8.5,'white',2.2,color)
    c.shadowColor='transparent'
    fill(c,new Path2D('M6 0 L-4 4 L-2 0 L-4 -4 Z'),color)
    c.restore()
  }
  function risk(c,points,draft){
    if(points.length<1)return
    const ring=path(points,points.length>=3)
    if(points.length>2){
      const xs=points.map(p=>p[0]),ys=points.map(p=>p[1])
      const x0=Math.min(...xs),y0=Math.min(...ys),h=Math.max(...ys)-y0,x1=Math.max(...xs)
      c.save();c.clip(ring)
      fill(c,ring,'#fc536333')
      for(let x=x0-h;x<x1;x+=9)stroke(c,path([[x,y0+h],[x+h,y0]]),'#df36472e',2)
      c.restore()
      if(!draft&&x1-x0>49&&h>34)caption(c,(x0+x1)/2,y0+h/2,'积水区',12,'#c13c4f',0,700,'#fff8f9ed')
    }
    stroke(c,ring,'#e5505e',2,draft?[6,5]:[])
    if(draft)points.forEach((p,i)=>dot(c,p,i===0?6:4,'white',2.2,'#e5505e'))
  }
  function icon(d){
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+d+'"/></svg>'
  }
  function createRainMap(root,options={}){
    if(!root)throw Error('地图容器不存在')
    root.classList.add('br-map')
    if(getComputedStyle(root).position==='static')root.style.position='relative'
    // 只插入自己的地图图层，允许调用方另放工具条。
    const add=(tag,cls,parent=root)=>{
      const el=document.createElement(tag);el.className=cls;parent.append(el);return el
    }
    const bg=add('canvas','br-layer br-base'),live=add('div','br-layer br-live')
    const ink=add('canvas','br-layer'),labels=add('div','br-layer')
    const moving=add('canvas','br-layer')
    const home=add('div','br-label br-home',labels)
    home.innerHTML=icon('M3 21V7L12 3L21 7V21H3ZM7 21V11H17V21M7 15H17M7 18H17')
    home.append(options.origin?.name||'湖里库存中心')
    const ctrls=add('div','br-controls'),instruction=add('div','br-help'),scaleBar=add('div','br-scale'),note=add('span','br-note')
    note.textContent='演练示意图 · 不用于导航'
    const instructionText=add('span','',instruction),confirm=add('button','br-end',instruction)
    confirm.type='button';confirm.textContent='完成绘制';confirm.onclick=()=>finish()
    instruction.hidden=true
    const button=(panel,name,d,fn)=>{
      const b=add('button','',panel)
      b.type='button';b.title=name;b.setAttribute('aria-label',name)
      b.innerHTML=icon(d);b.onclick=fn
    }
    const zoomBtns=add('div','',ctrls),resetBtn=add('div','',ctrls)
    button(zoomBtns,'放大地图','M5 12H19M12 5V19',()=>zoom(1))
    button(zoomBtns,'缩小地图','M5 12H19',()=>zoom(-1))
    button(resetBtn,'全览路线','M4 9V5Q4 4 5 4H9M15 4H19Q20 4 20 5V9M20 15V19Q20 20 19 20H15M9 20H5Q4 20 4 19V15M9 12A3 3 0 1 0 15 12A3 3 0 1 0 9 12',fit)
    const brush=bg.getContext('2d'),ctx=ink.getContext('2d'),anim=moving.getContext('2d')
    let width=0,height=0,ratio=1,compact=false,level=1,baseLevel=1,dx=0,dy=0,amap=null,sdk=null
    let lots=[],areas=[],drawing=false,verts=[],pointer=null,drag=null,progress=0,paths=[],baseDirty=true
    let redrawId=0,loaded=false,dead=false,manual=false,pins=[]
    const from=()=>options.origin?.coord||lots[0]?.path?.[0]||center
    const project=p=>{
      if(amap){
        const a=amap.lngLatToContainer(new window.AMap.LngLat(+p[0],+p[1]))
        return [a.x,a.y]
      }
      const [x,y]=world(p)
      return [dx+x*level,dy+y*level]
    }
    const unproject=p=>{
      if(amap){
        const q=amap.containerToLngLat(new window.AMap.Pixel(...p))
        return [q.getLng(),q.getLat()]
      }
      return geo([(p[0]-dx)/level,(p[1]-dy)/level])
    }
    function request(redrawBase=false){
      baseDirty=baseDirty||redrawBase
      if(!redrawId&&!dead)redrawId=requestAnimationFrame(render)
    }
    function fit(){
      manual=false
      if(!width||!height)return
      const all=[from(),...lots.flatMap(routeOf)].map(world)
      if(lots.length===0)all.push(...routes.flat())
      const xs=all.map(p=>p[0]),ys=all.map(p=>p[1])
      const west=Math.min(...xs),east=Math.max(...xs),north=Math.min(...ys),south=Math.max(...ys)
      const padX=Math.min(width*.22,compact?80:110),upper=Math.min(height*.38,compact?128:143),lower=Math.min(height*.14,compact?38:46)
      baseLevel=level=clamp(Math.min((width-2*padX)/Math.max(east-west,1),(height-upper-lower)/Math.max(south-north,1)),.08,2.9)
      dx=width/2-(west+east)*.5*level
      dy=(height+upper-lower)/2-(north+south)*.5*level
      if(amap){
        const focus=unscaled([width/2,height/2])
        const z=clamp(Math.log2(level*360/(256*sx)),4,18)
        amap.setZoomAndCenter(z,focus,true)
      }
      request(true)
    }
    function unscaled([x,y]){return geo([(x-dx)/level,(y-dy)/level])}
    function zoom(delta,at=[width*.5,height*.5]){
      manual=true
      if(amap){
        const p=unproject(at),z=clamp(amap.getZoom()+delta*.55,4,18)
        amap.setZoom(z,true)
        const moved=project(p)
        amap.panBy(at[0]-moved[0],at[1]-moved[1],0)
      }else{
        const z=clamp(level*Math.pow(1.38,delta),baseLevel*.56,baseLevel*6)
        dx=at[0]-(at[0]-dx)*z/level;dy=at[1]-(at[1]-dy)*z/level;level=z
      }
      request(true)
    }
    function focus(id){
      if(!id)return fit()
      const i=lots.findIndex(l=>l.id===id)
      if(i===-1)return fit()
      const line=routeOf(lots[i],i).map(world)
      const xs=line.map(p=>p[0]),ys=line.map(p=>p[1])
      const x=Math.max(...xs)-Math.min(...xs),y=Math.max(...ys)-Math.min(...ys)
      const levelNext=clamp(Math.min((width-158)/Math.max(x,1),(height-144)/Math.max(y,1)),baseLevel,baseLevel*2)
      level=levelNext
      dx=width/2-(Math.min(...xs)+x/2)*level
      dy=height/2+28-(Math.min(...ys)+y/2)*level
      if(amap)amap.setZoomAndCenter(clamp(Math.log2(level*360/(256*sx)),4,18),unscaled([width/2,height/2]),true)
      manual=true;request(true)
    }
    function mapSize(){
      const w=root.clientWidth,h=root.clientHeight,r=Math.min(2.5,window.devicePixelRatio||1)
      if(!w||!h||(w===width&&h===height&&r===ratio))return
      width=w;height=h;ratio=r;compact=width<570||height<445
      root.classList.toggle('br-compact',compact)
      for(const canvas of [bg,ink,moving]){
        canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio)
        const c=canvas.getContext('2d')
        c.setTransform(ratio,0,0,ratio,0,0);c.lineJoin='round';c.lineCap='round'
      }
      if(amap)amap.resize?.()
      fit()
    }
    // 在指示点四周选遮挡最少的气泡位置，不让标签盖住真实路线上同向的出口与分叉。
    function place(el,[x,y],offset=15){
      const w=el.offsetWidth,h=el.offsetHeight
      let best=null
      for(const down of [false,true])for(const shift of [0,.23,-.23,.37,-.37]){
        const left=clamp(x+w*(shift-.5),8,width-w-8),top=down?y+offset:y-h-offset
        const right=left+w,bottom=top+h
        let penalty=Math.abs(shift)*16+(down?3:0)
        if(top<66||bottom>height-19) penalty+=80
        if(right>width-(compact?42:58)&&bottom>height-146)penalty+=50
        for(const p of sampledLines)if(p[0]>left-4&&p[0]<right+4&&p[1]>top-3&&p[1]<bottom+3)penalty+=2
        for(const rect of placed)if(left<rect.right+4&&right>rect.left-4&&top<rect.bottom+4&&bottom>rect.top-4)penalty+=90
        if(!best||penalty<best.penalty)best={left,top,right,bottom,down,penalty}
        if(!penalty)break
      }
      const {left,top,down}=best
      placed.push(best)
      el.classList.toggle('br-below',down)
      el.style.visibility=x<-3||x>width+3||y<0||y>height+h+20?'hidden':'visible'
      el.style.transform='translate('+Math.round(left)+'px,'+Math.round(top)+'px)'
      el.style.setProperty('--arrow',clamp(x-left,14,w-14)+'px')
    }
    let sampledLines=[],placed=[]
    function commonRoutes(){
      // 高德算路可能存在完全共用的一段出口，用双色交替标出。
      for(let i=0;i<paths.length;i++){
        if(lots[i].blocked||lots[i].enabled===false||!lots[i].moved)continue
        for(let j=i+1;j<paths.length;j++){
          if(lots[j].blocked||lots[j].enabled===false||!lots[j].moved)continue
          const a=paths[i],b=paths[j]
          let same=0
          while(same<Math.min(a.length,b.length)&&dist(a[same],b[same])<.35)same++
          if(same<2)continue
          const line=path(a.slice(0,same))
          stroke(ctx,line,pin(lots[i],i),compact?5:6,[6,13])
        }
      }
    }
    function writePin(l,i){
      if(!pins[i]){
        const card=add('button','br-label',labels)
        card.type='button';card.innerHTML='<span class="br-badge"></span><span><strong></strong><small><b></b><span></span></small></span>'
        card.onclick=()=>{if(!drawing)options.onSelect?.(lots[i].id)}
        pins[i]=card
      }
      const el=pins[i],disabled=l.enabled===false||l.blocked
      el.style.setProperty('--pin',pin(l,i))
      el.classList.toggle('br-disabled',!!disabled)
      const txt=(sel,value)=>{const e=el.querySelector(sel);if(e.textContent!==String(value))e.textContent=value}
      txt('.br-badge',l.id)
      txt('strong',l.name)
      txt('b',disabled?(l.blocked?'风险避让':'已停用'):l.count??l.moved??0)
      txt('small span',disabled?'':' / '+l.capacity+' 辆')
      el.title=l.name+' · '+(disabled?l.blocked?'路线穿越积水区':'未启用':(l.minutes??'—')+' 分钟，分配 '+(l.moved??l.count??0)+' 辆')
    }
    function drawMoving(){
      anim.clearRect(0,0,width,height)
      if(!(progress>0&&progress<1))return
      paths.forEach((p,i)=>{
        const l=lots[i]
        if(!l||l.enabled===false||l.blocked||l.moved===0)return
        const moving=Array.isArray(l.trips)?l.trips:[(progress*7)%1,(progress*7+.48)%1]
        moving.forEach(t=>{if(t>.025&&t<.985)drawVehicle(anim,p,pin(l,i),t)})
      })
    }
    function render(){
      redrawId=0
      if(dead||!width||!height)return
      if(baseDirty&&!amap){
        brush.save();brush.fillStyle='#e9eef3';brush.fillRect(0,0,width,height)
        brush.translate(dx,dy);brush.scale(level,level)
        landscape(brush,level);brush.restore()
        const meters=6.17/level
        const unit=[20,50,100,200,500,1000,2000,5000].filter(v=>v/meters<89).at(-1)||20
        scaleBar.style.width=Math.round(unit/meters)+'px';scaleBar.textContent=unit>=1000?unit/1000+' km':unit+' m'
      }
      baseDirty=false
      ctx.clearRect(0,0,width,height)
      paths=lots.map((l,i)=>routeOf(l,i).map(project))
      paths.forEach((p,i)=>drawRoute(ctx,p,pin(lots[i],i),lots[i].blocked||lots[i].enabled===false||lots[i].moved===0,compact))
      commonRoutes()
      sampledLines=[];placed=[]
      for(const poly of paths){
        for(let i=1;i<poly.length;i++){
          const a=poly[i-1],b=poly[i],n=Math.max(1,Math.ceil(dist(a,b)/7))
          for(let j=0;j<n;j++)sampledLines.push(mix(a,b,j/n))
        }
      }
      risk(ctx,areas.map(project),false)
      if(drawing)risk(ctx,[...verts.map(project),...(pointer?[pointer]:[])],true)
      const origin=project(from())
      dot(ctx,origin,19,'#142c5323')
      dot(ctx,origin,11,'#192d4e',3)
      dot(ctx,origin,4,'white')
      place(home,origin,19)
      paths.forEach((p,i)=>{
        const pt=p.at(-1),color=pin(lots[i],i)
        ctx.save();ctx.globalAlpha=.15;dot(ctx,pt,17,color);ctx.restore()
        dot(ctx,pt,9,color,2.5);dot(ctx,pt,3,'#fff')
        place(pins[i],pt)
      })
      drawMoving()
    }
    function update(list){
      if(!Array.isArray(list))return
      const changed=lots.length!==list.length||list.some((l,i)=>{
        const a=routeOf(lots[i],i),b=routeOf(l,i)
        return a.length!==b.length||dist(a.at(-1),b.at(-1))>.00002
      })
      lots=list
      while(pins.length>list.length)pins.pop().remove()
      lots.forEach(writePin)
      if(!amap)note.textContent=list.some(l=>String(l.source).includes('高德'))?'高德算路 · 示意底图，仅供演练':'演练示意图 · 不用于导航'
      if(changed&&!manual)fit()
      else request()
    }
    function hint(){
      confirm.hidden=verts.length<3
      instructionText.textContent=verts.length<3?'点击地图圈出积水区 · 至少 3 点':'点击首点闭合或确认'
      if(verts.length)instructionText.textContent+=' ('+verts.length+')'
    }
    function draw(){
      drawing=true;verts=[];pointer=null;drag=null;instruction.hidden=false
      root.classList.add('br-drawing');hint();request();options.onMode?.('drawing')
    }
    function cancel(){
      drawing=false;verts=[];pointer=null;drag=null;instruction.hidden=true
      root.classList.remove('br-drawing');request();options.onMode?.('idle')
    }
    function blockedIds(list=lots){
      return list.filter((l,i)=>hits(routeOf(l,i),areas)).map(l=>l.id)
    }
    function setPolygon(polygon){
      if(!Array.isArray(polygon))return false
      if(polygon.length&&polygon.length<3)return false
      if(polygon.some(p=>!Array.isArray(p)||p.length<2||!Number.isFinite(+p[0])||!Number.isFinite(+p[1])))return false
      areas=polygon.map(([x,y])=>[+x,+y])
      if(drawing)cancel()
      request()
      options.onBlock?.(blockedIds(),areas.map(p=>[...p]))
      return true
    }
    function finish(){
      if(!drawing||verts.length<3)return false
      return setPolygon(verts)
    }
    const point=e=>{const b=root.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top]}
    const isUI=e=>e.target.closest('button,.br-controls,.br-help,a,input,select,textarea')
    const controller=new AbortController()
    const listen=(el,ev,fn,extra={})=>el.addEventListener(ev,fn,{...extra,signal:controller.signal})
    listen(root,'pointerdown',e=>{
      if(e.button!==0||isUI(e))return
      const p=point(e)
      root.setPointerCapture(e.pointerId)
      drag={id:e.pointerId,start:p,prev:p,moved:false}
    })
    listen(root,'pointermove',e=>{
      if(drawing){pointer=isUI(e)?null:point(e);request();return}
      if(!drag||drag.id!==e.pointerId)return
      const p=point(e)
      if(!drag.moved&&dist(p,drag.start)<3)return
      drag.moved=true;manual=true
      const x=p[0]-drag.prev[0],y=p[1]-drag.prev[1]
      drag.prev=p
      if(amap)amap.panBy(x,y,0)
      else{dx+=x;dy+=y}
      request(true)
    })
    listen(root,'pointerup',e=>{
      if(!drag||drag.id!==e.pointerId)return
      const p=point(e)
      drag=null
      if(!drawing)return
      if(verts.length>=3&&dist(p,project(verts[0]))<15){finish();return}
      if(verts.length&&dist(p,project(verts.at(-1)))<5)return
      verts.push(unproject(p));pointer=null
      if(verts.length>=16)finish()
      else{hint();request()}
    })
    listen(root,'pointercancel',()=>{drag=null})
    listen(root,'pointerleave',()=>{if(drawing){pointer=null;request()}})
    listen(root,'dblclick',e=>{if(isUI(e))return;e.preventDefault();drawing?finish():zoom(1,point(e))})
    listen(root,'wheel',e=>{
      if(isUI(e)||!e.deltaY)return
      e.preventDefault();zoom(clamp(-e.deltaY*.009,-1,1),point(e))
    },{passive:false})
    listen(document,'keydown',e=>{
      if(!drawing||e.target.closest?.('input,textarea,select,[contenteditable="true"]'))return
      if(e.key==='Escape')cancel()
      if(e.key==='Enter')finish()
      if(e.key==='Backspace'){e.preventDefault();verts.pop();hint();request()}
    })
    const resizer=new ResizeObserver(mapSize)
    resizer.observe(root);mapSize()
    function loadAmap(){
      if(dead||!window.AMap?.Map||sdk)return
      try{
        sdk=new window.AMap.Map(live,{center,zoom:13,viewMode:'2D',resizeEnable:true,
          dragEnable:false,doubleClickZoom:false,scrollWheel:false,animateEnable:false,
          keyboardEnable:false,rotateEnable:false,pitchEnable:false,showIndoorMap:false})
        sdk.on('complete',()=>{
          if(dead||loaded)return
          loaded=true;amap=sdk
          root.classList.add('br-amap');scaleBar.hidden=true;scaleBar.style.display='none'
          note.textContent='调度演练 · 非实时灾情'
          fit();options.onMode?.('amap')
        })
        for(const event of ['mapmove','moveend','zoomchange','zoomend'])sdk.on(event,()=>request())
      }catch{options.onError?.('高德底图加载失败，已保留演练示意图。')}
    }
    if(options.key||window.AMap?.Map){
      if(window.AMap?.Map)loadAmap()
      else{
        if(options.securityJsCode)window._AMapSecurityConfig={securityJsCode:options.securityJsCode}
        if(options.serviceHost)window._AMapSecurityConfig={serviceHost:options.serviceHost}
        const loader=document.createElement('script');loader.async=true
        loader.src='https://webapi.amap.com/maps?v=2.0&key='+encodeURIComponent(options.key)
        loader.onload=loadAmap;loader.onerror=()=>options.onError?.('高德地图服务不可用，已保留演练示意图。')
        document.head.append(loader)
      }
    }
    return {update,draw,cancel,finish,clear:()=>setPolygon([]),setPolygon,blockedIds,focus,zoom,fit,
      progress(value){progress=clamp(Number(value)||0,0,1);if(!redrawId)drawMoving()},
      project,unproject,
      destroy(){
        dead=true;controller.abort();resizer.disconnect();cancelAnimationFrame(redrawId)
        sdk?.destroy();[bg,live,ink,labels,moving,ctrls,instruction,scaleBar,note].forEach(e=>e.remove())
        root.classList.remove('br-map','br-drawing','br-amap','br-compact')
      }}
  }
  window.createRainMap=createRainMap
})()
