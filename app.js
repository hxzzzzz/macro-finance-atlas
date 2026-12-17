'use strict';
// Values in a chart share a unit. Time gaps are explicit slots, never zero-filled.
function plot20(groups,title,mode='line'){
 const series=groups.map(({name,rows})=>({name,rows:rows.map(a=>[String(a.t??a.y),Number.isFinite(a.x)?a.x:null,a.status||'',a.kind||'',a.unit||'',a.fy||false])}));
 if(!series.some(s=>s.rows.some(a=>a[1]!=null)))return '<p class="note">当前范围无可绘制的数值</p>';
 return '<finance-chart data-view="'+esc(JSON.stringify({series,title,mode}))+'"></finance-chart>'
}
customElements.define('finance-chart',class extends HTMLElement{
 connectedCallback(){
  if(this.init)return;this.init=true;
  const {series,title,mode}=JSON.parse(this.dataset.view);this.removeAttribute('data-view');
  const safe=s=>esc(String(s)),number=(v,d=3)=>v===0?'0':Math.abs(v)<.0001||Math.abs(v)>=1e14?v.toExponential(3):v.toLocaleString('zh-CN',{maximumFractionDigits:Math.max(d,Math.min(10,2-Math.floor(Math.log10(Math.abs(v)))))});
  const stamp=a=>a[0].slice(0,7),period=a=>a[0].includes('-Q')?4:a[0].length>=7?12:1;
  const dates=series.flatMap(s=>s.rows).sort((x,y)=>stamp(x).localeCompare(stamp(y)));
  const freq=period(dates.at(-1)),unit=dates.filter(a=>a[1]!=null).at(-1)[4];
  const index=t=>+t.slice(0,4)*freq+(freq===1?0:+t.slice(freq===4?6:5,7)-1);
  const label=i=>String(Math.floor(i/freq))+(freq===1?'':freq===4?'-Q'+(i%4+1):'-'+String(i%12+1).padStart(2,'0'));
  let excluded=0;
  for(const s of series){
   s.data=new Map();
   for(const a of s.rows){
    if(period(a)!==freq||a[4]!==unit){excluded++;continue}
    s.data.set(index(stamp(a)),a)
   }
  }
  const all=series.flatMap(s=>[...s.data.keys()]),first=Math.min(...all),end=Math.max(...all);
  let start=first,selected=end,locked=false,type=mode,years=0,extrema=false,screen=false,grid,scale;
  const actual=a=>a&&Number.isFinite(a[1]),breakAt=a=>/断点|口径变更|定义不同/.test(a?.[2]||'');
  const adjacent=(a,b)=>actual(a)&&actual(b)&&!breakAt(b)&&a[3]===b[3]&&a[5]===b[5]&&(!/累计/.test(b[3])||a[0].slice(0,4)===b[0].slice(0,4)&&!(/财年/.test(b[3])&&b[0].endsWith('-10')));
  const compare=(s,i,n)=>{
   const a=s.data.get(i),b=s.data.get(i-n);
   if(!actual(a)||!actual(b)||!Number.isFinite(a[1])||a[3]!==b[3]||a[5]!==b[5]||/断点|定义不同|待核|保密/.test(a[2]+b[2])||(/累计/.test(a[3])&&n!==freq))return '';
   for(let j=i-n+1;j<=i;j++)if(!actual(s.data.get(j))||breakAt(s.data.get(j)))return '';
   const pct=unit.includes('%')||unit.includes('百分'),v=pct?a[1]-b[1]:b[1]>0?(a[1]/b[1]-1)*100:null;
   return v==null?'':(n===freq?'同比 ':'环比 ')+(v>0?'+':'')+number(v,2)+(pct?' 个百分点':'%')
  };
  const format=a=>actual(a)?number(a[1])+' '+unit:'缺报';
  const views={line:'折线',bar:'柱状',area:'面积',table:'表格'};
  const options=(arr,v)=>arr.map(([id,text])=>'<option value="'+id+'"'+(id==v?' selected':'')+'>'+text+'</option>').join('');
  this.innerHTML='<div class="fc-body"><div class="fc-tools"><select aria-label="图表类型" data-kind>'+options(Object.entries(views),type)+'</select><select aria-label="时间范围" data-span>'+options([1,3,5,10,0].map(x=>[x,x?'近 '+x+' 年':'全部']),0)+'</select><button type="button" aria-pressed="false" data-ext>极值</button><button type="button" data-full>全屏</button></div><div class="fc-caption"></div><div class="fc-canvas"></div><div class="fc-output" role="status" aria-live="polite"></div><div class="fc-foot"></div></div><dialog class="fc-dialog" aria-label="'+safe(title)+'"></dialog>';
  const find=s=>this.querySelector(s),body=find('.fc-body'),dialog=find('dialog'),canvas=find('.fc-canvas'),output=find('.fc-output');
  function read(i){
   selected=Math.min(end,Math.max(start,i));const when=label(selected);
   output.innerHTML='<div><strong>'+when+'</strong>'+(locked?' · 已固定':'')+'</div>'+series.map((s,j)=>{
    const a=s.data.get(selected),diff=[compare(s,selected,freq),freq>1?compare(s,selected,1):''].filter(Boolean);
    return '<div><span style="--series:'+colors[j%colors.length]+'">'+safe(s.name)+'</span> <b>'+safe(format(a))+'</b> '+safe(a?.[2]||'')+(a?.[5]?' · 财年':'')+(diff.length?'<small>'+safe(diff.join('　'))+'</small>':'')+'</div>'
   }).join('');
   const focus=canvas.querySelector('.fc-marker');
   if(focus){focus.setAttribute('transform','translate('+scale(selected)+' 0)');focus.innerHTML='<path stroke="#395c68" stroke-dasharray="3 3" d="M0 13V'+grid.y+'"/>'+series.map((s,j)=>actual(s.data.get(selected))?'<circle cy="'+grid.Y(s.data.get(selected)[1])+'" r="4" stroke="white" fill="'+colors[j%colors.length]+'"/>':'').join('')}
   const slider=canvas.querySelector('[role=slider]');
   if(slider){slider.setAttribute('aria-valuenow',selected);slider.setAttribute('aria-valuetext',output.innerText.replaceAll('\n',' '))}
  }
  function draw(){
   start=years?Math.max(first,end-years*freq+1):first;
   const count=end-start+1,slots=Array.from({length:count},(_,j)=>start+j);
   const pts=series.flatMap((s,j)=>slots.flatMap(i=>actual(s.data.get(i))?[{i,j,v:s.data.get(i)[1]}]:[]));
   const caption=label(start)+' — '+label(end)+' · '+unit;
   find('.fc-caption').textContent=caption;
   const focus=canvas.contains(document.activeElement);
   if(!pts.length){canvas.innerHTML='<p>这个范围内没有可用值</p>';output.textContent='';find('.fc-foot').textContent='';return}
   let min=pts.reduce((a,b)=>a.v<=b.v?a:b),max=pts.reduce((a,b)=>a.v>=b.v?a:b);
   find('.fc-foot').innerHTML=(extrema?[['最高',max],['最低',min]].map(([k,a])=>'<button type="button" data-jump="'+a.i+'">'+k+' '+safe(series[a.j].name)+' · '+label(a.i)+' '+number(a.v)+'</button>').join(''):'')+
    (type==='table'?'':'<span>点按固定，再点解除 · 方向键逐期读数</span>')+
    (excluded?'<span>已排除 '+excluded+' 个不同单位或频率的记录</span>':'');
   if(type==='table'){
    canvas.innerHTML='<div class="fc-table" tabindex="0" role="region" aria-label="趋势数据表"><table><thead><tr><th>时期</th>'+series.map(s=>'<th>'+safe(s.name)+'</th>').join('')+'</tr></thead><tbody>'+slots.slice().reverse().map(i=>'<tr><th><button type="button" data-jump="'+i+'">'+label(i)+'</button></th>'+series.map(s=>'<td>'+safe(format(s.data.get(i)))+' '+safe(s.data.get(i)?.[2]||'')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
    read(selected);return
   }
   const width=Math.max(canvas.clientWidth,185),height=screen?Math.max(240,Math.min(innerHeight*.55,600)):width<480?211:245;
   const low=type==='line'?min.v:Math.min(min.v,0),high=type==='line'?max.v:Math.max(max.v,0);
   const d=(high-low||Math.abs(high)*.1||1)/4,base=10**Math.floor(Math.log10(d)),step=base*([1,1.5,2,2.5,3,4,5,7.5,10].find(n=>n>=d/base)||10);
   let lo=Math.floor(low/step),hi=Math.ceil(high/step);
   if(lo===hi){lo--;hi++}
   const ticks=Array.from({length:hi-lo+1},(_,j)=>Number(((lo+j)*step).toPrecision(13)));
   const fmt=v=>v===0?'0':Math.abs(v)>1e7?v.toExponential(3):number(v,Math.min(10,Math.max(1,2-Math.floor(Math.log10(step)))));
   const left=Math.min(width*.43,Math.max(32,Math.max(...ticks.map(v=>fmt(v).length))*7.3+10)),right=width-7,bottom=height-29;
   const Y=v=>bottom-(v-lo*step)*(bottom-15)/((hi-lo)*step);
   const stride=(right-left)/(type==='bar'?count:Math.max(1,count-1));
   scale=i=>count===1?(left+right)/2:left+stride*(i-start+(type==='bar'?.5:0));
   grid={left,right,y:bottom,Y,width};
   let svg=ticks.map(v=>'<path stroke="'+(v===0?'#496673':'#dbe6e8')+'" stroke-width="'+(v===0?1.6:1)+'" d="M'+left+' '+Y(v)+'H'+right+'"/><text class="fc-y" text-anchor="end" x="'+(left-6)+'" y="'+(Y(v)+4)+'">'+fmt(v)+'</text>').join('');
   const span=freq===1?44:width<480?61:72,at=i=>Math.max(span/2,Math.min(width-span/2,scale(i)));
   const marks=[start];
   for(let i=start+1;i<end;i++)if(at(i)-at(marks.at(-1))>=span&&at(end)-at(i)>=span)marks.push(i);
   if(end!==start)marks.push(end);
   for(const i of marks){
    svg+='<path stroke="#b2c7cb" d="M'+scale(i)+' '+bottom+'V'+(bottom+4)+'"/><text class="fc-x" x="'+at(i)+'" text-anchor="middle" y="'+(height-6)+'">'+label(i)+'</text>'
   }
   for(const [j,s] of series.entries()){
    const color=colors[j%colors.length],bw=stride*.8/series.length;
    for(const i of slots){
     const a=s.data.get(i),b=s.data.get(i-1);if(!actual(a))continue;
     const x=scale(i),y=Y(a[1]),dash=/估算|预测|暂定|待核/.test(a[2]);
     if(type==='bar'){
      svg+='<rect class="fc-bar" x="'+(x-stride*.4+bw*j)+'" y="'+Math.min(y,Y(0))+'" width="'+bw+'" height="'+Math.abs(Y(0)-y)+'" fill="'+color+'" opacity="'+(dash?.58:.9)+'"/>'
     }else{
      if(i>start&&adjacent(b,a)){
       const line='M'+scale(i-1)+' '+Y(b[1])+' L'+x+' '+y;
       if(type==='area')svg+='<path fill="'+color+'" opacity=".14" d="'+line+' V'+Y(0)+' H'+scale(i-1)+'Z"/>';
       svg+='<path class="fc-stroke" stroke="'+color+'" stroke-width="2" '+(dash||/估算|预测|暂定/.test(b[2])?'stroke-dasharray="4 3"':'')+' d="'+line+'"/>'
      }
      if(count<=60||!adjacent(b,a)||!adjacent(a,s.data.get(i+1)))svg+='<circle data-observation="'+i+'" class="'+(dash?'pa-est':'fc-point')+'" cx="'+x+'" cy="'+y+'" r="'+(count>60?1.7:2.6)+'" stroke="'+color+'" fill="'+(dash?'white':color)+'"/>'
     }
     if(extrema&&[min,max].some(z=>z.i===i&&z.j===j))svg+='<circle cx="'+x+'" cy="'+y+'" r="5" fill="none" stroke="#9d4b11" stroke-width="2"/>'
    }
   }
   canvas.innerHTML='<div tabindex="0" role="slider" aria-label="'+safe(title)+'，左右箭头切换时期，回车固定" aria-valuemin="'+start+'" aria-valuemax="'+end+'"><svg aria-hidden="true" viewBox="0 0 '+width+' '+height+'">'+svg+'<g class="fc-marker"></g></svg></div>';
   read(selected);if(focus)canvas.firstChild.focus({preventScroll:true})
  }
  function pos(e){
   const box=canvas.querySelector('svg').getBoundingClientRect();
   const x=(e.clientX-box.left)*grid.width/box.width;
   return Math.max(start,Math.min(end,Math.round(start+(x-scale(start))/(scale(start+1)-scale(start)||1))))
  }
  canvas.onpointermove=e=>{if(type!=='table'&&canvas.querySelector('svg')&&!locked&&e.pointerType!=='touch')read(pos(e))};
  canvas.onclick=e=>{if(type!=='table'&&canvas.querySelector('svg')){const i=pos(e);locked=!locked||i!==selected;read(i)}};
  canvas.onkeydown=e=>{
   if(type==='table')return;
   let i=({Home:start,End:end,ArrowRight:selected+1,ArrowLeft:selected-1,ArrowUp:selected+1,ArrowDown:selected-1,PageUp:selected+freq,PageDown:selected-freq})[e.key];
   if(e.key==='Enter'||e.key===' '){locked=!locked;i=selected}
   if(i!==undefined){e.preventDefault();e.stopPropagation();read(i)}
  };
  this.onchange=e=>{e.stopPropagation();if(e.target.hasAttribute('data-kind'))type=e.target.value;else years=+e.target.value;draw()};
  this.onclick=e=>{
   e.stopPropagation();const el=e.target.closest('button');if(!el)return;
   if(el.hasAttribute('data-ext')){extrema=!extrema;el.setAttribute('aria-pressed',extrema);draw()}
   if(el.hasAttribute('data-jump')){locked=true;read(+el.dataset.jump)}
   if(el.hasAttribute('data-full')){
    if(screen){dialog.close();return}
    screen=true;this.append(dialog);dialog.append(body);el.textContent='退出全屏';dialog.showModal();draw();el.focus()
   }
  };
  dialog.remove();
  dialog.onkeydown=e=>{if(e.key==='Escape')e.stopPropagation()};
  dialog.onclose=()=>{screen=false;this.prepend(body);dialog.remove();const el=find('[data-full]');el.textContent='全屏';draw();el.focus()};
  this.ro=new ResizeObserver(()=>{if(canvas.clientWidth!==this.size){this.size=canvas.clientWidth;draw()}});
  this.ro.observe(canvas);draw()
 }
 disconnectedCallback(){this.ro?.disconnect()}
});
// Categories have no continuous time dimension. Keep original buttons in the accompanying source table.
function categories20(title,unit,items){
 const values=items.map(r=>r[1]).filter(Number.isFinite);
 if(!values.length)return '';
 const lo=Math.min(0,...values),hi=Math.max(0,...values),range=hi-lo||1,left=100*(-lo)/range;
 const n=x=>Number.isFinite(x)?x.toLocaleString('zh-CN',{maximumSignificantDigits:6}):'—';
 const ticks=[lo,lo+range/2,hi];
 const bar=items.map(([label,v])=>'<button type="button" class="fc-cat" aria-pressed="false"><span>'+esc(label)+'</span><b>'+n(v)+'</b><span class="fc-rule"><i style="left:'+(100*(Math.min(v||0,0)-lo)/range)+'%;width:'+(100*Math.abs(v||0)/range)+'%;background:'+(v<0?'#b65423':'#007674')+'"></i><em style="left:clamp(0px,'+left+'%,calc(100% - 1px))"></em></span></button>').join('');
 return '<section class="fc-cats" aria-label="'+esc(title)+'"><div class="fc-caption">'+esc(title)+' · '+esc(unit)+' · 竖线为零</div><div class="fc-axis">'+ticks.map(v=>'<span>'+n(v)+'</span>').join('')+'</div>'+bar+'</section>'
}
document.addEventListener('click',e=>{
 const el=e.target.closest('.fc-cat');if(!el)return;
 const on=el.getAttribute('aria-pressed')==='true';
 for(const node of el.parentNode.querySelectorAll('.fc-cat'))node.setAttribute('aria-pressed',String(!on&&el===node))
});


const $=s=>document.querySelector(s), app=$('#app'), detail=$('#detail');
let health={},calendars={},data,C,keys,codes,q,extras,exportRows=[],sourceRows=[],selected;
const fields=['政府收入','政府支出','收支余额','政府总债务','财政自给率','债务收入比'], colors=['#007674','#bb571c','#455ea6','#8c4c8e','#626d1f'];
const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
function fmt(x,n=3){
 if(!Number.isFinite(x))return '—';
 if(x===0)return '0';
 if(Math.abs(x)<10**-n)return (x<0?'负值，绝对值低于 ':'正值，低于 ')+(10**-n).toFixed(n);
 return (x<0?'−':'')+Math.abs(x).toLocaleString('zh-CN',{minimumFractionDigits:n,maximumFractionDigits:n})
}
const link=(changes={})=>{
 const o={...q,...changes};
 panorama.adjustLink(o,changes);
/*DOMESTIC*/ if(o.page!=='budget'||!o.accounts)delete o.accounts;if(o.page!=='budget'||o.accounts||o.part!=='debt'||changes.fy||changes.c&&changes.c!=='USA')delete o.part;if(o.accounts!=='us')delete o.ay;
 if(o.page!=='balance'||o.review||o.match!=='2024'||(changes.page&&!changes.match))delete o.match;
 if(o.page!=='balance'||!o.review){delete o.review;delete o.ry}
 else{delete o.sheet;delete o.quarter;delete o.fy}
/*END_DOMESTIC*/ if(o.page!=='home'){delete o.latest;delete o.order;delete o.map}
 if(String(o.latest)==='1'){delete o.map;delete o.order}
 if(o.map!=='1')delete o.zoom;
 if(o.page!=='compare')delete o.common;
 if(o.page!=='international'){delete o.dy;delete o.tool;delete o.mode}
 if(o.page!=='international'||o.mode!=='stock'||!o.peer)delete o.peer;
 else if(o.c===o.peer){if(q.c!==o.c)o.peer=q.c;else delete o.peer}
 if(o.page!=='balance'){delete o.quarter;delete o.sheet}
 if(!['balance','budget','international'].includes(o.page))delete o.fy;
 if(o.page!=='sources'||o.dict!=='1')for(const k of ['dict','find','topic','def'])delete o[k];
 else for(const k of ['find','topic','def'])if(!o[k])delete o[k];
 if(o.page!=='sources'||o.dict==='1')for(let k of ['rev0','rev1','rev2','revPage'])delete o[k];
 return '#'+new URLSearchParams(o).toString()
};
function go(changes){location.hash=link(changes)}
function options(arr,v){return arr.map(([k,t])=>'<option value="'+esc(k)+'" '+(String(k)===String(v)?'selected':'')+'>'+esc(t)+'</option>').join('')}
function select(label,key,arr,v=q[key]){return '<label>'+label+'<select data-set="'+key+'">'+options(arr,v)+'</select></label>'}
function tabs(key,arr){return '<div class="tabs">'+arr.map(([k,t])=>'<button aria-pressed="'+(q[key]==k)+'" class="'+(q[key]==k?'active':'')+'" data-act="'+key+'" data-v="'+k+'">'+t+'</button>').join('')+'</div>'}
function table(head,body,caption=''){return '<div class="scroll" tabindex="0" role="region" aria-label="'+esc(caption||head.join('、'))+'"><table aria-label="'+esc(caption||head.join('、'))+'"><thead><tr>'+head.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+body.map(row=>'<tr>'+row.map(t=>'<td>'+t+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function panel(title,body,action=''){return '<section class="panel"><div class="row"><h2>'+title+'</h2>'+action+'</div>'+body+'</section>'}
function actions(){return '<div class="actionbar"><button data-copy>复制链接</button><button class="primary" data-export>'+(q.dict==='1'?'下载当前释义':q.page==='sources'?'下载财政口径':'下载当前筛选')+'</button>'+(q.page==='international'&&q.mode==='stock'?'<button data-all>下载全矩阵</button>':'')+'</div>'}
function heading(a,b){return '<div class="row heading"><div><div class="tag">'+a+'</div><h1>'+b+'</h1></div>'+actions()+'<button class="mobile" data-sheet="actions">操作</button></div>'}
function symbol(i,x,y,col,fill){
 const shape=['<circle r="3.8"/>','<rect x="-3.5" y="-3.5" width="7" height="7"/>','<path d="M0 -5L4 3H-4Z"/>','<path d="M0 -5L4 0L0 5L-4 0Z"/>','<path d="M-1.8 -5H1.8V-1.8H5V1.8H1.8V5H-1.8V1.8H-5V-1.8H-1.8Z"/>'][i];
 return '<g transform="translate('+x+' '+y+')" stroke="'+col+'" fill="'+fill+'" stroke-width="2">'+shape+'</g>'
}
function point(c,y,m=+q.m,u=q.u){
 const a=C[c],row=a.years[y]||{},used=m<4?[keys[m+(u==='money'?4:0)]]:m===4?['GGR','GGX']:['GGXWDG','GGR'],raw=used.map(k=>row[k]),unit=m===5?'倍':m===4?'%':u==='money'?'十亿 '+a.currency:'% GDP';
 let status=raw.some(r=>!r)?'未报':raw.every(r=>r[1]==='实绩')?'实绩':raw.find(r=>r[1]!=='实绩')[1],x=null;
 if(status!=='未报'){x=m<4?raw[0][0]:raw[1][0]>0?(raw[0][0]/raw[1][0])*(m===4?100:1):null;if(x===null)status='不可计算'}
 if(q.actual==='1'&&status!=='实绩')x=null;
 return {c,y,m,u,x,unit,status,raw,used}
}
const badge=p=>'<span class="pill '+(p.status==='实绩'?'':'warn')+'">'+p.status+'</span>';
function value(p){
 if(p.x===null)return '—';
 const id=sourceRows.push(p)-1;
 return '<button data-point="'+id+'" class="num '+(p.x<0?'minus':'plus')+'" aria-label="'+esc(C[p.c].name+'，'+p.y+' 年，'+fields[p.m]+' '+fmt(p.x)+'，单位 '+p.unit+'，'+p.status+'，查看来源')+'">'+fmt(p.x)+'</button>'
}
function country(c){return '<a href="'+link({page:'country',c})+'">'+C[c].name+'</a>'}
function drawer(p){
 detail.classList.remove('sheet');
 const a=C[p.c], r=a.denominator[p.y];
 detail.innerHTML='<div class="row"><h2 id="drawerTitle">'+a.name+' · '+p.y+' 年</h2><button onclick="this.closest(\'dialog\').close()">关闭</button></div><p>'+fields[p.m]+' · '+p.unit+'</p><div class="big">'+fmt(p.x)+'</div>'+badge(p)+(p.m>3?'<p>'+['收入 ÷ 支出 × 100%','总债务 ÷ 收入'][p.m-4]+'</p>':'')+
 p.used.map((k,i)=>{let t=a.meta[k];return '<dl>'+Object.entries({'原表位置':'Countries!'+p.raw[i][2]+' · '+k,'显示数值':fmt(p.raw[i][0])+' '+t.unit+' × 10^'+t.multiplier,'工作簿原值':p.raw[i][3]??String(p.raw[i][0]),'实绩截止期':t.cutoff||'待核','报告月份':t.months,'政府范围':t.scope,'债务计价':t.valuation,'官方发布时间':t.published,'核验日期（北京时间）':data.verified}).map(([x,y])=>'<dt>'+x+'</dt><dd>'+esc(y||'未注明')+'</dd>').join('')+'</dl>'}).join('')+
 (p.m<4&&a.fm[p.y]?'<p>FM 同期比率 '+fmt(a.fm[p.y][p.m],5)+'% GDP</p><p class="note">独立复核 · '+data.fm_codes[p.m]+' · 原值 '+a.fm_exact[p.y][p.m]+'% GDP</p>':'')+
 (p.c==='SGP'&&r?'<p class="hint">以一般 GDP 回算四项最大偏差 '+fmt(+r.gap_exact,6)+' 个百分点，改用财年 GDP 后为 '+fmt(+r.fy_gap_exact,6)+' 个百分点。</p>':'')+
 '<p>发布 ID '+data.release+' · '+(data.revisions.some(([k])=>k[0]==='observation'&&k[1]===p.c&&p.used.includes(k[2])&&+k[3]===p.y)?'本版修订了该期数据':'本版未记录该值修订')+'</p><a href="'+data.url+'">IMF · WEO 原始工作簿</a><p>本版变更 '+data.changes+' 条，详见来源与修订。</p>'+termSnippet(p.used.join('/'));detail.showModal()
}
function trend(list,ms=[+q.m],focusYear=+q.y){
 const start=+q.start, end=data.last, years=Array.from({length:end-start+1},(_,i)=>start+i);
 const series=list.flatMap(c=>ms.map(m=>({name:list.length===1?fields[m]:C[c].name,pts:years.map(y=>point(c,y,m))})));
 if(q.page==='compare'&&q.common==='1'){
  years.forEach((y,j)=>{if(series.some(s=>s.pts[j].x===null))series.forEach(s=>s.pts[j].x=null)})
 }
 const a=series.flatMap(s=>s.pts).filter(p=>p.x!==null).map(p=>p.x);
 if(!a.length)return empty();
 const min=Math.min(0,...a),max=Math.max(0,...a),X=y=>72+(y-start)*427/(end-start),Y=v=>18+171*(max-v)/(max-min||1);
 const readout=series.map(s=>{
  const usable=s.pts.filter(p=>p.x!==null),p=s.pts.find(p=>+p.y===+focusYear);
  const amount=p&&p.x!==null?fmt(p.x)+' '+p.unit+'，'+p.status:'无符合筛选的值';
  return s.name+' '+usable.length+' 个观测，'+focusYear+' 年'+amount
 }).join('。');
 let svg='<svg role="img" aria-label="'+esc('趋势图，'+start+' 至 '+end+' 年。'+readout+'。下方提供完整数据表。')+'" viewBox="0 0 520 228" class="chart">';
 for(let j=0;j<=4;j++){let v=min+(max-min)*j/4;svg+='<path d="M72 '+Y(v)+'H501" stroke="#d8e3e6"/><text x="65" y="'+(Y(v)+5)+'" text-anchor="end">'+esc(Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(v))+'</text>'}
 if(min<0&&max>0)svg+='<path class="trend-zero" d="M72 '+Y(0)+'H501" stroke="#576b75" stroke-width="1.35"/>';
 for(const y of [start,Math.floor((start+end)/2),end])svg+='<text text-anchor="middle" x="'+X(y)+'" y="215">'+y+'</text>';
 if(focusYear>=start)svg+='<path stroke="#829397" stroke-dasharray="3 3" d="M'+X(focusYear)+' 12V194"/>';
 series.forEach((s,i)=>s.pts.forEach((p,j)=>{
 const prev=s.pts[j-1];if(p.x===null)return;
 const col=colors[i],dash=[p,prev].some(t=>/估算|预测/.test(t?.status));
 if(prev&&prev.x!==null)svg+='<path stroke="'+col+'" stroke-width="2.6" data-track="'+i+'" '+(dash?'stroke-dasharray="5 4"':'')+' d="M'+X(prev.y)+' '+Y(prev.x)+'L'+X(p.y)+' '+Y(p.x)+'"/>';
 svg+='<g data-mark="'+(sourceRows.push(p)-1)+'" style="cursor:pointer">'+symbol(i,X(p.y),Y(p.x),col,p.status==='实绩'?col:'#fff')+'<circle cx="'+X(p.y)+'" cy="'+Y(p.x)+'" r="7" fill="transparent"/></g>'
 }));
 return '<div class="row"><p>'+series[0].pts[0].unit+' · 选中 '+focusYear+' 年</p>'+select('趋势起点','start',[[2012,2012],[2000,2000]])+'</div><div class="legend">'+series.map((s,i)=>'<span><strong style="color:'+colors[i]+'">'+['●','■','▲','◆','✚'][i]+'</strong> '+s.name+'</span>').join('')+'</div>'+plot20(series.map(s=>({name:s.name,rows:s.pts})),series.map(s=>s.name).join('、'))+'<details><summary>查看原始标记与口径</summary>'+svg+'</svg></details><p class="note">'+series[0].pts[0].unit+' · '+series[0].name+'有 '+series[0].pts.filter(p=>p.x!==null).length+' 个观测。实心为实绩，空心含待核、估算或预测。虚线含估算或预测，缺年断开。</p><details><summary>查看原值与来源</summary>'+table(['报告年',...series.map(s=>s.name)],years.map((y,j)=>[y,...series.map(s=>value(s.pts[j])+' '+badge(s.pts[j]))]).reverse())+'</details>'
}
function empty(){return '<div class="empty">当前条件下没有可用数据。<br><button data-reset>清除筛选</button></div>'}
function exportPoints(pts){exportRows=[['iso3','name','year','indicator','value','unit','status','source','cells','version','scope','indicator_code','currency','multiplier','months','raw_inputs'],...pts.filter(p=>p.x!==null).map(p=>[p.c,C[p.c].name,p.y,fields[p.m],p.m<4?(p.raw[0][3]??p.x):p.x,p.unit,p.status,'IMF WEO',p.raw.map(r=>r[2]).join('+'),data.version+' / '+data.release,C[p.c].meta[p.used[0]].scope,p.used.join('/'),p.u==='money'&&p.m<4?C[p.c].currency:'',p.u==='money'&&p.m<4?9:0,C[p.c].meta[p.used[0]].months,p.raw.map((r,i)=>p.used[i]+'='+(r[3]??r[0])).join(' | ')])]}
function controls(){
 const arr=codes.map(c=>[c,C[c].name]);
 return '<div class="controls">'+(q.page==='country'?select('经济体','c',arr):'')+tabs('m',fields.slice(0,4).map((t,i)=>[i,t]))+
 (q.page==='home'&&q.latest==='1'?'':select('报告年','y',Array.from({length:data.last-1999},(_,i)=>[data.last-i,(data.last-i)+' 年'])))+
 '<button class="mobile" data-sheet="filters">筛选'+(q.actual==='1'?' · 实绩':'')+'</button><div class="row desktop">'+filters()+'</div></div>'
}
function filters(){return (q.page==='home'?select('年份模式','latest',[[0,'同年'],[1,'最近值']]):q.page==='compare'?select('范围','common',[[0,'全部年份'],[1,'共同年份']]):select('单位','u',[['pct','占 GDP'],['money','本币金额']]))+
 '<label><input data-set="actual" type="checkbox" '+(q.actual==='1'?'checked':'')+'>只看实绩</label>'}
let playing=false,timerId=null;
function pause(){
 playing=false;clearTimeout(timerId);
 const b=$('[data-play]');if(b){b.textContent='播放';b.setAttribute('aria-pressed','false')}
}
function stepYear(){
 if(!playing||q.page!=='home'||q.latest==='1'||detail.open)return pause();
 const y=+q.y>=data.last?+q.start:+q.y+1;
 history.replaceState(null,'',link({y}));render();
 if(y===data.last)return pause();
 timerId=setTimeout(stepYear,1400)
}
function timebar(){
 return '<div class="timebar"><button data-play aria-pressed="'+playing+'">'+(playing?'暂停':'播放')+'</button><span>'+q.start+'</span><input aria-label="按年查看" aria-valuetext="'+q.y+' 年" type="range" data-set="timeline" min="'+q.start+'" max="'+data.last+'" value="'+q.y+'"><span>'+data.last+'</span>'+select('排序','order',[['desc','从高到低'],['asc','从低到高'],['iso','按代码']])+'</div>'
}
// Geography is an optional layer. Values and state always come from point().
let geography=null,geoRequest=null;
const atlasTints={warm:['#b54c19','#953d17','#712709'],blue:['#2771a1','#185681','#103953']};
const atlasCuts=[[25,40],[25,40],[3,6],[60,120]];
function ink(p){
 if(p.x===null)return p.status==='未报'||p.status==='不可计算'?'absent':'excluded';
 if(!p.x)return 'zero';
 const [a,b]=atlasCuts[p.m],v=Math.abs(p.x);
 return atlasTints[p.x<0?'warm':'blue'][v<a?0:v<b?1:2]
}
function brief(p){
 if(p.x===null)return ink(p)==='absent'?p.status:'已排除';
 if(+p.m===2&&Math.abs(p.x)>=.001&&p.x>0)return '+'+fmt(p.x);
 return fmt(p.x)
}
function mapToggle(expanded=false){
 return '<button class="map-toggle" aria-expanded="'+expanded+'" data-map-toggle><svg aria-hidden="true" width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.45"><circle cx="10" cy="10" r="8.2"/><ellipse cx="10" cy="10" rx="3.7" ry="8.2"/><path d="M2 10H18M3 6H17M3 14H17"/></svg>'+(expanded?'收起地图':'查看地图')+'</button>'
}
function geoCredit(){
 return '<div class="note-links note"><a href="https://www.naturalearthdata.com/about/terms-of-use/">Natural Earth 公有领域数据</a><a href="https://github.com/nvkelso/natural-earth-vector/tree/v5.1.2/geojson">底图原件 v5.1.2</a></div><p class="note">比例尺 1∶1.1 亿，陆地轮廓与城市点经投影简化，省略南极地区。未绘行政界线。点位仅用于查找经济体，数值来自 IMF WEO，非城市统计。原始资料链接需联网。</p>'
}
function atlasFrame(){
 return '<section class="panel atlas" aria-labelledby="map-title"><div class="row map-header"><h2 id="map-title">'+q.y+' 年 · '+fields[q.m]+' <span class="geo-unit">（% GDP）</span></h2>'+mapToggle(true)+'</div>'+timebar()+
 '<div id="map-layer" aria-busy="true"><p role="status">正在读取本版陆地轮廓，排序表可直接查看。</p></div></section>'
}
function atlasLegend(){
 const [a,b]=atlasCuts[+q.m],seq=+q.m===2;
 const ramp=(color,label)=>'<span class="ramp">'+atlasTints[color].map(c=>'<i style="background:'+c+'"></i>').join('')+label+'</span>';
 return '<div class="geo-key">'+(seq?ramp('warm','− 赤字')+ramp('blue','+ 盈余'):ramp('blue',fields[q.m]))+
 '<span>由浅至深'+(seq?'按绝对值':'')+'　&lt; '+a+'、'+a+' 至不足 '+b+'、≥ '+b+' <span class="geo-unit">（% GDP）</span></span></div>'+
 '<div class="geo-key note"><span>○ 报零</span><span><i class="hatch"></i> 未报</span><span>× 筛选排除</span><span>无点为样本外</span><span>估 · 估算或预测</span><span>核 · 财年待核</span><span>分档只表示大小</span></div>'
}
function dot(p,x,y,clr){
 let shape='<circle cx="'+x+'" cy="'+y+'" r="7" fill="'+(clr==='absent'?'url(#atlas-gap)':p.x?clr:'#fff')+'" stroke="'+(p.x?'#fff':'#445b69')+'" stroke-width="1.5"/>';
 if(clr==='excluded')shape+='<path d="M-3 -3L3 3M-3 3L3 -3" transform="translate('+x+' '+y+')" fill="none" stroke="#435b69" stroke-width="2"/>';
 if(p.x&&+p.m===2)shape+='<path d="M-3.5 0H3.5'+(p.x>0?'M0 -3.5V3.5':'')+'" transform="translate('+x+' '+y+')" fill="none" stroke="white" stroke-width="1.7"/>';
 return shape
}
function geoPlot(host){
 const a=geography.anchors,points=Object.keys(a).map(c=>point(c,+q.y));
 const shown=points.filter(p=>p.x!==null),hidden=points.filter(p=>ink(p)==='excluded').length;
 const count=label=>points.filter(p=>p.status.includes(label)&&p.x!==null).length;
 const summary=shown.length+' / '+codes.length+' 个经济体有值，实绩 '+count('实绩')+'，估算或预测 '+count('估算')+'，待核 '+count('待核')+'，未报 '+(codes.length-shown.length-hidden)+'，已排除 '+hidden+'。';
 const current=points.find(p=>p.c===q.c);
 const [sx,sy,,,city]=a[q.c],zoom=q.zoom==='1';
 const bounds=zoom?[Math.max(0,Math.min(1000,sx-100)),Math.max(0,Math.min(395,sy-70)),200,140]:[0,0,1200,535];
 const local=points.filter(p=>{const [x,y]=a[p.c];return x>=bounds[0]&&x<bounds[0]+bounds[2]&&y>=bounds[1]&&y<bounds[1]+bounds[3]});
 let nearList='';
 let lines='',markers='',tags='';
 for(const p of points){
  const [x,y,lx,ly]=a[p.c],clr=ink(p),active=p.c===q.c;
  // Clipped leader lines stop beneath the label. Real location stays on the coast layer.
  lines+='<path d="M'+x+' '+y+'L'+lx+' '+ly+'" class="'+(active?'active':'')+'"/>';
  if(!zoom)markers+=dot(p,x,y,clr);
  else if(local.includes(p)){
   markers+='<g transform="translate('+x+' '+y+') scale(.62)">'+dot(p,0,0,clr)+'</g>';
   nearList+='<button data-local="'+p.c+'" aria-pressed="'+active+'"><strong>'+C[p.c].name+'</strong><b style="color:'+(p.x?clr:'#506878')+'">'+brief(p)+'</b>'+badge(p)+'</button>'
  }
  const type=/估算|预测/.test(p.status)?'est':p.status.includes('待核')?'check':'';
  const label=C[p.c].name+' '+q.y+' 年 '+fields[p.m]+' '+brief(p)+(p.x===null?'':' % GDP')+(brief(p)===p.status?'':' '+p.status);
  tags+='<button type="button" data-pin="'+p.c+'" class="map-pin '+type+'" aria-label="'+esc(label)+'" aria-pressed="'+active+'" style="left:'+lx/12+'%;top:'+ly/5.35+'%;--tone:'+(p.x?clr:'#506878')+'"><span>'+C[p.c].name+(type==='est'?' · 估':type==='check'?' · 核':'')+'</span><b>'+brief(p)+'</b></button>'
 }
 const focus='<circle class="geo-halo" cx="'+sx+'" cy="'+sy+'" r="13"/>';
 const label=(zoom?C[q.c].name+'定位点周边，图内 '+local.length+' 个经济体，':'世界分布，')+q.y+' 年'+fields[q.m]+'占 GDP 比重。'+summary+'下方排序表提供各经济体数值和状态。';
 const chart='<div class="geo-scene '+(zoom?'geo-zoom':'')+'"><div class="map-field"><svg role="img" aria-label="'+esc(label)+'" viewBox="'+bounds.join(' ')+'" class="geo-svg">'+
 '<defs><pattern id="atlas-gap" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" fill="#f2f4f4"/><path d="M0 5L5 0" stroke="#506878" stroke-width="2"/></pattern></defs>'+
 '<path fill="none" stroke="#dce7ea" d="'+geography.grid+'"/>'+
 '<path fill="#cfdedc" stroke="#9db7b6" stroke-width=".7" fill-rule="evenodd" d="'+geography.land+'"/>'+
 '<g class="geo-lines">'+lines+'</g>'+markers+focus+'</svg>'+(!zoom?tags:'')+'</div>'+(zoom?'<div class="neighbors"><h3>图内经济体 · '+local.length+' 个 <span class="geo-unit">（% GDP）</span></h3>'+nearList+'</div>':'')+'</div>';
 const where='<div class="geofocus"><div class="locate"><button data-neighbor="-1" aria-label="上一个经济体">←</button>'+select('定位','c',points.map(p=>[p.c,C[p.c].name]))+'<button data-neighbor="1" aria-label="下一个经济体">→</button></div><div class="map-outcome"><strong>'+country(q.c)+'</strong> '+(current.x!==null?value(current)+' % GDP':brief(current))+' '+badge(current)+'</div><span class="note">定位点 · '+esc(city)+'</span><button data-geo-zoom aria-pressed="'+zoom+'">'+(zoom?'返回全球':'局部放大')+'</button></div>';
 host.innerHTML='<p class="note">'+summary+'点击数值查原表。</p>'+where+chart+atlasLegend()+
 '<details><summary>定位方式与底图来源</summary>'+geoCredit()+'<p class="note">“估”指估算或预测，“核”指财年待核。颜色范围不随换年变化。无值与筛选排除的经济体可在排序表下方查阅原因。</p></details>';
 host.setAttribute('aria-busy','false')
}
function geoError(host){
 host.innerHTML='<div class="hint" role="alert">地图加载或校验失败。下方排序表和下载仍可用。 <button data-map-retry>重新加载地图</button></div>';
 host.setAttribute('aria-busy','false')
}
function loadWorld(){
 const host=$('#map-layer');if(!host)return;
 if(geography){geoPlot(host);return}
 if(failed.has('map')){geoError(host);return}
 if(geoRequest)return;
 geoRequest=readModule('map').then(obj=>{geography=obj},()=>failed.add('map')).finally(()=>{
  geoRequest=null;
  if($('#map-layer'))loadWorld()
 })
}
function locateWorld(e){
 if(!geography||!e.target.closest('.geo-svg'))return;
 const el=e.target.closest('.geo-svg'),box=el.getBoundingClientRect();
 const view=el.viewBox.baseVal,x=view.x+(e.clientX-box.left)*view.width/box.width,y=view.y+(e.clientY-box.top)*view.height/box.height;
 const near=Object.entries(geography.anchors).filter(([, [xx,yy]])=>xx>=view.x&&xx<view.x+view.width&&yy>=view.y&&yy<view.y+view.height).map(([c,[px,py]])=>[c,Math.hypot(px-x,py-y)]).sort((a,b)=>a[1]-b[1])[0];
 if(!near||near[1]*box.width/view.width>22)return;
 pause();go({c:near[0]})
}

function home(){
 const latest=q.latest==='1',opened=!latest&&q.map==='1';
 const recent=c=>{for(let y=data.last;y>=2000;y--){let p=point(c,y);if(p.x!==null)return p}return point(c,data.last)};
 const all=codes.map(c=>latest?recent(c):point(c,+q.y)),pts=all.filter(p=>p.x!==null);
 if(!latest)pts.sort((a,b)=>(q.order==='iso'?0:(q.order==='asc'?a.x-b.x:b.x-a.x))||a.c.localeCompare(b.c));
 exportPoints(pts);
 const scale=playing?codes.flatMap(c=>Array.from({length:data.last-+q.start+1},(_,i)=>point(c,i+ +q.start).x??0)):pts.map(p=>p.x);
 const lo=Math.min(0,...scale),hi=Math.max(0,...scale),range=hi-lo||1,z=-lo/range*100;
 let body=pts.map(p=>[country(p.c),'<div class="scale" style="--z:'+z+'%"><i class="'+(p.x<0?'neg':'')+'" style="background:'+ink(p)+';left:'+(z+Math.min(0,p.x)/range*100)+'%;width:'+Math.abs(p.x)/range*100+'%"></i></div>',value(p),badge(p),'<button aria-label="选择'+C[p.c].name+'趋势" data-act="c" data-v="'+p.c+'">'+(q.c===p.c?'已选':'趋势')+'</button>']);
 let list=table(['经济体','相对位置','% GDP','状态','查看'],body).replaceAll('<td><div class="scale"', '<td class="bar"><div class="scale"').replace('<th scope="col">相对位置','<th class="bar" scope="col">相对位置');
 if(latest)list=table(['经济体','报告年','% GDP','状态'],pts.map(p=>[country(p.c),p.y,value(p),badge(p)]));
 let p=latest?recent(q.c):point(q.c,+q.y);
 return heading('财政总览　 /　 IMF WEO · '+data.version,fields[q.m]+'占 GDP 比重')+controls()+(opened?atlasFrame():'')+
 '<div class="grid">'+panel((latest?'各国最近值':q.y+' 年')+' · '+pts.length+' / 20 个经济体','<p class="note">实绩 '+pts.filter(p=>p.status==='实绩').length+' 个 · 估算或预测 '+pts.filter(p=>p.status.includes('估算')).length+' 个 · 待核 '+pts.filter(p=>p.status.includes('待核')).length+' 个 · 已排除 '+(20-pts.length)+' 个经济体。'+(latest?'跨年数据不排名。':+q.m===2?'负值为赤字，正值为盈余。':'按所选顺序排列。')+'点击数字查原表。</p>'+
 (latest||opened?'':timebar())+'<div class="ranking">'+(pts.length?list:empty())+'</div>'+(pts.length<20?'<details><summary>未列入的经济体</summary>'+all.filter(p=>p.x===null).map(p=>C[p.c].name+' · '+p.status).join('，')+'</details>':''),!latest&&!opened?mapToggle():'')+
 '<div class="stack" id="trend" tabindex="-1"><button class="mobile" data-back>返回所选行</button>'+panel(country(q.c)+' · '+p.y+' 年 '+fields[q.m],'<div class="big">'+value(p)+' <small>% GDP</small></div>'+badge(p)+trend([q.c],undefined,p.y),'<a href="'+link({page:'compare',list:[q.c,q.c==='USA'?'CHN':'USA'].join(',')})+'">加入对比 →</a>')+
 panel('如何读这张表','<p>年份按 IMF 报告年标注。跨年财年及统计范围可能不同，核对具体口径后再比较。</p><p>实绩截止期以各国原表为准。点击数值核对原始坐标及财年。</p><a href="'+link({page:'sources'})+'">数据版本与计算方法 →</a>')+'</div></div>'
}
function balanceBars(c){
 const a=Array.from({length:data.last-+q.start+1},(_,i)=>point(c,+q.start+i,2));
 const peak=Math.max(...a.map(p=>Math.abs(p.x||0)))||1;
 return '<p>'+a[0].unit+' · 零轴左侧为赤字，右侧为盈余。</p>'+table(['年份','收支余额',a[0].unit,'状态'],a.reverse().map(p=>[p.y,'<div class="scale" style="--z:50%;min-width:75px"><i class="'+(p.x<0?'neg':'')+'" style="left:'+(50+Math.min(0,p.x)/peak*50)+'%;width:'+Math.abs(p.x)/peak*50+'%"></i></div>',value(p),badge(p)]))
}
function archive(){
 let c=q.c,a=C[c],pts=fields.map((_,i)=>point(c,+q.y,i));
 exportPoints(pts);
 return heading('经济体档案　 /　 '+c,a.name+' · '+q.y+' 年')+controls()+'<p class="note">'+esc(a.meta.GGR.scope)+' · '+esc(a.meta.GGR.months)+' · 实绩截止 '+esc(a.meta.GGR.cutoff)+'</p>'+
 '<div class="cards">'+pts.map(p=>{let last=point(c,+q.y-1,p.m);return '<article><div>'+fields[p.m]+'</div><div class="big">'+value(p)+'</div><small>'+p.unit+'　</small>'+badge(p)+'<p class="note">较 '+(+q.y-1)+' 年 '+(p.x===null||last.x===null?'—':fmt(p.x-last.x)+' '+(p.unit.includes('%')?'个百分点':p.unit))+'</p></article>'}).join('')+'</div>'+
 denominatorPanel(c,q.y)+'<div class="grid">'+panel(fields[q.m]+'趋势',trend([c]))+panel('收入与支出',trend([c],[0,1]))+'</div><div class="grid">'+panel('历年收支余额',balanceBars(c))+panel('政府总债务',trend([c],[3])+'<h3>继续查阅 '+a.name+'</h3><div class="row">'+['budget','balance','international'].map(page=>'<a href="'+link({page,c})+'">'+pages[page]+' →</a>').join('')+'</div>')+'</div>'
}
function compare(){
 let list=q.list.split(','),pts=list.map(c=>point(c,+q.y)),diff=pts[0].x!==null&&pts[1].x!==null?fmt(pts[0].x-pts[1].x):'—';
 const common=y=>list.every(c=>point(c,y).x!==null);
 exportPoints(list.flatMap(c=>Array.from({length:data.last+1-Number(q.start)},(_,i)=>point(c,+q.start+i)).filter(p=>q.common==='0'||common(p.y))));
 if(q.common==='1'&&!common(+q.y)){pts.forEach(p=>p.x=null);diff='—'}
 return heading('跨经济体对比　 /　 2–5 个经济体',fields[q.m]+' · '+q.y+' 年')+controls()+
 panel('对比顺序','<div class="selected">'+list.map((c,i)=>'<label>'+(i+1)+'<select aria-label="第 '+(i+1)+' 个经济体" data-slot="'+i+'">'+options(codes.filter(k=>k===c||!list.includes(k)).map(k=>[k,C[k].name]),c)+'</select></label>'+(i?'<button data-up="'+i+'" aria-label="前移'+C[c].name+'">前移</button>':'')+(list.length>2?'<button data-remove="'+i+'" aria-label="移除'+C[c].name+'">移除</button>':'')).join('')+(list.length===5?'<p role="status">已达 5 国上限，请先移除或替换。</p>':'<select aria-label="添加经济体" data-slot="'+list.length+'">'+options([['','＋ 添加'],...codes.filter(k=>!list.includes(k)).map(k=>[k,C[k].name])],'')+'</select>')+'</div><p>按前两个经济体计算　'+C[list[0]].name+' − '+C[list[1]].name+' = <strong>'+diff+' 个百分点</strong></p>'+(diff==='—'?'<p class="hint">当年不可比，缺少符合条件的数值。'+list.filter(c=>point(c,+q.y).x===null).map(c=>C[c].name).join('、')+' <button data-reset>取消实绩限制</button></p>':''))+
 '<div class="grid">'+panel('同期趋势',trend(list))+panel('同年比较',table(['经济体','% GDP','状态'],pts.map(p=>[country(p.c),value(p),badge(p)]))+'<p class="note">跨年财年和政府范围可能不同。点击数值核对。</p>')+'</div>'
}

const pages={overview:'财政全景',world:'全球总览',home:'财政总览',country:'经济体',compare:'对比',budget:'预算',balance:'资产负债',international:'跨境投资',sources:'来源与修订'};
function scopeTable(){
 const labels=['经济体','实绩边界（收入）','报告月份','来源列示范围'];
 const terms={'Central Government':'中央政府','State Government':'州级政府','Local Government':'地方政府','Social Security Funds':'社会保障基金','Nonmonetary Financial Public Corporations':'非货币性金融公共企业','Nonfinancial Public Corporation':'非金融公共企业'};
 const jump='<div class="scope-find"><label>定位经济体 <select id="scope-code">'+options(codes.map(c=>[c,C[c].name]),q.c)+'</select></label><button data-locate-scope>跳到该行</button></div>';
 const cell=(i,content)=>'<td role="cell"><span class="scope-label" aria-hidden="true">'+labels[i]+'</span>'+content+'</td>';
 const body=codes.map(c=>{
  const {cutoff,months,scope}=C[c].meta.GGR;
  const parts=String(scope||'').split(';').map(s=>s.trim()),known=parts.every(x=>Object.hasOwn(terms,x));
  const translation=known?'<span class="scope-zh">'+parts.map(x=>terms[x]).join('、')+'</span>':'';
  const period={'January/December':'1 月至 12 月','April/March':'4 月至次年 3 月'}[months]||'';
  return '<tr role="row" data-scope-code="'+c+'"><th scope="row" role="rowheader">'+country(c)+'</th>'+
   cell(1,'<span class="scope-cutoff">'+esc(cutoff||'未披露')+'</span>')+
   cell(2,'<span class="scope-period">'+period+'</span><span class="scope-original" lang="en">'+esc(months||'—')+'</span>')+
   cell(3,translation+'<span class="scope-original" lang="en">'+esc(scope||'—')+'</span>')+'</tr>'
 }).join('');
 return '<h3>财政收入的统计范围</h3><p class="note">按 WEO 收入序列列示。不同经济体涵盖的政府部门可能不同。中文为本站译名，英文保留原表写法。</p>'+
  jump+'<div class="scroll scope-table" tabindex="0" role="region" aria-label="财政收入 · 各经济体的来源列示范围">'+
  '<table role="table" aria-label="财政收入的报告期与政府部门范围"><thead role="rowgroup"><tr role="row">'+labels.map(t=>'<th scope="col" role="columnheader">'+t+'</th>').join('')+'</tr></thead>'+
  '<tbody role="rowgroup">'+body+'</tbody></table></div>'
}
function sources(){
 if(q.dict==='1')return glossaryView();
 exportRows=[['iso3','indicator','cutoff','months','scope','row'],...codes.flatMap(c=>Object.values(C[c].meta).map(t=>[c,t.indicator,t.cutoff,t.months,t.scope,t.source_row]))];
 return heading('数据与方法　 /　 修订记录','来源与修订')+'<p>'+data.verified+' 核验（北京时间） · 数据版本 '+data.release+' · 变化 '+data.changes+' 项。</p>'+
 '<p><a class="term-entry" href="'+termHref('',true)+'">查询指标释义 <span>共 '+Object.keys(data.catalogue.items).length+' 项　→</span></a></p>'+
 panel('来源检查 · 北京时间',monitorHeader()+'<div id="health-content">'+healthPanel()+'</div>')+
 panel('官方发布日历',calendarPanel())+
 panel('本版变更',revisionTable())+
 panel('取数与使用说明',sourceTable())+
 panel('财政监测报告 · FM','<p>四项占 GDP 比率用于独立核对财政主表。未按 WEO 实绩边界筛选。下载涵盖全部经济体和复核年度，按原件哈希区分抓取版本。</p><button data-fm>下载 FM 复核原值</button>')+
 panel('地图与定位',geoCredit())+
 panel('分母与折算依据','<p>分母复核覆盖 20 个经济体，2012 至 '+data.last+' 年，每年六项输入。年末汇率按六个经济体分别列出，同一美元报价可在多国复用。原值保留原币种和报价方向。</p><div class="row"><button data-reference="all_gdp">下载全部分母输入</button><button data-reference="all_rates">下载六国汇率输入</button></div>')+
 panel('财政主表','<p>使用国际货币基金组织《世界经济展望》Countries 表的本币金额和占 GDP 比率，并用《财政监测报告》独立复核。</p><p>观察值按三位小数展示。单项下载保留工作簿底层原值，派生值的 raw_inputs 列列出各项输入。底层尾数来自表格存储，不能据此推断统计精度。</p><p>财政自给率 = 收入 ÷ 支出 × 100%。债务收入比 = 期末总债务 ÷ 年度收入，不能理解为还清债务的年数。</p><div class="note-links"><a href="'+data.url+'">World Economic Outlook，'+data.version+'</a><a href="https://www.imf.org/external/datamapper/datasets/FM">Fiscal Monitor</a><a href="https://www.imf.org/en/About/copyright-and-terms">数据使用条款</a></div>'+
 '<p class="hint">新加坡的财年与自然年不同。2024 年用财年 GDP 作分母，四项最大偏差从 '+fmt(+C.SGP.denominator[2024].gap_exact,6)+' 变为 '+fmt(+C.SGP.denominator[2024].fy_gap_exact,6)+' 个百分点。南非的财年标签与报告月份仍需核对。</p>'+
 scopeTable())
}
function viewDescription(){
 if(q.page==='overview')return panorama.description();
 if(q.page==='world')return '全球总览 · '+q.globe;
 const page=pages[q.page],name=C[q.c].name;
 if(q.dict==='1')return '指标释义'+(q.def?' · '+termFor(q.def).title:'');
 if(q.page==='sources')return page+' · 版本 '+data.release;
/*DOMESTIC*/ if(q.match)return page+' · '+name+' · 2024 年末核对';
 if(q.review)return page+' · '+statementTitle();
 if(q.accounts)return page+' · '+accountTitle();
/*END_DOMESTIC*/ if(q.page==='budget')return page+' · '+name+' · '+q.fy+' 年';
 if(q.page==='balance')return page+' · '+name+' · 对外头寸 '+q.fy+' 年 · 信贷 '+q.quarter+' · 部门金融表 '+(q.sheet||'暂无完整季度');
 if(q.page==='international'){
  const tool={pipall:'证券投资',bonds:'债务证券',dipall:'直接投资'}[q.tool];
  return page+' · '+name+(q.peer?' · 对手方 '+C[q.peer].name:'')+' · '+(q.mode==='trade'?'对全球交易 · '+q.fy+' 年':tool+'双边持仓 · '+q.dy+' 年末');
 }
 const who=q.page==='compare'?q.list.split(',').map(c=>C[c].name).join('、'):name;
 const period=q.page==='home'&&q.latest==='1'?'各经济体最近值':q.y+' 年';
 return [page,who,fields[q.m],period,q.actual==='1'?'只看实绩':'',q.page==='compare'&&q.common==='1'?'共同年份':'',q.page==='country'&&q.u==='money'?'本币金额':''].filter(Boolean).join(' · ');
}
let modeTarget=null;
function render(){
 const reading=panorama.capture();
 const p=new URLSearchParams(location.hash.slice(1)),one=(k,opts,v)=>opts.includes(p.get(k))?p.get(k):v;
 let list=[...new Set((p.get('list')||'').split(',').filter(c=>codes.includes(c)))].slice(0,5);
 q={page:one('page',Object.keys(pages),p.has('page')||p.has('m')||p.has('map')||p.has('latest')?'home':'overview'),c:one('c',codes,'CHN'),y:one('y',Array.from({length:data.last-1999},(_,i)=>String(i+2000)),String(data.last)),m:one('m',['0','1','2','3'],'2'),actual:one('actual',['0','1'],'0'),start:one('start',['2000','2012'],'2012'),list:list.length>=2?list.join(','):'CHN,USA',v:data.release,latest:one('latest',['0','1'],'0'),common:one('common',['0','1'],'0')};
 if(q.page==='overview')panorama.read(p);
 panorama.extraRead(p);
/*DOMESTIC*/ if(q.page==='balance'&&Object.hasOwn(statementNames,p.get('review'))){
  q.review=p.get('review');q.c=q.review;
  q.ry=one('ry',statementYears[q.review],'2024')
 }
 if(q.page==='budget'&&p.get('part')==='debt'&&!p.has('accounts'))q.part='debt';
 if(q.page==='budget'&&Object.hasOwn(accountNames,p.get('accounts'))){
  q.accounts=p.get('accounts');q.c=q.accounts==='us'?'USA':'CHN';
  if(q.accounts==='us')q.ay=one('ay',['2025','2026'],'2025')
 }
/*END_DOMESTIC*/ const stock=q.page==='international'&&p.get('mode')!=='trade';
 const moduleName=/*DOMESTIC*/q.accounts?null:/*END_DOMESTIC*/stock?'holdings':['international','balance','budget'].includes(q.page)?'detail':null;
 const years=books?reportYears():[],tool=one('tool',['pipall','bonds','dipall'],'pipall'),dy=edges?Object.keys(edges[tool]).sort().reverse():[],quarters=books?creditPeriods(books[q.c]):[];
 const defaultYear=p.has('y')&&years.includes(q.y)?q.y:q.page==='budget'?years.find(y=>codes.some(c=>books[c][y]?.audit?.budget)):years[0];
 if(/*DOMESTIC*/!q.review&&/*END_DOMESTIC*/moduleName==='detail'&&books)q.fy=one('fy',years,defaultYear||years[0]);
 if(q.page==='home'&&q.latest==='0'){q.order=one('order',['desc','asc','iso'],'desc');if(p.has('map'))q.map=one('map',['0','1'],'0');if(q.map==='1'&&p.has('zoom'))q.zoom=one('zoom',['0','1'],'0')}
 if(q.page==='sources')for(const k of ['rev0','rev1','rev2','revPage'])if(p.has(k))q[k]=p.get(k).slice(0,60);
 if(q.page==='sources'&&(p.get('dict')==='1'||p.has('def'))){
  q.dict='1';q.topic=one('topic',Object.keys(data.catalogue.sections),'');q.def=one('def',Object.keys(data.catalogue.items),'');q.find=(p.get('find')||'').slice(0,60);
  for(const key of ['rev0','rev1','rev2','revPage'])delete q[key]
 }
 if(/*DOMESTIC*/!q.review&&/*END_DOMESTIC*/q.page==='balance'&&books){
  q.quarter=one('quarter',quarters,quarters[0]);
  const available=financialPeriods(books[q.c]);
  if(available.length)q.sheet=one('sheet',available,available[0]);
  /*DOMESTIC*/if(isLocal()&&!p.has('review')&&p.get('match')==='2024'&&matchCodes.includes(q.c)&&available.includes('2024-Q4')){
    Object.assign(q,{match:'2024',fy:'2024',sheet:'2024-Q4',quarter:'2024-Q4'})
  }/*END_DOMESTIC*/
 }
 if(q.page==='international'){
  q.mode=stock?'stock':'trade';
  if(stock&&p.has('peer')){const other=p.get('peer');if(codes.includes(other)&&other!==q.c)q.peer=other}
  // Keep the other tab's period while its dataset is still unloaded.
  if(stock&&/^\d{4}$/.test(p.get('fy')))q.fy=p.get('fy');
  if(!stock&&!edges){
   if(/^\d{4}$/.test(p.get('dy')))q.dy=p.get('dy');
   if(p.has('tool'))q.tool=one('tool',['pipall','bonds','dipall'],'pipall');
  }
 }
 if(modeTarget!==q.mode)modeTarget=null;
 if(q.page==='international'&&edges)Object.assign(q,{dy:one('dy',dy,dy[0]),tool});
 q.u=q.page==='country'?one('u',['pct','money'],'pct'):'pct';
 if(+q.y<2012)q.start='2000';
 sourceRows=[]; exportRows=[];
 $('#menu').textContent=pages[q.page]+' · 菜单';
 $('#menu').setAttribute('aria-expanded','false');$('#nav').classList.remove('open');
 $('#live').textContent='';
 panorama.nav27();
 if(moduleName&&!(stock?edges:books)){
 if(failed.has(moduleName)){unavailable(moduleName);return}
 app.innerHTML='<p role="status">正在读取'+pages[q.page]+' · '+esc(p.get(stock?'dy':'fy')||'最近可用期')+'…</p>';
 readModule(moduleName).then(d=>{if(stock)edges=d;else books=d},()=>failed.add(moduleName)).finally(render);return
 }
 const focus=document.activeElement,sel=focus?.matches('[data-swap-peer]')?'[data-swap-peer]':/*DOMESTIC*/focus?.matches('.st-year')?'.st-year[aria-current]':/*END_DOMESTIC*/focus?.matches('[data-geo-zoom]')?'[data-geo-zoom]':focus?.matches('[data-local]')?'[data-local="'+focus.dataset.local+'"]':focus?.matches('[data-map-toggle]')?'[data-map-toggle]':focus?.matches('[data-pin]')?'[data-pin="'+focus.dataset.pin+'"]':focus?.matches('[data-neighbor]')?'[data-neighbor="'+focus.dataset.neighbor+'"]':focus?.hasAttribute('data-play')?'[data-play]':focus?.hasAttribute('data-slot')?'[data-slot="'+focus.dataset.slot+'"]':focus?.hasAttribute('data-set')?'[data-set="'+focus.dataset.set+'"]':focus?.hasAttribute('data-pick')?'[data-pick="'+focus.dataset.pick+'"]':focus?.hasAttribute('data-act')?'[data-act="'+focus.dataset.act+'"][data-v="'+focus.dataset.v+'"]':null;
 app.innerHTML=panorama.navSub()+(q.page==='sources'&&q.dict!=='1'?panorama.supplements():'')+({overview:panorama.show,world:panorama.globalView,home,country:archive,compare,budget,balance,international,sources})[q.page]();
 if(q.map==='1')loadWorld();
 if(/*DOMESTIC*/!q.accounts&&!q.review&&/*END_DOMESTIC*/['balance','international','budget'].includes(q.page))app.insertAdjacentHTML('beforeend',tracePanel());
 if(exportRows.length<2&&app.querySelector('[data-export]'))app.querySelector('[data-export]').disabled=true;
 if(modeTarget&&(focus===document.body||focus?.matches('[data-act="mode"]'))){
  app.querySelector('[data-act="mode"][data-v="'+modeTarget+'"]')?.focus();
 }else if(q.page==='compare'&&focus?.matches('[data-up],[data-remove]')){
  const slot=focus.hasAttribute('data-up')?Number(focus.dataset.up)-1:Math.min(Number(focus.dataset.remove),q.list.split(',').length-1);
  app.querySelector('[data-slot="'+slot+'"]')?.focus();
 }else if(sel)app.querySelector(sel)?.focus({preventScroll:true});
 modeTarget=null;
 if(q.page==='international'&&p.has('peer')&&!q.peer)app.insertAdjacentHTML('afterbegin','<p class="hint" role="status">'+(stock?'对手方须在样本内且不能和报告方相同。已显示当前报告方的全部方向。':'交易按单个经济体对全球统计，已忽略双边对手方。')+'</p>');
 if([...p].some(([k,v])=>Object.hasOwn(q,k)&&k!=='v'&&v!==q[k]||k==='dict'&&q.page==='sources'&&v!=='1'))app.insertAdjacentHTML('afterbegin','<p class="hint" role="status">部分参数不适用或超出范围，已调整。'+(q.dict==='1'?'请核对筛选条件和指标编号。':/*DOMESTIC*/q.match?'年末核对使用 2024 年及第四季度末。':q.accounts||q.review?'请核对专题和报告期。':/*END_DOMESTIC*/'跨国对比统一为占 GDP 比重，名单最多 5 国。')+'</p>');
/*DOMESTIC*/ if(q.page==='balance'&&(p.has('review')&&!q.review||p.has('ry')&&!q.review))
  app.insertAdjacentHTML('afterbegin','<p class="hint" role="status">核对专题不在可用范围，已返回部门表。</p>');
 if(q.page==='balance'&&p.has('match')&&!q.match)app.insertAdjacentHTML('afterbegin','<p class="hint" role="status">当前选择没有相符的年末核对表。请核对经济体、年份和专题。</p>');
 if(q.review==='CHN'){
  const graph=app.querySelector('.st-history'),active=graph.querySelector('[aria-current]');
  graph.scrollLeft=active.offsetLeft-(graph.clientWidth-active.offsetWidth)/2
 }
 if(q.page==='budget'&&(p.has('accounts')&&!q.accounts||p.has('ay')&&p.get('ay')!==q.ay))
  app.insertAdjacentHTML('afterbegin','<p class="hint" role="status">专题或财年超出已核验范围，已切换至可用数据。</p>');
/*END_DOMESTIC*/ if(/*DOMESTIC*/!q.accounts&&/*END_DOMESTIC*/q.page==='budget'&&p.has('y')&&!p.has('fy')&&q.fy!==q.y)app.insertAdjacentHTML('afterbegin','<p class="hint">所选年超出预算核对范围，改用 '+q.fy+' 年。</p>');
 if(p.has('v')&&p.get('v')!==data.release)app.insertAdjacentHTML('afterbegin','<p class="hint">链接指向其他版次 '+esc(p.get('v'))+'，当前显示 '+data.release+'。请核对版次。</p>');
 updateWatch();
 if(!$('[data-feedback]'))$('footer').insertAdjacentHTML('beforeend','　<button data-feedback>反馈数据问题</button>');
 $('#stamp').textContent=(embedded?'离线快照，数据不会自动更新，原表链接需联网 · ':'')+data.verified+' 主表核验 · '+(macro?macro.verified+' 扩展核验 · ':'')+data.release;
 const description=viewDescription()+(q.map==='1'?(q.zoom==='1'?' · 地图局部放大':' · 全球地图'):'');
 $('#live').textContent=description;
 document.title=description+' · 全球经济体财务观察台';
 panorama.restore(reading);
/*DOMESTIC*/ if(q.part==='debt')requestAnimationFrame(()=>{
  const target=app.querySelector('[data-national]')?.closest('section')?.querySelector('section');
  if(target){target.setAttribute('tabindex','-1');target.focus({preventScroll:true});target.scrollIntoView({block:'start'})}
 })/*END_DOMESTIC*/
}
// A report is plain text. Do not include free searches, a local address, or an unknown URL parameter.
function feedbackDetails(){
 if(!data||!q)return;
 const parsed=new URLSearchParams(link().slice(1));
 const safe=new URLSearchParams();
 for(const k of ['page','c','at','path','fold','obs','y','m','start','u','list','actual','latest','common','order','map','zoom','fy','dy','tool','mode','peer','quarter','sheet','dict','def',/*DOMESTIC*/'accounts','ay','part','review','ry','match',/*END_DOMESTIC*/'v']){
  const v=parsed.get(k);if(v&&/^[A-Za-z0-9_.,-]{1,56}$/.test(v))safe.set(k,v)
 }
 const summary=[$('#stamp').textContent,viewDescription(),'筛选串 #'+safe.toString(),'具体位置与疑问','原表位置或复查依据'].join('\n');
 const channel=/*DOMESTIC*/isLocal()?'粘贴到本项目对话中':/*END_DOMESTIC*/'向站点维护者反馈';
 detail.classList.remove('sheet');
 detail.innerHTML='<div class="row"><h2 id="drawerTitle">反馈数据问题</h2><button data-dismiss>关闭</button></div>'+
  '<p>复制这份记录，'+channel+'。请补充有疑问的数值、表名和原表位置。若涉及下载，请说明选择的范围。</p>'+
  '<label class="note" for="feedback-summary">核对信息</label><textarea readonly rows="8" id="feedback-summary"></textarea>'+
  '<div class="row"><button class="primary" data-report-copy>复制核对信息</button><span class="note" role="status" id="report-status">仅生成文字，不会自动发送。</span></div>'+
  '<p class="note">记录省略了搜索词和本机地址。请勿附上账号、原件、备份或内部日志。</p>';
 const field=detail.querySelector('#feedback-summary');
 field.value=summary;
 detail.querySelector('[data-dismiss]').onclick=()=>detail.close();
 detail.querySelector('[data-report-copy]').onclick=async()=>{
  const state=detail.querySelector('#report-status');
  try{
   if(!navigator.clipboard?.writeText)throw Error('unavailable');
   await navigator.clipboard.writeText(summary);
   if(state.isConnected)state.textContent='已复制。请在粘贴后补充具体问题。'
  }catch{
   if(!field.isConnected||!detail.open)return;
   field.focus();field.select();state.textContent='已选中全部记录，请手动复制。'
  }
 };
 detail.showModal()
}
function download(all=false){
/*DOMESTIC*/ if(q.match){exportMatch(false);return}
 if(q.review){saveCSV(exportRows,'evidence_'+q.review+'_'+q.ry);return}
 if(q.accounts){saveCSV(exportRows,'budget_'+q.accounts+'_'+(q.ay||(q.accounts==='gg'?'2021_2025':'2025')));return}
/*END_DOMESTIC*/ if(q.dict==='1'){if(exportRows.length>1)saveCSV(exportRows,'definitions_'+data.verified);return}
 const out=exportRows.filter((r,i)=>!i||all||exportRows[0][0]!=='reporter'||r[0]===q.c);
 saveCSV(out.map((r,i)=>[...r,...attribution(r,i)]),q.page+(all?'_matrix_':'_')+(q.page==='international'&&q.mode==='stock'?q.dy:['international','budget','balance'].includes(q.page)?q.fy:q.y))
}
function saveCSV(out,name){
 out=describedRows(out);
 const encode=v=>'"'+(typeof v==='string'&&!/^-\d+(?:\.\d+)?(?:[Ee][+-]?\d{1,2})?$/.test(v)&&/^[=+@\-\t\r]/.test(v)?"'":'')+String(v??'').replaceAll('"','""')+'"';
 const a=document.createElement('a');
 a.href=URL.createObjectURL(new Blob(['\ufeff'+out.map(r=>r.map(encode).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));a.download=name+'_'+q.v+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
app.addEventListener('submit',e=>{if(e.target.id==='term-form'){e.preventDefault();filterTerms();$('#term-list a')?.focus()}});
app.addEventListener('input',e=>{if(e.target.id==='term-search'&&!e.isComposing)filterTerms()});
app.addEventListener('compositionend',e=>{if(e.target.id==='term-search')filterTerms()});
app.addEventListener('change',e=>{
 if(e.target.id==='term-topic'){filterTerms();return}
 const t=e.target,k=t.dataset.set,c=t.dataset.pick;
 if(t.dataset.slot!==undefined&&t.value){let list=q.list.split(",");list[+t.dataset.slot]=t.value;go({list:list.join(",")})}
 if(k==='timeline'){pause();go({y:t.value});return}
 if(/^rev[012]$/.test(k)){go({[k]:t.value,revPage:1});return}
 if(k==='c'&&q.page==='balance'&&!books[t.value]?.[q.sheet]?.financial){go({c:t.value,sheet:financialPeriods(books[t.value])[0]||''});return}
 if(k)go({[k]:t.type==='checkbox'?+t.checked:t.value});
 if(c)go({list:(t.checked?[...q.list.split(','),c]:q.list.split(',').filter(x=>x!==c)).join(',')})
});
document.addEventListener('click',async e=>{
 if(e.target.closest?.('.geo-svg')){locateWorld(e);return}
 const mark=e.target.closest('[data-mark]');
 if(mark){mark.focus?.({preventScroll:true});pause();drawer(sourceRows[+mark.dataset.mark]);return}
 const b=e.target.closest('button');if(!b)return;
 const d=b.dataset;
 if(b.matches('[data-point],[data-sheet],[data-ref],[data-interest],[data-copy],[data-refresh-status],[data-swap-peer],[data-equation],[data-up],[data-remove],[data-feedback]'/*DOMESTIC*/+', [data-acct],[data-evidence],[data-calc]'/*END_DOMESTIC*/)&&!detail.open&&document.activeElement!==b)b.focus({preventScroll:true});
 /*DOMESTIC*/if(d.calc!==undefined){showMatch(d.calc);return}
 if(d.sixDownload!==undefined){exportMatch(true);return}/*END_DOMESTIC*/
 if(d.locateScope!==undefined){
  const c=$('#scope-code')?.value;
  if(codes.includes(c)){
   const row=$('[data-scope-code="'+c+'"]'),target=row?.querySelector('a');
   if(target){
    target.focus({preventScroll:true});
    row.scrollIntoView({block:'center',inline:'nearest'});
    $('#live').textContent='已定位到'+C[c].name+'的财政收入范围。'+(row.querySelector('.scope-zh')?.textContent||C[c].meta.GGR.scope||'未披露')
   }
  }
  return
 }
 if(d.refreshStatus!==undefined){checkStatus(true);return}
 if(b.id==='term-clear')filterTerms(true);
 if(playing&&d.play===undefined)pause();
 if(d.play!==undefined){if(playing)pause();else{playing=true;stepYear();$('[data-play]')?.focus({preventScroll:true})}return}
 if(d.mapToggle!==undefined){go({map:q.map==='1'?0:1});return}
 if(d.mapRetry!==undefined){failed.delete('map');$('#map-layer').innerHTML='<p role="status">正在重新加载地图…</p>';$('#map-layer').setAttribute('aria-busy','true');$('[data-map-toggle]').focus({preventScroll:true});loadWorld();return}
 if(d.geoZoom!==undefined){go({zoom:q.zoom==='1'?0:1});return}
 if(d.pin||d.local){go({c:d.pin||d.local});return}
 if(d.neighbor){const order=Object.keys(geography.anchors);go({c:order[(order.indexOf(q.c)+Number(d.neighbor)+order.length)%order.length]});return}
 if(d.up||d.remove!==undefined){let list=q.list.split(','),i=+d.up;if(d.up)[list[i-1],list[i]]=[list[i],list[i-1]];else list.splice(+d.remove,1);go({list:list.join(',')})}
 if(d.swapPeer!==undefined&&q.peer){go({c:q.peer,peer:q.c});return}
 if(d.downloadPair!==undefined&&q.peer){pairExport();return}
 if(d.equation!==undefined){showEquation(d.equation);return}
 if(d.saveEquation!==undefined){equationExport(d.saveEquation);return}
 if(d.feedback!==undefined){feedbackDetails();return}
 if(d.interest!==undefined)interestDrawer();
 if(d.ref)sourceDrawer(+d.ref);
 if(d.sheet){pause();sheet(d.sheet)}
 if(d.back!==undefined){const t=app.querySelector('[data-act="c"][data-v="'+q.c+'"]');t?.focus();t?.scrollIntoView({block:'center'})}
 if(d.act==='c'&&q.page==='home'&&innerWidth<1200){setTimeout(()=>{$('#trend')?.focus();$('#trend')?.scrollIntoView();$('#live').textContent=viewDescription()+' · 趋势'},80)}
 if(d.act==='mode'&&q.mode!==d.v)modeTarget=d.v;
 if(d.act)go({[d.act]:d.v});
 if(d.point!==undefined){pause();drawer(sourceRows[+d.point])}
 if(d.revisions!==undefined)downloadRevisions();
 if(d.reference)exportReference(d.reference);
 if(d.fm!==undefined){
  const rows=[['iso3','period','metric','label','value','unit','locator','source_url','source_sha256','retrieved_utc','release_id','frequency','scope','status','terms','processing','source_version']];
  for(const c of codes)for(const [year,vals] of Object.entries(C[c].fm_exact))data.fm_codes.forEach((k,i)=>{
   rows.push([c,year,k,fields[i],vals[i],'% GDP','/values/'+k+'/'+c+'/'+year,...data.sources['base/'+k],data.release,'A','IMF Fiscal Monitor · 占 GDP 百分比','独立复核，实绩边界未核',refTerms.imf,'保留原始比率，不套用 WEO 实绩标签','未披露，见原件哈希'])
  });
  saveCSV(rows,'fm_check_2012_'+data.last)
 }
/*DOMESTIC*/ if(d.evidence!==undefined){statementDrawer(+d.evidence);return}
 if(d.acct!==undefined){acctDrawer(+d.acct);return}
/*END_DOMESTIC*/ if(d.national!==undefined)downloadNational();
 if(d.export!==undefined||d.all!==undefined)download(d.all!==undefined);
 if(d.copy!==undefined){
 const local=isLocal(),url=(local?'':location.href.split('#')[0])+link();
 try{await navigator.clipboard.writeText(url);b.textContent=local?'已复制筛选串，在同版打开':'已复制'}
 catch{detail.innerHTML='<h2 id="drawerTitle">手动复制'+(local?'筛选串 · 请在同版打开':'链接')+'</h2><textarea aria-label="复制内容" rows="6" style="width:100%"></textarea><button onclick="this.parentNode.close()">关闭</button>';const el=detail.querySelector('textarea');el.value=url;if(!detail.open)detail.showModal();el.select()}
 }
 if(d.reset!==undefined)go({actual:0,common:0})
});
window.addEventListener('hashchange',()=>{if(data){pause();const old=q;detail.close();render();
 if(q.page==='overview')return;
 /*DOMESTIC*/if(q.match&&old.match===q.match&&old.c!==q.c&&!document.activeElement?.closest('.match-controls')){
  scrollTo(0,0);app.focus({preventScroll:true});return
 }/*END_DOMESTIC*/if(/*DOMESTIC*/q.match!==old.match||q.review!==old.review||q.accounts!==old.accounts||/*END_DOMESTIC*/q.page!==old.page||q.def!==old.def||q.dict!==old.dict){
 const back=old.def&&q.dict==='1'&&!q.def?[...document.querySelectorAll('[data-term-id]')].find(a=>a.dataset.termId===old.def):null;
 if(back){back.focus({preventScroll:true});back.scrollIntoView({block:'center'})}
 else{scrollTo(0,0);if(/*DOMESTIC*/q.match!==old.match||q.review!==old.review||q.accounts!==old.accounts||/*END_DOMESTIC*/q.dict==='1'||old.dict==='1')app.focus({preventScroll:true})}
 }else if(document.activeElement?.matches('[data-map-toggle]'))document.activeElement.scrollIntoView({block:'nearest'})}});
let macro=null;
const embedded=null;
const pending=new Map(),failed=new Set();
async function readModule(k){
 if(pending.has(k))return pending.get(k);
 const job=(async()=>{
 const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),k==='map'?8000:20000);
 let raw;
 try{raw=embedded?embedded[k]:await fetch(k+'.json',{cache:'no-cache',signal:abort.signal}).then(r=>{if(!r.ok)throw Error();return r.text()})}finally{clearTimeout(timer)}
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),b=>b.toString(16).padStart(2,'0')).join('');
 if(hash!==app.dataset[k])throw Error();
 const rows=JSON.parse(raw);
 if(k==='map'&&(rows.version!==1||rows.naturalEarth!=='v5.1.2'||rows.terms!=='https://www.naturalearthdata.com/about/terms-of-use/'||
   ![rows.land,rows.grid].every(path=>typeof path==='string'&&/^[MLZ0-9. -]+$/.test(path))||Object.keys(rows.anchors).length!==codes.length||
   !codes.every(c=>Array.isArray(rows.anchors[c])&&rows.anchors[c].length===6&&rows.anchors[c].slice(0,4).every((v,i)=>Number.isFinite(v)&&v>0&&v<(i%2?535:1200)))))throw Error('invalid map');
 if(k==='fiscal'&&(/*DOMESTIC*/!validAccounts(rows)||!validStatements(rows)||/*END_DOMESTIC*/rows.release!==app.dataset.version||rows.schema_version!==3||rows.reference?.version!==1||rows.workbook_precision!==1||!validCatalogue(rows)||Object.keys(rows.countries).length!==20))throw Error();
 if(k==='fiscal'&&!Object.values(rows.countries).every(a=>Object.values(a.years).every(r=>Object.values(r).every(v=>Array.isArray(v)&&v.length===4&&typeof v[3]==='string'&&Number.isFinite(v[0])&&Number(v[3])===v[0]))))throw Error('invalid fiscal cell');
 /*DOMESTIC*/if(k==='detail'&&!validMatches(rows))throw Error('invalid annual match');/*END_DOMESTIC*/
 if(k==='detail'&&!rows.CHN?.[2024]?.audit||k==='holdings'&&!rows.pipall?.[2025]?.USA)throw Error();
 return rows
 })();
 pending.set(k,job);
 try{return await job}finally{pending.delete(k)}
}
function unavailable(k){
 const labels={holdings:'持仓',detail:'部门与交易明细',fiscal:'财政主表'};
 const prior=app.dataset.prior;
 app.innerHTML='<h1>'+labels[k]+'数据暂不可用</h1><p role="alert">文件缺失、网络中断或版本校验未通过。</p><button data-retry>重试</button> '+(k==='fiscal'&&prior&&location.pathname.includes('/v/')?'<a href="../'+prior+'/">查看已验证前版</a>':'<a href="#page=home">返回总览</a>');
 app.querySelector('[data-retry]').onclick=()=>{failed.delete(k);k==='fiscal'?start():render()}
}

const watcher={timer:0,inflight:null,last:0,status:'pending',other:'',day:'',manual:false};
const intervalMs=60000;
function monitorHeader(){
 if(embedded)return '';
 return '<div class="watch-row"><span id="watch-clock" class="note"></span>'+
  '<button type="button" data-refresh-status>刷新检查状态</button></div>'+
  '<p class="note">页面可见时每分钟读取本站状态。刷新不会触发上游采集。</p>'
}
function updateMessage(){
 if(embedded)return '';
 if(watcher.other){
  const next=new URL(/^\/v\/[a-f0-9]{16}\/(?:index\.html)?$/.test(location.pathname)&&isLocal()?'../../':'./',location.href);
  next.searchParams.set('release',watcher.other);
  next.hash=link({v:watcher.other}).slice(1);
  return '<div id="version-change" class="hint watch-row" role="status"><span>站点已切换版本。当前页面与下载仍使用 <bdi>'+esc(data.release)+
    '</bdi>。'+(watcher.status==='lost'?'最新状态暂时无法确认。':'')+'</span><a class="watch-next" href="'+esc(next.href)+'">保留筛选，打开当前版</a></div>'
 }
 return ''
}
function updateWatch(){
 if(embedded||!data||!q)return;
 const clock=$('#watch-clock'),refresh=$('[data-refresh-status]');
 const time=watcher.last?new Date(watcher.last).toLocaleTimeString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'';
 if(clock)clock.textContent=watcher.status==='lost'?(time?'状态读取失败，上次读取 '+time:'状态读取失败，稍后自动重试'):
   watcher.other?'正在查看历史版本':time?'页面读取时间　'+time:'正在读取检查状态…';
 if(refresh){
  refresh.setAttribute('aria-disabled',String(!!watcher.inflight));
  refresh.setAttribute('aria-busy',String(!!watcher.inflight));
  refresh.textContent=watcher.inflight?'正在读取…':'刷新检查状态'
 }
 if(!app.querySelector('h1')||app.querySelector('[data-retry]'))return;
 const affected=groupsForPage().filter(g=>['检查失败','检查延迟'].includes(health[g]?.result)||health[g]?.paused||health[g]?.overdue);
 const symptoms=affected.map(g=>groupNames[g]+' · '+esc(health[g].result)+(health[g].paused?'，暂停待核':'')+'，上次成功 '+beijing(health[g].success));
 const msg=symptoms.length?'<div class="hint" id="group-alert" role="alert">'+symptoms.join('。')+'。仍展示前次通过核验的统计期。</div>':'';
 const stale=watcher.status==='lost'&&watcher.last&&!watcher.other?'<p class="hint" id="status-lost" role="status">暂时无法读取站点状态。保留上次检查信息，连接恢复后自动重试。</p>':'';
 const markup=updateMessage()+stale+msg;
 let holder=$('#watch-notices');
 if(!holder){
  if(!markup)return;
  holder=document.createElement('div');holder.id='watch-notices';app.prepend(holder)
 }
 if(holder.noticeMarkup===markup)return;
 const hadFocus=holder.contains(document.activeElement);
 holder.noticeMarkup=markup;holder.innerHTML=markup;
 if(!markup)holder.remove();
 if(hadFocus)(app.querySelector('.watch-next')||app).focus({preventScroll:true})
}
function setHealthPanel(){
 const h=$('#health-content');
 if(h)h.innerHTML=healthPanel();
 const old=$('#publication-calendar');
 if(!old)return;
 const open=[...old.querySelectorAll('details')].reverse().map(d=>d.open);
 const focused=old.contains(document.activeElement)?[...old.querySelectorAll('summary,a')].reverse().indexOf(document.activeElement):-1;
 old.outerHTML=calendarPanel();
 const fresh=$('#publication-calendar');
 [...fresh.querySelectorAll('details')].reverse().forEach((d,i)=>{d.open=!!open[i]});
 if(focused!==-1)[...fresh.querySelectorAll('summary,a')].reverse()[focused]?.focus({preventScroll:true})
}
function releaseState(x,key){
 if(!x||typeof x.version!=='string'||!/^[0-9a-f]{16}$/.test(x.version))return null;
 if(x.version!==key)return {other:x.version,health:{},calendars:{}};
 const record=r=>r&&typeof r==='object'&&!Array.isArray(r);
 const timestamp=v=>typeof v==='string'&&/^\d{4}-\d\d-\d\dT/.test(v)&&Number.isFinite(Date.parse(v));
 if(!record(x.checks)||x.calendar!=null&&!record(x.calendar))return null;
 const records={},dates={};
 for(const name of Object.keys(groupNames)){
  if(!Object.hasOwn(x.checks,name))continue;
  const r=x.checks[name];
  if(!record(r)||!Number.isSafeInteger(r.missed)||r.missed<0||
    !['已检查，暂无新版','已检查，站点有更新','检查失败','检查延迟'].includes(r.result)||
    (r.due!=null&&!timestamp(r.due))||(r.success!=null&&!timestamp(r.success))||
    (r.paused!=null&&typeof r.paused!=='boolean')||(r.overdue!=null&&typeof r.overdue!=='boolean'))return null;
  records[name]=r
 }
 for(const org of Object.keys(calendarSources)){
  if(!Object.hasOwn(x.calendar||{},org))continue;
  const d=x.calendar[org];
  if(!record(d)||(d.checked!=null&&!timestamp(d.checked))||(d.events!=null&&!Array.isArray(d.events)))return null;
  dates[org]=d
 }
 return {other:'',health:records,calendars:dates}
}
function installHealth(x){
 const state=releaseState(x,app.dataset.version);
 const day=new Date().toISOString().slice(0,10);
 const was=watcher.status;
 let changed=watcher.day!==day;
 if(state){
  changed=changed||watcher.other!==state.other||JSON.stringify(health)!==JSON.stringify(state.health)||JSON.stringify(calendars)!==JSON.stringify(state.calendars);
  health=state.health;calendars=state.calendars;
  watcher.other=state.other;watcher.last=Date.now();watcher.status='ok';watcher.day=day
 }else watcher.status='lost';
 if(!data)return;
 if(changed)setHealthPanel();
 updateWatch();
 const feedback=$('#status-reader');
 if(feedback&&(watcher.manual||was!==watcher.status||changed))feedback.textContent=
   watcher.status==='lost'?'未取得最新检查状态。':
   watcher.other?'本站当前版本与本页不同。':
   was==='lost'?'已恢复站点连接，检查状态已刷新。':
   watcher.manual?'检查状态已刷新。':'来源检查状态有变化。';
 watcher.manual=false
}
async function readStatus(){
 if(data)panorama.pull27();
 const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),3500);
 try{
  const r=await fetch('./status.json',{cache:'no-store',mode:'same-origin',redirect:'error',credentials:'omit',signal:ctrl.signal});
  if(!r.ok)throw Error();
  const raw=await r.text();
  if(raw.length>131072)throw Error();
  return JSON.parse(raw)
 }catch{return null}finally{clearTimeout(timeout)}
}
function planRefresh(){
 clearTimeout(watcher.timer);
 if(!embedded&&data&&!document.hidden)watcher.timer=setTimeout(()=>checkStatus(),intervalMs)
}
function checkStatus(manual=false){
 if(embedded||!data||document.hidden||watcher.inflight)return;
 clearTimeout(watcher.timer);
 watcher.manual=manual;
 watcher.inflight=readStatus().then(x=>{watcher.inflight=null;installHealth(x)}).finally(planRefresh);
 updateWatch()
}
function resumeWatch(){
 if(embedded||!data)return;
 if(!document.hidden&&!watcher.inflight)checkStatus();
 else clearTimeout(watcher.timer)
}
document.addEventListener('visibilitychange',resumeWatch);
window.addEventListener('pageshow',event=>{if(event.persisted)resumeWatch()});
window.addEventListener('pagehide',()=>clearTimeout(watcher.timer));
async function start(){
 let d;
 const status=embedded?null:readStatus();
 try{d=await readModule('fiscal')}catch{unavailable('fiscal');return}
 let held=false;
 if(!embedded){
  const pending=Symbol();
  const result=await Promise.race([status,new Promise(r=>setTimeout(()=>r(pending),80))]);
  held=result===pending;
  if(!held)installHealth(result)
 }
 data=d;C=d.countries;codes=Object.keys(C);keys=d.keys;
 try{
  const ext=await readModule('macro');
  if(ext.build!==data.release||!codes.every(c=>ext.values[c]))throw Error('version');
  macro=ext;
 }catch(e){console.warn('扩展指标未能核验',e.message)}
 if(held)watcher.inflight=status.then(x=>{watcher.inflight=null;installHealth(x)}).finally(planRefresh);
 render();panorama.pull27();if(!held)planRefresh()
}
const groupNames={/*DOMESTIC*/statements:'四国资产核对',accounts:'国别预算核对',/*END_DOMESTIC*/fiscal:'财政主表',budget:'预算',national:'中美专题',wealth:'资产负债',credit:'信贷',holdings:'双边持仓',transactions:'对全球交易'};
function groupsForPage(){if(q.page==='overview'||q.page==='world')return Object.keys(groupNames);/*DOMESTIC*/if(q.match)return ['wealth'];if(q.review)return ['statements','wealth'];if(q.accounts)return ['accounts','national','fiscal'];/*END_DOMESTIC*/return ({budget:['budget','national'],balance:['wealth','credit'],international:q.mode==='stock'?['holdings']:['transactions','wealth'],sources:Object.keys(groupNames)})[q.page]||['fiscal']}
function beijing(t){return t&&Number.isFinite(Date.parse(t))?new Date(t).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'暂无记录'}
const calendarSources={
 treasury:['美国财政部','https://fiscaldata.treasury.gov/datasets/monthly-statement-public-debt/'],
 bis:['国际清算银行','https://data.bis.org/release-calendar'],
 imf:['国际货币基金组织','https://data.imf.org/en/Release-Calendar']
};
const calendarLabels={MSPD:'联邦债务月报',TOTAL_CREDIT:'非金融部门信贷',WEO:'世界经济展望',FM:'财政监测报告',DIP:'直接投资持仓',PIP:'证券投资持仓',BOP:'国际收支',IIP:'国际投资头寸',GFS_SOO:'政府收支',GFS_COFOG:'政府职能支出',ER:'汇率'};
function statusTime(stamp){
 const ms=Date.parse(stamp);
 if(!Number.isFinite(ms))return '暂无记录';
 const value=new Date(ms+8*3600000).toISOString().slice(0,16).replace('T',' ');
 return '<time datetime="'+esc(stamp)+'">'+value+'</time>'
}
function healthPanel(){
 if(embedded)return '<p>离线文件固定在本版，不自动更新。检查时间和下次计划请在本机服务中查看。核对原表和机构日历需联网。</p>';
 const current=Object.keys(groupNames).filter(g=>health[g]);
 if(watcher.status==='pending'&&!current.length)return '<p role="status">正在查询检查信息。页面可继续使用。</p>';
 if(!current.length)return '<p class="hint" role="status">未取得本版的检查记录。页面仍可查阅已核验数据，暂时无法确认最新检查时间。</p>';
 const records=Object.entries(groupNames).map(([k,n])=>{
  const r=health[k]||{},problem=r.paused||r.overdue||r.missed>0;
  return '<li data-group="'+k+'"><strong>'+n+'</strong><span class="result'+(problem?' needs-review':'')+'">'+esc(r.result||'暂无记录')+(r.paused?' · 暂停待核':'')+'</span>'+
   '<span><small>最后成功</small>'+statusTime(r.success)+'</span><span><small>下次应查</small>'+(r.paused?'复核后恢复':statusTime(r.due))+'</span></li>'
 });
 return '<p>每天 10:17 检查到期来源。数据通过核验且内容有变化时，站点才更新版本。</p>'+
  '<ul class="check-list" aria-label="来源检查状态">'+records.join('')+'</ul>'
}
function calendarPanel(){
 const day=new Date().toISOString().slice(0,10),future=[],past=[];
 const type={expected:'预计更新',by:'最迟发布',planned:'计划发布',revision:'计划修订'};
 const checks=Object.entries(calendarSources).map(([org,[label,href]])=>{
  const doc=calendars[org]||{};
  for(const e of Array.isArray(doc.events)?doc.events:[]){
   if(!Object.hasOwn(calendarLabels,e?.code)||!Object.hasOwn(type,e.kind)||!/^\d{4}-\d{2}-\d{2}$/.test(e.date))continue;
   const title=calendarLabels[e.code]+(e.period?' · '+esc(e.period):'');
   const html='<li><div><time datetime="'+e.date+'">'+e.date+'</time><span>'+type[e.kind]+'</span></div><div><strong>'+title+'</strong><span>'+label+' · '+esc(e.code)+(doc.missed?' · 沿用上次日历':'')+'</span></div></li>';
   (e.date>=day?future:past).push([e.date,html])
  }
  return '<li><a href="'+href+'">'+label+'</a><span>'+(doc.paused?'暂停待核':doc.missed?'检查失败，保留上次日历':!doc.checked?'暂未核验':'上次核验')+'</span> '+(doc.checked?statusTime(doc.checked):'')+'</li>'
 });
 const rows=arr=>'<ul class="bulletins">'+arr.map(t=>t[1]).join('')+'</ul>';
 const dates=future.length?rows(future.sort((a,b)=>a[0].localeCompare(b[0]))):'<p class="note">'+(embedded?'离线文件不读取动态日历。':'当前没有可展示的后续公告。')+'</p>';
 const history=past.length?'<details><summary>近期公告日期（'+past.length+'）</summary>'+rows(past.sort((a,b)=>b[0].localeCompare(a[0])))+'</details>':'';
 const links=embedded?'<ul class="calendar-providers">'+Object.values(calendarSources).map(([label,href])=>'<li><a href="'+href+'">'+label+'（需联网）</a></li>').join('')+'</ul>':'<ul class="calendar-providers">'+checks.join('')+'</ul>';
 return '<div id="publication-calendar"><p>日期按机构公告列示。公告前一天到后两天每日核对，实际入库以当次校验为准。</p>'+dates+history+
  '<details><summary>检查频率与官方日历</summary><p>中美专题与双边持仓'+/*DOMESTIC*/'及国别预算核对'+/*END_DOMESTIC*/'通常每 28 天检查一次，其余组每周检查。财政主表在 4 月和 10 月每天检查。未匹配到日期时沿用常规周期。</p>'+links+'<p class="note">核验时间为北京时间。日历只提示检查时点，不能据此推定数据库版次、报告期或实绩状态。</p></details></div>'
}
// Country panorama. Each location is a stable path inside the existing versioned dashboard.
const panorama=(()=>{
 const groups=[
  ['fiscal','政府财政','收支余额','M3 9h18L12 3 3 9ZM5 12v5m5-5v5m4-5v5m5-5v5M3 21h18'],
  ['debt','政府债务','政府总债务','M5 4h14v17l-4-2-3 2-3-2-4 2V4Zm4 5h6m-6 5h6'],
  ['household','居民财务','住户及相关机构信贷','M3 11 12 3l9 8M5 10v10h14V10m-9 10v-6h4v6'],
  ['business','企业财务','非金融企业信贷','M3 21V9l6 4V9l6 4 1-10h4l1 18H3Zm4-4h1m3 0h1m3 0h1'],
  ['wealth','国家净财富','净财富核算','m12 3 10 5-10 5L2 8 12 3Zm-10 9 10 5 10-5M2 16l10 5 10-5'],
  ['external','对外资产负债','对外净头寸','M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Zm-18 0h18m-9 9c-5-4-5-14 0-18 5 4 5 14 0 18Z'],
  ['holdings','跨境投资持仓','证券投资持仓','M4 20v-5m6 5v-9m6 9v-6m5 6V8M3 10l6-5 6 3 6-6m-5 0h5v5'],
  ['trade','实际跨境交易','金融账户净交易','M3 7h17l-4-4m4 4-4 4M21 17H4l4-4m-4 4 4 4']
 ];
 const toolNames={pipall:'证券投资',bonds:'其中债务证券',dipall:'直接投资'};
 const flags={private:'保密',blank:'原表空白',absent:'未找到记录'};
 const grade={AC:'非现金制',CA:'现金制',NA:'记账基础未明确'};
 const sectors={H:'住户及相关机构信贷',N:'非金融企业信贷',G:'政府信贷'};
 const external={ia:'对外资产',il:'对外负债',ni:'对外净头寸'};
 const trades={pa:'证券资产净获得',pl:'证券负债净发生',da:'直接投资资产净获得',dl:'直接投资负债净发生',fab:'金融账户净交易'};
 const budgetItems={...spending,...rev,g1:'收入合计',gNLB:'收支余额',gexp:'支出合计',g24:'利息支出',taxinc:'所得、利润等税',taxgoods:'商品与服务税',wdi:'中央政府利息负担'};
 const icons={down:'m6 9 6 6 6-6',right:'m9 6 6 6-6 6',left:'m15 6-6 6 6 6',close:'M6 6l12 12M18 6 6 18',compare:'M4 4v16h16M9 15V8m5 7V4m5 11v-5',calendar:'M4 6h16v15H4zm4-3v6m8-6v6M4 11h16',link:'M14 4h6v6m-9 3 9-9M10 5H4v15h15v-6',copy:'M9 8h11v13H9zM5 16H3V3h11v2',download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5'};
 const icon=p=>'<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+(icons[p]||p)+'"/></svg>';
 const valid=x=>Number.isFinite(x);
 const onlyYear=s=>String(s||'').slice(0,4);
 const due=y=>q.freq==='L'||(periodType(String(y))===q.freq&&String(y).slice(0,7)===timeKey());
 const cutoff=y=>q.freq==='L'||clockIndex(String(y))<=clockIndex(timeKey())||periodType(String(y))==='A'&&onlyYear(y)===q.at;
 const when=t=>t?String(t).replace('-Q',' Q'):'';
 const asPeriod=t=>labelTime(t);
 const periodTitle=()=>q.freq==='L'?'最新数据':labelTime(timeKey());
 const rowName=(c=q.c)=>C[c].name;
 const atYear=()=>q.at==='latest'?String(data.last):q.at;
 const desc=(x,y)=>String(y.t).localeCompare(String(x.t));
 const trimNumber=(x,d=2)=>!valid(x)?'—':fmt(x,d);
 const amount=(a,d)=>readable(a,d);
 const pointLabel=(a,d)=>a&&valid(a.x)?amount(a,d)+' '+a.unit:(a?.status||'暂无数据');
 const original=(k,where,raw,unit,status='')=>({k,where,raw:raw==null?'':String(raw),unit,status});
 const last=(list,filter=()=>true)=>list.filter(a=>due(a.t)&&filter(a)).sort(desc)[0];
 const latestValue=list=>last(list,a=>valid(a.x))||last(list);
 const row=(id,label,series=[],children=[],note='',links=[])=>({id,label,series,children,note,links});
 function deep(label,params){return [label,link(params)]}
 function fSeries(m,u='pct'){
  return Object.keys(C[q.c].years).sort().filter(t=>+t>=2000&&+t<=data.last&&cutoff(t)).map(t=>{
   const p=point(q.c,t,m,u),meta=C[q.c].meta[p.used[0]],fy=meta.months==='April/March';
   return {t,x:p.x,unit:p.unit,status:p.status,label:fields[m],dp:3,fy,code:p.used.join('/'),p,
    src:p.used.map((k,i)=>original('vintage','Countries!'+(p.raw[i]?.[2]||'—')+' · '+k,p.raw[i]?.[3],C[q.c].meta[k].unit+' × 10^'+C[q.c].meta[k].multiplier,p.raw[i]?.[1])),
    basis:fy?'财年从 4 月到次年 3 月，年份按原表列示（'+meta.months+'，实绩截止 '+(meta.cutoff||'待核')+'）。'+(q.c==='SGP'?'比率核对用财年 GDP。':''):'1 月至 12 月',
    source:'IMF · WEO'}
  })
 }
 function detailSeries(k){
  if(!books)return [];
  const sx=Object.keys(org).find(s=>k===s+'A'||k===s+'L'),intl=k in external||k in trades;
  const name=sectors[k]||external[k]||trades[k]||budgetItems[k]||(k==='NN'?'非金融资产':org[sx]+(k.endsWith('A')?'金融资产':'金融负债'));
  const scale=intl?1e9:1,unit=intl?'十亿美元':sx||k==='NN'?'十亿 '+C[q.c].currency:k==='wdi'?'% 收入':'% GDP';
  const file=({H:'base/tc.zip',N:'base/tc.zip',G:'base/tc.zip',NN:'base/assets',wdi:'base/wb',f07:'base/cof3'})[k]||(sx?'base/oecd2':k);
  const source=k in sectors?'BIS · TC':sx?'OECD · T720R_Q':k==='NN'?'OECD · TABLE9B':k in external?'IMF · IIP':k in trades?'IMF · BOP':k in spending?'IMF · GFS COFOG':k==='wdi'?'世界银行 · WDI':'IMF · GFS SOO';
  return Object.entries(books[q.c]).filter(([t,r])=>cutoff(t)&&Array.isArray(r[k])&&valid(r[k][0])).map(([t,r])=>{
   const [x,base,flag,n,raw]=r[k],basis=k in sectors?(base==='M'?'市值':'名义值'):grade[base]||base||'';
   const status=flag==='P'?'暂定':k in sectors?basis:flag&&flag!=='A'?'原表标记 '+flag:'公布值';
   return {t,x:x/scale,unit,label:name,status,source,basis,code:k,dp:k in sectors?1:k==='NN'||k==='ni'?4:k==='wdi'?2:3,
    src:[original(file,'第 '+n+' 行 · '+k,raw??x,intl?'美元':unit,[base,flag].filter(Boolean).join(' / '))]}
  }).sort((a,b)=>a.t.localeCompare(b.t))
 }
 function diffSeries(id,keys,label,prev=false){
  if(!books)return [];
  const src=keys.map(k=>detailSeries(k));
  return src[0].flatMap(a=>{
   const parts=src.map((rows,i)=>rows.find(b=>b.t===(i===1&&prev?String(+a.t-1):a.t)));
   if(parts.some(p=>!p))return [];
   const raw=minusExact(parts.map(p=>p.src[0].raw));if(raw===null)return [];
   return [{t:a.t,x:Number(raw)/1e9,unit:'十亿美元',label,status:'计算值',code:id,dp:3,exact:raw+' 美元',
    source:prev?'IMF · IIP / BOP':'IMF · BOP',basis:parts.map(p=>p.t+' '+p.label).join(' − '),
    src:parts.flatMap(p=>p.src.map(r=>({...r,where:p.t+' · '+r.where})))}]
  })
 }
 function holdingSeries(tool,peer,inverse=false){
  if(!edges||peer===q.c)return [];
  const [reporter,other]=inverse?[peer,q.c]:[q.c,peer];
  return Object.entries(edges[tool]).filter(([t])=>cutoff(t)).map(([t,r])=>{
   const [x,n,raw]=r[reporter][other],status=valid(x)?x===0?'报零':'已披露':flags[x];
   return {t,reporter,other,x:valid(x)?x/1e9:null,unit:'十亿美元',label:rowName(reporter)+' → '+rowName(other),status,
    source:tool==='dipall'?'IMF · DIP':'IMF · PIP',code:tool,dp:4,basis:'报告方 '+rowName(reporter)+'，对手方 '+rowName(other)+'，'+toolNames[tool]+'年末持仓。',
    src:[original(tool,(n?'第 '+n+' 行':'无可用行号')+' · '+reporter+' → '+other,valid(x)?(raw??x):'','美元',status)]}
  })
 }
 function ranks(tool){
  return codes.filter(c=>c!==q.c).map(peer=>{
   const series=holdingSeries(tool,peer),sample=last(series);
   return {peer,series,sample}
  }).sort((a,b)=>(b.sample?.x??-Infinity)-(a.sample?.x??-Infinity)||a.peer.localeCompare(b.peer))
 }
 function details(k,title,extra=''){return row(k,title||budgetItems[k]||trades[k]||external[k]||sectors[k],detailSeries(k),[],extra)}
 function groupOf(dict){return Object.entries(dict).map(([k,label])=>details(k,label))}
 function fiscalRow(m,label){
  const children=m<4?[row('money','本币金额',fSeries(m,'money'))]:[];
  return row(['revenue','expense','balance','total','coverage','years'][m],label,fSeries(m),children,
   m===4?'财政自给率为政府收入除以支出。':m===5?'政府总债务除以同口径年度政府收入。':'比率来自 IMF 世界经济展望（WEO）。各经济体的政府范围和财年可能不同。')
 }
 // Keep edition, year and original table separate. Do not splice a revised comparative
 // column into an annual series, nor stitch two national datasets together.
 function localMetrics(kind){
  const nodes=[];
  /*DOMESTIC*/
  const budget=kind==='accounts',all=budget?data.accounts.rows:data.statements.rows;
  const countryRows=all.filter(r=>r.iso3===q.c&&cutoff(r.year));
  const classify=r=>{
   const k=r.metric;
   if(budget){
    if(q.c==='USA'){
     if(r.status==='次年同期栏')return ['restated','次年报告中的同期数'];
     if(/issue|redemption/.test(k))return ['issue','发行与赎回'];
     return ['federal','联邦收支与融资']
    }
    if(r.file==='acct_cn_ggo')return ['gg','广义政府收支与融资'];
    if(/^cn_(general|deficit|center|central)/.test(k))return ['general','一般公共预算'];
    if(/^cn_(fund|land)/.test(k))return ['fund','政府性基金预算'];
    if(k.startsWith('cn_capital'))return ['capital','国有资本经营预算'];
    if(k.startsWith('cn_social'))return ['social','社会保险基金预算'];
    if(k.startsWith('cn_local'))return ['local','地方一般债务'];
    if(k.startsWith('cn_special'))return ['special','地方专项债务'];
    if(k.startsWith('cn_bond'))return ['bond','地方债券发行与偿还'];
    if(k.startsWith('cn_exec'))return ['exec','预算执行数'];
    if(k.startsWith('cn_transfer'))return ['transfer','中央对地方转移'];
    return ['central','中央债务']
   }
   if(q.c==='CHN')return k.startsWith('safe_first')?['first','首发公告']:['series','年度时间序列'];
   if(q.c==='FRA')return r.file==='ev_fr_24'?['annual','年表 8.200']:['history','历史表 8.201'];
   if(q.c==='GBR'){
    if(k.startsWith('ons_bb_'))return ['blue','蓝皮书 · 全经济'];
    if(k.startsWith('ons_pb_'))return ['pink','粉皮书 · 对外头寸'];
    if(r.file==='ev_uk_2025')return ['old','2025 年表'];
    if(r.file==='ev_uk_2026')return ['provisional','2026 初步年表'];
    return ['series','经济账户与国际收支年鉴']
   }
   const n=Number(k.slice(4));
   return ['fed'+(n<=10?'a':n<=20?'b':'c'),'美联储 S1.b · '+(n<=10?'第 1–10 行':n<=20?'第 11–20 行':'第 21–34 行')]
  };
  const buckets=new Map();
  for(const r of countryRows){
   const [id,label]=classify(r);
   if(!buckets.has(id))buckets.set(id,row(id,label,[],[]));
   const bucket=buckets.get(id);
   const metric=termFor(r.metric),book=budget?data.catalogue.books[metric.book]:statementBook(r);
   const unit=budget?acctScaledUnit(r):stUnit(r),x=budget?+r.value/(r.unit==='美元'?1e9:1):stValue(r);
   const dp=budget?(r.unit==='美元'?3:r.unit==='百万美元'||r.status==='月报累计'?0:2):r.iso3==='USA'?1:r.status==='首发公告'?0:r.iso3==='CHN'?2:3;
   let node=bucket.children.find(n=>n.id===r.metric);
   if(!node){
    node=row(r.metric,metric.title,[],[],[metric.scope,metric.meaning,metric.caution].filter(Boolean).join(' '));
    bucket.children.push(node)
   }
   node.series.push({t:String(r.year),x,unit,dp,label:node.label,status:r.status,code:r.metric,source:book[0],edition:r.edition,
    fy:budget&&r.iso3==='USA',basis:metric.formula+' 原表期间 '+r.period_start+(r.period_start===r.period_end?'':' 至 '+r.period_end)+'。版次 '+r.edition+'。',
    src:[original(r.file,r.locator+' · '+r.original_label,r.value,r.unit,r.status)],term:metric.book,terms:book[2]})
  }
  for(const entry of buckets.values()){
   if(budget&&q.c==='USA')entry.note=entry.id==='restated'?'取自次年财报的同期栏，年度按数据所属财年列示。同期数可能修订。':'按美国联邦财年统计，10 月至次年 9 月。发行和偿还为交易总额，不能当作新增融资。';
   if(!budget&&q.c==='CHN')entry.note='外汇局国际投资头寸表列示对外金融资产与负债，不能代表国家净财富。';
   if(!budget&&q.c==='GBR')entry.note='官方公布值和跨库试算分别列示。近零年份须人工复核。';
   entry.children.sort((a,b)=>a.id.localeCompare(b.id,'en',{numeric:true}));
   for(const item of entry.children)item.series.sort((a,b)=>a.t.localeCompare(b.t));
   nodes.push(entry)
  }
  /*END_DOMESTIC*/
  return nodes
 }
 function localBranch(kind,tag){
  const all=localMetrics(kind);
  if(!all.length)return [];
  const fiscal=kind==='accounts';
  const children=all.filter(n=>!tag||['central','bond','special','local','issue','federal'].includes(n.id));
  if(!children.length)return [];
  const label=fiscal?(q.c==='USA'?'美国联邦财政':'中国预算与决算'):({CHN:'外汇局历年原表',USA:'美联储净财富构成',GBR:'英国统计局年表',FRA:'法国统计局年表'})[q.c];
  return [row('local',label,[],children,
   fiscal?'各国预算口径单列，原表期间、财年及比较栏以具体项目为准。':'不同表和不同版次各自列示。部分分项已包含在总计中，请勿重复相加。',
   fiscal?accountsNav():statementLinks())]
 }
 function wealthOfficial(){
  const key=({USA:'fed_1',GBR:'ons_bb_worth'})[q.c];
  if(!key)return [];
  const list=localMetrics('statements').flatMap(n=>n.children).find(n=>n.id===key)?.series||[];
  return list.map(p=>({...p,status:q.c==='GBR'?'官方估计':'官方口径'}))
 }
 function specialDebt(){
  const n=data.national,cn=q.c==='CHN',list=[];
  const amounts=Object.entries(n.exact);
  /*DOMESTIC*/
  if(cn){
   for(const k of ['principal','interest','service']){
    const raw=n.exact[k];if(raw==null||!cutoff(2025))continue;
    const label={principal:'还本',interest:'付息',service:'还本付息合计'}[k];
    list.push(row(k,label,[{t:'2025',x:Number(raw),dp:2,label,unit:'亿元人民币',status:'决算',code:k,source:'中国财政部 · 2025 年地方一般债务余额决算说明',
     basis:k==='service'?'还本加付息，不能再加两项原值。':'2025 年度发生额，仅限地方一般债务。',
     src:(k==='service'?['principal','interest']:[k]).map(id=>original('cn','地方一般债务决算说明 · '+(id==='principal'?'还本额':'付息额'),n.exact[id],'亿元人民币','决算'))}]))
   }
   return list.length?[row('service','地方一般债务还本付息',[],list,'不含地方专项债或中央债务。年度还本付息与年末余额分别列示。')]:[]
  }
  /*END_DOMESTIC*/
  if(q.c!=='USA'||!cutoff(n.day))return [];
  const annual=[],types=[];
  for(const [k,raw] of amounts){
   if(!k.startsWith('by_year/')&&!k.startsWith('by_type/')&&k!=='total')continue;
   const label=metricLabel(k),id=k.startsWith('by_year/')?'y'+k.slice(8):k==='total'?'total':'type'+({'Notes':'Notes','Bonds':'Bonds','Bills Maturity Value':'Bills','Inflation-Protected Securities':'TIPS','Floating Rate Notes':'FRN'})[k.split('/')[1]];
   const leaf=row(id,label,[{t:n.day,x:Number(raw)/1000,dp:3,label,unit:'十亿美元',status:'月末存量',code:k,source:'美国财政部 · MSPD 表 3',
    basis:'按证券标识和到期日归并后汇总。到期年是分组维度，数据时点为 '+n.day+'。',
    src:[original('usfull','Table 3 · outstanding_amt · '+k,raw,'百万美元','逐券汇总')]}]);
   (id.startsWith('y')?annual:types).push(leaf)
  }
  annual.sort((a,b)=>a.id.localeCompare(b.id));
  return [row('maturity','美国市场化国债到期分布',[],[row('types','按券种',[],types),row('years','按到期年',[],annual)],
   '截至 '+n.day+'，复核 '+n.rows+' 行并归并为 '+n.count+' 笔。两种分类来自同一批未到期证券，不能重复加总。')]
 }
 function netFinancial(s){
  const assets=detailSeries(s+'A'),liabilities=detailSeries(s+'L');
  return assets.flatMap(a=>{
   const b=liabilities.find(p=>p.t===a.t),f=books[q.c][a.t].financial;
   if(!b||!f||f.net[s]==null)return [];
   return [{t:a.t,x:+f.net[s],code:'net_'+s,dp:4,unit:a.unit,status:[a,b].some(r=>r.status==='暂定')?'暂定 · 计算值':'计算值',
    label:org[s]+'净金融资产',basis:'同部门金融资产减金融负债。',source:a.source,exact:f.net[s]+' '+a.unit,src:[...a.src,...b.src]}]
  })
 }
 function burden(){
  const incomes=detailSeries('g1');
  const series=detailSeries('g24').flatMap(a=>{
   const b=incomes.find(p=>p.t===a.t),ratio=books[q.c][a.t]?.audit?.interest;
   if(!b||!valid(ratio))return [];
   return [{t:a.t,x:ratio,code:'gfs_interest',dp:2,unit:'% 收入',status:[a,b].some(r=>r.status==='暂定')?'暂定 · 计算值':'计算值',source:'IMF · GFS SOO',
    label:'利息占收入比',basis:'一般政府同一记账基础的利息支出除以收入，乘以 100%。',src:[...a.src,...b.src]}]
  });
  return row('interest','一般政府利息负担',series,[],'仅在利息与收入同记账基础、收入大于零时计算。与世界银行的中央政府指标分列。')
 }
 function definition(a){return a?.code?.split('/').length===2&&a.code.startsWith('by_')?a.code.split('/')[0]:a?.code}
 function issuedSources(a){
  const refs=(a?.src||[]).filter(s=>s.k.startsWith('ext_')).map(s=>macro?.sources[s.k.slice(4)]);
  return refs.length&&refs.every(r=>r?.issued&&r.issued===refs[0].issued&&r.scheduled===refs[0].scheduled)?refs[0]:null
 }
 function issuedLabel(r){
  return r?.issued?' · 本版发布 '+r.issued+(r.scheduled?' · 下版预告 '+r.scheduled:''):''
 }
 function sourceCitation(a){
  if(!a)return '';
  const key=definition(a),entry=termFor(key),publisher=data.catalogue.books[a.term||entry?.book];
  return '<div class="pa-citation"><span>'+esc([publisher?.[0]||a.source,asPeriod(a.t),a.edition?'版次 '+a.edition:'',a.status].filter(Boolean).join(' · '))+'</span>'+
   (entry?'<span>'+esc(entry.scope)+' · '+esc(entry.period)+'</span>':'')+
   '<small>发布 ID '+esc(data.release)+' · '+esc(a.src?.some(s=>s.k.startsWith('ext_'))?'各原件获取时间见下方':data.verified+' 核验（北京时间）')+(issuedSources(a)?esc(issuedLabel(issuedSources(a))):a.edition?'':a.p&&C[q.c].meta[a.p.used[0]].published?' · 上游发布于 '+esc(beijing(C[q.c].meta[a.p.used[0]].published))+'（北京时间）':' · 上游发布日期未披露')+'</small>'+
   (entry?'<a href="'+esc(termHref(key,true))+'">指标定义与计算方法'+icon('right')+'</a>':'')+'</div>'
 }
 let overviewItems=[],currentSeries=[],activeGroup='',focusKey='';
 // A spreadsheet needs a numeric column in addition to the Chinese formatted value.
 function numericValue(a){
  if(!a||!valid(a.x))return '';
  if(a.transformed)return String(a.x);
  const raw=a.src?.length===1?a.src[0]:null;
  if(a.unit==='十亿美元'||a.unit==='十亿英镑'){
   const exact=a.exact?.endsWith(' 美元')?a.exact.split(' ')[0]:null;
   const power=exact||raw?.unit==='美元'?9:['百万美元','百万英镑'].includes(raw?.unit)?3:0;
   const parts=readDecimal(exact??raw?.raw);
   if(parts&&power)return decimalText(parts.n,parts.scale+power)
  }
  return String(a.x)
 }
 function csvLines(rows,label){
  const head=['iso3','economy','year_filter','section','item','period','metric','numeric_value','reporter','counterpart','display_value','display_unit','status','basis','source_input_values','source_input_units','input_status','source_id','source_name','source_location','source_url','source_sha256','retrieved_utc','source_edition','source_edition_date','source_scheduled_date','terms','release_id','screen_path',...termColumns];
  const values=rows.map(({group,title,a,status})=>{
   const id=definition(a),term=termFor(id),book=data.catalogue.books[a?.term||term?.book];
   const allowed=a&&!(q.actual==='1'&&a.p&&!valid(a.x));
   const inputs=allowed?a.src:[],collect=fn=>inputs.map(fn).join(' | ');
   const sourceAt=i=>collect(s=>s.k.startsWith('ext_')?macro.sources[s.k.slice(4)]?.[['url','sha256','checked'][i]]||'':data.sources[s.k]?.[i]||'');
   return [q.c,rowName(),timeKey(),group,title,a?.t||'',a?.code||'',numericValue(a),a?.reporter||'',a?.other||'',valid(a?.x)?amount(a):'',a?.unit||'',status||a?.status||'未收录',a?.basis||'',
      collect(s=>s.raw),collect(s=>s.unit),collect(s=>s.status),collect(s=>s.k),a?.source||'',collect(s=>s.where),sourceAt(0),sourceAt(1),sourceAt(2),a?.edition||[...new Set(inputs.map(s=>s.k.startsWith('ext_')?macro?.sources[s.k.slice(4)]?.edition:'').filter(Boolean))].join(' | '),issuedSources(a)?.issued||'',issuedSources(a)?.scheduled||'',a?.terms||book?.[2]||'',data.release,label==='summary'?'':q.path,...(term?termValues(id):a?[a.code||title,title,a.code||'',a.kind||asPeriod(a.t),a.source,a.unit,a.label,a.basis||'原表直接公布',a.terms||'仅限本机核查',collect(s=>s.k),sourceAt(0),a.src?.some(s=>/^ext_cnbs/.test(s.k))?'3.27.24':a.src?.some(s=>/^ext_(sg7|ruhh)/.test(s.k))?'3.27.23':/^fas/.test(a.code||'')||a.src?.some(s=>s.k?.includes('fas'))?'3.27.22':'3.27.20']:termColumns.map(()=>''))]
  });
  if(!values.length)return;
  saveCSV([head,...values],'overview_'+q.c+'_'+q.at+'_'+label)
 }
 function saveSummary(){
  if(overviewItems.some(b=>b.wait))return;
  csvLines(overviewItems.map(b=>({group:b.title,title:b.label,a:b.sample,status:b.status||(b.sample?.p&&!valid(b.sample.x)&&q.actual==='1'?'已排除 · '+b.sample.status:'')})),'summary')
 }
 function saveSeries(){
  csvLines(currentSeries.map(a=>({group:activeGroup,title:a.label,a,status:a.p&&!valid(a.x)&&q.actual==='1'?'已排除 · '+a.status:''})),'series')
 }
 function actionMenu(){
  return '<details class="pa-menu" id="pa-options"><summary>操作'+icon('down')+'</summary><div class="pa-tools">'+
   '<label class="pa-actual"><input id="pa-only" type="checkbox" data-pa-filter="actual" '+(q.actual==='1'?'checked':'')+'>财政主表只看实绩</label>'+
   '<button id="pa-copy" data-copy>'+icon('copy')+'复制当前筛选串</button>'+
   '<button data-pa-save="summary" id="pa-save"'+(overviewItems.some(b=>b.wait)?' disabled':'')+'>'+icon('download')+'下载十二项摘要</button>'+
   '<a class="pa-source" href="'+esc(link({page:'sources'}))+'">'+icon('link')+'查看来源与修订</a></div></details>'
 }
 function missingRecord(a){
  if(!a)return '所选期缺项';
  if(a.p&&!valid(a.x)&&q.actual==='1'&&a.status!=='实绩')return '已排除 · '+a.status;
  return a.status
 }
 function person(s){
  return row(s,org[s],[],[details(s+'A','金融资产'),details(s+'L','金融负债'),row('net','净金融资产',netFinancial(s))],'季度金融表，单位为十亿本币。非金融资产另列，不把信贷再次加到负债中。')
 }
 function recordYear(test){
  return books&&Object.entries(books[q.c]).filter(([y,r])=>due(y)&&/^\d{4}$/.test(y)&&r.audit?.[test]).map(([y])=>y).sort().pop()
 }
 function balanceUrl(label){
  const fy=recordYear('position'),quarters=books?creditPeriods(books[q.c]).filter(due):[],sheet=books?financialPeriods(books[q.c]).filter(due)[0]:null;
  if(!fy&&!quarters.length&&!sheet)return [];
  return [deep(label+(fy?'':'（独立统计期）'),{page:'balance',...(fy?{fy}:{}),...(sheet?{sheet}:{}),...(quarters.length?{quarter:quarters[0]}:{})})]
 }
 function accountsNav(){
  const links=[];
  /*DOMESTIC*/
  if(data.accounts&&q.c==='CHN'){
   if(due('2025'))links.push(deep('2025 年四本预算',{page:'budget',accounts:'cn'}));
   if(q.at==='latest'||q.freq==='A'&&+q.at>=2021&&+q.at<=2025)links.push(deep('2021–2025 广义政府融资',{page:'budget',accounts:'gg'}))
  }
  if(data.accounts&&q.c==='USA')for(const ay of ['2026','2025'])if(due(ay))links.push(deep('美国联邦 '+ay+' 财年',{page:'budget',accounts:'us',ay}));
  /*END_DOMESTIC*/
  return links
 }
 function statementLinks(){
  const links=[];
  /*DOMESTIC*/
  if(data.statements&&Object.hasOwn(statementNames,q.c)){
   const ry=statementYears[q.c].find(due);
   if(ry)links.push(deep(statementNames[q.c]+' · '+ry,{page:'balance',review:q.c,ry}))
  }
  if(isLocal()&&matchCodes.includes(q.c)&&due('2024')&&books?.[q.c]?.['2024-Q4']?.financial)links.push(deep('2024 年末同年核对',{page:'balance',match:'2024'}));
  /*END_DOMESTIC*/
  return links
 }

 function legacyBranch(i){
  const ledger=recordYear('fiscal_year'),budgetLinks=ledger?[deep('预算与融资 · '+ledger,{page:'budget',fy:ledger})]:[];
  const book=books?.[q.c]||{};
  if(i===0){
   const revenue=fiscalRow(0,'财政收入'),expense=fiscalRow(1,'财政支出'),balance=fiscalRow(2,'收支余额');
   const structure=(id,name,dict,key)=>{
    const years=Object.keys(book).filter(y=>/^\d{4}$/.test(y)&&due(y)&&Object.keys(dict).some(k=>book[y][k])).sort(),year=years.at(-1);
    const children=groupOf(dict);
    const alternate=year?'':Object.keys(book).filter(y=>/^\d{4}$/.test(y)&&Object.keys(dict).some(k=>book[y][k])).sort((a,b)=>Math.abs(+a-Number(q.at))-Math.abs(+b-Number(q.at))||Number(b)-Number(a))[0];
    if(year)for(const child of children)child.pin=year;
    const ok=year&&book[year].audit.budget;
    const note='按 IMF 政府财政统计（GFS）列示，各项均为占 GDP 比例。'+(year?year+' 年有 '+Object.keys(dict).filter(k=>book[year][k]).length+' / '+Object.keys(dict).length+' 个分项。'+(ok?'收支及记账基础已核对。':'缺少可配对的收支总项或未通过同口径核对，仅列原值。'):'所选范围没有可用分项。')+'不与 WEO 主表直接加总。';
    if(year)children.push(Object.assign(details(key,name.slice(0,2)+'合计 · GFS'),{pin:year}));
    return {...row(id,name,[],children,note,year?[deep('查看 '+year+' 年预算核对',{page:'budget',fy:year})]:[]),alternate,tag:year?year+' 年 · '+Object.keys(dict).filter(k=>book[year][k]).length+' 项':'暂无分项'}
   };
   expense.children.unshift(structure('structure','支出结构',spending,'gexp'),details('g24','利息支出','利息按经济性质分类，不能叠加到功能分类中。'));
   revenue.children.unshift(structure('structure','收入结构',rev,'g1'),row('tax','税收明细',[],[details('taxinc'),details('taxgoods')],'税收子项与税收总额不能重复相加。'));
   balance.children.push(details('gNLB','收支余额 · GFS'));
   return row('fiscal','政府财政',[],[revenue,expense,balance,fiscalRow(4,'财政自给率'),...localBranch('accounts'),row('funding','预算与融资',[],[details('g1'),details('gexp'),details('gNLB'),details('g24'),burden(),details('wdi','中央政府利息负担','中央政府口径，与一般政府分列。')],'预算执行和融资专题使用各国原表。',budgetLinks.concat(accountsNav()))],
    '主表采用 IMF 世界经济展望。财政收支的分项按政府财政统计单列。',budgetLinks.concat(accountsNav(),+atYear()<=data.last?[deep('财政档案',{page:'country',y:atYear()})]:[]))
  }
  if(i===1){
   const links=[...budgetLinks];
   if(q.c==='USA'&&due(data.national.day))links.push(deep('美债期限 · '+data.national.day,{page:'budget',part:'debt',fy:ledger||data.last}));
   /*DOMESTIC*/if(q.c==='CHN'&&due('2025'))links.push(deep('2025 年地方一般债务还本付息',{page:'budget',fy:2025}));/*END_DOMESTIC*/
   return row('debt','政府债务',[],[fiscalRow(3,'政府总债务'),fiscalRow(5,'债务收入比'),details('G','政府信贷'),details('g24','政府利息支出'),burden(),details('wdi','中央政府利息负担'),person('S13'),...specialDebt(),...localBranch('accounts',true)],'政府总债务、信贷和金融负债的范围不同，请分别查看。',links.concat(accountsNav(),balanceUrl('部门金融表')))
  }
  if(i===2||i===3){
   const household=i===2;
   return row(groups[i][0],groups[i][1],[],household?[details('H',sectors.H),person('S1M')]:[details('N',sectors.N),person('S11'),person('S12')],(household?'住户部门含为住户服务的非营利机构。':'企业信贷只含非金融企业，金融机构另列。')+'信贷覆盖 BIS 统计工具，金融资产和负债取自 OECD 季表。',balanceUrl('查看部门资产负债表'))
  }
  if(i===4){
   const official=wealthOfficial(),entries=official.length?[row('official',q.c==='GBR'?'英国官方净财富估计':'美国官方净财富',official,[],'国别统计口径单列，不进行跨国排名。')]:[];
   const bridge=due('2024')&&book['2024']?.reconcile;
   const note=bridge?.near_zero?'对外净头寸接近零，须人工复核。隐藏合成净财富。':bridge?'同年净额和估值范围仍需复核，暂不发布合成净财富。':'本版未配齐同年全国非金融资产与四部门金融表，暂不合成净财富。';
   return row('wealth','国家净财富',[],[...entries,...localBranch('statements'),details('NN','非金融资产'),person('S1'),details('ni','对外净头寸')],note+'各国专题按原表范围单列。',statementLinks().concat(balanceUrl('查看年末核对与方法')))
  }
  if(i===5)return row('external','对外资产负债',[],[...groupOf(external),...localBranch('statements')],'IMF 国际投资头寸表（IIP）记录年末存量。净头寸采用原公布值，资产减负债的差额另行核对。',balanceUrl('查看国际投资头寸核对').concat(statementLinks()));
  if(i===6){
   const kids=Object.entries(toolNames).map(([tool,label])=>{
    const ranking=ranks(tool),year=ranking[0]?.sample?.t;
    const children=ranking.map(({peer,sample,series})=>row(peer,rowName(peer),series,
     [row('reverse','反向持仓 · '+rowName(peer)+'报告',holdingSeries(tool,peer,true))],
     '报告方与对手方互换后，数值可能不同。',sample?[deep('查看双向报告及原始行',{page:'international',mode:'stock',tool,dy:sample.t,peer})]:[]));
    const shown=ranking.filter(r=>valid(r.sample?.x)).length;
    return {...row(tool,label,[],children,'报告方为'+rowName()+'。'+(year?year+' 年末披露 '+shown+' / '+children.length+' 个方向。':'该年未收录双边持仓。')+'保密、空白、未找到和报零分别列示。',year?[deep('双边矩阵 · '+year,{page:'international',mode:'stock',dy:year,tool})]:[]),tag:year?year+' 年 · '+shown+' 个披露值':'暂无数据'}
   });
   return row('holdings','跨境投资持仓',[],kids,'卡片取样本内披露数值最大的一个证券投资方向。债务证券已包含在证券投资中。持仓为期末存量。',kids.flatMap(r=>r.links.slice(0,1).map(([,url])=>[r.label+'矩阵',url])))
  }
  const year=recordYear('trade');
  return row('trade','实际跨境交易',[],[details('fab'),...['p','d'].map((id,j)=>row(id,j?'直接投资净交易':'证券投资净交易',diffSeries('trade_'+id,[id+'a',id+'l'],j?'直接投资净交易':'证券投资净交易'),[details(id+'a'),details(id+'l')],'资产净获得减负债净发生。缺少任一项即不计算。')),row('bridge','头寸变化与差额',[],[row('change','净头寸变化',diffSeries('change_usd',['ni','ni'],'净头寸变化',true)),row('other','未解释差额',diffSeries('unexplained_usd',['ni','ni','fab'],'未解释差额',true))],'头寸变动还受估值、汇率和统计差异影响，未解释差额不能视为现金流。')],
   'IMF 国际收支平衡表（BOP）按年度对全球统计。金融账户净交易涵盖全部工具，仅有两类交易明细，无法拆成双边流向。',year?[deep('交易与原始美元核对 · '+year,{page:'international',mode:'trade',fy:year})]:[])
 }
 function legacyBrief(i){
  const [id,title,name,graphic]=groups[i],dep=i<2?'':i===6?'holdings':'detail';
  let series=[],label=name,note='',missing='',status='',sample=null;
  const wait=dep&&!(dep==='holdings'?edges:books)?dep:'';
  if(!wait){
   if(i<=1)series=fSeries(i===0?2:3);
   if([2,3,5,7].includes(i))series=detailSeries(({2:'H',3:'N',5:'ni',7:'fab'})[i]);
   if(i===4){
    series=wealthOfficial();
    if(latestValue(series))label='官方净财富 · '+rowName()+'口径';
    else{
     series=detailSeries('NN');label='非金融资产 · 单项';
     if(!latestValue(series)){
      label='全国净财富合成值';missing='暂缺';status='未合成';
      note='未取得同年全国非金融资产'
     }
    }
   }
   if(i===6){
    const ranked=ranks('pipall'),top=ranked.find(r=>valid(r.sample?.x));
    if(top){series=top.series;sample=top.sample;label='已披露证券持仓首位 · '+rowName(top.peer);note='样本内 · 年末存量'}
    else{missing='暂无披露';note='查看各方向状态';sample=ranked[0]?.sample?{...ranked[0].sample,reporter:q.c,other:'',basis:'样本内无可用证券持仓方向',src:[],status:'无披露值'}:null;status=sample?'无披露值':'未收录'}
   }
   sample=sample||latestValue(series);
   if(sample?.fy)note='跨年财年 · 4 月至次年 3 月';
  }
  return {id,title,label,graphic,note,series,sample,wait,status,missing}
 }
 function trendLine(rows,large=false){
  const data=rows.slice().sort((a,b)=>a.t.localeCompare(b.t));
  const quarterly=data.some(a=>a.t.includes('-Q')),monthly=data.some(a=>periodType(a.t)==='M'),step=t=>clockIndex(t)/(monthly?1:quarterly?3:12);
  if(data.some(a=>a.transformed)){
   const end=data.filter(a=>valid(a.x)).at(-1);if(!end)return '';
   const mult=end.unit.startsWith('万亿')?1e12:end.unit.startsWith('亿')?1e8:1;
   for(let i=0;i<data.length;i++){const a=data[i];if(!valid(a.x))continue;data[i]=a.coin!==end.coin||q.scale==='raw'&&a.unit!==end.unit?{...a,x:null}:q.scale==='raw'?a:{...a,x:a.baseValue/mult,unit:end.unit}}
  }
  if(large)return plot20([{name:rows[0]?.label||'指标',rows:data}],rows[0]?.label||'指标');
  let pts=data.filter(p=>valid(p.x));
  if(!large&&pts.length)pts=pts.filter(p=>step(p.t)>step(pts.at(-1).t)-(quarterly?12:10));
  if(pts.length<2||step(pts[0].t)===step(pts.at(-1).t))return '';
  const lo=Math.min(...pts.map(p=>p.x)),hi=Math.max(...pts.map(p=>p.x)),w=large?500:205,h=large?95:43,first=pts[0],end=pts.at(-1);
  const x=p=>+(4+(step(p.t)-step(first.t))*(w-8)/(step(end.t)-step(first.t))).toFixed(2),y=p=>+(5+(hi===lo?.5:(hi-p.x)/(hi-lo))*(h-10)).toFixed(2);
  let lines='',dots='',area='',zero='';
  if(lo<0&&hi>0)zero='<path class="pa-zero" d="M4 '+y({x:0})+'h'+(w-8)+'"/>';
  for(const [i,p] of pts.entries()){
   const prev=pts[i-1],dotted=!!(p.p&&p.status!=='实绩')||/暂定|初步|估算|预测|待核/.test(p.status);
   if(prev&&!/统计断点/.test(p.status||'')&&step(p.t)-step(prev.t)===(p.kind==='调查月'?3:p.kind==='双月末月'?2:1)&&!(p.kind==='年初累计'&&p.t.slice(0,4)!==prev.t.slice(0,4))&&!(p.kind==='财年累计'&&p.t.endsWith('-10'))){
    const line='M'+x(prev)+' '+y(prev)+'L'+x(p)+' '+y(p);
    if(lo>=0&&!dotted&&(!prev.p||prev.status==='实绩')&&!/暂定|初步|估算|预测|待核/.test(prev.status))area+='<path d="'+line+'V'+(h-1)+'H'+x(prev)+'Z"/>';
    lines+='<path d="'+line+'"'+(/估算|预测/.test(p.status+prev.status)?' stroke-dasharray="4 4"':'')+'/>'
   }
   dots+='<circle cx="'+x(p)+'" cy="'+y(p)+'" r="'+(i===pts.length-1?3.2:large?2.5:1.25)+'"'+(dotted?' class="pa-est"':'')+'/>'
  }
  const title=asPeriod(first.t)+' 至 '+asPeriod(end.t)+'，起点 '+pointLabel(first)+'，终点 '+pointLabel(end)+'。缺期断线，虚线代表估算或预测，空心点提示暂定或非实绩。';
  return '<span class="pa-line'+(large?' pa-large':'')+'"><svg role="img" aria-label="'+esc(title)+'" viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="none">'+zero+'<g class="pa-area">'+area+'</g><g class="pa-stroke">'+lines+'</g><g class="pa-dot">'+dots+'</g></svg><span class="pa-dates"><span>'+when(first.t)+'</span><span>'+when(end.t)+'</span></span></span>'
 }

 function badgeText(status){
  return '<span class="pa-badge'+(/估|财年|待核|暂定|保密|试算/.test(status)?' pa-uncertain':'')+'">'+esc(status)+'</span>'
 }
 function summary(b,i,open){
  const {id,title,label,graphic,note,sample:a,series,wait}=b,err=wait&&failed.has(wait),available=valid(a?.x);
  const status=wait?(err?'可重试':'读取中'):b.status||a?.status||'未收录';
  const value=wait?(err?'读取失败':'…'):available?amount(a):b.missing||(a?.p&&q.actual==='1'?'无实绩':'暂无数据');
  const date=a?asPeriod(a.t)+(a.fy?' · 财年':a.kind?' · '+a.kind:periodType(a.t)==='A'&&[4,5,6].includes(i)?'末':periodType(a.t)==='Q'?'末':''):q.freq==='L'?'':periodTitle();
  const trend=available?trendLine(series):'';
  const detail=note||(wait?err?'点开后可以重新读取':'正在核对原表':available?i===4?'不含净金融资产':'历史数据不足两个时期':'点开查看口径与来源');
  return '<button type="button" class="pa-card pa-'+id+'" id="pa-card-'+id+'" data-pa="'+(open?'':id)+'" aria-expanded="'+open+'"'+(open?' aria-controls="pa-panel"':'')+' style="order:'+((i+1)*10)+'">'+
   '<span class="pa-top"><span class="pa-symbol">'+icon(graphic)+'</span><span class="pa-title">'+title+'</span><span class="pa-chevron">'+icon('down')+'</span></span>'+
   '<span class="pa-label">'+esc(label+(i===0&&available&&(a.label||'').includes('余额')?(a.x<0?' · 赤字':a.x>0?' · 盈余':' · 平衡'):''))+'</span>'+
   '<span class="pa-number'+(available?i===0&&(a.label||'').includes('余额')?' pa-balance-'+(a.x<0?'deficit':a.x>0?'surplus':'even'):'':' pa-empty')+'"><b style="--digits:'+Math.max(1,value.length)+'">'+esc(value)+'</b>'+(available?'<span>'+esc(a.unit)+'</span>':'')+'</span>'+
   '<span class="pa-meta">'+(date?'<span>'+date+'</span>':'')+badgeText(status)+stateTag(a)+'</span>'+
   (trend||'<span class="pa-fact">'+esc(detail)+'</span>')+'</button>'
 }
 function hrefs(links){return links.length?'<div class="pa-links">'+links.map(([label,url])=>'<a href="'+esc(url)+'">'+esc(label)+icon('link')+'</a>').join('')+'</div>':''}
 function originName(s,url){
  const defs=Object.values(mDefs()).filter(d=>d.source===s.k.slice(4)&&d.org);
  const matches=defs.filter(d=>d.code&&(' · '+s.where+' · ').includes(' · '+d.code+' · '));
  const names=[...new Set((matches.length?matches:defs).map(d=>d.org))];
  return names.join(' / ')||new URL(url).hostname
 }
 function sourcesOf(a){
  if(!a||a.p&&q.actual==='1'&&a.p.x===null)return '';
  const records=a.src.map(s=>{
   const ref=s.k.startsWith('ext_')?macro?.sources[s.k.slice(4)]:null;
   const [url,digest,time]=ref?[ref.url,ref.sha256,ref.checked]:data.sources[s.k]||[];
   const sourceName=s.k==='ext_exchange'?'BIS · 美元汇率':ref?(originName(s,url)):Object.hasOwn(external,s.k)?'IMF · IIP':Object.hasOwn(trades,s.k)?'IMF · BOP':a.source;
   return '<div class="pa-origin"><strong>'+esc(s.where)+'</strong>'+stateTag({src:[s]},true)+(ref?.issued?'<small>'+esc(ref.edition+issuedLabel(ref))+'</small>':'')+'<div>原值　'+(s.raw!==''?'<b>'+esc(s.raw)+'</b> '+esc(s.unit):esc(s.status||'缺项'))+'</div>'+
    (s.status?'<div>标记　'+esc(s.status)+'</div>':'')+(url?'<a target="_blank" rel="noreferrer noopener" href="'+esc(url)+'">'+esc(sourceName)+' 原表'+(embedded?'（需联网）':'')+icon('link')+'</a><small>获取于 '+esc(beijing(time))+'（北京时间） · '+esc(time)+' · SHA-256 '+esc(digest)+'</small>':'')+'</div>'
  }).join('');
  const atPoint=a.p&&valid(a.x)?'<button type="button" data-point="'+(sourceRows.push(a.p)-1)+'">核对财政口径</button>':'';
  return '<div class="pa-record">'+sourceCitation(a)+(a.basis?'<p>'+esc(a.basis)+'</p>':'')+(a.exact?'<p>计算结果　'+esc(a.exact)+'</p>':'')+records+atPoint+'</div>'
 }
 function historyView(node){
  if(!node.series.length)return '';
  const series=node.series.slice().sort(desc),cur=node.pin?series.find(s=>s.t===node.pin):latestValue(series);
  const history=series.filter(a=>!node.pin||a.t<=node.pin);
  currentSeries=history;
  const metric=cur&&valid(cur.x)?'<strong>'+esc(pointLabel(cur))+'</strong>':cur?esc(missingRecord(cur)):'所选时段无可用值';
  return '<section class="pa-history"><div class="pa-readout"><div><h3>'+esc(node.label)+'</h3><p>'+metric+'</p>'+
   (cur?'<span>'+asPeriod(cur.t)+(cur.fy?' · 跨年财年':'')+'　'+badgeText(cur.status)+stateTag(cur,true)+'</span>':'')+'</div>'+trendLine(history,true)+'</div>'+
   '<details class="pa-fold" data-pa-key="raw"'+(q.fold==='raw'?' open':'')+'><summary>原值与出处'+(cur?' · '+when(cur.t):'')+'</summary>'+(q.fold!=='raw'?'':cur?sourcesOf(cur)||'<p>'+esc(missingRecord(cur))+'。请在顶部操作中取消实绩限制。</p>':'<p>该期没有可用原值。</p>')+'</details>'+
   '<details class="pa-fold" data-pa-key="history"'+(q.fold==='history'?' open':'')+'><summary>历年变化与原表 · '+history.length+' 期</summary><div class="pa-download"><button data-pa-save="series" '+(!history.some(a=>valid(a.x))?'disabled':'')+'>'+icon('download')+'下载本指标历年数据</button></div><div class="pa-years">'+history.map(s=>'<details data-pa-key="year-'+esc(s.t)+'"'+(q.obs===s.t?' open':'')+'><summary><span>'+when(s.t)+'</span> <span>'+(valid(s.x)?esc(pointLabel(s)):'—')+'</span>'+badgeText(missingRecord(s))+'</summary>'+(q.obs===s.t?sourcesOf(s)||'<p>'+esc(missingRecord(s))+'</p>':'')+'</details>').join('')+'</div></details></section>'
 }
 function listView(node,path){ if(node.id==="cp18"||node.id==="cp99")return basketList(node,path);
  if(!node.children.length)return '';
  const kids=node.children.map(k=>({n:k,a:k.pin?k.series.find(a=>a.t===k.pin):latestValue(k.series)}));
  const draw=node.id==='structure',bar=draw?fiscalScale(kids.filter(x=>x.n.id!=='g1'&&x.n.id!=='gexp').map(x=>x.a?.x)):null;
  return '<div class="pa-sub'+(draw?' pa-breakdown':'')+'">'+kids.map(({n,a})=>{
   const tag=a?asPeriod(a.t)+' · '+missingRecord(a):n.tag||(n.children.length?n.children.length+' 个子项':n.pin?n.pin+' 年 · 缺项':'暂无数据');
   const value=a&&valid(a.x)?esc(pointLabel(a)):'';
   return '<button class="pa-item" type="button" data-pa="'+esc(path+'.'+n.id)+'"><span class="pa-mini"><b>'+esc(n.label)+'</b><small>'+esc(tag)+stateTag(a)+'</small></span>'+
    (draw&&n.id!=='g1'&&n.id!=='gexp'?bar(a?.x):'')+'<span class="pa-minivalue">'+value+'</span>'+icon('right')+'</button>'
  }).join('')+'</div>'
 }
 function switchHint(node,i){
  if(q.at==='latest')return '';
  const next=node.alternate||(i===6&&edges&&!Object.hasOwn(edges.pipall,q.at)?Object.keys(edges.pipall).sort((a,b)=>Math.abs(+a-Number(q.at))-Math.abs(+b-Number(q.at)))[0]:'');
  if(!next&&q.actual==='1'&&node.series.some(a=>a.p&&due(a.t)&&!valid(a.x)&&a.status!=='实绩'))return '<div class="pa-alternative">当前只看财政实绩。<button data-pa-allow-all>查看全部财政状态</button></div>';
  if(!next)return '';
  return '<div class="pa-alternative">'+q.at+' 年没有这组明细。<button data-pa-year="'+esc(next)+'">切换至 '+esc(next)+' 年</button></div>'
 }
 function retryBlock(k){
  return failed.has(k)?'<p role="alert" class="pa-problem">这部分数据未能读取或通过核验。其他卡片仍可使用。<button data-pa-retry="'+k+'">重新读取</button></p>':'<p role="status">正在读取并核验数据…</p>'
 }
 function panelFor(b,i){
  const path=q.path.split('.');
  const root=branches(i),chain=[root];let node=root;
  for(const id of path.slice(1)){const child=node.children.find(c=>c.id===id);if(!child)break;node=child;chain.push(node)}
  const here=chain.map(n=>n.id),parent=here.slice(0,-1).join('.');
  focusKey=chain.map(n=>n.label).join(' · ');
  if(!b.wait&&(i>=2||books)){
   if(chain.length!==path.length)q.path=here.join('.');
   if(!node.series.length)q.fold='';
   if(!node.series.some(a=>a.t===q.obs&&(!node.pin||a.t<=node.pin)))q.obs=''
  }
  const crumbs=chain.map((n,j)=>j===chain.length-1?'<h2 id="pa-heading">'+esc(n.label)+'</h2>':'<button data-pa="'+here.slice(0,j+1).join('.')+'">'+esc(n.label)+'</button>'+icon('right')).join('');
  const back='<button type="button" data-pa="'+parent+'" class="pa-return" aria-label="'+(parent?'返回上一级':'收起卡片')+'">'+icon('left')+(parent?'上一级':'收起')+'</button>';
  const unknown=!b.wait&&chain.length!==path.length?'<p class="pa-problem" role="status">这个子项在当前经济体或时期不可用，已返回可查看的上一级。</p>':'';
  let body=b.wait?retryBlock(b.wait):
   (i<2&&!books?retryBlock('detail'):'')+unknown+(node.note?'<p class="pa-explain">'+esc(node.note)+'</p>':'')+
   annualHint(node,i)+switchHint(node,i)+listView(node,here.join('.'))+historyView(node)+(!node.series.length&&!node.children.length&&!node.links.length?'<p class="pa-explain">本版未收录该经济体在所选时期的可用数值。缺项不按零处理。</p>':'')+hrefs(node.links);
  return '<section id="pa-panel" tabindex="-1" class="pa-panel pa-'+b.id+'" aria-labelledby="pa-heading" style="--ord1:'+((i+1)*10+1)+';--ord2:'+(Math.floor(i/2)*20+21)+';--ord4:'+(Math.floor(i/4)*40+41)+'">'+
   '<div class="pa-path">'+back+'<div class="pa-crumb">'+crumbs+'</div><span class="pa-context">'+esc(rowName())+' · '+periodTitle()+'</span><button type="button" aria-label="关闭'+esc(b.title)+'详情" data-pa="" class="pa-x">'+icon('close')+'</button></div>'+body+'</section>'
 }
 // In-page finder. Construct entries from the very same branch objects as the open panel.
 // Only cache the last selection. A late detail/holdings response invalidates the cache.
 const lookup=(()=>{
  // A bond's maturity year or an annual table's edition is part of its name.
  // A date entered separately still filters observations within the selected year.
  const normalize=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim()
   .replace(/((?:19|20)\d\d)\s*(?:年\s*)?到期/g,'$1年到期')
   .replace(/((?:19|20)\d\d)\s*(初步)?年表/g,'$1$2年表');
  const common={
   '教育':'教育支出 教育经费', '卫生':'医疗卫生 卫生支出 医疗支出 医疗保健',
   '社会保护':'社会保障 社保支出', '住房与社区设施':'住房支出', '财政支出':'政府支出 公共支出 一般政府支出',
   '财政收入':'政府收入 一般政府收入', '收支余额':'财政赤字 财政盈余 财政余额 财政收支差额',
   '政府总债务':'政府债务总额 政府债务 债务总额', '利息支出':'付息支出',
   '住户及相关机构信贷':'住户信贷 家庭信贷 居民信贷 居民贷款',
   '非金融企业信贷':'企业信贷 企业贷款', '国家净财富':'国民净财富 国家财富',
   '对外净头寸':'国际投资净头寸 对外净资产 IIP', '对外资产负债':'国际投资头寸',
   '证券投资':'证券持仓 证券投资持仓', '其中债务证券':'债券持仓 债务证券投资',
   '直接投资':'直接投资持仓', '实际跨境交易':'国际收支 跨境资金交易'
  };
  function aliases(node,ids){
   let s=common[node.label]||'';
   if(/^cp(18|99)/.test(node.id)){
    const code=node.id.slice(4).replace(/pct$/,'');
    s+=' '+(code==='all'?'境内消费总额':('COICOP CP'+code+' '+({ '01':'食品饮料 食品与饮料','011':'食品支出 食品消费 food','04':'住房支出 居住支出 住房消费 housing','041':'租房支出 实际租金 房租 rent','042':'自有住房估算租金 虚拟租金 imputed rent'}[code]||'')));
    if(node.id.endsWith('pct'))s+=' '+({'011':'食品占比 食品支出占比 食品消费占比','04':'住房占比 住房支出占比 居住占比','041':'房租占比 租金占比','042':'估算租金占比'}[code]||'')
   }
   const labels={gbcard:'信用卡负债 信用卡余额 credit card balance',gbmort:'住房贷款余额 房贷余额',gbconsumer:'消费贷款余额',gbnew:'新发放房贷利率 新增住房贷款利率',gbbook:'存量房贷利率',gbnewvar:'浮动房贷利率',gbbookvar:'浮动房贷利率',gbnewfix:'固定房贷利率',gbbookfix:'固定房贷利率',gbcardrate:'信用卡利率 计息卡利率',gbpersonal:'消费贷利率 个人贷款利率',gbrepay:'房贷还款额',gbadvance:'房贷发放额',nycard:'信用卡负债 信用卡余额 credit card balance',cacard:'信用卡负债 信用卡余额 credit card balance',aucard:'信用卡负债 信用卡余额 credit card balance',auinterestbal:'信用卡计息余额',nycardlate:'信用卡逾期90天 信用卡严重逾期',nytotal:'家庭负债总额',nymort:'房贷余额',cacardrate:'信用卡利率',aunew:'新发放房贷利率',aubook:'存量房贷利率',aubookvar:'浮动房贷利率',caunew:'新发放房贷利率',caubook:'存量房贷利率',caubookvar:'浮动房贷利率',dsr:'家庭偿债率 居民偿债负担率 还本付息 DSR',dsrchange:'偿债变化',hhcredit:'家庭借款 住户贷款总额',hhcreditgdp:'居民信贷比重',mortnew:'新发放房贷利率 新房贷',mortbook:'存量房贷 存量住房贷款',mortfloat:'浮动房贷',mortlong:'长期固定房贷',creditcost:'信用卡利率',uscharged:'信用卡利率 计息账户',cnmort:'房贷余额',cnconsumer:'非房贷消费贷款',cnmedian:'收入中位数',cnconsrate:'消费收入比',cnhomepct:'住房消费占比',cnfoodpct:'食品占比',uscardlate:'信用卡逾期',hhgrowth:'居民消费增速',hhincq:'实际收入增长',qgdp:'国内生产总值 季度GDP 单季GDP',gdp_lcu:'年度GDP 本币GDP 国内生产总值',gdp:'美元GDP 国内生产总值',cngdp:'统计局GDP 单季GDP 初步核算',cngdpy:'实际GDP同比增速 统计局同比',cngdpcum:'累计GDP 前三季度GDP',cngdpcumy:'累计GDP同比 累计实际增速',gdp_pc:'人均国内生产总值 人均GDP',qgrowth:'GDP同比 GDP增长率 实际经济增长',qmom:'GDP环比',world:'世界GDP占比 全球经济份额',cnincome:'居民收入 人均收入 可支配收入',cnspend:'居民消费 人均消费 消费支出',qinv:'投资率 投资占GDP比重',qcons:'消费率 消费占GDP比重',qnx:'净出口占比',cnfx:'外储 外汇储备',fxres:'外储 外汇储备',inet:'国际投资净头寸 对外净资产 NIIP',save:'家庭储蓄率 住户储蓄率',policy:'政策利息 央行利率 基准利率',hh_leverage:'住户杠杆率 家庭负债率'};
   s+=' '+(labels[node.id]||'');
   s+=' '+({ru05p0:'个人贷款余额 个人信贷余额',ruhousingp2:'住房贷款余额 房贷余额',ruhousingp5:'新发放房贷利率 住房贷款利率',ru02p7:'抵押贷款利率 新发放房贷利率',ru36p3:'浮动利率贷款占比',rumar:'抵押贷款逾期率 房贷逾期',rular:'个人贷款逾期率',ruhar:'住房贷款逾期率',inx0:'个人信贷余额',inx5:'信用卡负债 信用卡余额',inx2:'房贷余额 住房贷款余额',inx7:'车贷 汽车贷款',mxx0:'信用卡利率 余额加权年率 SF320890',mxx1:'信用卡利率 SF320891',mxx2:'信用卡利率 SF320892'}[node.id]||'');
   if(/^ar[rhu]/.test(node.id))s+=' 阿根廷央行 BCRA 自然人 '+({arha1:'阿根廷居民贷款余额 住户贷款',arua1:'阿根廷住房贷款余额 房贷余额',arua4:'购房贷款余额',arha4:'阿根廷居民存款 家庭存款',arr1676:'阿根廷信用卡利率 信用卡贷款利率',arr1219:'阿根廷个人贷款利率',arr1809:'阿根廷抵押贷款利率'}[node.id]||'');
   if(/^cnmtg/.test(node.id))s+=' 中国人民银行 央行 个人住房贷款利率 房贷利率 按揭贷款利率 新发放房贷利率 mortgage '+(node.id==='cnmtgq'?'季度房贷利率 全国新发放商业性个人住房贷款加权平均利率 季度公告':'季末月房贷利率 月度房贷利率 货币政策执行报告');
   if(/^jp/.test(node.id))s+=' 日本银行 BOJ '+({jpliab:'居民负债总额 家庭金融负债 住户实际负债',jphome:'住房贷款余额 房贷余额 日本房贷',jpdep:'居民存款 储蓄存款 家庭存款',jpa900:'家庭金融资产',jpl700:'家庭金融净值 住户净金融资产',jpdssl:'国内银行房贷余额',jpdsfl:'新增房贷 国内银行住房贷款发放额',jpdstcl:'卡贷款 透支及预借现金',jpdstsl:'消费贷款余额',jpkbsl:'信用金库住房贷款',jpl242:'消费信贷余额',jpl270:'分期信贷余额'}[node.id]||'');
   if(/^kr/.test(node.id))s+=' '+({krnew:'韩国居民新发贷款利率 新发放贷款利率 新贷款利率',krbook:'韩国居民存量贷款利率 存量利率',krbal0:'韩国居民信贷总额 住户信用余额',krbal6:'韩国住房贷款余额 住房相关贷款',krbal8:'房贷余额 住房抵押贷款',krchg0:'住户信用增量 居民信贷增减'}[node.id]||'');
   if(/^br[0-9]{5}$/.test(node.id)){
    s+=' 巴西央行 SGS '+node.id.slice(2)+' '+({br20590:'信用卡负债 信用卡余额',br20612:'房贷余额 住房贷款余额',br20774:'新发放房贷利率 住房贷款利率',br20748:'个人贷款利率',br22024:'信用卡利率',br22022:'信用卡循环利率',br29265:'家庭偿债负担率 还本付息负担率 DSR',br29264:'利息负担率',br21084:'贷款逾期率 90天以上',br21129:'信用卡逾期率',br21151:'房贷逾期率',br29037:'债务收入比'}[node.id]||'');
   }
   if(/^(?:uf|oh|om)[aq]/.test(node.id))s+=' '+(({net:'家庭净资产 居民净财富 家庭财富',home:'自住房资产 房屋市值 房地产资产',dw:'住房资产 住宅价值',liab:'居民负债总额',fa:'居民金融资产',total:'家庭总资产',ratio:'家庭杠杆率 负债资产比',dep:'居民存款 家庭存款',share:'存款占比'})[node.id.slice(3)]||'');
   if(/^(?:ha|ma|hq|mq|ukq)(?:disp|use|int|grossint|ir|gr|cr|pay)$/.test(node.id)){
    const tag=node.id.replace(/^(?:ha|ma|hq|mq|ukq)/,'');
    s+=' '+({int:'利息支付 居民利息支出 D41',grossint:'利息支付 分摊前利息 D41G',ir:'利息负担 利息收入比 利息占可支配收入',gr:'分摊前利息负担',disp:'居民可支配收入 住户收入 B6G',use:'居民消费支出 P3',cr:'居民消费率 消费收入比 消费占可支配收入',pay:'工资收入 薪金 D11'})[tag]
   }
   if(ids[2]==='structure'&&ids[1]==='expense')s+=' '+node.label+'支出';
   const sector=ids.at(-2);
   if(['S1M','S11','S12','S13','S1'].includes(sector)){
    const tags=({S1M:'住户 居民 家庭',S11:'企业 非金融企业',S12:'金融机构',S13:'政府 一般政府',S1:'全国 全经济'})[sector];
    for(const t of tags.split(' ')){
     s+=' '+t+node.label;
     if(node.label==='金融负债')s+=' '+t+'负债';
    }
   }
   return s
  }
  const names={SAU:'沙特阿拉伯',GBR:'联合王国',AUS:'澳洲',KOR:'南韩',IDN:'印尼'};
  const dom=id=>document.getElementById(id);
  const input=()=>dom('pa-search'),list=()=>dom('pa-results'),popup=()=>dom('pa-suggestions');
  let composing=null;
  const queryKey=()=>[q.c,timeKey(),q.actual,q.scale,q.fx].join('/');
  const quarter=k=>'一二三四'.includes(k)?'一二三四'.indexOf(k)+1:k;
  let cache=null,shown=[],active=-1;
  function vocabulary(){
   const country=new Map();
   for(const c of codes)for(const word of [c,rowName(c),names[c]])if(word)country.set(normalize(word),c);
   const patterns=[...country.keys()].filter(w=>/^[\u3400-\u9fff]+$/.test(w)).sort((a,b)=>b.length-a.length);
   return {country,split:new RegExp('('+patterns.join('|')+')(?:的)?','g')}
  }
  function words(text,vocab){
   const qmap=normalize(text).replace(vocab.split,' $1 ')
    .replace(/(^|[^a-z0-9_])((?:19|20)\d\d)(?!年到期|(?:初步)?年表)(?:[ -]?q\s*([1-4])|\s*年(?:度|\s*第?\s*([一二三四1-4])\s*季度?|\s*([01]?\d)\s*月(?:\s*([0-3]?\d)\s*日)?)?|-(\d\d)(?:-(\d\d))?)?(?![a-z0-9_])/g,
     (_,before,year,q0,q1,m1,d1,m2,d2)=>{
      const which=q0||q1,m=m1||m2,d=d1||d2;
      return before+' '+year+(which?'-q'+quarter(which):m?'-'+m.padStart(2,'0')+(d?'-'+d.padStart(2,'0'):''):'')+' '
     }).replace(/第?([一二三四1-4])季度/g,(_,n)=>' q'+quarter(n)+' ');
   const peers=[],dates=[],terms=[];
   for(const token of new Set(qmap.split(/\s+/).filter(Boolean))){
    if(vocab.country.has(token))peers.push(vocab.country.get(token));
    else if(/^(?:(?:19|20)\d\d(?:-(?:q[1-4]|\d\d(?:-\d\d)?))?|q[1-4])$/.test(token))dates.push(token);
    else terms.push(token)
   }
   return {peers,dates,terms}
  }
  function catalogue(){
   const key=queryKey();
   if(cache&&cache.key===key&&cache.books===books&&cache.edges===edges&&cache.data===data)return cache;
   const items=[];
   const build=(node,trail,labels,i)=>{
    const ids=trail.concat(node.id),path=ids.join('.'),chain=labels.concat(node.label);
    const bilateral=i===6&&ids.length>=3,peer=bilateral?ids[2]:'';
    const records=node.series.filter(a=>due(a.t)&&(!node.pin||a.t<=node.pin)).sort(desc);
    const current=node.pin?records.find(a=>a.t===node.pin):bilateral?records[0]:latestValue(records);
    const title=bilateral?(ids[3]?rowName(peer)+' → '+rowName():rowName()+' → '+rowName(peer)):node.label;
    const label=normalize([node.label,title,aliases(node,ids),node.id].join(' '));
    const full=normalize([label,path,chain.join(' '),chain.join(''),...labels.map(x=>common[x]),
     bilateral?(ids[3]?'反向持仓':'正向持仓'):''].join(' '));
    const lines=records.map(a=>({a,meta:normalize([a.code,a.label,common[a.label],a.source,a.unit,
     missingRecord(a),a.fy?'跨年财年':'',a.reporter?'报告方 '+a.reporter+' 对手方 '+a.other:''].join(' '))}));
    items.push({path,title,label,full,chain,peer,i,current,lines,count:node.children.length,pin:node.pin,
     empty:!node.series.length&&!node.children.length,ordinal:items.length});
    for(const n of node.children)build(n,ids,chain,i)
   };
   for(let i=0;i<groups.length;i++){
    if(i===6&&!edges||i>=2&&i<8&&i!==6&&!books)continue;
    build(branches(i),[],[],i)
   }
   cache={key,books,edges,data,items,vocab:vocabulary()};return cache
  }
  function search(text){
   const book=catalogue(),{peers,dates,terms}=words(text,book.vocab);
   const results=[];
   if(!peers.length&&!dates.length&&!terms.length)return results;
   for(const item of book.items){
    if(peers.some(c=>c!==q.c&&c!==item.peer))continue;
    const pending=terms.filter(word=>!item.full.includes(word));
    const match=({a,meta})=>dates.every(x=>normalize(a.t).includes(x))&&pending.every(x=>meta.includes(x));
    let a=item.current;
    if(dates.length||pending.length){
     const hit=item.lines.find(match);
     if(!hit)continue;
     a=hit.a
    }
    // A menu or a documented gap has no amount of its own. Never project a prior year into a fixed one.
    if(!a&&!item.count&&q.at!=='latest')continue;
    const title=normalize(item.title),code=normalize(a?.code);
    let score=0;
    for(const word of terms){
     score+=word===title||word===code||word===normalize(item.path)?100:
      item.label.split(' ').includes(word)?80:item.label.includes(word)?55:code.includes(word)?35:item.full.includes(word)?14:9
    }
    if(a)score+=2;
    if(item.empty)score-=4;
    if(item.path.endsWith('.reverse'))score--;
    const shownDate=a?asPeriod(a.t)+(a.fy?' · 跨年财年':''):'';
    const status=a?missingRecord(a):item.count?item.count+' 个子项':item.pin?item.pin+' 年 · 缺项':'暂无逐期数据';
    results.push({path:item.path,heading:item.title,trail:item.chain.slice(0,-1).join(' › ')||'主题卡片',
     group:item.i,score,order:item.ordinal,period:a?.t||'',code:a?.code||'',date:shownDate,status,
     origin:a&&!item.peer?JSON.stringify([a.t,a.code,a.src.map(s=>[s.k,s.where])]):'',
     value:a&&valid(a.x)?pointLabel(a):'',obs:a&&(dates.length||a!==item.current||item.peer&&a!==latestValue(item.lines.map(x=>x.a)))?a.t:''})
   }
   return results.sort((a,b)=>b.score-a.score||a.order-b.order)
  }
  function control(){
   active=-1;shown=[];composing=null;
   return '<div class="pa-finder" role="search" aria-label="本页财务指标">'+
    '<div class="pa-query">'+icon('M17.5 10.5a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM16 16l5 5')+
    '<input id="pa-search" type="text" role="combobox" aria-label="搜索财务指标" placeholder="搜索财务指标" maxlength="100" '+
    'aria-controls="pa-results" aria-expanded="false" aria-autocomplete="list" aria-describedby="pa-search-help" autocomplete="off" spellcheck="false" enterkeyhint="search">'+
    '<button type="button" id="pa-clear" aria-label="清空搜索" hidden>'+icon('close')+'</button></div>'+
    '<span class="sr" id="pa-search-help">在当前经济体和时段查找。用上下方向键选择，回车展开，Esc 退出搜索。</span>'+
    '<div class="pa-suggestions" id="pa-suggestions" hidden><div class="pa-result-head" id="pa-result-head"></div>'+
    '<div id="pa-results" role="listbox" aria-label="匹配的指标" hidden></div><p id="pa-nohit" hidden></p></div>'+
    '<span id="pa-search-live" class="sr" role="status" aria-atomic="true"></span></div>'
  }
  function close(){
   if(!input())return;
   input().setAttribute('aria-expanded','false');input().removeAttribute('aria-activedescendant');
   popup().hidden=true;list().hidden=true;list().replaceChildren();active=-1;shown=[];dom('pa-search-live').textContent=''
  }
  function highlight(n,scroll){
   if(!shown.length)return;
   if(active>=0)list().children[active]?.setAttribute('aria-selected','false');
   active=(n+shown.length)%shown.length;
   const el=list().children[active];
   el.setAttribute('aria-selected','true');input().setAttribute('aria-activedescendant',el.id);
   if(scroll){
    const parent=list(),top=el.offsetTop;
    if(top<parent.scrollTop)parent.scrollTop=top;
    else if(top+el.offsetHeight>parent.scrollTop+parent.clientHeight)parent.scrollTop=top+el.offsetHeight-parent.clientHeight
   }
  }
  function fit(){
   if(!popup()||popup().hidden)return;
   const vv=window.visualViewport;
   const top=vv?.offsetTop||0,bottom=(vv?.height||innerHeight)+top;
   const head=dom('pa-result-head').offsetHeight;
   const space=()=>bottom-popup().getBoundingClientRect().top-head-10;
   // Leave the keyboard and the first result visible on a small visual viewport.
   if((space()<150||input().getBoundingClientRect().top<top)&&document.activeElement===input()){
    const delta=Math.floor(input().getBoundingClientRect().top-top-12);
    if(delta>0||delta< -12)window.scrollBy(0,delta)
   }
   list().style.maxHeight=Math.max(96,Math.min(398,space()))+'px';
   if(active>=0)highlight(active,true)
  }
  function update(selected='',offset=0){
   const el=input();if(!el)return;
   const text=el.value.trim();dom('pa-clear').hidden=!el.value;
   if(!text){close();return}
   if(dom('pa-options'))dom('pa-options').open=false;
   shown=search(text);active=-1;el.removeAttribute('aria-activedescendant');
   const loading=!books&&!failed.has('detail')||!edges&&!failed.has('holdings');
   const hint=loading?' · 加载中':failed.has('detail')||failed.has('holdings')?' · 部分来源不可用':'';
   const head=rowName()+' · '+periodTitle()+(q.actual==='1'?' · 财政仅实绩':'');
   const repeated=shown.length>1&&shown[0].origin&&shown.every(r=>r.origin===shown[0].origin);
   const count=(repeated?'同一记录 · ':'')+shown.length+' 个入口'+hint;
   dom('pa-result-head').innerHTML='<span>'+esc(head)+'</span><b>'+esc(count)+'</b>';
   const none=dom('pa-nohit');
   none.hidden=shown.length>0;
   none.textContent=loading?'正在加载明细…':'没有匹配的指标。可换个关键词，或手动调整上方筛选。';
   list().innerHTML=shown.map((a,k)=>{
    const info=[a.date,a.status].filter(Boolean).join(' · ');
    return '<div class="pa-option" role="option" id="pa-hit-'+k+'" data-pa-hit="'+k+'" data-path="'+esc(a.path)+'" aria-selected="false">'+
     '<div class="pa-result-main"><strong>'+esc(a.heading)+'</strong>'+(a.value?'<b>'+esc(a.value)+'</b>':'')+'</div>'+
     '<div class="pa-result-meta"><span>'+esc(a.trail)+'</span><span>'+esc(info)+'</span></div></div>'
   }).join('');
   // Expose a listbox only when there is an option. With no matches the live region speaks the message.
   list().hidden=!shown.length;popup().hidden=false;
   el.setAttribute('aria-expanded',shown.length?'true':'false');fit();
   list().scrollTop=offset;
   if(shown.length)highlight(Math.max(0,shown.findIndex(x=>x.path===selected)),true);
   dom('pa-search-live').textContent=head+'，'+(shown.length?count:none.textContent)
  }
  function rememberInput(){
   const el=input();
   if(!el||!el.value)return null;
   return {query:el.value,open:!popup().hidden,selected:shown[active]?.path,offset:list().scrollTop,
    start:el.selectionStart,end:el.selectionEnd,focused:document.activeElement===el}
  }
  function restoreInput(saved){
   if(!saved||!input())return;
   const el=input();el.value=saved.query;dom('pa-clear').hidden=!el.value;
   if(saved.focused){el.focus({preventScroll:true});el.setSelectionRange(saved.start,saved.end)}
   if(saved.open)update(saved.selected,saved.offset)
  }
  function choose(index){
   const hit=shown[index];if(!hit||popup().hidden)return;
   const next={path:hit.path,fold:hit.obs?'history':'',obs:hit.obs};
   highlight(index,false);input().focus({preventScroll:true});
   action={fromSearch:true};
   if(location.hash===link(next))render();else apply(next)
  }
  function refresh(){
   if(!popup().hidden&&composing!==input())update(shown[active]?.path,list().scrollTop)
  }
  app.addEventListener('compositionstart',e=>{
   if(e.target.id==='pa-search'){composing=e.target;close()}
  });
  app.addEventListener('input',e=>{if(e.target.id==='pa-search'&&!e.isComposing&&composing!==e.target)update()});
  app.addEventListener('compositionend',e=>{
   if(e.target.id==='pa-search'){composing=null;if(document.activeElement===e.target)update()}
  });
  app.addEventListener('focusin',e=>{
   if(e.target.id==='pa-search'&&e.target.value.trim()&&popup().hidden)update();
   else if(e.target.id!=='pa-search'&&e.target.id!=='pa-clear'&&popup()&&!popup().hidden)close()
  });
  document.addEventListener?.('pointerdown',e=>{
   if(popup()&&!popup().hidden&&!e.target.closest?.('.pa-finder'))close()
  },true);
  // Preserve the input until the click, including the compatibility mouse event
  // from a touch. Leave touchstart/pointerdown alone so long lists can scroll.
  app.addEventListener('mousedown',e=>{
   if(e.target.closest?.('[data-pa-hit]'))e.preventDefault()
  });
  app.addEventListener('click',e=>{
   if(q?.page!=='overview')return;
   const el=e.target.closest('[data-pa-hit]');
   if(el){choose(+el.dataset.paHit);return}
   if(e.target.closest('#pa-clear')){input().value='';close();dom('pa-clear').hidden=true;input().focus();return}
   if(e.target===input()&&popup().hidden)update()
  });
  app.addEventListener('keydown',e=>{
   if(e.target.id!=='pa-search'&&e.target.id!=='pa-clear')return;
   if(e.isComposing||composing===e.target||e.keyCode===229){e.stopImmediatePropagation();return}
   if(e.key==='Escape'){
    e.preventDefault();e.stopImmediatePropagation();
    if(!popup().hidden){close();input().focus({preventScroll:true})}
    else if(input().value){input().value='';update();input().focus()}
    else input().blur();
    return
   }
   if(e.target!==input())return;
   if(e.key==='Tab'){close();return}
   if(e.key==='Enter'){e.preventDefault();if(popup().hidden)update();else choose(active);return}
   if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();
    if(popup().hidden){update();if(e.key==='ArrowUp')highlight(-1,true)}
    else highlight(active+(e.key==='ArrowDown'?1:-1),true)
   }
  });
  window.visualViewport?.addEventListener('resize',fit);
  window.addEventListener('resize',fit);
  return {control,rememberInput,restoreInput,search,refresh}
 })();
 const years=()=>Array.from({length:Math.max(data.last,+onlyYear(data.national.day),Number(macro?.verified?.slice(0,4)||0))-1994},(_,i)=>String(Math.max(data.last,+onlyYear(data.national.day),Number(macro?.verified?.slice(0,4)||0))-i));
// Source values are immutable. Only the displayed copy is converted.
const extraGroups=[
 ['output','经济总量','国内生产总值','M3 20h18M4 15l5-5 4 3 7-8m-6 0h6v6'],
 ['structure','经济结构','产业增加值','M10 3a9 9 0 1 0 11 11H10ZM14 3v7h7a9 9 0 0 0-7-7Z'],
 ['money','货币与金融','货币供应量','M3 6h18v12H3zM6 12h.01M18 12h.01M15 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0'],
 ['income','收入与消费','住户消费','M3 7h18v13H3zM6 7V4h11v3m4 4h-6v5h6']
];
groups.push(...extraGroups);
const currNames={USD:'美元',CAD:'加元',MXN:'墨西哥比索',GBP:'英镑',EUR:'欧元',RUB:'卢布',CNY:'元人民币',JPY:'日元',INR:'印度卢比',KRW:'韩元',IDR:'印尼盾',SGD:'新元',SAR:'沙特里亚尔',BRL:'雷亚尔',ARS:'阿根廷比索',AUD:'澳元',ZAR:'兰特'};
function periodType(t){return !t?'':t.includes('-Q')?'Q':t.length>=7?'M':'A'}
function labelTime(t){return !t?'':t.includes('-Q')?t.replace('-Q',' 年 Q'):t.length===7?t.slice(0,4)+' 年 '+Number(t.slice(-2))+' 月':t.length===4?t+' 年':t}
function clockIndex(t){let f=periodType(t);return Number(t.slice(0,4))*12+(f==='Q'?Number(t[6])*3:f==='M'?Number(t.slice(5,7)):12)}
function nativeUnit(u,c){
 let coin=c==='WLD'?'USD':C[c].currency;
 return ({LC:coin,'LC/人':coin+'/人',CNY8:'亿元人民币',USD8:'亿美元',MUSD:'百万美元',BUSD:'十亿美元',MEUR:'百万欧元','本币/美元':coin+'/美元'})[u]||u
}
function parseCoin(u){
 let clean=u.replaceAll(' ','').replace('/人',''),suffix=u.endsWith('/人')?'/人':'';
 for(const [pre,n] of [['万亿',1e12],['十亿',1e9],['百万',1e6],['亿',1e8],['',1]]){
  if(!clean.startsWith(pre))continue;
  const s=clean.slice(pre.length),key=Object.keys(currNames).find(k=>s===k||s===currNames[k]);
  if(key)return {key,n,suffix}
 }
 return null
}
function fxInput(a,c){
 const stock=a.reporter||/季末|月末|年末|存量|持仓|余额|债务总额|债务余额|政府总债务|财富|信贷|金融资产|金融负债|净资产|对外资产|对外负债|对外净头寸/.test([a.kind,a.label].join(' '));
 if((a.kind||'')==='年初累计'||a.fy||/累计|财年|跨年/.test(a.kind||'')||a.t.length>7)return null;
 const id=stock?'fxE':'fxA',v=macro?.values[c]?.[id]?.[a.t];
 return v&&Number(v[0])>0?{id,v,stock}:null
}
function coinPoint(a,c=q.c,mode=q.fx,scale=q.scale){
 if(!a||!valid(a.x)||a.transformed)return a;
 const parsed=parseCoin(a.unit);
 if(!parsed)return a;
 let {key,n,suffix}=parsed,value=a.x*n,unit=a.unit,basis=a.basis||'',src=a.src.slice(),conversion='';
 const desired=mode==='usd'?'USD':C[c].currency,rawMode=scale==='raw';
 if(rawMode&&a.src?.length===1&&a.src[0].raw!==''&&Number.isFinite(+a.src[0].raw)&&!a.exact&&!a.p){
  const source=a.src[0];
  return {...a,transformed:true,coin:key,baseValue:value,x:Number(source.raw),unit:source.unit,dp:6,basis:basis+' 原币按原表倍率显示。'}
 }
 if(!rawMode&&desired!==key){
  const rate=fxInput(a,c);
  if(rate&&(key==='USD'||desired==='USD')&&[key,desired].includes(C[c].currency)){
   const r=rate.v[0],div=desired==='USD';
   value=div?value/Number(r):value*Number(r);key=desired;
   conversion='BIS · '+a.t+(rate.stock?' 期末':' 期间平均')+'，1 美元 = '+r+' '+C[c].currency+'，原币金额'+(div?'除以':'乘以')+'上述汇率。';
   src.push(original('ext_exchange','WS_XRU · '+rate.id+' · '+a.t+' · 第 '+rate.v[1]+' 行',r,C[c].currency+'/美元','BIS'));
  }else conversion='未取得口径匹配的汇率，保留原币。'
 }
 if(!rawMode){
  let mult=scale==='yi'?1e8:scale==='wan'?1e12:Math.abs(value)>=1e12?1e12:Math.abs(value)>=1e8?1e8:1;
  unit=(mult===1e12?'万亿':mult===1e8?'亿':'')+currNames[key]+suffix;
  if(key==='CNY'&&mult===1)unit='人民币元'+suffix;
  value/=mult
 }
 return {...a,transformed:true,baseValue:rawMode?a.x*n:value*(unit.startsWith('万亿')?1e12:unit.startsWith('亿')?1e8:1),coin:key,conversion,src,basis:[basis,conversion].filter(Boolean).join(' '),x:rawMode?a.x:value,unit,dp:rawMode?Math.max(3,a.dp||0):2}
}
function readable(a,d){
 if(!valid(a?.x))return '—';
 if(!a.transformed)return trimNumber(a.x,d??a.dp??2);
 if(q.scale==='raw'&&a.src?.length===1&&Number(a.src[0].raw)===a.x)return a.src[0].raw;
 if(a.x===0)return '0';
 const digit=Math.max(d??a.dp??2,2-Math.floor(Math.log10(Math.abs(a.x))));
 return digit>10?a.x.toExponential(3):a.x.toLocaleString('zh-CN',{maximumFractionDigits:digit,minimumFractionDigits:Math.min(digit,2)}).replace(/^-/, '−')
}
const mDefs=()=>macro?.defs||{};
const deriv={
 sgdebtshare:['住户资产负债率',['sgq15','sgq2'],(l,a)=>l/a*100,'% 总资产','新加坡统计局住户资产负债表。同期末总负债除以总资产，含住宅资产。分子和分母均为百万新元。'],
 jpliab:['住户金融负债总额',['jpa900','jpl700'],(n,d)=>n-d,'LC','日本银行资金循环表 · 住户季末存量。金融资产总额减净金融资产。与住户贷款、金融衍生品、贸易信用、应付款和其他金融负债之和逐季核对。'],
 jpdep:['住户存款（含存单）',['jpa100','jpa110'],(n,d)=>n-d,'LC','日本银行资金循环表 · 住户季末存量。现金及存款减现金。含可转让存款、定期及储蓄存款、可转让存单和外币存款。'],
 jphome:['金融机构住房贷款余额',['jpl241','jpl251'],(n,d)=>n+d,'LC','日本银行资金循环表 · 住户季末存量。私人金融机构住房贷款加公共金融机构住房贷款。只含这两类，不与国内银行表相加。'],
 rular:['个人贷款逾期金额占比',['ru05p1','ru05p0'],(n,d)=>100*n/d,'% 同类贷款余额','同期末同币种逾期金额除以该类已发放贷款余额。未包含另列购入债权，未限定逾期天数。'],
 ruhar:['住房贷款逾期金额占比',['ruhousingp3','ruhousingp2'],(n,d)=>100*n/d,'% 同类贷款余额','同期末同币种逾期金额除以该类已发放贷款余额。未包含另列购入债权，未限定逾期天数。'],
 rumar:['抵押贷款逾期金额占比',['ru02p3','ru02p2'],(n,d)=>100*n/d,'% 同类贷款余额','同期末同币种逾期金额除以该类已发放贷款余额。未包含另列购入债权，未限定逾期天数。'],
 rusar:['参建合同抵押贷款逾期金额占比',['ru03p3','ru03p2'],(n,d)=>100*n/d,'% 同类贷款余额','同期末同币种逾期金额除以该类已发放贷款余额。未包含另列购入债权，未限定逾期天数。'],
 m2gdp:['M2 / GDP',['gdp_lcu','decemberM2'],(x,y)=>y*1e8/x*100,'% GDP','人民银行年末 M2（亿元折算为元）÷ 世界银行同年现价人民币 GDP。期末存量相对年度流量，不是平均货币余额。'],
 world:['全球 GDP 占比',['gdp','worldGdp'],(x,y)=>x/y*100,'% 全球 GDP','现价美元 GDP ÷ 世界银行世界 GDP × 100，全球分母不是二十国合计。'],
 qcons:['最终消费占 GDP 比重',['qcon','qgdp'],(x,y)=>x/y*100,'% GDP','当季未季调现价最终消费支出 ÷ 同季 GDP。'],
 qinv:['资本形成占 GDP 比重',['qcap','qgdp'],(x,y)=>x/y*100,'% GDP','当季未季调现价资本形成总额 ÷ 同季 GDP。'],
 qnx:['净出口占 GDP 比重',['qexports','qimports','qgdp'],(x,y,z)=>(x-y)/z*100,'% GDP','当季货物和服务出口减进口，再除以同季 GDP。'],
 qhhpct:['居民消费占 GDP 比重',['qhh','hgdp'],(x,y)=>x/y*100,'% GDP','住户及相关机构消费 ÷ 同表当季 GDP。'],
 qag:['农林渔业增加值占比',['iagri','igdp'],(x,y)=>x/y*100,'% GDP','OECD 当季未季调现价，分母为 GDP。'],
 qind:['工业和建筑业增加值占比',['iind','ibuild','igdp'],(x,y,z)=>(x+y)/z*100,'% GDP','OECD 工业加建筑业，除以当季 GDP。'],
 qserv:['服务业增加值占比',['iserv','igdp'],(x,y)=>x/y*100,'% GDP','OECD 服务业增加值 ÷ 当季 GDP。'],
 conpts:['消费对实际 GDP 增长的贡献',['hcon','govcon'],(x,y)=>x+y,'百分点','住户及相关机构消费贡献与政府消费贡献相加。季调环比。'],
 invpts:['投资对实际 GDP 增长的贡献',['fixed','inventory'],(x,y)=>x+y,'百分点','固定资本形成及存货与贵重物品两项贡献求和。季调环比。'],
 othernet:['其他投资净交易',['oasset','oliab'],(x,y)=>x-y,'USD','其他投资资产净获得减负债净发生。'],
 otherannual:['其他投资净交易 · 年度',['oasseta','oliaba'],(x,y)=>x-y,'USD','其他投资资产净获得减负债净发生。'],
 portnet:['证券投资净交易',['sasset','sliab'],(x,y)=>x-y,'USD','证券投资资产净获得减负债净发生。'],
 directnet:['直接投资净交易',['dasset','dliab'],(x,y)=>x-y,'USD','直接投资资产净获得减负债净发生。'],
 m2rate:['M2 余额同比增速',['usm2','usm2Prev'],(x,y)=>(x/y-1)*100,'% 同比','H.6 未季调 M2，与上年同月相比。'],
 monrate:['广义货币同比增速',['broadmon','broadmonPrev'],(x,y)=>(x/y-1)*100,'% 同比','按国家报告的广义货币余额同比。']
};
for(const [id,code,label] of [['cnag','cnfirst','第一产业'],['cnind','cnsecond','第二产业'],['cnsrv','cnthird','第三产业']])deriv[id]=[label+'增加值占比',[code,'cngdp'],(x,y)=>x/y*100,'% GDP','国家统计局单季现价初步核算。'];
for(const suffix of ['','Annual']){
 for(const [id,label,num,den,unit]of [
  ['cnconsrate','居民消费率','cnspend','cnincome','% 可支配收入'],
  ['cnfoodpct','食品烟酒支出占比','cnfood','cnspend','% 消费支出'],
  ['cnhomepct','居住支出占比','cnhome','cnspend','% 消费支出']]){
  const why=id==='cnconsrate'?'全国居民人均消费支出 ÷ 人均可支配收入':(id==='cnfoodpct'?'人均食品烟酒支出':'人均居住支出')+' ÷ 全国居民人均消费支出';
  deriv[id+suffix]=[label+(suffix?' · 全年':' · 累计'),[num+suffix,den+suffix],(x,y)=>x/y*100,unit,why+' × 100。采用同一期全国住户调查中按元公布的数值，可能与未舍入数计算的比率略有差异。']
 }
}
deriv.dsrchange=['偿债负担率同比变化',['dsr','dsrPrev'],(x,y)=>x-y,'百分点','本季 BIS 住户偿债负担率估算减上年同季估算。缺少任一期间则不计算。'];
// One frequency, one sector and one publisher per denominator.
const hhAccounts=[
 ['ha','住户','全年'],['ma','住户及相关机构','全年'],['mq','住户及相关机构','单季'],['hq','住户','单季'],['ukq','英国住户','单季']
];
for(const [id,who,when]of hhAccounts){
 const scope=(id.startsWith('m')?'住户及为其服务的非营利机构':'仅住户')+'，'+(when==='单季'?'单季现价，未季调':'全年现价')+'。';
 for(const [suffix,n,label,why]of [
  ['cr','use','消费率','消费支出 ÷ 可支配总收入 × 100。与住户调查人均消费率分列，超过 100% 时保留原值。'],
  ['ir','int','利息占收入比','分摊金融中介服务后的利息支出 ÷ 可支配总收入 × 100。不含本金，不能替代偿债负担率。'],
  ['gr','grossint','分摊前利息占收入比','分摊金融中介服务前的利息支出 ÷ 可支配总收入 × 100。不含本金，不能替代偿债负担率。']]){
  if(suffix==='gr'&&['hq','ukq'].includes(id))continue;
  deriv[id+suffix]=[who+label+' · '+when,[id+n,id+'disp'],(x,y)=>100*x/y,'% 可支配总收入',scope+why+(when==='单季'&&id!=='ukq'&&suffix!=='cr'?'季度利息为部分合并或混合汇总。':'')];
 }
}
function accountKeys(suffix){
 return hhAccounts.filter(([k])=>k==='ukq'?q.c==='GBR':k!=='hq'||['MEX','JPN'].includes(q.c)).map(([k])=>k+suffix).filter(k=>mDefs()[k]||deriv[k])
}
function interestTree(){
 const keys=['ir','gr','int','grossint'].flatMap(accountKeys);
 return block('interestgap','利息支出与收入占比',keys,'住户与含非营利机构的部门分别列示。分摊前和分摊后的利息不能相加。利息支出不含偿还本金。')
}
const assetBooks=[
 ['ufa','美国住户 · 年末','total liab net ratio nf home fa cash other'],
 ['ufq','美国住户及非营利机构 · 季末','total liab net ratio nf estate home fa cash time other'],
 ['oha','住户 · 年末','total liab net ratio fa nf dw land money dep trans other share'],
 ['ohq','住户 · 季末','fa liab money dep trans other share'],
 ['oma','住户及相关机构 · 年末','total liab net ratio fa nf dw land money dep trans other share'],
 ['omq','住户及相关机构 · 季末','fa liab money dep trans other share']
];
const assetCalc=new Set(['sgdebtshare']);
for(const [pre,title] of assetBooks){
 const fed=pre.startsWith('uf'),annual=pre.endsWith('a');
 const add=(id,label,inputs,fn,unit,note)=>{
  assetCalc.add(pre+id);
  deriv[pre+id]=[label+' · '+title,inputs.split(' ').map(x=>pre+x),fn,unit,note+' 限同国、同部门、同币种和同一估值期。'+(pre.startsWith('om')?'含为住户服务的非营利机构。':'')];
 };
 if(!fed){
  add('dep','存款合计','trans other',(a,b)=>a+b,'LC','可转让存款加其他存款，不含现金。');
  add('share','存款占金融资产比重','trans other fa',(a,b,f)=>100*(a+b)/f,'% 金融资产','（可转让存款＋其他存款）÷ 金融资产 × 100。');
  if(annual){
   add('total','总资产','nf fa',(n,f)=>n+f,'LC','非金融资产净额加金融资产。');
   add('net','家庭净资产','nf fa liab',(n,f,l)=>n+f-l,'LC','非金融资产净额加金融资产减全部负债。OECD 两表推算，修订进度可能不同。');
   add('ratio','资产负债率','nf fa liab',(n,f,l)=>100*l/(n+f),'% 总资产','全部负债 ÷（非金融资产净额＋金融资产）× 100。OECD 两表推算。')
  }
 }else add('ratio','资产负债率','liab total',(l,a)=>100*l/a,'% 总资产','美联储公布的负债总额 ÷ 总资产 × 100。')
}
function assetMenu(){
 const data=macro.values[q.c]||{},result=[];
 for(const [pre,title,ids] of assetBooks){
  if(pre.startsWith('uf')&&q.c!=='USA')continue;
  const items=ids.split(' ').map(id=>pre+id);
  const present=items.some(id=>data[id]);
  if(!present)continue;
  const note=pre.startsWith('uf')?(pre==='ufq'?'美联储 S1M.b。自住房地产一行仅计住户，其他各行包括非营利机构。':'美联储 S14.b，仅住户。'):'OECD '+(pre.endsWith('a')?'9B 与 T720R 年表。住宅不含土地。':'T720R 季表。仅覆盖金融部分，不能据此推算总净资产。')+(pre.startsWith('om')?'含为住户服务的非营利机构。':'仅住户。');
  result.push(block(pre,title,items,note))
 }
 return result
}
// Keep each classification in a separate branch and use only its territorial denominator.
const baskets={"cp18":{"10":"教育服务","11":"餐饮与住宿服务","12":"保险与金融服务","13":"个人护理、社会保护及其他商品和服务","all":"境内住户最终消费总额","01":"食品与非酒精饮料","02":"酒精饮料、烟草及麻醉品","03":"衣着与鞋类","04":"住房、水电、燃气及其他燃料","05":"家具、家用设备及日常家务维护","06":"医疗保健","07":"交通运输","08":"信息与通信","09":"娱乐、体育与文化","011":"食品","012":"非酒精饮料","041":"实际住房租金","042":"估算住房租金","043":"住房维护、修理及安保","044":"供水及其他住房服务","045":"电力、燃气及其他燃料","013":"食品与非酒精饮料初级产品加工服务"},"cp99":{"10":"教育","11":"餐饮与旅馆","12":"其他商品和服务","all":"境内住户最终消费总额","01":"食品与非酒精饮料","02":"酒精饮料、烟草及麻醉品","03":"衣着与鞋类","04":"住房、水电、燃气及其他燃料","05":"家具、家用设备及日常家务维护","06":"医疗保健","07":"交通运输","08":"通信","09":"娱乐与文化","011":"食品","012":"非酒精饮料","041":"实际住房租金","042":"估算住房租金","043":"住房维护与修理","044":"供水及其他住房服务","045":"电力、燃气及其他燃料"}},purposeRatios=new Set();
const cpVersion=s=>s==='cp18'?'COICOP 2018':'COICOP 旧分类';
for(const [src,labels]of Object.entries(baskets))for(const [code,title]of Object.entries(labels)){
 if(code==='all')continue;
 const key=src+code+'pct';
 purposeRatios.add(key);
 const note=title+' ÷ 同年境内住户最终消费总额 × 100。包括非居民在当地消费，不含居民在境外消费。'+
  ({'011':'食品不含非酒精饮料和餐饮服务。','01':'含非酒精饮料，食品单项另列。','04':'包括自有住房估算租金等，不代表按揭还款或实际现金支出。','042':'估算的居住服务价值，不是实际支付的房租。','041':'实际支付部分，不含估算租金。'}[code]||'')+
  '按 '+cpVersion(src)+' 分列，不跨分类续接。';
 deriv[key]=[title+'占比 · '+cpVersion(src),[src+code,src+'all'],(x,total)=>100*x/total,'% 境内住户消费',note]
}
function purposeMenu(){
 const g=macro.values[q.c],parts=[];
 for(const [src,labels] of Object.entries(baskets)){
  if(!g[src+'all'])continue;
  function entry(code){
   const k=src+code;
   const amount=metricNode(k);
   if(!g[k]||!Object.values(g[k]).some(v=>v[2]!=='D|6'))return amount;
   const metric=metricNode(k+'pct');
   metric.children=[amount];
   if(code.length===2)for(const sub of Object.keys(labels).filter(x=>x.length===3&&x.startsWith(code)).sort()){
    if(g[src+sub]||['011','041','042'].includes(sub))metric.children.push(entry(sub))
   }
   return metric
  }
  const totals=metricNode(src+'all');
  const main=Object.keys(labels).filter(x=>x.length===2).sort();
  const children=[totals,...main.filter(x=>g[src+x]).map(entry)];
  const title=cpVersion(src),r=block(src,title,children,'同年境内住户消费占比。住房含估算租金，点击分类查看金额、细分和历年变化。');
  const periods=Object.keys(g[src+'all']).sort();
  r.tag=periods[0]+'–'+periods.at(-1)+' 年 · '+(children.length-1)+' 类有记录';
  parts.push(r)
 }
 if(!parts.length)return placeholder('composition','食品和住房支出占比','未取得同一分类的境内住户消费表。境内口径与住户调查分列。');
 return block('composition','食品、住房与消费结构',parts,'按消费发生地统计，包括境内非居民的消费。新旧分类独立发布，不跨表补缺。')
}
function basketList(node,path){
 const total=node.children[0],a=latestValue(total.series),count=node.id==='cp18'?13:12;
 const header='<div class="cp-total"><span>境内住户最终消费总额</span><b>'+(a?esc(pointLabel(a)):'本期缺项')+'</b></div>';
 const entries=node.children.slice(1).map(n=>({n,v:a?n.series.find(z=>z.t===a.t):null}));
 const ok=entries.filter(x=>x.v&&valid(x.v.x)),sum=ok.reduce((s,x)=>s+x.v.x,0);
 const note=!a?'仅提供年度原表，所选时段无匹配合计。':asPeriod(a.t)+' · '+ok.length+' / '+count+' 类 · '+
  (ok.length!==count?'分项未齐，不补值。':Math.abs(sum-100)>0.001?'大类合计 '+fmt(sum,3)+'%，原表与总额有差异，保留原比例。':'按境内住户消费总额计算。');
 const wrap=(n,body,cls)=>'<button type="button" class="cp-line '+cls+'" data-pa="'+esc(path+'.'+n.id)+'">'+body+icon('right')+'</button>';
 const rows=entries.sort((x,y)=>(y.v?.x??-1)-(x.v?.x??-1)).map(({n,v})=>{
  const label=baskets[node.id][n.id.slice(4,-3)],value=v?(v.x>0&&v.x<0.005?'＜0.01':fmt(v.x,2))+'%':'本期缺项';
  return wrap(n,'<span class="cp-name">'+esc(label)+'</span><span class="cp-track" aria-hidden="true"><span style="width:'+(v?Math.min(100,v.x):0)+'%"></span></span><span class="cp-number">'+value+'</span>'+(v?'<small>'+esc(v.status)+stateTag(v)+'</small>':''),'cp-category')
 }).join('');
 return '<section class="cp-list" aria-label="住户消费结构">'+wrap(total,header,'cp-head')+'<p class="cp-note">'+esc(note)+'</p>'+rows+'</section>'
}
function extraPoint(c,k,t){
 if(deriv[k]){
  const [label,ids,fn,unit,note]=deriv[k],points=ids.map(id=>id==='decemberM2'?extraPoint(c,'m2',t+'-12'):id==='worldGdp'?extraPoint('WLD','gdp',t):id.endsWith('Prev')?extraPoint(c,id.slice(0,-4),String(+t.slice(0,4)-1)+t.slice(4)):extraPoint(c,id,t));
  if(!points.every(a=>valid(a?.x)))return null;
  if(k.startsWith('jp')&&(c!=='JPN'||points.some(a=>a.unit!==points[0].unit||a.t!==t||a.kind!=='季末存量'||a.x<0)))return null;
  if(unit==='% 同类贷款余额'&&(points.some(a=>a.unit!==points[0].unit||a.t!==t||a.kind!=='月末')||points[1].x<=0))return null;
  if(purposeRatios.has(k)&&points.some(a=>a.t!==t||a.unit!==points[0].unit||a.kind!=='年度'||a.status.includes('定义不同')))return null;
  if(assetCalc.has(k)&&points.some(a=>a.unit!==points[0].unit||a.t!==t||a.kind!==points[0].kind||a.x<=0||/待核/.test(a.status)))return null;
  if(unit==='% 可支配总收入'&&(points[0].unit!==points[1].unit||points.some(a=>a.t!==t||a.kind!==points[0].kind||a.status==='原表零值 · 待核')))return null;
  if(k==='m2gdp'?points[0].x<=0:(unit.startsWith('%')||unit==='倍')&&points.at(-1).x<=0)return null;
  let x=fn(...points.map(a=>a.x));if(!valid(x))return null;
  let status=(k==='dsrchange'?'计算值 · 估算':'计算值')+(points.some(a=>/暂定|初步/.test(a.status))?' · 暂定':'');
  if(points.some(a=>a.status.includes('统计断点')))status+=' · 统计断点';
  if((assetCalc.has(k)||purposeRatios.has(k))&&points.some(a=>a.status.includes('估算')))status+=' · 估算';
  const displayUnit=unit==='LC'?points[0].unit:unit;
  return {label,t,x,kind:points[0].kind,unit:displayUnit,status,dp:3,terms:'仅限本机核查',source:[...new Set(points.map(z=>z.source))].join(' / '),basis:note,code:k,src:points.flatMap(a=>a.src),exact:String(x)+' '+displayUnit}
 }
 const d=mDefs()[k],record=macro?.values[c]?.[k]?.[t];
 if(!d||!record)return null;
 const [raw,line,flag='']=record;
 let [tag,exp]=flag.split('|'),source=tag.startsWith('@')?tag.slice(1):d.source;
 if(tag.startsWith('@'))tag=/^gdp20\d\dq[1-4]$|^cnaccounts$/.test(source)?'初步核算':'';
 const ref=macro.sources[source],f=ref.edition||'',term=d.kind;
 let unit=nativeUnit(d.unit,c),sunit=unit,x=Number(raw),status=({A:'公布值',P:'暂定',E:'估算',B:'统计断点',R:'修订值',ER:'估算 · 修订值'})[tag]||tag||'公布值';
 if(/^rbi[0-9]+$/.test(source)){exp='7';status=t==='2025-12'?'暂定 · 统计断点':'暂定';tag='P'}
 if(/^bokm/.test(source)&&t.replace('-','')===source.slice(4,10)){status='暂定';tag='P'}
 if(/^bokq/.test(source)){exp='12';status=k.startsWith('krbal')?'暂定 · 当季公报':'暂定 · 最近披露';tag='P'}
 if(source==='mx0')status='双月 · '+t.slice(0,4)+' 年 '+(+t.slice(-2)-1)+'–'+(+t.slice(-2))+' 月';
 if(exp!==undefined){sunit=unit+' × 10^'+exp;x*=10**Number(exp)}
 if(tag==='D'&&k.startsWith('cp'))status='定义不同 · 不算占比';
 if(tag==='ER')status='估算 · 修订值';
 if(/^(oh|om)[aq](trans|other)$/.test(k)&&x<=0)status='原表'+(x<0?'负值':'零值')+' · 待核';
 if(/^br(?:2903[3-6]|2926[3-6])$/.test(k))status='央行预计偿付口径';
 if(k==='dsr')status='BIS 估算';
 if(k==='magrossint'&&c==='MEX'&&x===0)status='原表零值 · 待核';
 const where=(c==='WLD'?'世界总量':c)+' · '+t+' · '+(tag===''&&flag.startsWith('@money')?k.toUpperCase():d.code)+' · '+(typeof line==='number'?(d.org.includes('世界银行')||d.org.startsWith('美国财政部')?'记录 ':'第 ')+line+(d.org.includes('世界银行')||d.org.startsWith('美国财政部')?'':' 行'):line);
 const info=[term,d.note,k==='magrossint'&&status==='原表零值 · 待核'?'来源连续报零，含义尚待核实，不计算分摊前利息占比。':'',tag==='ER'?'2026 年二季度报告修订了第一季度信用卡余额，从 1.252 调至 1.242 万亿美元，家庭债务合计随之下调。':tag==='R'?'加拿大央行原表标记为修订值。':'',k==='policy'?ref.series?.[C[c].currency==='EUR'?'XM':({USA:'US',CAN:'CA',MEX:'MX',GBR:'GB',RUS:'RU',CHN:'CN',JPN:'JP',IND:'IN',KOR:'KR',IDN:'ID',SGP:'SG',SAU:'SA',BRA:'BR',ARG:'AR',AUS:'AU',ZAF:'ZA'})[c]]:'',d.base?'指数基期 '+d.base+' = 100。':'',k==='policy'&&['FRA','ESP','ITA','DEU'].includes(c)?'欧元区统一利率。':''].filter(Boolean).join(' ');
 return {label:d.label,t,x,kind:term,unit,status,dp:3,code:d.code,source:d.org,edition:f,basis:info,src:[original('ext_'+source,where,raw,sunit,tag)],terms:'仅限本机核查'}
}
function extraSeries(k,c=q.c){
 const id=deriv[k]?.[1][0]||k;
 return Object.keys(macro?.values[c]?.[id]||{}).filter(cutoff).sort().map(t=>extraPoint(c,k,t)).filter(Boolean)
}
function metricNode(k){
 const d=deriv[k],def=mDefs()[k],list=extraSeries(k);
 const r=row(k,d?.[0]||def?.label||k,list,[],d?.[4]||def?.note||'');
 const gaps=macro?.gaps?.[q.c]?.[k]||[];
 const reason={absent:'本版原表没有对应记录',other:'原表仅列其他政府部门，不能替代一般政府',filtered:'原表没有符合披露与口径要求的数值'};
 if(gaps.length){
  const t=timeKey(),selected=gaps.find(([start,end])=>start<=t&&t<=end&&periodType(t)===periodType(start));
  const info=(selected?[selected]:gaps).map(([start,end,kind])=>(start===end?start:start+' 至 '+end)+'（'+reason[kind]+'）').join('、');
  r.note+=(selected?' 所选期落在数据空档内。':' 历史空档为 ')+info+'。这些时段不补值，趋势线断开。'
 }
 if(macro&&k==='dsr'&&!list.length)r.note+=' 本版没有该经济体的住户 DSR，不能用私人非金融部门或政策利率代替。';
 if(!macro)r.note='扩展来源暂不可用。';else if(!list.length){
  const sourceKey=deriv[k]?.[1][0]||k;
  const first=Object.keys(macro.values[q.c]?.[sourceKey]||{}).sort().find(t=>extraPoint(q.c,k,t));
  r.note+=first&&!cutoff(first)?' 所选时段早于本版首期（'+asPeriod(first)+'），未用之后的数据回填。':' 当前原表没有这一经济体的匹配观测，需同口径的部门、统计期和单位。'
 }
 return r
}
function block(id,title,items,note=''){
 const children=items.map(k=>typeof k==='string'?metricNode(k):k);
 const r=row(id,title,[],children,note),n=children.filter(function has(child){return child.series?.some(a=>due(a.t))||child.children?.some(has)}).length;
 r.tag=n+' / '+children.length+' 项有当期值';return r
}
function placeholder(id,label,reason){return {...row(id,label,[],[],reason),tag:'口径待补'}}
function extraTree(i){
 const id=groups[i][0],label=groups[i][1],cn=q.c==='CHN',usa=q.c==='USA',eur=C[q.c].currency==='EUR';
 let children=[],note='';
 if(!macro)return row(id,label,[],[],'扩展数据未通过核验，请重新读取。');
 if(i===8){
  children=[block('total','国内生产总值 GDP',['qgdp','gdp_lcu','gdp','qgdpsa',...(cn?['cngdp','cngdpcum']:[])]),block('growthRates','实际 GDP 增速',['qgrowth','qmom','growth','real',...(cn?['cngdpy','cngdpcumy']:[])]),block('percap','人均 GDP',['gdp_pc_lcu','gdp_pc','pop']),metricNode('world')];
  note='单季总量与全年总量分别列示。世界份额使用同年、同币种的全球分母。'
 }else if(i===9){
  children=[block('industryMix','产业增加值占 GDP 比重',[...(cn?['cnag','cnind','cnsrv']:[]),'qag','qind','qserv','agri','industry','services'],'产业分类和税项处理存在差异，各项不强求合计为 100%。'),
  block('expenditure','支出法 GDP 构成',['qcons','qinv','qnx','cons','investment','balance']),
  block('contrib','对实际 GDP 增长的贡献',['conpts','invpts','nxcon','hcon','govcon','fixed','inventory'],'单位是百分点，采用 OECD 季调环比。未发布的贡献不能用现价占比替代。'),
  block('amounts','增加值与支出原额',['qcon','qcap','qexports','qimports','qconsa','qcapsa','qexportssa','qimportssa','iagri','iind','ibuild','iserv','igdp',...(cn?['cnfirst','cnsecond','cnthird','cnfirstcum','cnsecondcum','cnthirdcum','cnfirsty','cnsecondy','cnthirdy','cnfirstcumy','cnsecondcumy','cnthirdcumy']:[])])];
  note='构成看现价份额，增长贡献看实际增速的百分点。全球份额在经济总量内。'
 }else if(i===10){
  const narrow=cn?['m0','m1','m2','oldm1']:usa?['usm1','usm2']:eur?['eurom1','eurom2']:[];
  children=[block('supply','货币供应量',[...narrow,...['m0','m1','m2'].filter(k=>!narrow.includes(k)&&!(k!=='m0'&&(usa||eur))).map(k=>placeholder('gap'+k,k.toUpperCase()+' · 国别口径','缺少匹配的官方货币层次原表。基础货币、流通货币和广义货币不能直接改名为该序列。')),'mbase','cash','broadmon','broad']),
   block('change','货币供应量增速',[...(cn?['m2y','m1y','m0y']:usa?['m2rate']:[]),'monrate','broad_yoy']),
   block('ratios','货币与 GDP',[cn?metricNode('m2gdp'):placeholder('m2gdp','M2 / GDP','需完整年末 M2 和同年名义 GDP。未使用月平均数或欧元区整体代替单国余额。'),'broad_gdp']),
   metricNode('policy'),block('rates','美元汇率',['fxE','fxA','fx'])];
  note='各国对货币范围和政策工具的定义不同。欧元区整体金额不能视为成员国金额。'
 }else{
  children=[block('resources','可支配收入',[...(cn?['cnincome','cnincomeAnnual','cnmedian','cnmedianAnnual','cnwage','cnwageAnnual','cnrealinc','cnrealincAnnual']:[]),...accountKeys('disp'),...accountKeys('pay'),'disposable','hhincq','hhincqAnnual']),block('use','居民消费支出',[...(cn?['cnspend','cnspendAnnual','cnrealuse','cnrealuseAnnual']:[]),...accountKeys('use'),'qhh','hh_cons_lcu','hh_cons','hh_real','hhgrowth','hhpercap','hhpergrowth','hhconsq','hhconsqAnnual']),...(cn?[block('distribution','消费率与支出结构',['cnconsrate','cnconsrateAnnual',...accountKeys('cr'),'cnfoodpct','cnfoodpctAnnual','cnhomepct','cnhomepctAnnual','cnfood','cnfoodAnnual','cnhome','cnhomeAnnual'])]:[block('distribution','消费率与支出结构',[...accountKeys('cr'),purposeMenu()],'两种部门范围分开计算，不能用全社会消费或一减储蓄率替算。')]),metricNode('save'),block('share','居民消费占 GDP 比重',['qhhpct','hh_share','hgdp'])];
  note='居民口径和全社会最终消费分开。指数不等同于人均金额。'
 }
 return row(id,label,[],children,note)
}
function branches(i){
 const r=i>=8?extraTree(i):legacyBranch(i),cn=q.c==='CHN',us=q.c==='USA';
 let top=[];
 if(macro&&i===0){
  if(cn)top.push(block('cnmonthly','中国一般公共预算 · 年初累计',['cnrev','cnexp'],'按月公布的执行数与四本预算决算分列。'));
  if(us)top.push(block('usmonthly','美国联邦财政 · 月报',['receipts','outlays','gap','receiptsfy','outlaysfy','gapfy']));
  top.push(block('quarterly','一般政府季度收支',['govrev','govexp','govbal']));
  r.note='年度主表采用 IMF 世界经济展望，季度为一般政府统计。国别预算按各自原表列示。'
 }
 if(macro&&i===1){top.push(metricNode('govdebt'));for(const k of ['gpaycash','gpaybook'])if(macro.values[q.c]?.[k])top.push(metricNode(k));if(us)top.unshift(metricNode('usdebt'))}
 if(macro&&cn&&i===1)top.push(block('cnstate','广义政府金融资产负债',['cbsg2','cbsg3','cbsg1'],'人民银行资金存量表。负债与一般政府总债务口径不同，不参与人均政府债务折算。'));
 if(macro&&cn&&i===3)top.push(block('cncorp','非金融企业金融资产负债',['cbse2','cbse3','cbse1'],'人民银行资金存量表。负债口径可能含股权。金融资产不包括厂房及设备。'));
 if(macro&&i===2){
  const sg=q.c==='SGP',ar=q.c==='ARG',jp=q.c==='JPN',kr=q.c==='KOR',ru=q.c==='RUS',mx=q.c==='MEX',india=q.c==='IND',br=q.c==='BRA',ca=q.c==='CAN',au=q.c==='AUS',uk=q.c==='GBR';
  const euro=['DEU','FRA','ESP','ITA'].includes(q.c);
  const gap=(id,title,why)=>placeholder(id,title,why);
  top.push(block('borrowing','居民负债',[
    ...(cn?[block('cnstocks','住户金融负债与贷款',['cbsh3','cbsh9','cbsh10','cbsh11','cbsh12','cbsh21'],'人民银行资金存量表。贷款是金融负债的一部分，币种和期限分类有重叠。住户列未明确剔除非营利机构。')]:[]),
    ...(sg?[
     block('sgdebts','住户负债与抵押贷款',['sgq15','sgdebtshare','sgq16','sgq17','sgq18','sgq19','sgq20','sgq21','sgq22'],'统计局住户部门季末余额。抵押贷款和个人贷款各自包含下级明细。'),
     block('sgbank','商业银行消费贷款',['sgm1','sgm2','sgm3','sgm4','sgm5','sgm6','sgh1'],'金融管理局自 2021 年 7 月按新口径统计。住房及过桥贷款分月和季末，不与住户抵押贷款相加。')]:[]),
    ...(ru?[
     block('rcquarter','季度金融负债与贷款',['rcq83','rcq84','rcq89','rcq90','rcq93','rcq96','rcq99','rcq102','rcq105','rcq115'],'央行住户专题，仅覆盖主要金融工具。应计利息是余额，贷款分项不可自行加总还原总项。'),
     block('rcmonth','月度银行贷款估计',['rcm77','rcm80','rcm83','rcm86','rcm89','rcm92'],'月度为过渡估计，与正式季度余额分列。')]:[]),
    ...(ar?[
      block("arbanks","自然人贷款余额",["arha1","arha2","arha3","arhp1","arhp2","arhp3"],"月末本金。本外币合计包含本币，抵押贷款包含非住房用途。"),
      block("aruse0","抵押及质押用途 · 本外币合计",["arua1","arua2","arua3","arua4","arua5","arua6","arua7","arua8","arua9","arua10"],"住房用途包括建房、修缮和购房。车辆、机械及其他质押单列。"),
      block("aruse1","抵押及质押用途 · 本币",["arup1","arup2","arup3","arup4","arup5","arup6","arup7","arup8","arup9","arup10"],"住房用途包括建房、修缮和购房。车辆、机械及其他质押单列。")]:[]),
    ...(jp?[
      block('jpcredit','金融负债与住户贷款',["jpliab","jpl200","jpl240","jpl250","jpl260","jpl270","jpl242","jpl243"],'日本银行资金循环表。包含个体经营者，消费信贷和其他分期信贷分别列示。'),
      block('jphousing','住房贷款 · 私人与公共机构',["jphome","jpl241","jpl251"],'季末存量。各类金融机构均按资金循环表归类。'),
      block('jpother','贷款以外的金融负债',["jpl340","jpl510","jpl520","jpl600"],'与住户贷款合计构成金融负债。'),
      block('jpdomestic','国内银行 · 住房与消费贷款',["jpdssl","jpdsfl","jpdstsl","jpdstfl","jpdstcl"],'季末余额和单季新发放分列。仅含国内银行口径，不含日本邮储银行。'),
      block('jpshinkin','信用金库 · 住房与消费贷款',["jpkbsl","jpkbfl","jpkbtsl","jpkbtfl","jpkbtcl"],'日本信用金库的银行账户。卡贷款等含预借现金，不能当作信用卡账单余额。')]:[]),
    ...(kr?[block('krcredit','住户信用与住房贷款',["krbal0","krbal1","krbal2","krbal6","krbal7","krbal8","krbal9"],'按季末余额列示。2026 年起英文表改称住房相关贷款，旧表单列。商品赊销包含多类机构。'),
      block('krlenders','按贷款机构看余额',["krbal3","krbal4","krbal5"],'仅拆分住户贷款，不含商品赊销。'),
      block('krchange','住户信用季度增减',["krchg0","krchg1","krchg2","krchg3","krchg4","krchg5"],'相对上季末的增减额。不同版次会修订，不能当成新发放额。')]:[]),
    'hhcredit','hhcreditgdp','fasloan','fasloangdp',
    ...(ru?[block('ruall','个人贷款与住房用途',["ru05p0","ru04p0","ruhousingp0","ruhousingp1","ruhousingp2"],'住房用途与抵押担保有重叠，请勿加总。')]:[]),
    ...(ru?[block('rumort','抵押贷款与购入债权',["ru02p2","ru02p5","ru02p4","ru02p1","ru02p0","ru36p0","ru36p1","ru36p2","ru36p3"],'含购入债权的余额另列。浮息占比指合同余额占比。')]:[]),
    ...(ru?[block('rushare','参建合同抵押贷款',["ru03p2","ru03p5","ru03p4","ru03p1","ru03p0"],'以建设参与协议下的请求权作抵押。2021 年 4 月前缺购入债权记录。')]:[]),
    ...(ru?[block('ruhouse','建造和购置独栋住宅',["ru41p0","ru41p1","ru41p2","ru41p3","ru41p4","ru41p5","ru41p6","ru41p7","ru41p8"],'发放笔数、金额和金额占比分列。')]:[]),
    ...(india?[block('inloans','银行个人贷款',["inx0","inx2","inx5","inx1","inx7","inx6"],'印度储备银行月报表 15，覆盖样本银行。2025 年 12 月起按月末统计。')]:[]),
    ...(india?[block('insecured','质押及其他个人贷款',["inx3","inx4","inx8","inx9"],'个人贷款分项。黄金首饰质押贷款曾有分类调整。')]:[]),
    ...(cn?['cnloan','cnloansq','cnmort','cnconsumer']:euro?['eumort','eucons']:us?['usconsumer','usrevolve']:[]),
    ...(br?[
      block('brbalances','个人信贷余额',['br20541','br20570','br20606','br20580','br20579','br20581'],'自然人信贷。个人贷款、代扣还款和购车等项目存在层级关系，不能直接加总。'),
      block('brmort','住房贷款余额',['br20612','br20610','br20611'],'仅定向房地产融资。'),
      block('brcards','信用卡负债',['br20590','br20587','br20588','br20589'],'合计包含一次支付余额，不能全作计息欠款。'),
      'br29037','br29038']:[]),
    ...(uk?['gbtotal','gbmort','gbconsumer','gbother','gbadvance']:[]),
    ...(us?['nytotal','nymort','nyheloc','nyauto','nystudent','nyother']:ca?['caminsured','camuninsured','cacredit','caauto']:[]),
    ...(!cn&&!euro&&!us&&!ca&&!uk&&!br&&!india&&!ru&&!kr&&!jp&&!ar&&!sg?[gap('homegap','住房贷款余额','需本国住户住房贷款余额，不能以房地产总信贷代替。')]:[]),
    ...(!cn&&!euro&&!us&&!ca&&!uk&&!jp&&!sg&&!ru?[gap('congap','消费贷款余额','未取得同口径的消费贷款余额。')]:[]),
    ...(us?['nycard']:ca?['cacard']:au?['aucard','auinterestbal']:uk?['gbcard']:br||india||sg?[]:[gap('cardgap','信用卡负债',jp?'卡贷款等包含透支、应急贷款和预借现金。缺少可单列的信用卡账单余额。':'需信用卡专项余额，未采用含透支的循环信贷总额。')])
  ],'住户信贷与金融负债的范围不同。杠杆率与负债比率另列。'),
  block('cost','借贷成本',[
    ...(ar?[
      block("arcard","个人与信用卡贷款利率",["arr1219","arr1747","arr1643","arr1748","arr1644","arr1749","arr1676","arr1822"],"当月名义年率。卡贷按账单及规定入账余额加权，个人贷款按实际放款本金加权。"),
      block("armort","抵押贷款利率",["arr1809","arr1810","arr1662","arr1811","arr1664","arr1812","arr1666","arr1813"],"含非住房贷款。年限指合同期限，固定与可重新议定合同合计。"),
      block("arpledge","质押贷款利率",["arr1814","arr1815","arr1668","arr1816","arr1670","arr1817"],"合同期限分组。全部业务和非零利率业务分别列示。"),
      block("arjoint","个人与信用卡合计利率",["arr1818","arr1819","arr1672","arr1820","arr1674","arr1821"],"央行合并口径，不能把两类利率直接相加。")]:[]),
    ...(cn?[block('cnmortcost','新发放个人住房贷款',q.freq==='M'?['cnmtgm','cnmtgq']:['cnmtgq','cnmtgm'],'全季看商业性房贷公告，季末月看货币政策执行报告。两者统计期不同，不相互补值。')]:[]),
    ...(kr?[block('krcost','住户贷款加权年率',["krnew","krbook"],'商业及专业银行。新发放不含透支和其他循环贷款，存量包含这两项。')]:[]),
    ...(ru?[block('rucost','新发放住房与抵押贷款',["ruhousingp5","ru02p7","ru03p7","ruhousingp4","ru02p6","ru03p6"],'卢布合同加权平均利率及期限。贷款期限不能当作定息期。')]:[]),
    ...(ru?[block('rucosthouse','独栋住宅合同年率与期限',["ru41p12","ru41p13","ru41p14","ru41p9","ru41p10","ru41p11"],'仅当月新发放的卢布合同。')]:[]),
    ...(mx?[block('mxrate','信用卡实际年率',["mxx0","mxx1","mxx2"],'按双月最后一月查找。前两项含优惠，未全额还款客户单列。')]:[]),
    ...(ru?[gap('rubook','存量及浮动、固定房贷利率','目前只核实新发放卢布合同加权年率，浮息贷款余额另见居民负债。')]:[]),
    ...(mx?[gap('mxcons','消费贷款利率','信用卡费率不能代表全部消费贷款。')]:[]),
    ...(br?[
      block('brrates','新发放贷款年利率',['br20716','br20740','br20748','br20742','br20747','br20749','br20741'],'按当月新签金额加权。个人贷款和购车贷款单列。'),
      block('brhousing','新发放房贷年利率',['br20774','br20772','br20773'],'市场与管制定价不能推断定息期限。'),
      block('brcardrates','信用卡年利率',['br22024','br22022','br22023'],'当月新签业务年率，循环和分期分列。'),
      gap('brstockgap','存量及固定、浮动房贷利率','需存量及按重定价方式划分的合同利率原表。')]:[]),
    ...(uk?['gbnew','gbbook','gbpersonal','gbothercost','gbcardrate',
      block('morttype','住房抵押贷款 · 浮动与固定',['gbnewvar','gbnewfix','gbbookvar','gbbookfix'],'固定利率只描述当前定息安排。'),
      block('cardtype','计息信用卡 · 分业务',['gbtransfer','gbpurchase','gbcash'],'余额转账、购物和取现分列，不相加。')]:[]),
    ...(euro?['mortnew','mortbook','mortfloat','mortlong','consumernew','consother','creditcost']:[]),
    ...(us?['uspersonal','usapr','uscharged']:[]),
    ...(ca?['cacardrate','caconnew','caconbook','caautonew','caautobook',
      block('funded','当月发放房贷 · 有保险和无保险',['cainew','cainewvar','cainewfix','caunew','caunewvar','caunewfix'],'含续约、再融资和已有额度的新增提款。'),
      block('outstanding','存量房贷 · 有保险和无保险',['caibook','caibookvar','caibookfix','caubook','caubookvar','caubookfix'])]:[]),
    ...(au?['aunew','aubook','aunewvar','aubookvar','aunewshort','aunewlong','aubookshort','aubooklong']:[]),
    ...(!euro&&!ca&&!au&&!uk&&!br&&!ru?[gap('mortgap',cn?'存量房贷及固定、浮动利率':'住房贷款利率 · 新发放与存量',ar?'已列全部抵押贷款利率，仍缺住房用途及新发放、存量的独立分组。':cn?'已列新发放利率，存量合同和利率重定价分组仍缺独立原表。':'未核实该国的同口径新业务、存量及利率重定价分组。')]:[]),
    ...(!euro&&!us&&!ca&&!uk&&!br&&!mx&&!ar?[gap('cardcostgap','消费贷及信用卡利率','需要实际合同或计息账户利率，不借用政策利率。')]:[])
  ],'查看贷款年利率时，请同时核对计息方式、借款人范围和重定价期限。'),
  block('pressure','偿债压力',[
    ...(sg?[block('sgcards','信用卡及签账卡 · 季度',['sgcq1','sgcq2','sgcq3','sgcq4','sgcq5','sgcq6'],'全市场签账与坏账。滚存余额不代表全部卡债，核销率不代表逾期率。'),
     block('sgannual','信用卡及签账卡 · 年度',['sgca1','sgca2','sgca3','sgca4','sgca5','sgca6'],'原表年率与第四季度核销率分列，不推算家庭偿付比例。')]:[]),
    ...(ru?[block('ruarrears','逾期金额及占比',["ru05p1","rular","ruhousingp3","ruhar","ru02p3","rumar","ru03p3","rusar"],'按各类贷款逾期金额计算，未提供逾期天数分档。')]:[]),
    ...(ru?[block('rupre','抵押贷款提前还款',["ru01p0","ru01p1","ru01p2","ru01p3","ru01p4","ru01p5"],'按季统计提前还款资金来源。未计入家庭按期偿付负担率。')]:[]),
    'dsr','dsrchange',
    ...(br?[
      block('brservice','家庭偿债负担率',['br29265','br29263','br29264','br29266','br29034','br29036','br29033','br29035'],'当月预计偿付额相对家庭月收入的三个月移动平均。未季调和季调分列。'),
      block('brlate','逾期超过 90 天',['br21084','br21151','br21120','br21119','br21121','br21129','br21127','br21128'],'按贷款余额统计，至少一期逾期超过 90 天。'),
      block('brearly','逾期 15–90 天',['br21005','br21072','br21041','br21050','br21048','br21049'],'至少一期逾期 15 至 90 天。请勿与超过 90 天的比重相加。')]:[]),
    ...(uk?['gbrepay']:[]),...(us?['usdsr','usdsrmort','usdsrcons','uscardlate','usconlate','ushomelate',block('serious','逾期 90 天及以上 · 征信样本',['nytotallate','nycardlate','nymortlate','nyheloclate','nyautolate','nystudentlate','nyotherlate'],'按各自贷款余额计算，勿与商业银行逾期率合并。')]:br||ru?[]:[gap('lategap','贷款逾期率','尚无该国按逾期天数和余额定义可核的原表。')]),
    interestTree()
  ],'DSR 包含本金和利息。不同方法的估算并列，不能相加。'),
  block('assets','存款与家庭资产',[
    ...(cn?[block('cnassets','住户金融资产与净额',['cbsh2','cbsh1','cbsh4','cbsh5','cbsh6','cbsh8','cbsh14','cbsh15','cbsh16','cbsh17','cbsh18','cbsh19','cbsh20'],'人民银行资金存量表。净金融资产未计入住房等非金融资产，通货与存款含现金。')]:[]),
    ...(sg?[block('sgwealth','资产负债表与家庭净资产',['sgq1','sgq2','sgq3','sgq4','sgq5','sgq6','sgq7','sgq8','sgq9','sgq10','sgq11','sgq12','sgq13','sgq14'],'统计局住户部门。总资产含金融资产及住宅，现金与存款合计不能用作人均银行存款。')]:[]),
    ...(ru?[block('rcassets','季度金融资产与银行存款',['rcq5','rcq117','rcq9','rcq10','rcq15','rcq18'],'金融净额不含住房等实物资产。存款包含境外银行。'),
     block('rcmonthly','月度银行存款估计',['rcm9','rcm10','rcm15','rcm18'],'次月首日数据归入上月末，属过渡估计。')]:[]),
    'fasdep','fasdepgdp',
    ...(ar?[
      block("arcash","自然人存款余额",["arha4","arha5","arha6","arha7","arhp4","arhp5","arhp6","arhp7"],"本外币合计包含本币。各分项未穷尽全部存款。")]:[]),
    ...(jp?[
      block('jpcash','住户金融资产与存款',["jpa900","jpl700","jpdep","jpa100","jpa110","jpa140","jpa150","jpa160","jpa170"],'日本银行资金循环表。净金融资产未计住房和土地。'),
      block('jpmarket','证券与基金',["jpa300","jpa334","jpa330","jpa318","jpa540"],'债务证券、股权、投资信托和境外证券投资。'),
      block('jpinsurance','保险与养老金',["jpa400","jpa401","jpa402","jpa403","jpa404"],'含标准化担保，所列细项没有覆盖全部组成。'),
      block('jpotherassets','其他金融资产与债权',["jpa200","jpa340","jpa500","jpa510","jpa520","jpa600"],'贷款按住户持有的债权口径。保证金等寄存款单列。')]:[]),
    ...(ca?['cadeposit']:jp||ar?[]:cn?['cndep','cnlgbank','cnsmbank']:euro?['eudep']:macro.values[q.c].fasdep?[]:['oha','ohq','oma','omq'].some(x=>macro.values[q.c][x+'money'])?[]:[gap('depgap','居民存款','缺少可单列存款的住户账户。')]),
    ...assetMenu(),
    ...(!sg&&!us&&!['oha','oma'].some(x=>macro.values[q.c][x+'nf']&&macro.values[q.c][x+'liab'])?[gap('realgap','住房资产与家庭净资产','缺同部门总资产或负债，不能用全国财富或金融净值代替。')]:[])
  ],'金融资产、负债与金融净值可在本卡住户部门报表查看。'))
 }
 if(i===2||i===3)top.push(financialRatio(i===3));
 if(i===4)top.push(...wealthAdditional());
 fiscalSources(r,i);
 if(macro&&i===5){top.push(block('quarterly','季度国际投资头寸',['iassets','iliabs','inet']),block('reserves','外汇储备与官方储备资产',[...(cn?['cnfx','cnres']:[]),'fxres','allres','exgold','reserve','reserve_ex']));r.note='季末与年末存量分列。对外净头寸取原表公布值，不能与储备重复加总。'}
 if(macro&&i===7){top.push(metricNode('net'),block('portfolio','季度证券投资',['portnet','sasset','sliab']),block('direct','季度直接投资',['directnet','dasset','dliab']),block('other','其他投资',['othernet','oasset','oliab','otherannual','oasseta','oliaba']));r.note='国际收支按单季和全年分列，正号为资产净获得大于负债净发生。对全球交易没有双边分配。'}
 r.children.unshift(...top);
 function convert(n){
  if(n.series.length)n.series=n.series.map(a=>coinPoint(a));
  n.children.forEach(convert)
 }
 convert(r);
 return r
}
function overviewBrief(i){
 const [id,title,subtitle,graphic]=groups[i],cn=q.c==='CHN',us=q.c==='USA',eur=C[q.c].currency==='EUR';
 let base=i<8?legacyBrief(i):{id,title,label:subtitle,graphic,series:[],sample:null};
 // A supplemental value cannot clear the dependency of the report and its search tree.
 if(base.wait)return base;
 const monthly=q.freq==='M',quarterly=q.freq==='Q';
 const choices=[
  [...(cn?['cnrev']:us?['receipts']:[]),'govbal'],
  [...(us?['usdebt']:[]),'govdebt'],
  [...(monthly?(cn?['cnloan']:us?['usconsumer']:eur?['eumort']:q.c==='CAN'?['cacredit']:q.c==='AUS'?['aucard']:[]):[]),'hhcreditgdp'],[],[],[...(cn&&monthly?['cnfx']:[]),'inet',...(monthly?['fxres']:[])],[],['net'],
  ['qgdp',q.fx==='usd'?'gdp':'gdp_lcu','gdp','gdp_lcu'],
  [...(cn?['cnsrv']:[]),'qserv','qinv','services','investment'],
  [...(cn?['m2']:us?['usm2']:eur?['eurom2']:[]),'broadmon','policy','broad'],
  [...(cn?['cnincome','cnincomeAnnual']:[]),'ukqdisp','hqdisp','mqdisp','hadisp','madisp','disposable','qhh','hh_share','hh_cons_lcu']
 ][i];
 for(const k of choices){
  const series=extraSeries(k),sample=latestValue(series);
  if(!sample||!valid(sample.x))continue;
  if(base.sample&&valid(base.sample.x)&&clockIndex(base.sample.t)>=clockIndex(sample.t))continue;
  base={id,title,label:sample.label,graphic,series,sample,note:(deriv[k]?.[4]||'展开查看原表与历史明细')};break
 }
 if(q.freq!=='L'&&base.sample&&!due(base.sample.t))base={...base,sample:null,series:[],note:''};
 if(!base.wait&&!valid(base.sample?.x)&&!base.missing){base.status='缺项';base.missing='暂无当期值';base.note='展开查看可用口径'}
 if(!base.sample&&q.freq!=='L')base.series=[];
 base.sample=coinPoint(base.sample);base.series=base.series.map(a=>coinPoint(a));
 return base
}

function financialRatio(business){
 const sector=business?'S11':'S1M',key=business?'N':'H',name=business?'非金融企业':'住户';
 const scope=name+'部门信贷余额 ÷ GDP。信贷口径不等同于全部负债，分母取 BIS 发布序列。';
 const credit=detailSeries(key).map(a=>({...a,kind:'季末',label:name+'杠杆率 · 信贷 / GDP',basis:a.basis+'。'+scope}));
 const assets=detailSeries(sector+'A'),liabilities=detailSeries(sector+'L');
 const ratio=liabilities.flatMap(l=>{
  const a=assets.find(x=>x.t===l.t);if(!a||!(a.x>0)||a.unit!==l.unit)return [];
  return [{label:name+'金融负债 / 金融资产',t:l.t,kind:'季末',x:l.x/a.x*100,code:'ratio'+sector,unit:'% 金融资产',status:[a,l].some(x=>x.status==='暂定')?'计算值 · 暂定':'计算值',source:l.source,basis:'同一部门同一季度金融负债除以金融资产。分母不含住房、设备等非金融资产，不能作为总资产负债率。',src:[...l.src,...a.src]}]
 });
 return row('leverage',name+'杠杆率与负债比率',credit,[row('financial','金融负债 / 金融资产',ratio),...(business||!macro?[]:[metricNode('hh_leverage')])],scope+'金融负债还可和同部门金融资产对照，两个比值的分母不同。')
}
function wealthAdditional(){
 const records=localMetrics('statements').flatMap(x=>x.children),get=k=>records.find(n=>n.id===k)?.series||[];
 const prefix=({GBR:'ons_bb_',FRA:'insee_'})[q.c];
 const gross=prefix?get(prefix+'nn').flatMap(a=>{
  const b=get(prefix+'fa').find(item=>item.t===a.t&&item.edition===a.edition);
  if(!b||a.unit!==b.unit)return [];
  return [{t:a.t,label:'总资产 · 未抵销',kind:'年末',x:a.x+b.x,unit:a.unit,status:'同表加总',source:a.source,edition:a.edition,code:'gross',basis:'同一官方年表全经济的非金融资产与金融资产相加，保留境内对应债权，不是净财富或合并资产。',src:a.src.concat(b.src)}]
 }):[];
 const per=wealthOfficial().flatMap(a=>{
  const pop=extraPoint(q.c,'pop',a.t),coin=parseCoin(a.unit);
  if(!(pop?.x>0)||!coin)return [];
  return [{t:a.t,label:'人均净财富 · 估算',x:a.x*coin.n/pop.x,unit:coin.key+'/人',kind:'年末',status:'估算',source:a.source+' / 世界银行',code:'pcwealth',basis:'官方年末净财富 ÷ 同年世界银行年中人口。人口与财富时点不同，仅作数量级参考，不是官方人均统计或跨国排名。',src:[...a.src,...pop.src]}]
 });
 return [gross.length?row('totalassets','全经济总资产 · 未抵销',gross):placeholder('totalassets','全经济总资产','需同年同版完整的非金融资产、金融资产原表，不能用局部数据补足。'),per.length?row('percapita','人均净财富 · 估算',per):placeholder('percapita','人均净财富','需同年、同一经济体的官方全国净财富和人口。未采用试算结果。')]
}
function fiscalSources(node,i){
 if(i!==0&&i!==1)return;
 const raw=books?.[q.c]||{},years=Object.keys(raw).filter(y=>/^\d{4}$/.test(y)&&raw[y]?.audit?.fiscal_year).sort();
 const headline=years.find(y=>y===q.at)||years.at(-1);
 if(headline&&!node.links.some(a=>a[0].includes('预算与融资')))node.links.push(deep('一般政府预算原表 · '+headline+' 年',{page:'budget',fy:headline}));
 const localized=q.c==='CHN'?[['中国四本预算 · 2025 年','cn'],['广义政府 · 2021–2025','gg']]:q.c==='USA'?[['美国联邦 · 2026 财年','us','2026'],['美国联邦 · 2025 财年','us','2025']]:[];
 for(const [text,accounts,ay] of localized){
  const target=deep(text,{page:'budget',accounts,...(ay?{ay}:{})});
  if(!node.links.some(l=>l[1]===target[1]))node.links.push(target);
 }
 if(i===0&&!node.links.some(l=>l[0].includes('档案')))node.links.push(deep('经济体档案 · '+rowName(),{page:'country',y:Math.min(data.last,+atYear())}))
}

// This feed is supplementary. Never block frozen data or change the active reading position.
let freshness=null,feedBusy=false;
const states27={ok:'检查正常',failed:'检查失败',pending:'有变动待复核',late:'检查延迟',unknown:'尚无检查记录'};
function checked27(keys,verbose=false){
 const ids=keys.split(' ').filter(Boolean);
 if(!ids.length||embedded)return '';
 if(!freshness)return verbose?'暂未取得检查状态':'';
 const rows=ids.map(k=>freshness.checks[k]||['unknown',null,null]);
 const priority=['late','failed','pending','unknown','ok'];
 const mode=priority.find(flag=>rows.some(r=>r[0]===flag))||'unknown';
 if(!verbose&&mode==='ok')return '';
 const checked=rows.map(r=>r[1]).filter(Boolean).sort();
 const detail=verbose&&checked.length?' · '+(ids.length>1?'所用来源最早成功检查 ':'最近成功检查 ')+beijing(checked[0])+'（北京时间）':'';
 return esc(states27[mode]+detail)
}
function stateTag(a,expanded=false){
 if(embedded||!a?.src)return '';
 const ids=[...new Set(a.src.filter(ref=>ref.k.startsWith('ext_')).map(ref=>ref.k.slice(4)))].join(' ');
 return ids?'<span class="check27" data-providers="'+esc(ids)+'" data-long="'+Number(expanded)+'">'+checked27(ids,expanded)+'</span>':''
}
function revised27(){
 if(embedded)return '<p class="note">这是固定的离线快照。各份原表的获取时间见下表，检查与修订动态请打开本机服务。</p>';
 if(!freshness)return '<p class="note">暂未取得本机检查记录。原表仍可查。<button type="button" data-refresh27>重试检查状态</button></p>';
 const entries=Object.entries(freshness.checks);
 const affected=entries.filter(([k,row])=>row[0]!=='ok');
 const stamp=freshness.full?beijing(freshness.full)+'（北京时间）':'尚未完成';
 const changes=freshness.changes;
 const head='<p>全源检查记录　'+esc(stamp)+'。本版收录 '+entries.length+' 份扩展原表。单项复查时间见下表。</p>';
 const alert=affected.length?'<p class="problem27" role="alert">'+affected.length+' 份来源需留意，仍显示已核快照。'+affected.slice(0,4).map(([k,r])=>esc(k+' · '+states27[r[0]])) .join('、')+(affected.length>4?'等，逐项状态见原表清单。':'')+'</p>':'';
 const tip='<p class="note">检查时间记录本机读取和验证原表的时间，与统计期和上游发布时间分开。错过两个应查时点标记为检查延迟。新公告的发现范围因来源而异。</p>';
 const label=val=>val==='P'?'暂定':val==='E'?'估算':val==='A'?'公布值':val.startsWith('@')?'分期原表':val||'无附加标记';
 const format=(v,flag)=>v==null?'无旧值':esc(v+' · '+label(flag.split('|')[0])+(flag.includes('|')?' × 10^'+flag.split('|')[1]:''));
 const rows=changes.map(([prior,next,c,k,t,before,after,f1,f2,at])=>{
   const def=mDefs()[k],name=c==='WLD'?'世界总量':rowName(c);
   return [esc(beijing(at)),esc(name),esc(def.label),esc(t),esc(nativeUnit(def.unit,c)),format(before,f1),format(after,f2),'<code>'+esc(prior)+'</code> → <code>'+esc(next)+'</code>']
 });
 return head+alert+tip+(rows.length?'<p>本版沿用的发布记录共 '+freshness.total+' 个新增或修订项，列出 '+rows.length+' 项。按原表单位，时间为北京时间。</p>'+table(['发布','经济体','指标','统计期','单位','此前','本次','版本'],rows,'扩展数据发布与修订'):'<p class="note">本版暂无已发布的扩展数值或状态修订。文件字节变化、界面改版和未发布的候选不计入。</p>')
}
function notice27(){
 return '<section class="panel update27"><h2>扩展数据检查与修订</h2><div id="review27">'+revised27()+'</div></section>'
}
function redraw27(){
 for(const node of app.querySelectorAll('[data-providers]')){
  const label=checked27(node.dataset.providers,node.dataset.long==='1');
  if(node.innerHTML!==label)node.innerHTML=label
 }
 const review=app.querySelector('#review27');
 if(review){
  const html=revised27();
  if(review.dataset.saved!==html){const active=review.contains(document.activeElement);review.innerHTML=html;review.dataset.saved=html;if(active){review.tabIndex=-1;review.focus({preventScroll:true})}}
 }
}
async function pull27(){
 if(embedded||feedBusy||!isLocal()||!macro)return;
 feedBusy=true;
 const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),5500);
 try{
  const res=await fetch('fresh.json',{signal:ctrl.signal,cache:'no-store',mode:'same-origin',redirect:'error',credentials:'omit'});
  if(!res.ok)throw Error('check');
  const r=await res.json();
  if(r.version!==data.release||!Array.isArray(r.changes)||r.changes.length>200||!Number.isSafeInteger(r.total)||!r.checks||r.total<r.changes.length)throw Error('status');
  if(Object.keys(r.checks).length!==Object.keys(macro.sources).length||Object.keys(macro.sources).some(k=>!Array.isArray(r.checks[k])||!Object.hasOwn(states27,r.checks[k][0])))throw Error('source');
  if(!r.changes.every(a=>Array.isArray(a)&&a.length===10&&(a[2]==='WLD'||codes.includes(a[2]))&&Object.hasOwn(mDefs(),a[3])&&typeof a[7]==='string'&&typeof a[8]==='string'))throw Error('changes');
  freshness=r
 }catch{freshness=null}finally{clearTimeout(timeout);feedBusy=false;redraw27()}
}
app.addEventListener('click',e=>{if(e.target.closest('[data-refresh27]'))pull27()});

function timeKey(){return q.freq==='L'?'latest':q.at+(q.freq==='A'?'':'-'+q.slot)}
function extraRead(p){
 if(q.page==='overview'){
  const lens=p.get('lens'),id=p.get('angle');
  q.lens=['pinned','hide'].includes(lens)?lens:'figures';
  q.angle=!q.path&&angleIds.includes(id)&&((q.lens==='pinned'&&anglePin().includes(id))||q.lens==='figures')?id:''
 }
 const opt=(k,choices,fb)=>choices.includes(p.get(k))?p.get(k):fb;
 q.fx=opt('fx',['local','usd'],'local');q.scale=opt('scale',['auto','yi','wan','raw'],'auto');
 q.freq=opt('freq',['A','Q','M','L'],q.at&&q.at!=='latest'?'A':'L');
 if(!q.at)q.at=years().includes(p.get('at'))?p.get('at'):'latest';
 if(q.freq==='L')q.at='latest';else if(q.at==='latest')q.at=years()[0];
 q.slot=q.freq==='Q'?opt('slot',['Q1','Q2','Q3','Q4'],'Q1'):q.freq==='M'?opt('slot',monthOptions(),'01'):'';
 if(q.page==='world'){
  q.globe=opt('globe',Object.keys(compareKeys),'growth');
  if(q.freq!=='L'&&compareKeys[q.globe][1]!==q.freq)q.globe=({A:'growth',Q:'qgrowth',M:'fxres'})[q.freq]
 }
}
const monthOptions=()=>Array.from({length:12},(_,i)=>String(i+1).padStart(2,'0'));
function epochs(c=q.c){
 const all=new Set();
 const add=t=>all.add(t.length>7?t.slice(0,7):t);
 for(const [k,v] of Object.entries(macro?.values[c]||{}))if(!['fx','fxE','fxA','real','igdp','hgdp'].includes(k))Object.keys(v).forEach(add);
 if(books)Object.entries(books[c]).filter(([t,o])=>Object.values(o).some(v=>Array.isArray(v)&&valid(v[0]))).forEach(([t])=>add(t));
 for(const [t,v] of Object.entries(C[c].years))if(Object.keys(v).length&&+t<=data.last)add(t);
 if(c==='USA')add(data.national.day);
 return [...all].sort().reverse()
}
function timeControls(){
 const available=q.page==='world'?globalPeriods():epochs(),fy=q.freq,slots=fy==='M'?monthOptions():['Q1','Q2','Q3','Q4'];
 const mode=(val,label)=>'<button type="button" data-frequency="'+val+'" id="freq-'+val+'" aria-pressed="'+(fy===val)+'">'+label+'</button>';
 const ys=years().filter(y=>available.some(t=>periodType(t)===fy&&t.startsWith(y)));
 let prev=ys.find(y=>y<q.at),next=ys.slice().reverse().find(y=>y>q.at);
 const step=(name,y,txt)=>'<button id="'+name+'" data-yearstep="'+(y||'')+'" aria-label="'+txt+'" '+(y?'':'disabled')+'>'+icon(name==='earlier'?'left':'right')+'</button>';
 const segment=fy==='L'?'':'<div class="yearcycle">'+step('earlier',prev,'上一年')+'<select id="pa-year" data-period="at" aria-label="年份">'+years().map(y=>'<option value="'+y+'" '+(q.at===y?'selected ':'')+(ys.includes(y)?'':'disabled')+'>'+y+' 年'+(ys.includes(y)?'':' · 无数据')+'</option>').join('')+'</select>'+step('later',next,'下一年')+'</div>';
 let slotsHTML='';
 if(fy==='Q'||fy==='M')slotsHTML='<div class="periods '+(fy==='M'?'months':'')+'">'+slots.map(v=>{
  const have=available.includes(q.at+'-'+v);
  return '<button id="tick-'+v+'" data-slot27="'+v+'" aria-pressed="'+(v===q.slot)+'" '+(have?'':'disabled title="本期尚无已核实数据"')+'>'+(fy==='Q'?v:Number(v)+'月')+'</button>'
 }).join('')+'</div>';
 const config=(id,label,opts)=>'<label><span>'+label+'</span><select aria-label="'+label+'" data-period="'+id+'" id="opt-'+id+'">'+options(opts,q[id])+'</select></label>';
 return '<div class="times"><div class="switches" role="group" aria-label="统计频率">'+mode('L','最新数据')+mode('A','年度')+mode('Q','季度')+mode('M','月度')+'</div>'+segment+slotsHTML+'<div class="sizing">'+(q.page==='world'?'':config('fx','货币',[['local','本币'],['usd','美元']]))+config('scale','单位',[['auto','自动'],['yi','亿'],['wan','万亿'],['raw','原始单位']])+'</div></div>'
}
function header(){
 const period=periodTitle(),fy=C[q.c].meta.GGR.months==='April/March'?' · 财政主表为跨年财年，4 月至次年 3 月':'';
 return '<div class="pa-toolbar"><div class="pa-country"><label><span class="sr">选择国家或经济体</span><select id="pa-country" data-pa-filter="c" style="--n:'+Math.max(2,Array.from(rowName()).length)+'">'+options(codes.map(c=>[c,rowName(c)]),q.c)+'</select>'+icon('down')+'</label><h1>财政全景</h1></div>'+
 lookup.control()+'<div class="pa-actions"><a href="'+esc(link({page:'world',list:compareList(),globe:q.freq==='M'?'fxres':q.freq==='Q'?'qgrowth':'growth'}))+'">'+icon('compare')+'跨国对比</a>'+actionMenu()+'</div></div>'+timeControls()+
 '<div class="pa-subtitle"><span>'+(q.freq==='L'?'各指标分别取最近已核实的一期':period+' · 仅显示当期数值，灰色时段尚无已核数据')+fy+(q.actual==='1'?' · 财政主表仅实绩':'')+(q.scale==='raw'?' · 原始单位保留原币':'')+'</span><span class="pa-stamp">'+(embedded?'离线快照 · ':'')+esc(macro?.verified||data.verified)+' 核验</span></div>'+
 (macro?'':'<p class="hint" role="alert">扩展数据未通过读取或校验。原有财政和资产负债数据仍可查看。<button data-retry27>重新读取</button></p>')
}
function nav27(){
 const active=['home','compare','world'].includes(q.page)||q.page==='international'&&q.mode==='stock'?'world':q.page==='sources'?'sources':'overview';
 const path=(k,title,changes)=>'<a href="'+esc(link(changes))+'" '+(active===k?'aria-current="page"':'')+'>'+title+'</a>';
 $('nav').innerHTML=path('overview','财政全景',{page:'overview',dict:''})+path('world','全球总览',{page:'world',dict:''})+path('sources','数据来源',{page:'sources',dict:''});
 $('#menu').textContent=({overview:'财政全景',world:'全球总览',sources:'数据来源'})[active]+' · 菜单';
 const brand=$('.brand');brand.href=link({page:'overview',path:''})
}
function navSub(){
 if(q.page==='overview')return '';
 const where=q.page==='sources'?[['sources','来源与修订',{}],['dict','指标释义',{page:'sources',dict:'1'}]]:q.page==='world'||['home','compare'].includes(q.page)||q.page==='international'&&q.mode==='stock'?
 [['world','全球指标',{}],['home','财政排名',{map:'0',latest:'0'}],['map','全球地图',{page:'home',map:'1',latest:'0'}],['compare','财政对比',{}],['matrix','持仓矩阵',{page:'international',mode:'stock'}]]:
 [['return','返回财政全景',{page:'overview',path:({country:'fiscal',budget:'fiscal',balance:'household',international:'trade'})[q.page]||''}],['country','经济体档案',{}],['budget','一般政府预算',{}],['balance','资产与负债',{}],['international','对全球交易',{mode:'trade'}]];
 const now=q.page==='home'&&q.map==='1'?'map':q.page==='international'&&q.mode==='stock'?'matrix':q.dict==='1'?'dict':q.page;
 const names={world:'指标',home:'排名',map:'地图',compare:'对比',matrix:'持仓矩阵',return:'返回',country:'档案',budget:'预算',balance:'资产负债',international:'交易'};
 return '<div class="subnav">'+where.map(([key,t,other])=>'<a aria-label="'+esc(t)+'" '+(key===now?'aria-current="page"':'')+' href="'+esc(link({page:key,dict:'',...other}))+'"><span class="navFull">'+t+'</span><span class="navShort">'+(names[key]||t)+'</span></a>').join('')+'</div>'
}
function timeAdjust(changes,focus){
 const f=changes.freq||q.freq,periods=(q.page==='world'?globalPeriods(changes.globe||q.globe,f):epochs()).filter(t=>periodType(t)===f);
 if(f==='L'){changes.at='latest';changes.slot=''}
 else if(changes.freq||changes.at){
  let year=changes.at||q.at;
  if(!changes.at&&!periods.some(t=>t.startsWith(year)))year=periods[0]?.slice(0,4)||years()[0];
  changes.at=year;
  changes.slot=f==='A'?'':(periods.find(t=>t===year+'-'+q.slot)||periods.find(t=>t.startsWith(year))||'').slice(5);
 }
 if(q.page==='overview')action={filter:focus};
 apply({...changes,fold:'',obs:''});
 if(q.page==='world')document.getElementById(focus)?.focus({preventScroll:true})
}
app.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 const z=b.dataset;
 if(z.retry27!==undefined){location.reload();return}
 if(z.frequency)timeAdjust({freq:z.frequency},b.id);
 if(z.slot27)timeAdjust({slot:z.slot27},b.id);
 if(z.yearstep)timeAdjust({at:z.yearstep},b.id);
 if(z.annual27){timeAdjust({at:z.annual27,freq:'A'},'freq-A')}
 if(z.worldCsv)saveCSV(worldExport,'world_'+q.globe+'_'+worldPeriod);
 if(z.worldMap)loadMacroMap(z.worldMap==='retry')
});
app.addEventListener('change',e=>{
 let el=e.target,k=el.dataset.period;
 if(k)timeAdjust({[k]:el.value},el.id);
 if(el.id==='worldMetric'){
  const id=el.value,mode=compareKeys[id][1];let patch={globe:id};
  if(q.freq!=='L'&&q.freq!==mode)patch.freq=mode;
  timeAdjust(patch,el.id)
 }
});
function annualHint(node,i){
 if(!['M','Q'].includes(q.freq))return '';
 const src=node.series.find(a=>valid(a.x)&&due(a.t));
 if(src)return '';
 let found=[];
 function collect(n){for(const a of n.series)if(periodType(a.t)==='A'&&valid(a.x))found.push(a.t);n.children.forEach(collect)}
 collect(node);
 let y=found.sort().pop();
 return y?'<div class="pa-alternative">年度数据单列。<button type="button" data-annual27="'+y+'">另看 '+y+' 年</button></div>':''
}
const angleMeta={
 publicDebt:['人均政府债务','需同年政府总债务和年中人口。跨年财年缺对应人口时不折算。'],
 day:['政府日均利息','需完整年度利息与明确起止日。还本额及本息合计不作利息。'],
 privateDebt:['人均居民负债','缺同年纯住户部门负债总额和人口。仅有信贷或含非营利机构时不代算。'],
 bank:['人均银行存款','缺同年银行个人存款和人口。金融机构合计、现金及存款合计与全社会存款均不代用。'],
 globalShare:['全球 GDP 占比','需同年同口径本国 GDP 与全球 GDP。'],
};
const angleIds=Object.keys(angleMeta);
const anglePin=()=>{try{return angleIds.filter(id=>localStorage.getItem('finance.angle.'+id)==='1')}catch{return []}};
function angleData(){
 const c=q.c,g=macro?.values[c]||{},coin=C[c].currency,out=Object.fromEntries(angleIds.map(k=>[k,[]]));
 if(!macro)return out;
 const dateOk=t=>q.freq==='L'||periodType(t)===q.freq&&t<=timeKey();
 const get=(k,t)=>g[k]?.[t]?extraPoint(c,k,t):null;
 function add(id,t,x,unit,kind,note,parts,extra={}){
  if(!dateOk(t)||!Number.isFinite(x)||parts.some(p=>!p||!Number.isFinite(p.x)||/保密|定义不同|待核|预测/.test(p.status)))return;
  const flag=[...new Set(parts.map(p=>p.status).filter(s=>s&&s!=='公布值'&&s!=='计算值'))].join(' · ')||'公布值';
  if(q.actual==='1'&&/暂定|估算|预测|初步/.test(flag))return;
  let a={label:angleMeta[id][0],t,x,unit,kind,code:'angle_'+id,source:[...new Set(parts.map(a=>a.source))].join(' / '),dp:3,status:flag+' · 折算',basis:note,src:parts.flatMap(a=>a.src),exact:x+' '+unit,...extra};
  if(unit===coin||unit===coin+'/人')a=coinPoint(a);
  if(id==='day'){a.unit+='/天';a.basis='全年利息按实际天数平均，不代表每天实际支付。'+a.basis}
  out[id].push(a)
 }
 const people=t=>get('pop',t);
 const per=(id,t,a,scope)=>{
  const pop=people(t);if(!a||!(pop?.x>0)||!Number.isFinite(a.x)||a.x<0||a.unit!==coin)return;
  add(id,t,a.x/pop.x,coin+'/人','年末存量',scope+' ÷ 同年世界银行年中人口。用总人口平均折算，不代表分布或个人账户余额。',[a,pop])
 };
 for(const p of fSeries(3,'money')){
  if(!dateOk(p.t)||C[c].meta.GGXWDG.months!=='January/December'||!valid(p.x)||p.unit!=='十亿 '+coin)continue;
  per('publicDebt',p.t,{...p,x:p.x*1e9,unit:coin},'一般政府总债务（原值 × 10⁹）。人均折算不代表个人有还款义务。计算为年末政府总债务')
 }
 for(const t of Object.keys(g.pop||{})){
  if(!dateOk(t))continue;
  const a=get(c==='USA'?'ufaliab':'ohaliab',t);
  if(a?.kind==='年末')per('privateDebt',t,a,'仅住户部门年末负债总额');
  if(c==='SGP'){
   const debt=get('sgq15',t+'-Q4');
   if(debt?.kind==='季末存量'){
    per('privateDebt',t,debt,'新加坡统计局住户部门第四季度末总负债（抵押贷款和个人贷款，原表百万新元 × 10⁶，含从事经济活动至少一年的外国人和非公司企业）');
    if(out.privateDebt.at(-1)?.t===t)out.privateDebt.at(-1).caption='第四季度末 · 住户'
   }
  }
  if(c==='RUS'&&!(q.freq==='A'&&Number(q.at)<2017)){
   const balance=get('rcq9',t+'-Q4');
   if(balance?.kind==='季末存量'){
    per('bank',t,balance,'俄罗斯央行住户银行存款（含个体经营者及境外银行，十亿卢布 × 10⁹），使用次年 1 月 1 日余额代表本年末。2017 年以前可单独选年查 IMF 商业银行口径。计算为季表年末余额');
    if(out.bank.at(-1)?.t===t)out.bank.at(-1).caption='银行存款 · 含境外'
   }
  }else if(c!=='CAN'&&c!=='CHN'){
   const bank=get('fasdep',t);
   if(bank?.kind==='年末'){
    per('bank',t,bank,'IMF 金融可及性调查的商业银行住户（S14）存款年末余额（含可转让和不可转让存款，各经济体银行范围可能不同）');
    if(out.bank.at(-1)?.t===t)out.bank.at(-1).caption='商业银行 · 住户'
   }
  }
  const dep=get('cadeposit',t+'-12');
  if(c==='CHN'){
   const a=get('cnlgbank',t+'-12'),b=get('cnsmbank',t+'-12');
   if(a?.unit==='亿元人民币'&&b?.unit===a.unit&&a.x>0&&b.x>0&&a.t===b.t){
    per('bank',t,{...a,unit:'CNY',x:(a.x+b.x)*1e8,src:[...a.src,...b.src]},'中资大型与中小型银行境内个人人民币存款年末余额合计（原值相加再乘 10⁸），两组以 2008 年末资产 2 万亿元为界，未重复加入四家大型银行子表。两表合计');
    if(out.bank.at(-1)?.t===t)out.bank.at(-1).caption='中资银行 · 人民币'
   }
  }
  if(dep)per('bank',t,dep,'加拿大特许银行 12 月末个人存款，仅加元存款（原表百万加元）');if(c==='CAN'&&out.bank.at(-1)?.t===t)out.bank.at(-1).caption='特许银行 · 加元'
 }
 for(const a of extraSeries('world'))if(dateOk(a.t))add('globalShare',a.t,a.x,'% 全球 GDP','年度','本国当年现价美元 GDP ÷ 同年全球现价美元 GDP × 100。全球分母来自世界银行。',[a]);
 for(const k of ['gpaycash','gpaybook']){
  for(const a of extraSeries(k)){
   if(!dateOk(a.t)||a.unit!==coin||a.x<0||!['公布值','暂定'].includes(a.status))continue;
   const y=+a.t,b=k==='gpaycash',fy=c==='SGP'||c==='AUS'||c==='ZAF';
   const begin=c==='AUS'?[y-1,6]:c==='SGP'||c==='ZAF'?[y,3]:[y,0];
   const dt=Date.UTC(begin[0],begin[1],1),next=Date.UTC(begin[0]+1,begin[1],1),days=(next-dt)/86400000;
   const range=new Date(dt).toISOString().slice(0,10)+' 至 '+new Date(next-86400000).toISOString().slice(0,10);
   if(fy)continue; // Fiscal dating convention for this series must be verified independently.
   add('day',a.t,a.x/days,coin,'日均 · '+(b?'现金制':'非现金制'),'一般政府全年利息支出 ÷ '+days+' 天（'+range+'）。未计偿还本金。'+(b?'现金制，按天平均，不代表逐日支付日程。':'非现金制，仅表示日均确认的利息费用，实际付现另待核。'),[a],{fy,caption:b?'一般政府 · 现金制':'一般政府 · 非现金制'})
  }
 }
 if(c==='USA'){
  const us=data.accounts.rows.filter(r=>r.iso3==='USA'&&r.metric==='us_gross_interest'&&r.unit==='美元');
  for(const year of new Set(us.map(r=>r.year))){
   const t=String(year),r=us.filter(r=>r.year===year).sort((a,b)=>b.edition.localeCompare(a.edition))[0];
   if(!dateOk(t)||r.period_start!==(year-1)+'-10-01'||r.period_end!==t+'-09-30')continue;
   const days=1+(Date.parse(r.period_end)-Date.parse(r.period_start))/86400000;
   add('day',t,Number(r.value)/days,'USD','联邦财年日均','美国联邦国债证券毛利息 ÷ '+days+' 天（'+r.period_start+' 至 '+r.period_end+'），不含还本。与一般政府分列，不跨范围计算增速。',[{x:Number(r.value),source:'美国财政部 · MTS',status:r.status,src:[original(r.file,r.locator,r.value,r.unit,r.status)]}],{fy:true,caption:'联邦国债 · 毛利息'})
  }
  if(out.day.some(a=>a.fy))out.day=out.day.filter(a=>a.fy)
 }
 if(c==='CHN'){
  const keys=['cn_debt_interest','cn_local_interest','cn_special_interest'];
  const names=['中央一般公共预算债务付息','地方一般债务付息','地方专项债务付息'];
  const pool=data.accounts.rows.filter(r=>r.iso3===c&&keys.includes(r.metric)&&r.status==='决算'&&r.unit==='亿元人民币'&&r.period_start===r.year+'-01-01'&&r.period_end===r.year+'-12-31');
  for(const year of new Set(pool.map(r=>r.year))){
   const t=String(year),items=keys.map(k=>pool.filter(r=>r.year===year&&r.metric===k).sort((a,b)=>b.edition.localeCompare(a.edition))[0]);
   if(!dateOk(t)||items.some(r=>!r||!/^\d+(?:\.\d+)?$/.test(r.value)))continue;
   const days=(Date.UTC(+year+1,0,1)-Date.UTC(+year,0,1))/86400000;
   const total=items.reduce((s,r)=>s+Number(r.value)*1e8,0);
   const inputs=items.map((r,i)=>({x:Number(r.value),source:'财政部',status:r.status,src:[original(r.file,names[i]+' · '+r.locator,r.value,r.unit,r.status)]}));
   const note=items.map((r,i)=>names[i]+' '+r.value+' 亿元').join(' + ')+' = '+trimNumber(total/1e8,2)+' 亿元。全年合计 ÷ '+days+' 天，不含还本。地方债券月报与上述分项重叠，不重复相加。该合计未经政府内部抵销，与一般政府序列分列。';
   add('day',t,total/days,coin,'中央及地方决算合计',note,inputs,{caption:'中央及地方 · 决算'});
  }
 }
 for(const list of Object.values(out))list.sort((a,b)=>clockIndex(a.t)-clockIndex(b.t)||a.t.length-b.t.length);
 return out
}
function angleEvidence(id){
 const c=q.c,vals=macro?.values?.[c]||{};
 const offer=(why,path,label)=>'<div class="angle-evidence"><span>'+esc(why)+'</span>'+(path?'<button type="button" data-pa="'+path+'">'+esc(label)+' →</button>':'')+'</div>';
 if(id==='privateDebt'&&!vals.ohaliab&&!vals.ufaliab&&!vals.sgq15){
  if(c==='CHN'&&vals.cbsh3)return offer('人民银行列出住户金融负债，但未单列为住户服务的非营利机构，无法确认纯住户余额。','household.borrowing.cnstocks.cbsh3','查看资金存量表');
  if(c==='RUS'&&vals.rcq83)return offer('央行住户表仅列主要金融工具。完整金融账户另含相关非营利机构。','household.borrowing.rcquarter.rcq83','查看主要工具负债');
  if(vals.omaliab)return offer('可查的部门负债包含为住户服务的非营利机构，不能分离出纯住户总额。','household.assets.oma.omaliab','查看合并部门负债');
  if(vals.hhcredit)return offer('已有信贷只覆盖部分金融工具，不能推算全部负债。','household.borrowing.hhcredit','查看居民部门信贷');
 }
 if(id==='bank'&&!vals.fasdep){
  if(c==='SGP'&&vals.sgq4)return offer('新加坡住户资产表把现金和存款合列，无法单独确定银行余额。','household.assets.sgwealth.sgq4','查看现金与存款');
  if(c==='MEX'&&vals.ohatrans)return offer('金融账户能分出存款，但交易对手没有单列银行。','household.assets.oha.ohadep','查看住户存款合计');
  if(c==='BRA'&&vals.omaliab)return offer('央行金融账户的住户部门包含非营利机构。','household.assets.oma','查看合并部门金融账户');
  if(c==='SAU')return offer('已查到的存款分类将企业与个人合列，尚未取得个人独立余额。');
 }
 return ''
}
function anglePanel(){
 const active=q.angle||'',view=q.lens||'figures',all=angleData(),pins=anglePin();
 const chosen=id=>all[id].filter(a=>due(a.t)).at(-1);
 const fixed=angleIds.filter(id=>pins.includes(id));
 const ids=(view==='pinned'?fixed:angleIds.slice()).sort((a,b)=>Number(pins.includes(b))-Number(pins.includes(a)));
 const choose=(id,label)=>'<button type="button" data-lens="'+id+'" aria-pressed="'+(view===id)+'">'+label+'</button>';
 const samples=ids.map(id=>{
  const a=chosen(id),title=angleMeta[id][0],sel=id===active;
  const amount=a?id==='globalShare'?trimNumber(a.x,2)+'%':pointLabel(a):'暂无同口径值';
  const scope=a?a.t+(a.fy?' 财年':'')+' · '+(a.caption||a.detail?.split('。')[0]||a.status.replace(' · 折算','')):'查看缺项原因';
  return '<div class="angle-tile"><button type="button" id="lens-'+id+'" class="angle-open" data-angle="'+id+'" aria-expanded="'+sel+'"'+(sel?' aria-controls="angle-detail"':'')+'><span>'+title+'</span><b class="'+(!a?'angle-na':'')+'">'+esc(amount)+'</b>'+'<small>'+esc(scope)+(a&&/暂定|估算/.test(a.status)&&!(/暂定|估算/.test(scope))?' · 暂定或估算':'')+'</small></button></div>'
 }).join('');
 let detail='';
 if(active&&ids.includes(active)){
  const a=chosen(active),title=angleMeta[active][0],list=all[active];
  let inner='';
  if(a){
   const rows=list.filter(z=>periodType(z.t)===periodType(a.t)&&z.kind===a.kind&&z.fy===a.fy);
   inner='<p class="angle-val">'+esc(pointLabel(a))+'</p><p>'+esc(a.t+(a.fy?' 财年':'')+' · '+(a.caption||a.kind)+' · '+a.status)+'</p>' +
    '<p>'+esc(a.basis)+'</p>'+(active==='day'&&q.c==='CHN'&&a.caption==='中央及地方 · 决算'?'<p>另有一般政府现金制数据，选择年度可查看，例如 2021 年。两种口径不连线。</p>':'')+(rows.length>1?(trendLine(rows,true)):'<p>当前口径只有一个可用时点。</p>')+
    '<details><summary>查看计算输入、原值与出处</summary>'+sourcesOf(a)+'</details>'+
    '<details><summary>逐期计算和来源 · '+rows.length+' 期</summary>'+rows.slice().reverse().map(z=>'<details><summary>'+esc(z.t+'　'+(pointLabel(z)))+'</summary>'+sourcesOf(z)+'</details>').join('')+'</details>'
  }else inner='<p>'+esc(timeKey()==='latest'?'本版暂无适用数据。':labelTime(timeKey())+' 缺少同口径数据。')+angleMeta[active][1]+'</p><p>未取其他时段代填。</p>'+angleEvidence(active);
  detail='<section id="angle-detail" tabindex="-1" aria-label="'+title+'"><div class="angle-head"><h3>'+title+'</h3><button type="button" data-pinangle="'+active+'" aria-pressed="'+pins.includes(active)+'">'+(pins.includes(active)?'取消置顶':'本机置顶')+'</button><button type="button" data-angle="'+active+'">收起</button></div>'+inner+'</section>'
 }
 function coinText(){return C[q.c].currency}
 return '<section class="angles" aria-label="趣味指标/Interesting numbers"><div class="angle-head"><h2>趣味指标/Interesting numbers</h2><div>'+choose('figures','五项数字')+(fixed.length?choose('pinned','置顶 '+fixed.length):'')+choose('hide',view==='hide'?'展开':'收起')+'</div></div>'+(view==='hide'?'':'<div class="angle-grid" style="--angle-cols:'+Math.max(1,Math.min(ids.length,5))+'">'+(samples||'<p>点击指标后可在本机置顶。</p>')+'</div>'+detail)+'</section>'
}
app.addEventListener('click',e=>{
 const el=e.target.closest('[data-lens],[data-angle],[data-pinangle]');if(!el||q.page!=='overview')return;
 const {lens,angle,pinangle}=el.dataset;
 if(pinangle){
  try{const key='finance.angle.'+pinangle;localStorage.setItem(key,localStorage.getItem(key)==='1'?'0':'1')}
  catch{el.textContent='本机存储不可用';return}
  if(q.lens==='pinned'&&!anglePin().includes(pinangle)){apply({lens:'figures',angle:''});return}
  app.querySelector('.angles').outerHTML=anglePanel();app.querySelector('[data-pinangle]')?.focus({preventScroll:true});return
 }
 if(lens){
  const next=lens==='hide'&&q.lens==='hide'?'figures':lens;
  apply({lens:next,angle:''});app.querySelector('[data-lens="'+next+'"]')?.focus({preventScroll:true});return
 }
 const next=angle===q.angle?'':angle;
 apply({angle:next,path:'',fold:'',obs:''});
 const target=document.getElementById(next?'angle-detail':'lens-'+angle);
 if(target){target.focus({preventScroll:true});target.scrollIntoView({block:next?'start':'nearest'})}
});
app.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&e.target.closest('#angle-detail')&&!e.target.closest('dialog')&&e.target.tagName!=='SELECT'){e.preventDefault();app.querySelector('#angle-detail [data-angle]')?.click()}
});

function cards(){
 const order=[8,9,10,11,0,1,2,3,4,5,6,7],list=order.map(overviewBrief),open=q.path.split('.')[0];
 overviewItems=list;currentSeries=[];focusKey='';activeGroup=groups.find(g=>g[0]===open)?.[1]||'';
 return anglePanel()+['宏观经济','国内财务','国家财富与跨境关系'].map((heading,j)=>'<section class="sector" aria-labelledby="block-'+j+'"><h2 id="block-'+j+'"><span aria-hidden="true">0'+(j+1)+'</span>'+heading+'</h2><div class="pa-grid">'+list.slice(j*4,j*4+4).map((item,m)=>{
  const i=order[j*4+m];return summary(item,i,item.id===open)+(item.id===open?panelFor(item,i):'')
 }).join('')+'</div></section>').join('')
}
function supplements(){
 if(!macro)return '<p role="alert">扩展来源暂时不可用。<button data-retry27>重新读取</button></p>';
 const entries=Object.entries(macro.sources).sort(([a],[b])=>a.localeCompare(b));
 const lines=entries.map(([k,d])=>{
  const def=Object.values(macro.defs).filter(v=>v.source===k);
  return ['<a target="_blank" rel="noopener noreferrer" href="'+esc(d.url)+'">'+esc(k)+'</a>',esc(def.map(v=>v.label).join('、')||d.title||'分期原件或交叉核对'),esc([...new Set(def.map(it=>it.org).filter(Boolean))].join(' / ')||new URL(d.url).hostname),esc([d.edition||'按原件哈希定位',d.issued?'本版发布 '+d.issued:'',d.scheduled?'下版预告 '+d.scheduled:''].filter(Boolean).join(' · ')),esc(beijing(d.checked)),'<span class="check27" data-providers="'+esc(k)+'" data-long="1">'+(embedded?'离线快照':checked27(k,true))+'</span>','<code>'+d.sha256+'</code>']
 });
 return notice27()+'<details class="panel sup"><summary>新增来源与原表 · '+entries.length+' 份</summary><p class="note">按来源独立标注期次。原始统计期和抓取时间分开。扩展序列仅限本机，链接需要联网。原值中的行号按首行为列名计算，JSON 记录从 1 计数。</p>'+table(['原表','指标','发布机构','版次或结构','原件获取（北京）','本机检查','SHA-256'],lines,'扩展数据来源')+'</details>'
}

const compareKeys={
 fasdepgdp:['商业银行住户存款占 GDP 比重','A','household.assets.fasdepgdp'],
 fasloangdp:['商业银行住户贷款占 GDP 比重','A','household.borrowing.fasloangdp'],
 hacr:["住户消费率","A","income.distribution.hacr"],
 hair:["住户利息占收入比","A","household.pressure.interestgap.hair"],
 macr:["住户及相关机构消费率","A","income.distribution.macr"],
 mair:["住户及相关机构利息占收入比","A","household.pressure.interestgap.mair"],
 cp18011pct:["食品占比 · 2018 分类","A","income.distribution.composition.cp18.cp1801pct.cp18011pct"],
 cp99011pct:["食品占比 · 旧分类","A","income.distribution.composition.cp99.cp9901pct.cp99011pct"],
 cp1801pct:["食品与非酒精饮料占比 · 2018 分类","A","income.distribution.composition.cp18.cp1801pct"],
 cp9901pct:["食品与非酒精饮料占比 · 旧分类","A","income.distribution.composition.cp99.cp9901pct"],
 cp1804pct:["住房、水电、燃气及其他燃料占比 · 2018 分类","A","income.distribution.composition.cp18.cp1804pct"],
 cp9904pct:["住房、水电、燃气及其他燃料占比 · 旧分类","A","income.distribution.composition.cp99.cp9904pct"],
 cp18041pct:["实际住房租金占比 · 2018 分类","A","income.distribution.composition.cp18.cp1804pct.cp18041pct"],
 cp99041pct:["实际住房租金占比 · 旧分类","A","income.distribution.composition.cp99.cp9904pct.cp99041pct"],
 cp18042pct:["估算住房租金占比 · 2018 分类","A","income.distribution.composition.cp18.cp1804pct.cp18042pct"],
 cp99042pct:["估算住房租金占比 · 旧分类","A","income.distribution.composition.cp99.cp9904pct.cp99042pct"],
 oharatio:["住户资产负债率","A","household.assets.oha.oharatio"],
 omaratio:["住户及相关机构资产负债率","A","household.assets.oma.omaratio"],
 ohashare:["住户存款占金融资产比重","A","household.assets.oha.ohashare"],
 omashare:["住户及相关机构存款占金融资产比重","A","household.assets.oma.omashare"],
 ohqshare:["住户存款占金融资产比重","Q","household.assets.ohq.ohqshare"],
 omqshare:["住户及相关机构存款占金融资产比重","Q","household.assets.omq.omqshare"],
 magr:["住户及相关机构分摊前利息占收入比","A","household.pressure.interestgap.magr"],
 mqcr:["住户及相关机构消费率","Q","income.distribution.mqcr"],
 mqir:["住户及相关机构利息占收入比","Q","household.pressure.interestgap.mqir"],
 mqgr:["住户及相关机构分摊前利息占收入比","Q","household.pressure.interestgap.mqgr"],

 hhgrowth:['居民实际消费增长','A','income.use.hhgrowth'],
 hhpergrowth:['人均实际消费增长','A','income.use.hhpergrowth'],
 hhconsq:['人均实际消费环比','Q','income.use.hhconsq'],
 hhincq:['人均实际可支配收入环比','Q','income.resources.hhincq'],
 hhcreditgdp:['住户信贷占 GDP 比重','Q','household.borrowing.hhcreditgdp'],
 hh_leverage:['住户债务占可支配收入比重','Q','household.leverage.hh_leverage'],
 dsrchange:['住户偿债负担率同比变化','Q','household.pressure.dsrchange'],
 dsr:['住户偿债负担率 · BIS 估算','Q','household.pressure.dsr'],
 mortnew:['房贷利率 · 新业务','M','household.cost.mortnew'],
 mortbook:['房贷利率 · 存量','M','household.cost.mortbook'],
 mortfloat:['房贷新业务 · 初始定息不超过一年','M','household.cost.mortfloat'],
 mortlong:['房贷新业务 · 初始定息超过十年','M','household.cost.mortlong'],
 consumernew:['消费贷款利率 · 新业务','M','household.cost.consumernew'],
 creditcost:['信用卡延期还款利率','M','household.cost.creditcost'],
 growth:['实际 GDP 增速','A','output.growthRates.growth'],gdp:['GDP · 现价美元','A','output.total.gdp'],gdp_pc:['人均 GDP · 美元','A','output.percap.gdp_pc'],world:['全球 GDP 占比','A','output.world'],services:['服务业增加值占比','A','structure.industryMix.services'],investment:['资本形成占比','A','structure.expenditure.investment'],cons:['最终消费占比','A','structure.expenditure.cons'],balance:['货物与服务净出口占比','A','structure.expenditure.balance'],hh_share:['居民消费占比','A','income.share.hh_share'],
 qgrowth:['实际 GDP 同比增速','Q','output.growthRates.qgrowth'],qcons:['最终消费占比','Q','structure.expenditure.qcons'],qinv:['资本形成占比','Q','structure.expenditure.qinv'],qnx:['净出口占比','Q','structure.expenditure.qnx'],qhhpct:['居民消费占比','Q','income.share.qhhpct'],inet:['对外净头寸','Q','external.quarterly.inet'],net:['金融账户净交易','Q','trade.net'],conpts:['消费增长贡献','Q','structure.contrib.conpts'],invpts:['投资增长贡献','Q','structure.contrib.invpts'],nxcon:['净出口增长贡献','Q','structure.contrib.nxcon'],save:['住户总储蓄率','Q','income.save'],fxres:['外汇储备','M','external.reserves.fxres'],allres:['国际储备（含黄金）','M','external.reserves.allres']
};
function globalPeriods(id=q.globe,f=q.freq){
 if(f==='L')return [];
 if(compareKeys[id][1]!==f)id=({A:'growth',Q:'qgrowth',M:'fxres'})[f];
 return [...new Set(codes.flatMap(c=>Object.keys(macro.values[c][deriv[id]?.[1][0]||id]||{}).filter(t=>(!assetCalc.has(id)&&!purposeRatios.has(id))||extraPoint(c,id,t))))].sort().reverse()
}
let worldExport=[],worldPeriod='',worldRows=[];
function loadMacroMap(retry=false,restore=''){
 const host=$('#atlas27'),control=$('[data-world-map]');if(!host||!control)return;
 if(control.getAttribute('aria-expanded')==='true'&&!retry){
  host.replaceChildren();control.setAttribute('aria-expanded','false');control.textContent='展开地图';return
 }
 control.setAttribute('aria-expanded','true');control.textContent='收起地图';
 const busy=document.createElement('p');busy.setAttribute('role','status');busy.textContent='读取地图中…';host.replaceChildren(busy);
 readModule('map').then(geo=>{
  if(!busy.isConnected)return;
  const high=Math.max(1,...worldRows.map(r=>Math.abs(r.a?.x||0)));
  const scale=q.scale==='auto'?(high>=1e12?'wan':high>=1e8?'yi':'raw'):q.scale;
  let leaders='',picked='';
  const dots=worldRows.map(({c,a})=>{
   const [x,y,lx,ly]=geo.anchors[c],size=a?3+6*Math.sqrt(Math.abs(a.x)/high):3;
   const sign=!a?'缺':a.x===0?'0':a.x<0?'−':'+',tone=!a?'#717f88':a.x<0?'#b14620':a.x===0?'#334259':'#00766c';
   const label=C[c].name+' · '+(a?pointLabel(coinPoint(a,c,'usd',scale)):'无当期数据');
   if(c===q.c)picked=label;
   const active=c===q.c;
   leaders+='<path d="M'+x+' '+y+'L'+lx+' '+ly+'" stroke="#65838b" stroke-width="1.3"/><circle cx="'+x+'" cy="'+y+'" r="'+size+'" stroke="#fff" stroke-width="1" fill="'+tone+'"/>';
   return '<a href="'+esc(link({page:'world',c}))+'" aria-label="'+esc(label)+'" aria-current="'+active+'" transform="translate('+lx+' '+ly+')" data-geo="'+c+'"><title>'+esc(label)+'</title>'+
   '<rect x="-54" y="-23" width="108" height="46" rx="9" fill="#fff" stroke="'+(active?'#132f41':'#95acad')+'" stroke-width="'+(active?3:1)+'"/>'+
   '<circle cx="-35" cy="0" r="13" fill="'+tone+'"/><text class="mapSign" x="-35" y="6" text-anchor="middle">'+sign+'</text><text x="11" y="6" text-anchor="middle">'+esc(C[c].name)+'</text></a>'
  }).join('');
  host.innerHTML='<div class="worldkey"><b>＋ 正值</b><b>− 负值</b><b>0 报零</b><b>缺 无数据</b></div>'+
  '<div class="atlas-scroll" role="region" aria-label="可横向滚动的世界地图" tabindex="0"><svg viewBox="0 0 1200 535" class="land27" role="group" aria-label="地图，选择经济体设为对照，详细数值见排名表"><path fill="none" stroke="#e4eeef" d="'+geo.grid+'"/><path fill="#c1d6d6" d="'+geo.land+'"/>'+leaders+dots+'</svg></div>'+
  '<div class="mapInfo"><strong>'+esc(picked)+'</strong><span>圆点大小表示绝对值。选择国家可更换对照，粗框为当前对照。</span><a href="'+esc(geo.terms)+'">Natural Earth 底图</a></div>';
  const scroll=host.querySelector('.atlas-scroll'),info=host.querySelector('.mapInfo strong');
  if(scroll.scrollWidth>scroll.clientWidth)host.querySelector('.worldkey').insertAdjacentHTML('afterend','<div class="note">左右滑动查看全部经济体，轻点国家设为对照。</div>');
  for(const anchor of host.querySelectorAll('a[data-geo]')){
   const show=()=>{info.textContent=anchor.getAttribute('aria-label')},hide=()=>{info.textContent=picked};
   anchor.addEventListener('mouseenter',show);anchor.addEventListener('focus',show);
   anchor.addEventListener('mouseleave',hide);anchor.addEventListener('blur',hide);
   anchor.addEventListener('click',e=>{
    if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
    e.preventDefault();const c=anchor.dataset.geo;
    if(c===q.c)return;
    window.addEventListener('hashchange',()=>requestAnimationFrame(()=>{
     if(q.page!=='world'||q.c!==c||!$('#atlas27'))return;
     loadMacroMap(false,c)
    }),{once:true});go({c})
   })
  }
  scroll.scrollLeft=geo.anchors[q.c][2]*scroll.scrollWidth/1200-scroll.clientWidth/2;
  if(restore){const focus=host.querySelector('[data-geo="'+restore+'"]');if(focus){focus.focus({preventScroll:true});focus.scrollIntoView({block:'nearest',inline:'nearest'})}}
 },()=>{if(busy.isConnected)host.innerHTML='<p>地图暂时不可用，排名与表格仍可查。<button data-world-map="retry">重试地图</button></p>'})
}
function globalView(){
 if(!macro)return '<h1>全球总览</h1><p>扩展数据不可用。财政排名、对比和持仓矩阵仍可用。</p><button data-retry27>重试</button>';
 const k=q.globe,[label,f,path]=compareKeys[k],dataByCode=c=>extraSeries(k,c);
 const all=codes.map(c=>({c,rows:dataByCode(c)}));
 const times=[...new Set(all.flatMap(g=>g.rows.map(a=>a.t)))].sort().reverse();
 const t=q.freq==='L'?times[0]||'':timeKey();worldPeriod=t;
 const rows=all.map(({c,rows})=>({c,rows,a:rows.find(a=>a.t===t)})).sort((r,s)=>(s.a?.x??-Infinity)-(r.a?.x??-Infinity)||r.c.localeCompare(s.c));
 worldRows=rows;
 const shown=rows.filter(x=>x.a),max=Math.max(1,...shown.map(r=>Math.abs(r.a.x))),list=q.list.split(',');
 const money=shown[0]?.a.unit.startsWith('USD'),scale=q.scale==='auto'?(max>=1e12?'wan':max>=1e8?'yi':'raw'):q.scale;
 const formatted=(a,c)=>coinPoint(a,c,'usd',scale);
 const unit=shown.length?formatted(shown[0].a,shown[0].c).unit:'';
 const meta=(a,field)=>a?.src.map(s=>macro.sources[s.k.slice(4)]?.[field]||'').join(' | ')||'';
 worldExport=[['iso3','economy','period','metric','value','unit','status','inputs','source','release_id','source_url','source_sha256','retrieved_utc','terms','rank','comparison','difference','difference_unit','input_units',...termColumns],...rows.map(({c,a},j)=>{
  const base=shown.find(r=>r.c===q.c)?.a,diff=a&&base?a.x-base.x:'',def=mDefs()[k],source=a?.source||def?.org||'';
  return [c,C[c].name,t,k,a?.x??'',a?.unit||'',a?.status||'缺项',a?.src.map(s=>s.raw).join(' | ')||'',a?.src.map(s=>s.k+' '+s.where).join(' | ')||'',data.release,meta(a,'url'),meta(a,'sha256'),meta(a,'checked'),'仅限本机核查',a?j+1:'',q.c,diff,a?.unit.startsWith('%')?'百分点':a?.unit||'',a?.src.map(s=>s.unit).join(' | ')||'',k,label,def?.code||k,f,source,a?.unit||def?.unit||deriv[k]?.[3],a?.basis||def?.note||deriv[k]?.[4]||label,deriv[k]?.[4]||'直接读取官方公布值','只比较同一期。缺项不排名，不用其他期替代。',(deriv[k]?.[1]||[k]).join(' | '),meta(a,'url'),'3.27.5']
 })];
 const ctrl='<div class="global-head"><h1>全球总览</h1><select aria-label="对比指标" id="worldMetric">'+options(Object.entries(compareKeys).map(([id,[name,mode]])=>[id,({A:'年度',Q:'季度',M:'月度'})[mode]+' · '+name]),k)+'</select><button data-copy>复制链接</button><button class="primary" data-world-csv="1">下载排名</button></div>';
 const bench=rows.map(({c,a},j)=>{
  const v=formatted(a,c),base=shown.find(r=>r.c===q.c)?.a;
  const active=list.includes(c),arr=active?list.filter(x=>x!==c):list.concat(c),ok=arr.length<=5&&arr.length>=2;
  return [a?j+1:'—','<a href="'+esc(link({page:'overview',c,path,at:t.slice(0,4),freq:f,slot:t.slice(5),fx:money?'usd':q.fx}))+'">'+C[c].name+'</a>',a?'<div class="rankbar"><span style="width:'+Math.max(.2,Math.abs(a.x)*100/max)+'%;background:'+(a.x<0?'#fbe2d2':'#d7efea')+'"></span><b>'+esc(readable(v))+'</b></div>':'缺项',a&&base?esc(readable(formatted({...a,x:a.x-base.x,src:[]},c))):'—',esc(a?.status||'本期无值')+stateTag(a),'<button data-side27="'+arr.join(',')+'" aria-pressed="'+active+'" '+(ok?'':'disabled')+'>'+(active?'移除':'对比')+'</button>']
 });
 const mini=list.map(c=>{
  const d=rows.find(r=>r.c===c);
  return '<div><b>'+C[c].name+'</b><strong>'+(d.a?esc(pointLabel(formatted(d.a,c))):'本期缺项')+'</strong>'+trendLine(d.rows.filter(a=>a.t<=t).map(a=>formatted(a,c)))+'</div>'
 }).join('');
 return ctrl+timeControls()+'<p class="note">同一统计期 · '+labelTime(t)+' · '+shown.length+' / 20 有值。'+(money?'跨国金额统一使用美元。':'')+' 切换指标会采用该指标的发布频率。选中排名中的经济体名称可看当期原表。</p>'+
 ((assetCalc.has(k)||purposeRatios.has(k))?'<p class="notice">'+esc(deriv[k][4])+'</p>':'')+
 (deriv[k]?.[3]==='% 可支配总收入'?'<p class="notice">'+esc(deriv[k][4])+(k==='magr'?' 墨西哥连续报零，原表可查，未纳入计算。':'')+'</p>':'')+
 (k.startsWith('fas')?'<p class="notice">IMF 金融可及性调查 · 年末余额占年度 GDP 比重。各经济体商业银行覆盖范围有差异，贷款不等于住户全部负债。</p>':'')+
 (k==='dsr'?'<p class="notice">BIS 模型估算受剩余期限假设影响。排序仅描述估算水平，跨国比较优先看同比变化。</p>':'')+
 '<section class="panel"><div class="row"><h2>'+esc(label)+' · '+esc(unit||'本期无数据')+'</h2><button data-world-map="1" aria-controls="atlas27" aria-expanded="false">展开地图</button></div><div id="atlas27"></div><div class="worldmini">'+mini+'</div><p class="note">选择 2 至 5 国。上方各自趋势按单独量程绘制，横向比较看下表。'+esc(shown[0]?.a.basis||'')+'</p></section>'+
 '<section class="panel"><div class="row"><h2>同期排名</h2><label>对照经济体 <select id="benchmark27" aria-label="对照经济体">'+options(codes.map(c=>[c,rowName(c)]),q.c)+'</select></label></div>'+
 table(['排名','经济体',unit||label,'与'+rowName()+'之差'+(unit.startsWith('%')?'（百分点）':''),'状态','加入对比'],bench,'同期排名与差额')+'</section>'
}
app.addEventListener('click',e=>{const el=e.target.closest('[data-side27]');if(el)go({list:el.dataset.side27})});
app.addEventListener('change',e=>{if(e.target.id==='benchmark27')go({c:e.target.value})});

 function compareList(){return [q.c,...q.list.split(',').filter(c=>c!==q.c)].slice(0,Math.max(2,q.list.split(',').length)).join(',')}
 function adjustLink(o,changes){
  if(o.path||!o.angle||o.page!=='overview')delete o.angle;
  if(o.page!=='overview'||o.lens==='figures'||!o.lens)delete o.lens;
  if(o.page!=='overview'){
   delete o.path;delete o.fold;delete o.obs;if(o.page!=='world')delete o.globe;
   if(q.page==='overview'&&o.page==='compare'&&!changes.list)o.list=compareList();
   return
  }
  if(q.page!=='overview'){
   if(remember?.c===q.c&&changes.page==='overview'&&Object.keys(changes).every(k=>['page','dict'].includes(k)))Object.assign(o,remember);
   else if(!o.at)o.at=q.y
  }
  if(o.at!=='latest'&&+o.at<=data.last)o.y=o.at;else delete o.y;
  if(!o.path)delete o.path;
  if(!o.path||!o.fold||Object.hasOwn(changes,'path')&&!Object.hasOwn(changes,'fold')||Object.hasOwn(changes,'c')||Object.hasOwn(changes,'at'))delete o.fold;
  if(!o.obs||o.fold!=='history')delete o.obs;
  for(const k of ['latest','common','order','start','u'])delete o[k]
 }
 function read(p){
  const at=p.get('at')||p.get('y');
  q.at=years().includes(at)?at:'latest';
  if(q.at!=='latest'&&+q.at<=data.last)q.y=q.at;
  const path=p.get('path')||'';
  q.path=/^[a-zA-Z0-9_]{1,24}(?:\.[a-zA-Z0-9_]{1,24}){0,6}$/.test(path)&&groups.some(g=>g[0]===path.split('.')[0])?path:'';
  q.fold=q.path&&['raw','history'].includes(p.get('fold'))?p.get('fold'):'';
  q.obs=q.fold==='history'&&/^\d{4}(?:-Q[1-4]|-\d\d(?:-\d\d)?)?$/.test(p.get('obs')||'')?p.get('obs'):''
 }
 const loads=new Set();
 function fill(k){
  if(loads.has(k)||failed.has(k)||(k==='detail'?books:edges))return;
  loads.add(k);
  readModule(k).then(r=>{if(k==='detail')books=r;else edges=r;failed.delete(k)},()=>failed.add(k)).finally(()=>{
   loads.delete(k);
   if(q.page!=='overview')return;
   // A late module must not unmount a chart or the modal dialog containing it.
   const activePlot=app.querySelector('#pa-panel finance-chart,#angle-detail finance-chart');
   if(activePlot&&here?.key===location.hash){
    const fragment=document.createElement('template');
    fragment.innerHTML=cards();
    for(const item of fragment.content.querySelectorAll('button.pa-card')){
     const old=document.getElementById(item.id);
     if(old)old.replaceChildren(...item.childNodes)
    }
    const angles=app.querySelector('.angles');
    if(angles&&!angles.contains(activePlot)&&!angles.contains(document.activeElement)){
     const fresh=fragment.content.querySelector('.angles');
     if(fresh){const x=angles.querySelector('.angle-grid')?.scrollLeft;angles.replaceWith(fresh);if(x)fresh.querySelector('.angle-grid').scrollLeft=x}
    }
    const save=app.querySelector('#pa-save');
    if(save)save.disabled=overviewItems.some(b=>b.wait);
    lookup.refresh();
    return
   }
   if(document.activeElement?.id==='pa-search'&&here?.key===location.hash){
    // A late data file must not replace the focused input during IME composition.
    app.querySelector('.all-cards').innerHTML=cards();
    document.getElementById('pa-save').disabled=overviewItems.some(b=>b.wait);
    lookup.refresh()
   }else render()
  })
 }

 function show(){
  fill('detail');fill('holdings');
  const grid=cards();
  return '<div class="panorama">'+header()+'<div class="all-cards">'+grid+'</div>'+
    '<div class="pa-after"><span>趋势按各自量程绘制，缺期断线。虚线表示估算或预测，空心点提示非实绩或暂定值。</span><a href="'+esc(link({page:'sources',dict:'1'}))+'">指标释义'+icon('right')+'</a></div></div>'
 }

 const memory=new Map();
 let here=null,action=null,remember=null;
 function capture(){
  if(!here)return null;
  const holder=app.querySelector('.panorama'),active=document.activeElement,open=holder?[...holder.querySelectorAll('details[open][data-pa-key]')].map(d=>d.dataset.paKey):[];
  const focus=active?.id?{id:active.id}:active?.hasAttribute('data-pa')?{path:active.dataset.pa}:active?.parentElement?.dataset.paKey?{fold:active.parentElement.dataset.paKey}:null;
  const record={...here,lookup:lookup.rememberInput(),y:window.scrollY,open,focus,ready:!!holder?.querySelector('.pa-history')};
  memory.set(here.key,record);memory.set(here.canonical,record);if(memory.size>60)memory.delete(memory.keys().next().value);
  return record
 }
 function restore(previous){
  const what=action;action=null;
  if(q?.page!=='overview'){here=null;return}
  const key=location.hash,ret=memory.get(key);
  const view=app.querySelector('.panorama');
  if(view)Object.assign(view.dataset,{country:q.c,period:q.at,trail:q.path,fold:q.fold,obs:q.obs,actual:q.actual});
  remember={c:q.c,path:q.path,at:q.at,slot:q.slot,freq:q.freq,scale:q.scale,fx:q.fx,fold:q.fold,obs:q.obs,actual:q.actual,m:q.m,list:q.list,v:q.v};
  here={key,path:q.path,c:q.c,at:q.at,canonical:link()};
  const panel=document.getElementById('pa-panel');
  const focus=(target,scroll=false)=>{
   if(!target)return;
   target.focus({preventScroll:true});
   if(scroll)target.scrollIntoView({block:'nearest',inline:'nearest'})
  };
  if(!what&&ret?.lookup){
   window.scrollTo(0,ret.y);
   lookup.restoreInput(ret.lookup);
   if(ret.lookup.open||ret.lookup.focused)return
  }
  if(what?.filter){
   if(previous?.lookup)lookup.restoreInput({...previous.lookup,open:false,focused:false});
   if(what.filter==='pa-only'){document.getElementById('pa-options').open=true}
   focus(document.getElementById(what.filter));return
  }
  const foldKey=what?.fold||(q.obs?'year-'+q.obs:q.fold);
  if(foldKey&&(what?.fold||what?.fromSearch||!ret?.ready)){
   const summary=[...app.querySelectorAll('details[data-pa-key]')].find(el=>el.dataset.paKey===foldKey)?.querySelector('summary');
   if(summary){
    focus(summary);const box=summary.getBoundingClientRect();
    const target=what?.fold?Math.min(what.top,Math.max(70,innerHeight-270)):Math.min(140,innerHeight/5);
    window.scrollBy(0,box.top-Math.max(14,target));return
   }
  }
  if(what?.fromSearch&&panel){
   focus(panel);const bounds=panel.getBoundingClientRect();
   window.scrollBy(0,bounds.top-18);return
  }
  if(ret&&(!what||what.up)){
   if(document.getElementById('pa-options')&&ret.focus?.id&&['pa-only','pa-copy','pa-save'].includes(ret.focus.id))document.getElementById('pa-options').open=true;
   window.scrollTo(0,ret.y);
   let el;
   if(ret.focus?.id)el=document.getElementById(ret.focus.id);
   else if(ret.focus?.path)el=[...app.querySelectorAll('[data-pa]')].find(b=>b.dataset.pa===ret.focus.path);
   else if(ret.focus?.fold)el=[...app.querySelectorAll('details[data-pa-key]')].find(d=>d.dataset.paKey===ret.focus.fold)?.querySelector('summary');
   if(el&&el!==document.body&&el!==app)focus(el);
   else if(panel&&!what?.filter&&!ret.focus?.id)focus(panel);
   return
  }
  if(panel){
   focus(panel);
   const rect=panel.getBoundingClientRect();
   if(rect.top<10||rect.top>Math.max(100,innerHeight-330)||q.path.includes('.')||!previous)window.scrollBy(0,rect.top-(q.path.includes('.')?15:Math.min(245,Math.max(80,innerHeight-360))));
  }else if(previous?.path){
   focus(document.getElementById('pa-card-'+previous.path.split('.')[0]),true)
  }else if(!previous)window.scrollTo(0,0)
 }
 // Make discrete changes and their URL visible in the same task.
 function apply(changes){
  const next=link(changes);
  if(location.hash===next){action=null;return}
  try{history.pushState(null,'',next)}catch{location.hash=next;return}
  render()
 }
 app.addEventListener('change',e=>{
  const field=e.target.dataset.paFilter;
  if(q?.page!=='overview'||!field)return;
  const value=field==='actual'?(e.target.checked?'1':'0'):e.target.value;
  const next={[field]:value,fold:'',obs:''};
  if(field==='c'&&q.path.startsWith('holdings.')&&q.path.split('.').length>2)next.path=q.path.split('.').slice(0,2).join('.');
  action={filter:e.target.id};
  apply(next)
 });
 function navigate(path){
  action={up:!!q.path&&(!path||q.path.startsWith(path+'.'))};apply({path})
 }
 app.addEventListener('click',e=>{
  if(q?.page!=='overview')return;
  const summary=e.target.closest('summary'),key=summary?.parentElement?.dataset.paKey;
  if(key){
   e.preventDefault();summary.focus({preventScroll:true});
   const single=key.startsWith('year-');
   const fold=single?'history':q.fold===key?'':key;
   action={fold:key,top:summary.getBoundingClientRect().top};
   apply({fold,obs:single&&q.obs!==key.slice(5)?key.slice(5):''});return
  }
  const opts=document.getElementById('pa-options');
  if(opts&&!opts.contains(e.target))opts.open=false;
  const el=e.target.closest('button');if(!el)return;
  if(el.dataset.paSave){if(el.dataset.paSave==='summary')saveSummary();else saveSeries();return}
  if(el.dataset.paYear){apply({at:el.dataset.paYear,freq:'A',slot:'',fold:'',obs:''});return}
  if(el.hasAttribute('data-pa-allow-all')){apply({actual:'0',fold:'',obs:''});return}
  if(el.dataset.paRetry){failed.delete(el.dataset.paRetry);render();return}
  if(el.hasAttribute('data-pa')){
   el.focus({preventScroll:true});navigate(el.dataset.pa)
  }
 });
 app.addEventListener('keydown',e=>{
  if(q?.page!=='overview'||e.key!=='Escape'||detail.open||e.target.tagName==='SELECT')return;
  const options=document.getElementById('pa-options');
  if(options?.open){options.open=false;options.querySelector('summary').focus();return}
  if(!q.path)return;
  const fold=e.target.closest('details[open]');
  if(fold){fold.querySelector('summary').click();return}
  if(q.fold){const name=q.obs?'year-'+q.obs:q.fold;app.querySelector('[data-pa-key="'+name+'"] summary')?.click();return}
  navigate(q.path.split('.').slice(0,-1).join('.'))
 });
 function description(){return [rowName(),'财政全景',periodTitle(),focusKey,q.fold==='raw'?'原值与出处':q.fold==='history'?'历年变化与原表':'',q.obs].filter(Boolean).join(' · ')}
 return {read,show,description,adjustLink,capture,restore,pull27,nav27,extraRead,navSub,globalView,supplements}
})();

start();



$('#menu').onclick=()=>$('#menu').setAttribute('aria-expanded',$('#nav').classList.toggle('open'));
// The previous close event can arrive after a different panel has already opened.
// A queued close may arrive after a newer modal is shown. Only clear a closed panel.
detail.onclose=()=>{if(!detail.open){detail.classList.remove('sheet');detail.replaceChildren()}};
// Keep keyboard traversal inside the active modal, including a replaced copy fallback.
detail.addEventListener('keydown',e=>{
 if(e.key!=='Tab'||!detail.open||e.ctrlKey||e.metaKey||e.altKey||e.defaultPrevented)return;
 const controls=Array.from(detail.querySelectorAll('a[href],button,input,select,textarea,summary,[tabindex]'))
  .filter(t=>(t.tabIndex>=0||t.matches('summary'))&&!t.matches(':disabled')&&!t.closest('[inert],[hidden]')&&(t.matches('summary')||!t.closest('details:not([open])'))&&t.getClientRects().length&&getComputedStyle(t).visibility==='visible');
 if(!controls.length)return;
 const index=controls.indexOf(document.activeElement);
 // WebKit can skip links in native Tab order. Include every visible control.
 const next=index<0?(e.shiftKey?controls.length-1:0):(index+(e.shiftKey?-1:1)+controls.length)%controls.length;
 e.preventDefault();
 controls[next].focus();
});
function sheet(kind){
 detail.classList.add('sheet');
 detail.innerHTML='<div class="row"><h2 id="drawerTitle">'+(kind==='actions'?'操作':'筛选')+'</h2><button data-cancel>取消</button></div>'+(kind==='actions'?actions():filters()+'<div class="row"><button data-clear>重置</button><button class="primary" data-apply>应用</button></div>');
 detail.querySelector('[data-cancel]').onclick=()=>detail.close();
 const fields=detail.querySelectorAll('[data-set]');
 if(!fields.length&&exportRows.length<2)detail.querySelector('[data-export]').disabled=true;
 if(fields.length){
 detail.querySelector('[data-clear]').onclick=()=>fields.forEach(t=>t.type==='checkbox'?t.checked=false:t.selectedIndex=0);
 detail.querySelector('[data-apply]').onclick=()=>{
 const next=Object.fromEntries([...fields].map(t=>[t.dataset.set,t.type==='checkbox'?+t.checked:t.value]));
 detail.close();go(next);setTimeout(()=>app.querySelector('[data-sheet="filters"]')?.focus(),60)
 }
 }
 detail.showModal()
}
