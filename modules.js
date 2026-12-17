let books,edges;
const rev={g11:'税收',g12:'社会缴款',g13:'赠款',g14:'其他收入'};
const spending={f01:'一般公共服务',f02:'国防',f03:'公共秩序与安全',f04:'经济事务',f05:'环境保护',f06:'住房与社区设施',f07:'卫生',f08:'娱乐文化宗教',edu:'教育',soc:'社会保护'};
const org={S11:'非金融企业',S12:'金融机构',S13:'一般政府',S1M:'住户及相关机构',S1:'全经济'};
function pick(){return select('经济体','c',codes.map(c=>[c,C[c].name]))}
function yearBox(){return select('报告年','fy',reportYears().map(y=>[y,y+' 年']))}
function summaryCards(items){return '<div class="cards">'+items.map(([label,x,unit])=>'<article><small>'+label+'</small><div class="big">'+(label.includes('利息')&&x!=null?'<button class="num" aria-label="'+esc(label+' '+fmt(x,2)+' %，查看计算')+'" data-interest>'+fmt(x,2)+'</button>':refValue(({收入:'g1',支出:'gexp',收支余额:'gNLB',对外资产:'ia',对外负债:'il',对外净头寸:'ni'})[label],fmt(x)))+'</div><small>'+unit+'</small></article>').join('')+'</div>'}
function sourceNote(path,label){return '<p class="note source-note"><span class="note-links"><span>数据来源</span><a href="'+path+'">'+label+'</a></span><span class="source-caption">发布日期以原表为准，未列明时为未披露。'+(embedded?'原表链接需联网。':'')+'</span></p>'}
const imf=k=>sourceNote('https://data.imf.org/Datasets/'+k,'IMF '+k);
function collect(r,time,labels,source,unit){
 for(const [k,label] of Object.entries(labels)){
 const a=r[k];exportRows.push([q.c,time,k,label,a?.[4]??a?.[0]??'',unit,a?.[1]||'',a?.[2]||'',source,a?.[3]||'',data.verified])
 }
}
function initRows(){exportRows=[['iso3','period','key','label','value','unit','basis','flag','source','source_row','verified']]}
// A single linear scale for a whole block. The zero line reserves space on the
// negative side even when the reported negative grant is less than one pixel.
function fiscalScale(values){
 const finite=values.filter(Number.isFinite),lo=Math.min(0,...finite),hi=Math.max(0,...finite);
 const zero=lo===0?0:hi===0?100:Math.min(82,Math.max(18,100*(-lo)/(hi-lo)));
 const scale=Math.min(lo<0?zero/(-lo):Infinity,hi>0?(100-zero)/hi:Infinity);
 return x=>{
  if(!Number.isFinite(x))return '<span class="axis-missing" aria-hidden="true">—</span>';
  const width=x===0?0:Math.abs(x)*scale,left=x<0?zero-width:zero;
  return '<span aria-hidden="true" class="signed-axis" style="--zero:'+zero+'%">'+
   '<i class="'+(x<0?'negative':x===0?'at-zero':'positive')+'" style="left:'+Math.max(0,left)+'%;width:'+width+'%"></i>'+
   (x!==0&&width<1?'<b class="micro-sign '+(x<0?'negative':'positive')+'">'+(x<0?'−':'+')+'</b>':'')+'</span>'
 }
}
function profile(r,group,title){
 const entries=Object.entries(group),xs=entries.map(([k])=>r[k]?.[0]),bar=fiscalScale(xs);
 const note=xs.some(x=>x<0)?'<p class="note">负值在零轴左侧。条形太短时，零轴旁的正负号表示方向，数值以原表为准。</p>':'';
 return table(['项目','相对规模','% GDP','基础'],entries.map(([k,label])=>[label,bar(r[k]?.[0]),refValue(k,fmt(r[k]?.[0]))+(r[k]?.[2]==='P'?' *':''),esc(r[k]?.[1]||'—')]),
   C[q.c].name+' '+q.fy+' 年'+title+'，占 GDP 百分比及记账基础')+note
}
function budget(){
/*DOMESTIC*/ if(q.accounts)return accountPage();
/*END_DOMESTIC*/ let r=books[q.c][q.fy],a=r.audit,v=k=>r[k]?.[0];
 initRows();collect(r,q.fy,{...rev,g1:'收入',gexp:'支出',gNLB:'收支余额',taxinc:'所得等税',taxgoods:'商品与服务税',g24:'利息'},'IMF GFS_SOO','% GDP');
 collect(r,q.fy,spending,'IMF GFS_COFOG','% GDP');collect(r,q.fy,{wdi:'中央政府利息负担'},'World Bank GC.XPN.INTP.RV.ZS','% revenue');
 let box=a.budget?budgetBars(v)+'<div class="flow"><div><small>收入</small><b>'+fmt(v('g1'))+'</b></div><span>'+(v('gNLB')<0?'＋ 缺口 ':v('gNLB')>0?'− 盈余 ':'收支平衡 ')+fmt(Math.abs(v('gNLB')))+'</span><div>预算池</div><span>→</span><div><small>支出</small><b>'+fmt(v('gexp'))+'</b></div></div><p>通过数值和记账基础检查，仍须核对各项范围。金额为占 GDP 百分比，未将税种直接指定给某项用途。</p>':'<p class="hint">未开放完整收支图。'+(!r.gNLB?'缺少可用的收支余额。':a.exp_gap===null||a.rev_gap===null?'收入或支出明细不全。':Math.abs(a.exp_gap)>.1?'支出合计偏差超过 0.1 个百分点。':'会计基础、符号或合计未通过核验。')+'</p>';
 return heading('预算与融资　 /　 IMF GFS',C[q.c].name+' · '+q.fy+' 年预算结构')/*DOMESTIC*/+accountNav()/*END_DOMESTIC*/+'<div class="controls">'+pick()+yearBox()+'<a href="'+link({c:'ESP',fy:2024})+'">查看西班牙收支示例 →</a></div>'+
 summaryCards([['收入',v('g1'),'% GDP'],['支出',v('gexp'),'% GDP'],['收支余额',v('gNLB'),'% GDP'],['利息 ÷ 收入',a.interest,'% · 同记账基础']])+
 panel('收支核对',(Object.keys({...rev,...spending,g1:1,gexp:1,gNLB:1,g24:1,taxinc:1,taxgoods:1}).some(k=>r[k]?.[2]==='P')?'<p class="note">本年含暂定数据（*），后续可能修订。</p>':'')+box+'<p class="note">收入分项差 '+fmt(a.rev_gap,5)+'　·　支出分项差 '+fmt(a.exp_gap,5)+' 个百分点。空白或 — 表示未取得可用值。AC 非现金制，CA 现金制，NA 未明确记账基础，* 暂定。</p>')+
 '<div class="grid">'+panel('收入来源',profile(r,rev,'收入来源')+'<h3>税收子项</h3>'+profile(r,{taxinc:'所得、利润等税',taxgoods:'商品与服务税'},'税收子项')+'<p>利息支出占 GDP '+refValue('g24',fmt(v('g24'),3))+'%。利息按经济性质分类，不能再次加入支出功能合计。</p><p>世界银行中央政府口径利息负担 '+refValue('wdi',fmt(v('wdi'),2))+'%，不填入一般政府主表。</p>'+imf('GFS_SOO'))+panel('支出去向',profile(r,spending,'支出去向')+imf('GFS_COFOG'))+'</div>'+
 nationalPanel()
}
function financialPeriods(s){return Object.keys(s).filter(y=>s[y].financial).sort().reverse()}
function creditPeriods(s){return Object.keys(s).filter(y=>y.includes('-Q')&&['G','N','H'].some(k=>s[y][k])).sort().reverse()}
function financialPanel(s,sheet,unit){
 const periods=financialPeriods(s),year=q.sheet,record=s[year]?.financial;
 const source=sourceNote(data.sources['base/oecd2'][0],'OECD T720R_Q · '+data.sources['base/oecd2'][2].slice(0,10)+' 获取');
 if(!record)return panel('金融资产负债表','<p>本样本没有该经济体完整的四部门季度表。缺项不补零。</p><a href="'+link({c:'CAN',sheet:'2024-Q4'})+'">查看加拿大示例</a>'+source);
 const date=y=>y.replace('-Q',' 年第 ')+' 季度';
 const latest=Object.values(books).flatMap(financialPeriods).sort().pop();
 const note=year!==periods[0]?'已选择历史季度。':year!==latest?'这是该经济体最近完整季度，早于本样本最新季度。':'';
 const status='<p class="'+(record.ok?'note':'hint')+'">四部门净额合计 '+fmt(+record.total,4)+'，全经济净额 '+fmt(+record.net.S1,4)+'，差额 '+fmt(+record.gap,4)+'。'+(record.ok?'绝对差不超过 0.0011。':'绝对差超过 0.0011，待核对。保留各部门原数，不用于财富合成。')+(record.provisional?' 含暂定值。':'')+'</p>';
 const scaling=Math.max(...Object.values(record.net).map(v=>Math.abs(+v)),1);
 const bars=Object.entries(org).slice(0,4).map(([k,t])=>{
  const x=+record.net[k],w=Math.abs(x)*50/scaling;
  return '<div class="sector-row"><span>'+t+'</span><div class="scale" aria-hidden="true" style="--z:50%"><i class="'+(x<0?'neg':'')+'" style="left:'+(x<0?50-w:50)+'%;width:'+w+'%"></i></div><strong>'+fmt(x,4)+'</strong></div>'
 }).join('');
 return panel('金融资产负债表 · '+date(year),'<p>'+unit+' · 非合并口径 · '+periods.length+' 个完整季度（'+periods.at(-1)+' 至 '+periods[0]+'）。'+note+'</p>'+
 '<h3>部门净额 · 资产减负债</h3><div class="sector-chart">'+bars+'</div>'+status+table(['部门','资产','负债','净额'],sheet)+
 '<details><summary>国内债权如何抵消？</summary><p>住户持有的一笔国债，同时是政府负债。汇总部门净额时，国内债权与负债抵消。总资产简单相加会重复计算。</p></details>'+
 '<p class="note">本表季度与信贷季度分别选择。上方财富复核固定在 2024 年末，不随季度切换。</p>'+source,select('金融表季度','sheet',periods.map(y=>[y,date(y)])))
}
function balance(){
 /*DOMESTIC*/if(q.match)return matchPage();if(q.review)return statementPage();/*END_DOMESTIC*/
 const c=q.c,s=books[c],r=s[q.fy],q4=s[q.sheet]||{},v=k=>r[k][0]/1e9,n=s['2024'],b=n.reconcile,unit='十亿 '+C[c].currency;
 const periods=creditPeriods(s),credit=s[q.quarter]||{};
 initRows();collect(r,q.fy,{ia:'对外资产',il:'对外负债',ni:'净头寸'},'IMF IIP','USD');
 const sectors={H:'住户及相关机构',N:'非金融企业',G:'政府'};
 collect(credit,q.quarter,sectors,'BIS TC','% GDP');
 const sheet=Object.entries(org).map(([k,t])=>{
 let a=q4[k+'A']?.[0],l=q4[k+'L']?.[0];if(q.sheet)collect(q4,q.sheet,{[k+'A']:t+'资产',[k+'L']:t+'负债'},'OECD T720R_Q',unit);
 return [t,refValue(k+'A',fmt(a)),refValue(k+'L',fmt(l)),fmt(+(q4.financial?.net[k]??NaN),4)]
 });
 collect(n,'2024',{NN:'非金融资产'},'OECD TABLE9B',unit);
 const detail=b?table(['核对项',unit],[['四部门净额之和',fmt(b.total,4)],['全经济净金融资产',fmt(b.s1,4)],['对外净头寸折本币',fmt(b.niip,4)],['两套净额绝对差',fmt(b.abs_gap,4)],['非金融资产 NN',fmt(n.NN[0],4)]])+
 '<p>2024 年末每美元折 '+fmt(b.fx,6)+' '+C[c].currency+'。'+(b.near_zero?'净头寸绝对值占对外总资产不足 1%，改看绝对差和总资产占比。':'差额占净头寸绝对值 '+fmt(b.ratio,8)+'%。')+'差额占对外资产 '+fmt(b.asset_gap,8)+'%。</p>'+ratePanel(c,b)+
 /*DOMESTIC*/(isLocal()?'<a class="acct-link match-open" data-year-end="'+c+'" href="'+matchLink(c)+'">核对同年输入与计算 →</a>':'')+/*END_DOMESTIC*/
 (isLocal()&&b.ratio!==null&&b.ratio<=.1&&!b.near_zero?'<p class="hint">内部试算 · 非金融资产加对外净头寸约 '+fmt(n.NN[0]+b.niip,4)+' '+unit+'。尚未通过发布复核。'+(n.NN[2]==='P'?'非金融资产为暂定值。':'')+'</p>':'<p class="hint">仍须人工复核净额差异及估值范围，隐藏合成净财富。</p>'):'<p>缺少可配对的非金融资产总项或四部门金融表，无法核算国家净财富。</p>';
 return heading('资产负债　 /　 部门与全经济',C[c].name+' · 对外头寸与国内部门')/*DOMESTIC*/+statementNav()/*END_DOMESTIC*/+'<div class="controls">'+pick()+yearBox()+'<a href="'+link({c:'CAN',fy:2024,sheet:'2024-Q4',quarter:'2024-Q4'})+'">加拿大核对 →</a><a href="'+link({c:'FRA',fy:2024,sheet:'2024-Q4',quarter:'2024-Q4'})+'">法国差异 →</a>'/*DOMESTIC*/+(isLocal()?'<a class="acct-link" data-six-entry href="'+matchLink(b?c:'CAN')+'">六国年末核对 →</a>':'')/*END_DOMESTIC*/+'</div>'+
 summaryCards([['对外资产',v('ia'),'十亿美元'],['对外负债',v('il'),'十亿美元'],['对外净头寸',v('ni'),'十亿美元 · '+q.fy]])+
 panel('国际投资头寸（IIP）核对 · '+q.fy+' 年','<p>资产减负债与公布净头寸差 '+fmt(r.audit.iip_gap,2)+' 美元。残差绝对值占总资产 '+fmt(r.audit.iip_pct,8)+'%。使用原公布净头寸。</p>'+imf('IIP'))+
 '<div class="grid">'+panel('部门信贷占 GDP · '+q.quarter.replace('-Q',' 年第 ')+' 季度',table(['部门','% GDP','估值'],Object.entries(sectors).map(([k,t])=>[t,refValue(k,fmt(credit[k]?.[0],1)),credit[k]?credit[k][1]==='N'?'名义值':'市值':'—']))+'<p>仅含统计覆盖的信贷工具，韩国政府市值不参与名义值排名。</p>'+sourceNote('https://data.bis.org/topics/TOTAL_CREDIT','BIS · 中文为非官方翻译'),select('信贷季度','quarter',periods.map(y=>[y,y.replace('-Q',' 年第 ')+' 季度'])))+
 panel('全经济净财富复核 · 2024 年末',detail+supplement(c))+'</div>'+
 financialPanel(s,sheet,unit)/*DOMESTIC*/+reviewGrid()/*END_DOMESTIC*/
}
// The browser subtracts the published dollar strings before changing units.
// Fixed-point arithmetic avoids losing small balances on large, almost equal amounts.
function readDecimal(value){
 const m=/^([+-]?)(\d+)(?:\.(\d*))?(?:[Ee]([+-]?\d{1,2}))?$/.exec(String(value).trim());
 if(!m||m[2].length+(m[3]?.length||0)>80)return null;
 const scale=(m[3]?.length||0)-Number(m[4]||0);
 return {n:BigInt(m[2]+(m[3]||''))*(m[1]==='-'?-1n:1n)*10n**BigInt(Math.max(-scale,0)),scale:Math.max(0,scale)}
}
function decimalText(n,scale){
 let d=String(n<0n?-n:n).padStart(scale+1,'0');
 if(scale>0)d=(d.slice(0,-scale)+'.'+d.slice(-scale)).replace(/0+$/,'').replace(/\.$/,'');
 return (n<0n?'-':'')+d
}
function minusExact(values){
 const nums=values.map(readDecimal);
 if(!nums.length||nums.some(x=>x===null))return null;
 const scale=Math.max(...nums.map(x=>x.scale));
 const n=nums.reduce((a,x,i)=>a+(i?-1n:1n)*x.n*10n**BigInt(scale-x.scale),0n);
 return decimalText(n,scale)
}
function dollars(raw){
 const parts=String(raw).replace('-','−').split('.');
 return parts[0].replace(/\B(?=(\d{3})+(?!\d))/g,',')+(parts[1]?'.'+parts[1]:'')
}
function equation(id){
 if(q.page!=='international'||q.mode!=='trade'||exportRows[0]?.[2]!=='key')return null;
 const y=Number(q.fy);
 const definitions={trade_p:[['pa',y],['pl',y]],trade_d:[['da',y],['dl',y]],change_usd:[['ni',y],['ni',y-1]],unexplained_usd:[['ni',y],['ni',y-1],['fab',y]]};
 if(!Object.hasOwn(definitions,id))return null;
 const rows=definitions[id].map(([k,year])=>exportRows.find(r=>r[0]===q.c&&r[2]===k&&+r[1]===year));
 if(!rows.every(r=>r&&r[4]!==''&&r[5]==='USD'&&r[9]&&data.sources[r[2]]))return null;
 const usd=minusExact(rows.map(r=>r[4]));
 if(usd===null)return null;
 const x=readDecimal(usd),billions=decimalText(x.n,x.scale+9);
 const label=termFor(id).title;
 const precision=id.startsWith('trade_')?3:4;
 const result=fmt(Number(billions),precision);
 return {id,rows,usd,billions,label,result,precision}
}
function resultLink(id){
 const info=equation(id);if(!info)return '—';
 const label=C[q.c].name+'，'+q.fy+' 年，'+info.label+' '+info.result+' 十亿美元，查看计算依据';
 return '<button class="num equation-link" data-equation="'+id+'" aria-label="'+esc(label)+'">'+info.result+'</button>'
}
function showEquation(id){
 const info=equation(id);if(!info)return;
 const {rows,usd,billions,label,result}=info;
 const expression=rows.map(r=>String(r[4]).startsWith('-')?'（'+dollars(r[4])+'）':dollars(r[4])).join(' − ');
 const refs=rows.map((r,j)=>{
  const source=data.sources[r[2]];
  return '<div><dt>'+(j?'减去　':'起算　')+esc(r[1])+' 年 · '+esc(r[3])+'</dt><dd>'+
   '<bdi>'+esc(dollars(r[4]))+'</bdi> 美元<br><a href="'+esc(source[0])+'">'+esc(r[8])+' · 原表记录 '+esc(r[9])+'</a>'+
   '<details class="file-receipt"><summary>查看获取时间与原件校验码</summary><small>获取时间 '+esc(source[2])+'</small><small>SHA-256 '+esc(source[1])+'</small></details></dd></div>'
 }).join('');
 detail.classList.remove('sheet');
 detail.innerHTML='<div class="row"><h2 id="drawerTitle">'+esc(label)+'</h2><button data-dismiss>关闭</button></div>'+
  '<p>'+C[q.c].name+' · '+q.fy+' 年 · 对全球</p>'+
  '<p class="equation-total"><strong>'+esc(result)+'</strong> 十亿美元</p>'+
  '<p>'+esc(termFor(id).formula)+'</p><p class="equation-working">按美元原值计算<br><bdi>'+esc(expression)+'</bdi><br>= <bdi data-exact-usd="'+esc(usd)+'">'+esc(dollars(usd))+'</bdi> 美元</p>'+
  '<p>除以十亿，得到 <bdi>'+esc(dollars(billions))+'</bdi> 十亿美元。表内金额已四舍五入，直接相减可能有尾差。</p>'+
  (id==='unexplained_usd'?'<p class="hint">未解释差额可能包括汇率、价格、其他数量变化或统计差异。不能据此判定其成因。</p>':'')+
  '<button data-save-equation="'+id+'">下载复算明细</button><h3 class="equation-inputs">原始输入</h3><dl class="equation-refs">'+refs+'</dl>'+
  termSnippet(id)+'<p class="note">核对版本 '+esc(data.release)+' · 原表外链需联网</p>';
 detail.querySelector('[data-dismiss]').onclick=()=>detail.close();detail.showModal()
}
function equationExport(id){
 const info=equation(id);if(!info)return;
 const {rows,usd,billions,label,result}=info;
 const out=[['iso3','period','metric','label','role','usd','billions_usd','display_billions','operands_used','source','source_row','source_url','source_sha256','retrieved_utc','terms','release_id',...termColumns]];
 const expression=rows.map(r=>r[2]+'@'+r[1]).join(' - ');
 for(const [i,r] of rows.entries()){
  const s=data.sources[r[2]],x=readDecimal(r[4]);
  out.push([q.c,r[1],r[2],r[3],i?'subtract':'start',r[4],decimalText(x.n,x.scale+9),'','',r[8],r[9],s[0],s[1],s[2],attribution(r,1)[7],data.release,...termValues(r[2])])
 }
 out.push([q.c,q.fy,id,label,'result',usd,billions,result,expression,'本站依公布原值复算','','','','','沿用输入项使用条款',data.release,...termValues(id)]);
 saveCSV(out,'calculation_'+q.c+'_'+q.fy+'_'+id)
}
function positionBridge(r,prev){
 const year=Number(q.fy),b=r.bridge;
 const raw=(k,y,x)=>{const i=exportRows.findIndex(a=>a[2]===k&&+a[1]===y);return i>0&&Number.isFinite(x)?'<button class="num" data-ref="'+i+'" aria-label="'+esc(C[q.c].name+'，'+y+' 年，'+exportRows[i][3]+' '+fmt(x/1e9,4)+' 十亿美元，查看来源')+'">'+fmt(x/1e9,4)+'</button>':'—'};
 const levels=table(['统计期','净头寸 · 十亿美元'],[[year-1+' 年末',raw('ni',year-1,prev?.ni?.[0])],[year+' 年末',raw('ni',year,r.ni?.[0])]]);
 const note='<p class="hint">期末持仓差额不能直接当作当年交易。金融账户差额已包含上表的证券和直接投资，不能重复相加。</p>';
 if(!b)return levels+'<p>缺少期初、期末或金融账户总额，本期不计算未解释差额。</p>'+note+imf('IIP');
 const terms=[['净头寸变化',b.change],['全部工具净交易',r.fab[0]],['未解释差额',b.other]];
 const scale=Math.max(1,...terms.map(a=>Math.abs(a[1])));
 const bars=terms.map(([k,x],i)=>[k,'<div class="scale" style="--z:50%;min-width:80px"><i class="'+(x<0?'neg':'')+'" style="left:'+(50+Math.min(x,0)/scale*50)+'%;width:'+Math.abs(x)/scale*50+'%"></i></div>',i===1?raw('fab',year,x):resultLink(i===0?'change_usd':'unexplained_usd')]);
 return '<p>'+year+' 年 · 对全球 · 十亿美元</p>'+table(['项目','变化方向','金额'],bars)+
 '<p>期末净头寸减去期初净头寸，得 '+fmt(b.change/1e9,4)+'。再减去金融账户净交易（'+fmt(r.fab[0]/1e9,4)+'），剩余 '+fmt(b.other/1e9,4)+'。</p>'+
 '<p class="note">未解释差额可能包含汇率、价格、其他数量变化或两库的统计差异。现有数据不足以分别归因。</p>'+note+
 '<details><summary>核对期初、期末与原始美元数</summary>'+levels+table(['派生项目','美元'],[['净头寸变化',esc(b.exactChange??b.change)],['未解释差额',esc(b.exactOther??b.other)]])+'<p>净头寸取 IMF 国际投资头寸表（IIP），净交易取 IMF 国际收支平衡表（BOP）金融账户差额 FAB。以美元原值计算后统一换算。下载当前筛选包含三项原始输入。</p>'+imf('IIP')+'</details>'
}
function international(){
 const tools={pipall:'证券投资',bonds:'其中债务证券',dipall:'直接投资'},c=q.c,f=q.tool,y=q.dy,series=edges?.[f]?.[y];
 const flags={absent:'未找到记录',private:'保密',blank:'原表空白'};
 const view=x=>typeof x==='number'?x===0?'报零 · 0':fmt(x/1e9,4):flags[x];
 let shell=heading('跨境投资　 /　 '+(q.mode==='trade'?'年度交易':'年末持仓'),C[c].name+(q.mode==='trade'?' · 对全球交易':' · 对外投资'))+'<div class="controls">'+pick()+tabs('mode',[['stock','双边持仓'],['trade','对全球交易']]);
 if(q.mode==='trade'){
 const r=books[c][q.fy],v=k=>r[k]?.[0]/1e9;
 if(!['pa','pl','da','dl'].every(k=>r[k]))shell+='<p class="hint">部分交易分项尚未公布或不可用，对应净交易暂不计算。</p>';
 initRows();collect(r,q.fy,{pa:'证券资产净获得',pl:'证券负债净发生',da:'直接投资资产净获得',dl:'直接投资负债净发生'},'IMF BOP','USD');
 const prev=books[c][+q.fy-1];
 collect(r,q.fy,{fab:'金融账户差额 · 全部工具'},'IMF BOP','USD');
 collect(r,q.fy,{ni:'期末对外净头寸'},'IMF IIP','USD');
 if(prev)collect(prev,+q.fy-1,{ni:'期初对外净头寸'},'IMF IIP','USD');
 return shell+yearBox()+'</div>'+panel('国际收支平衡表（BOP）· 交易 · '+q.fy+' 年 · 十亿美元',table(['工具','资产净获得','负债净发生','净交易'],[['证券投资','p'],['直接投资','d']].map(([t,k])=>[t,refValue(k+'a',fmt(v(k+'a'))),refValue(k+'l',fmt(v(k+'l'))),resultLink('trade_'+k)]))+'<p>净交易为资产净获得减负债净发生。正值表示这一工具的资产净获得较大。未分配给具体对手方。点击净交易可按美元原值复算。</p>'+imf('BOP'))+
 panel('头寸变动',positionBridge(r,prev))
 }
 shell+=select('年份','dy',Object.keys(edges[f]).sort().reverse().map(y=>[y,y+' 年']))+select('工具','tool',Object.entries(tools))+'</div>';
 const dest=codes.filter(o=>o!==c);
 const ranked=dest.filter(o=>typeof series[c][o][0]==='number').sort((a,b)=>series[c][b][0]-series[c][a][0]);
 const count={value:0,zero:0,private:0,absent:0,blank:0};
 exportRows=[['reporter','counterpart','year','instrument','usd','status','source','row']];
 for(const a of codes)for(const o of codes)if(a!==o){
 let [x,n,raw]=series[a][o],flag=typeof x==='number'?x===0?'zero':'value':x;
 count[flag]++;exportRows.push([a,o,y,f,typeof x==='number'?(raw??x):'',flag,f==='dipall'?'IMF DIP':'IMF PIP',n])
 }
 const peak=Math.max(1,...ranked.map(o=>Math.abs(series[c][o][0])));
 const rows=ranked.slice(0,10).map(o=>['<button class="num" aria-label="切换报告方为'+C[o].name+'" data-act="c" data-v="'+o+'">'+C[o].name+'</button>',holdingBar(series[c][o][0],peak)+pairButton(c,o),pairButton(o,c)]);
 function pairButton(a,b){
  const ix=exportRows.findIndex(r=>r[0]===a&&r[1]===b),x=series[a][b][0],text=view(x);
  const label=C[a].name+'报告，对手方'+C[b].name+'，'+y+' 年末'+tools[f]+'，'+text+(typeof x==='number'?' 十亿美元':'')+'。查看来源';
  return '<button class="num" data-ref="'+ix+'" aria-label="'+esc(label)+'">'+text+'</button>'
 }
 const peer=q.peer,choose=select('对手方','peer',[['','查看两个方向'],...dest.map(code=>[code,C[code].name])],peer||'');
 const both=peer?'<section class="pair-check" aria-labelledby="pair-heading">'+
   '<div class="row"><h2 id="pair-heading">'+y+' 年末 · '+tools[f]+'</h2><button data-swap-peer>交换方向</button></div>'+
   '<p class="note">单位为十亿美元。每行左侧的经济体是报告方，两个方向分别查表。</p>'+
   '<div class="pair-flow">'+[[c,peer],[peer,c]].map(([a,b])=>'<div class="pair-side"><span><strong>'+C[a].name+'</strong> 对 <strong>'+C[b].name+'</strong> 的持仓</span>'+pairButton(a,b)+'</div>').join('')+'</div>'+
   '<div class="row pair-footer"><button data-download-pair>下载两个方向（2 行）</button><span class="note">保密、未找到记录或原表空白时不提供金额。</span></div></section>':'';
 const span='<div class="peer-control">'+choose+(peer?'<a href="'+link({peer:''})+'">清除对手方</a>':'<span class="note">任选一方，核对彼此持仓</span>')+'</div>';
 shell+=span+both;
 return shell+'<p>点击国名切换报告方，点击数值查原表。按对外持仓排序，单位为十亿美元。债务证券已含在证券总额内。直接对手方可能不同于最终受益人。</p>'+
 '<div class="grid">'+panel('样本内前十 · '+tools[f],rows.length?table(['对手方','对外持有','反方向'],rows,C[c].name+'对外持仓前十及反向持仓，单位十亿美元'):'<p>本期没有可显示的对外持仓。</p>')+
 panel('覆盖 '+(count.value+count.zero)+' / 380 个方向',table(['源表状态','方向数'],[['非零',count.value],['报零',count.zero],['保密',count.private],['未找到记录',count.absent],['空白',count.blank]])+'<p>本报告方可见 '+ranked.length+' / 19 个方向。小额四舍五入，精确值与状态见下载。</p>'+imf(f==='dipall'?'DIP':'PIP'))+'</div>'+
 panel('双边持仓矩阵 · '+y,'<p>行是报告方，列是对手方。单位为十亿美元。对角线不适用。仅显示所选工具。“下载当前筛选”包含当前报告方 19 行，“下载全矩阵”包含全部 380 行。</p><details><summary>查看全部 380 个方向</summary>'+table(['报告方',...codes],codes.map(a=>[C[a].name,...codes.map(o=>o===a?'不适用':pairButton(a,o))]),'全部 380 个方向的'+tools[f]+'，行是报告方，列是对手方')+'</details>'+table(['对手方','本方向','反方向'],dest.map(o=>[C[o].name,pairButton(c,o),pairButton(o,c)]),C[c].name+'与其余 19 个经济体的双向持仓，单位十亿美元'))
}

function pairExport(){
 if(q.page!=='international'||q.mode!=='stock'||!q.peer||q.peer===q.c||exportRows[0]?.[0]!=='reporter')return;
 const picked=[[q.c,q.peer],[q.peer,q.c]].map(([a,b])=>exportRows.find(r=>r[0]===a&&r[1]===b&&String(r[2])===q.dy&&r[3]===q.tool));
 if(!picked.every(r=>r&&(['zero','value'].includes(r[5])?r[4]!==''&&Number.isFinite(+r[4]):r[4]==='')))return;
 const rows=[exportRows[0],...picked];
 saveCSV(rows.map((r,i)=>[...r,...attribution(r,i)]),'pair_'+q.c+'_'+q.peer+'_'+q.tool+'_'+q.dy)
}
function refValue(k,val){
 const i=exportRows.findIndex(r=>r[2]===k);if(i<1)return val;
 const r=exportRows[i],label=[C[r[0]]?.name,r[1],r[3],val==='—'?'暂无数值':val,'查看来源'].join('，');
 return '<button class="num" data-ref="'+i+'" aria-label="'+esc(label)+'">'+val+'</button>'
}
function interestDrawer(){
 detail.classList.remove('sheet');
 const r=books[q.c][q.fy];
 detail.innerHTML='<div class="row"><h2 id="drawerTitle">利息负担 · '+q.fy+' 年</h2><button data-dismiss>关闭</button></div><p>利息支出占 GDP 比重 ÷ 收入占 GDP 比重 × 100%</p><p>'+esc(r.g24[4]??r.g24[0])+' ÷ '+esc(r.g1[4]??r.g1[0])+' × 100% = '+fmt(r.audit.interest,2)+'%</p><p>同为一般政府，记账基础 '+esc(r.g24[1])+'。分母必须为正。</p>'+['g24','g1'].map(k=>'<p><a href="'+esc(data.sources[k][0])+'">IMF GFS · '+k+' 第 '+r[k][3]+' 行</a></p>').join('');
 detail.insertAdjacentHTML('beforeend',termSnippet('gfs_interest'));
 detail.querySelector('[data-dismiss]').onclick=()=>detail.close();detail.showModal()
}
function sourceDrawer(i){
 detail.classList.remove('sheet');
 const r=exportRows[i],k=refKey(r),s=data.sources[k],pair=exportRows[0][0]==='reporter';
 const flag=pair?({private:'保密',zero:'报零',absent:'未找到记录',blank:'原表空白',value:'非零'})[r[5]]:r[4]===''?'未获得可用值':[r[6],r[7]].filter(Boolean).join(' / ')||'公布值';
 detail.innerHTML='<div class="row"><h2 id="drawerTitle">'+esc(pair?r[0]+' → '+r[1]:r[3])+'</h2><button onclick="this.closest(\'dialog\').close()">关闭</button></div>'+(pair?'<p>报告方 '+esc(C[r[0]].name)+'，对手方 '+esc(C[r[1]].name)+'</p>':'')+'<p>'+esc(pair?r[2]:r[1])+' · '+esc(k)+' · '+esc(flag)+'</p><strong>'+esc(r[4]===''?'—':r[4])+' '+esc(pair?'USD':r[5])+'</strong><p>'+esc(r[pair?6:8])+' · 记录位置 '+esc(r[pair?7:9]||'无')+'</p><p>获取时间 '+esc(s[2])+' · 发布 ID '+data.release+'</p><a href="'+esc(s[0])+'">查看官方来源</a><p>USD 金额除以十亿显示为十亿美元。OECD 数据按原表倍率换成十亿本币。缺失与保密均不补零。</p>';
 /*DOMESTIC*/if(q.match)detail.insertAdjacentHTML('beforeend',matchSource(r));/*END_DOMESTIC*/
 detail.insertAdjacentHTML('beforeend',termSnippet(pair?r[3]:r[2]));
 detail.showModal()
}
const nationalLabels={principal:'还本',interest:'付息',service:'还本付息合计',total:'五类合计',rows:'报表行数',count:'归并笔数',Notes:'中期国债',Bonds:'长期国债','Bills Maturity Value':'短期国库券','Floating Rate Notes':'浮息国债','Inflation-Protected Securities':'通胀保值债券'};
function metricLabel(k){
 if(k.startsWith('by_year/'))return k.slice(8)+' 年到期';
 return nationalLabels[k.split('/').pop()]||k
}
function downloadNational(){
 const n=data.national,rows=[['iso3','period','frequency','metric','label','value','unit','source_url','source_sha256','retrieved_utc','release_id','description','locator','status','terms','processing','source_version']];
 for(const [k,v] of Object.entries(n.exact)){
  const cn=['principal','interest','service'].includes(k),[url,h,at]=data.sources[cn?'cn':'usfull'];
  if(q.c!==(cn?'CHN':'USA'))continue;
  rows.push([q.c,cn?'2025':n.day,cn?'A':'M',k,metricLabel(k),v,cn?'亿元人民币':'百万美元',url,h,at,data.release,cn?'中国财政部 · 地方一般债务决算':'美国财政部 MSPD Table 3 · 未到期证券，按类别与到期年分别汇总，不可重复相加',
     cn?'地方一般债务决算/'+({principal:'一般债务还本额',interest:'付息支出',service:'一般债务还本额+付息支出'})[k]:'Table 3/data/outstanding_amt/'+k,
     cn?'决算':'月末存量',cn?'中国财政部，转载范围待核':'美国财政部 Fiscal Data，见来源说明',
     cn?(k==='service'?'还本加付息':'按原表亿元'):'逐券未到期余额汇总，展示十亿美元时除以 1000',cn?'2025':n.day])
 }
 saveCSV(rows,'national_'+q.c+'_'+(q.c==='CHN'?'2025':n.day))
}
function exactDelta(before,after){
 const re=/^-?\d+(?:\.\d+)?$/;
 if(!re.test(before)||!re.test(after))return '';
 const width=Math.max(...[before,after].map(v=>(v.split('.')[1]||'').length));
 const fixed=v=>{const [a,b='']=v.split('.');return BigInt(a+b.padEnd(width,'0'))};
 const d=fixed(after)-fixed(before),digits=String(d<0n?-d:d).padStart(width+1,'0');
 return (d<0n?'-':'')+(width?digits.slice(0,-width)+'.'+digits.slice(-width):digits)
}
function revisionRows(){
 return data.revisions.map(([key,a,b])=>{
 const [db,c,k,t]=key;
/*DOMESTIC*/ if(db==='statement_observation'){
  const def=termFor(key[4]);
  if(a==null)return [C[c].name+'国别核对',String(k),'新增收录',def.title+' · '+t,'',b[0],'',b[1],'本版首次纳入。原表版次 '+b[4]+'，未据此认定上游修订。','','',b[3],key.join('/')];
  return [C[c].name+'国别核对',String(k),'原值修订',def.title+' · '+t,a[0],b[0],exactDelta(a[0],b[0]),b[1],'同一指标，来源版次 '+a[4]+' 至 '+b[4],String(k),a[3],b[3],key.join('/')]
 }
 if(db==='account_observation'){
  const id=key[4],def=termFor(id);
  return [c==='CHN'?'中国财政部':'美国财政部',String(k),'原值修订',def.title+' · '+t,a[0],b[0],exactDelta(a[0],b[0]),b[1],'同份报表同一字段变化，原因待核',String(k),a[3],b[3],key.join('/')]
 }
/*END_DOMESTIC*/ if(db==='reference'){
  const src=k==='XDC_USD'?'IMF ER':k==='EXR'?'ECB EXR':k==='NGDP_FY'?'WEO 工作簿':'WEO SDMX';
  return [src,t,a?'原值修订':'新增',c+' · '+k,a?.value??'',b.value,b.delta??'',key[4],a?'原因待核':'新增覆盖',a?t:'',a?.sha??'',b.sha,key.join('/')]
 }
 if(db==='fm')return ['FM',t,a?'原值修订':'新增',C[c].name+' · '+k,a?.value??'',b.value,b.delta??'','% GDP',a?'原因待核':'新增覆盖',a?t:'',a?.sha??'',b.sha,key.join('/')];
 if(db==='national'){
  const moved=a&&b&&a.period!==b.period;
  return [c==='cn'?'中国财政部':'美国财政部',b?.period||data.national.day,!a?'新列入':!b?'本期未列':moved?'跨期对照':'同一期间修订',metricLabel(k),a?.value??'',b?.value??'',b?.delta??'',t,moved?'不同报告期，同一口径':a&&b?'原因待核':'缺项不补零',a?.period||'',a?.sha||'',b?.sha||'',k]
 }
 const unit=db==='bilateral'?'USD':db==='observation'?C[c].meta[k].unit:db==='detail'?(/^(ia|il|ni|pa|pl|da|dl|fab)$/.test(t)?'USD':t==='NN'||t.startsWith('S1')?'十亿 '+C[c].currency:t==='wdi'?'% 收入':'% GDP'):'原表';
 const src=db==='detail'?(/^(ia|il|ni)$/.test(t)?'IIP':/^(pa|pl|da|dl|fab)$/.test(t)?'BOP':t==='NN'||t.startsWith('S1')?'OECD':t==='wdi'?'WDI':/^[HNG]$/.test(t)?'BIS':'GFS'):db==='bilateral'?(key[4]==='dipall'?'DIP':'PIP'):'WEO';
 const period=String(db==='observation'||db==='bilateral'?t:db==='detail'?k:'全期');
 const show=x=>x==null?'':x.filter(v=>v!=null&&v!=='').join(' · ');
 const delta=typeof a?.[0]==='string'&&typeof b?.[0]==='string'?exactDelta(a[0],b[0]):typeof a?.[0]==='number'&&typeof b?.[0]==='number'?Number((b[0]-a[0]).toPrecision(12)):'';
 return [src,period,a==null?'新增':a[0]===b[0]?'状态或范围':'原值修订',key.slice(1).join(' · '),show(a),show(b),delta,unit,a?'原因待核':'本版新增覆盖，未据此判定上游修订',a?period:'','','',key.join('/')]
 })
}
const filteredRevisions=rows=>rows.filter(r=>[0,1,2].every(i=>!q['rev'+i]||q['rev'+i]===r[i]));
function downloadRevisions(){
 const rows=filteredRevisions(revisionRows());
 saveCSV([['source','period','type','item','previous','current','delta','unit','note','prior_period','prior_sha256','current_sha256','key','prior_release','release_id'],...rows.map(r=>[...r,data.prior,data.release])],'revisions_'+(q.rev1||'all').replace(/[^0-9AQ-]/g,'_')+'_'+data.verified)
}
function revisionTable(){
 const entries=revisionRows(),names=['来源','期间','类型'];
 const list=filteredRevisions(entries),pages=Math.ceil(list.length/20),page=Math.max(1,Math.min(pages,Number.parseInt(q.revPage,10)||1));
 const prior=data.prior&&/^\/v\/[a-f0-9]{16}\/$/.test(location.pathname)&&/^[a-f0-9]{16}$/.test(data.prior)?'<a href="../'+data.prior+'/#page=sources">查看上一版</a>':'';
 const summary='<p>'+(data.prior?'前一版 '+esc(data.prior)+(entries.length?' · 本版有变更。':' · 数据无变化。')+' '+prior:'首次导入。')+'</p>';
 if(!entries.length)return summary;
 const ui=names.map((n,i)=>'<label>'+n+'<select data-set="rev'+i+'">'+options([['','全部'],...[...new Set(entries.map(r=>r[i]))].map(v=>[v,v])],q['rev'+i])+'</select></label>').join('');
 const controls='<div class="controls">'+ui+(pages>1?select('页码','revPage',Array.from({length:pages},(_,i)=>[i+1,(i+1)+' / '+pages]),page):'')+(list.length?'<button data-revisions>下载筛选结果（'+list.length+' 条）</button>':'')+'</div>';
 const periods=[...new Set(list.filter(r=>r[2]==='跨期对照').map(r=>r[9]+' → '+r[1]))];
 return summary+controls+(periods.length?'<p class="note">'+periods.map(esc).join('、')+'。变化量为本期减上期，类别和到期年分别汇总，不可重复相加。</p>':'')+
 (list.length?table([...names,'项目','上版','本版','变化量','单位','说明'],list.slice(20*(page-1),20*page).map(r=>r.slice(0,9).map(x=>esc(x===''?'—':x)))):'<p>当前范围没有修订记录。</p>')
}
function sourceTable(){
 return '<p>数据来自 IMF、BIS、OECD、欧洲央行、世界银行、中国财政部与美国财政部。由本站筛选样本、换算单位及复算，中文说明为非官方翻译。原始统计可在来源网站获取。不得将本站视为官方背书。</p>'+
 '<p>财政年度值取 IMF WEO，明细为 GFS 运营表和功能分类。IIP 为国际投资头寸，BOP 为交易。BIS 信贷中文说明为非官方翻译。OECD T720R_Q 为非合并金融表，TABLE9B 为非金融资产。</p>'+
 '<p>各机构的使用条款</p><div class="note-links"><a href="https://www.imf.org/en/About/copyright-and-terms">IMF</a><a href="https://data.bis.org/help/legal">BIS</a><a href="https://www.oecd.org/en/about/terms-conditions.html">OECD</a><a href="https://www.worldbank.org/ext/en/legal/terms-conditions/datasets">世界银行</a><a href="'+refTerms.ecb+'">欧洲央行</a></div>'+
 '<details><summary>展开官方请求与原件校验值</summary>'+table(['请求编号','原始地址','采集时间 UTC','SHA-256'],Object.entries(data.sources).map(([k,[url,h,at]])=>[esc(k),'<a href="'+esc(url)+'">'+esc(new URL(url).hostname)+'</a>',esc(at),esc(h)]))+'</details>'
}
function nationalPanel(){
 const n=data.national,labels={'Notes':'中期国债','Bonds':'长期国债','Bills Maturity Value':'短期国库券','Floating Rate Notes':'浮息国债','Inflation-Protected Securities':'通胀保值债券'};
 const peak=Math.max(...Object.values(n.by_year));
 const bands=table(['到期年','余额分布','十亿美元'],Object.entries(n.by_year).map(([year,x])=>[year,'<div class="scale" style="--z:0%;width:130px"><i style="width:'+x/peak*100+'%"></i></div>',fmt(x/1000)]));
 if(!['USA','CHN'].includes(q.c))return '';
 const item=q.c==='CHN'?'<section><h3>中国 · 地方一般债务决算</h3>'+table(['2025 年','亿元'],[['还本',fmt(n.principal,2)],['付息',fmt(n.interest,2)],['合计',fmt(n.service,2)]])+
 '<p>只计地方一般债务，不含地方专项债或中央债务。还本、付息是当期支出，不能直接当成年末余额。</p>'+sourceNote(data.sources.cn[0],'中国财政部 2025 年地方一般债务余额决算说明')+'</section>':'<section><h3>美国 · 市场化国债到期分布</h3><p>截至 '+esc(n.day)+'，复核 '+n.rows+' 行，按证券标识、到期日归并为 '+n.count+' 笔。仅列未到期且有逐券余额的证券。</p>'+
 table(['类别','十亿美元'],[...Object.entries(n.by_type).map(([k,x])=>[labels[k],fmt(x/1000)]),['五类合计',fmt(n.total/1000)]])+
 '<details><summary>展开按年到期余额</summary>'+bands+'</details><p>排除小计、已到期余额和无到期日的联邦融资银行条目。通胀保值债按报告余额，未来实际兑付额会变化。</p>'+sourceNote(data.sources.usfull[0],'US Treasury MSPD · Table 3')+'</section>';
 return panel('国别核对 · '+(q.c==='CHN'?'中国':'美国'),'<p>此项与一般政府的报告范围和时间不同。赤字与到期再融资须分开核算。</p><button data-national>下载本国专题明细</button>'+item)
}

function isLocal(){return location.protocol==='file:'||['127.0.0.1','localhost'].includes(location.hostname)}
function reportYears(){
 const field=q.page==='budget'?'fiscal_year':q.page==='balance'?'position':'trade';
 return Object.keys(books[q.c]).filter(y=>/^\d{4}$/.test(y)&&books[q.c][y].audit?.[field]).sort().reverse()
}
function supplement(c){
 const tips={CHN:'<a href="https://www.safe.gov.cn/safe/2026/0327/27298.html">外汇局 2025 年末</a>对外净资产 40,713 亿美元。<a href="https://www.stats.gov.cn/sj/sjjd/202302/t20230202_1895931.html">统计局编表说明</a>提供方法。仍缺同一时点覆盖全国的非金融资产总项和四部门金融表。',USA:'<a href="https://www.federalreserve.gov/releases/z1/">美联储 Z.1</a> 2026 年第三季度版有部门存量及历史数据。尚需核对 2024 年末各部门土地、固定资产、存货和覆盖范围，不能用住户净值代表全国。'};
/*DOMESTIC*/ if(c==='USA')tips[c]='美联储 Z.1 按本国口径计算净财富。政府土地等未计入，住户净值单列。';
 if(c==='CHN')tips[c]='外汇局对外头寸仅覆盖金融账户中的对外部分，尚缺同口径的全国非金融资产。';
 if(Object.hasOwn(statementNames,c))tips[c]=(tips[c]||'')+' <a class="acct-link" href="'+link({review:c,ry:'2024'})+'">核对'+C[c].name+'原表与差异 →</a>';
/*END_DOMESTIC*/ return (c in tips?'<p>'+tips[c]+'</p>':'')+'<p class="note">国家净财富试算 = 非金融资产 + 对外净头寸 × 年末汇率，统一为十亿本币。'+(c==='FRA'?'<a href="https://www.ecb.europa.eu/stats/exchange/eurofxref/shared/pdf/2024/12/20241231.pdf">ECB 2024 年末美元兑欧元取倒数</a>':'<a href="'+esc(data.sources.fx[0])+'">IMF ER 年末汇率</a>')+'。跨币种金额不可直接排名。</p>'
}
function budgetBars(v){
 const codes=['g1','gexp','gNLB'],bar=fiscalScale(codes.map(v));
 const labels=['收入','支出',v('gNLB')<0?'收支余额（赤字）':v('gNLB')>0?'收支余额（盈余）':'收支平衡'];
 return '<div class="fiscal-bars" role="group" aria-label="收入、支出和收支余额，同一比例">'+
  codes.map((k,i)=>'<div class="fiscal-line"><span>'+labels[i]+'</span><strong>'+fmt(v(k))+'% GDP</strong></div>'+bar(v(k))).join('')+
  '<p class="note">三项使用同一比例，竖线表示零。余额取自原表，显示值经四舍五入。</p></div>'
}
function holdingBar(x,max){return '<span class="holdbar" style="display:inline-block;background:'+colors[+(x<0)]+';height:9px;margin-right:6px;width:'+Math.min(76,76*Math.abs(x/(max||1)))+'px"></span>'}
function refKey(r){
 if(exportRows[0][0]==='reporter')return r[3];
 if(exportRows[0][2]!=='key')return 'vintage';
 const k=r[2];
 return ({H:'base/tc.zip',N:'base/tc.zip',G:'base/tc.zip',NN:'base/assets',wdi:'base/wb',f07:'base/cof3'})[k]||(k.startsWith('S1')?'base/oecd2':k)
}
function attribution(r,i){
 if(!i)return ['frequency','source_sha256','series_description','unit_scale','release_id','source_url','retrieved_utc','terms','processing'];
 const k=refKey(r),s=data.sources[k];
 const terms=k==='base/tc.zip'?'https://data.bis.org/help/legal':k==='base/wb'?'https://www.worldbank.org/ext/en/legal/terms-conditions/datasets':k==='base/assets'||k==='base/oecd2'?'https://www.oecd.org/en/about/terms-conditions.html':'https://www.imf.org/en/About/copyright-and-terms';
 const pair=exportRows[0][0]==='reporter',desc=pair?({pipall:'证券投资',bonds:'其中债务证券',dipall:'直接投资'})[k]:exportRows[0][2]==='key'?r[3]:r[3]||r[1];
 return [String(r[1]).includes('-Q')?'Q':'A',s[1],desc,pair?'USD / 1e9 = 十亿美元':k==='base/assets'||k==='base/oecd2'?'原表金额 × 10^(UNIT_MULT-9)':'按列示单位',data.release,s[0],s[2],terms,'非官方中文整理与换算，须保留署名并遵守原库条款，商业用途另核许可']
}
function tracePanel(){
 const pair=exportRows[0][0]==='reporter';
 const rows=exportRows.slice(1).filter(r=>!pair||r[0]===q.c).map(r=>{
 const k=refKey(r),source=data.sources[k],n=r[pair?7:9];
 return [pair?r[0]+' → '+r[1]:esc(r[3]),pair?r[2]:r[1],'<button class="num" data-ref="'+exportRows.indexOf(r)+'">'+esc(r[4]===''?'—':r[4])+'</button>',pair?'USD':esc(r[5]),pair?({private:'保密',zero:'报零',absent:'未找到记录',blank:'空白',value:'非零'})[r[5]]:esc([r[6],r[7]].filter(Boolean).join(' / ')||(n?'原表值':'无可用值')),'<a href="'+esc(source[0])+'">'+esc(k)+'</a>',n||'—',esc(source[2].slice(0,10))]
 });
 return panel('明细来源','<details><summary>查看'+(pair?'本报告方':'本页')+'原表位置与换算依据</summary><p>CSV 含表头，从第 2 行计数。世界银行按结果序号，OECD 按原表倍率换成十亿本币。P 为暂定，空值不作零。各版行号仅适用于对应原件。</p>'+table(['项目','期间','数值','单位','口径或标记','原表请求','行号','获取日'],rows)+'</details><a href="'+link({page:'sources'})+'">来源条款与校验值 →</a>')
}














// All displayed diagnostics and their CSV inputs refer to this sealed release.
const refTerms={
 imf:'https://www.imf.org/en/About/copyright-and-terms',
 ecb:'https://www.ecb.europa.eu/services/using-our-site/disclaimer/html/index.en.html'
};
function refHeaders(){
 return [['iso3','period','metric','label','value','unit','normalized','normalized_unit','frequency','locator','source','source_url','source_sha256','retrieved_utc','release_id','status','source_months','source_cutoff','scope','processing','terms','source_version']]
}
function basisRows(c,y){
 const a=C[c],r=a.denominator[y];
 if(!r)return [];
 const cur=a.currency,u='十亿 '+cur,meta=a.fy_meta;
 const rows=[...keys.slice(4), 'NGDP'].map((k,i)=>{
  const [x,n,v]=r.basis[k];
  return [c,y,k,i===4?'名义 GDP':fields[i],x,cur,v,u,'A',n,'IMF WEO SDMX',...data.sources[k],data.release,'独立复核','','',i===4?'现价 GDP':'一般政府 · S13','原值除以 10^9，供比率复核',refTerms.imf,'见原件哈希']
 });
 const raw=a.fy_raw[y];
 rows.push([c,y,'NGDP_FY','财年 GDP',raw,u,raw,u,'A','Countries!'+a.fy_gdp[y][1],'IMF WEO',...data.sources.vintage,data.release,
     a.fy_status[y],meta.months,meta.cutoff,'财年 GDP','原表已为十亿本币，按所列报告年复核',refTerms.imf,data.version]);
 return rows
}
function quoteRows(c){
 const {year,day,er,ecb}=data.reference,rows=[],cur=C[c]?.currency;
 if(!cur)return rows;
 if(er[c]){
  const [x,n]=er[c],unit=cur+'/USD';
  rows.push([c,year,'XDC_USD','期末本币兑美元',x,unit,x,unit,'A',n,'IMF ER',...data.sources.fx,data.release,'原表未标状态','','','年末 · EOP_RT','每美元折合本币，原值用于换算',refTerms.imf,'见原件哈希'])
 }
 if(c!=='FRA'&&!er[c])return rows;
 for(const code of (c==='FRA'?['USD']:[cur,'USD'])){
  const [x,n]=ecb[code],unit=code+'/EUR';
  rows.push([c,day,'EXR.D.'+code+'.EUR.SP00.A',code+' 每欧元报价',x,unit,x,unit,'D',n,'ECB EXR',...data.sources.ecb,data.release,'A','','','欧洲央行参考汇率',c==='FRA'?'1 ÷ 每欧元美元数':'仅作交叉核对，本币每欧元 ÷ 美元每欧元',refTerms.ecb,day])
 }
 return rows
}
function exportReference(kind){
 let list,name;
 if(kind==='gdp'){
  list=basisRows(q.c,q.y);name='gdp_'+q.c+'_'+q.y
 }else if(kind==='rates'){
  list=quoteRows(q.c);name='rates_'+q.c+'_'+data.reference.year
 }else if(kind==='all_gdp'){
  list=codes.flatMap(c=>Object.keys(C[c].denominator).map(y=>basisRows(c,y)).flat());
  name='gdp_all_2012_'+data.last
 }else if(kind==='all_rates'){
  list=codes.flatMap(quoteRows);name='rates_all_'+data.reference.year
 }else return;
 if(list.length)saveCSV([...refHeaders(),...list],name)
}
function referenceTable(header,rows){
 const head=header.map(t=>'<th scope="col" role="columnheader">'+esc(t)+'</th>').join('');
 const body=rows.map(row=>'<tr role="row">'+row.map((value,i)=>'<td role="cell">'+(i?'<span class="ref-key" aria-hidden="true">'+esc(header[i])+'</span>':'')+'<span class="ref-value">'+value+'</span></td>').join('')+'</tr>').join('');
 return '<div class="scroll" role="region" tabindex="0" aria-label="'+esc(header.join('、'))+'"><table role="table" aria-label="'+esc(header.join('、'))+'"><thead role="rowgroup"><tr role="row">'+head+'</tr></thead><tbody role="rowgroup">'+body+'</tbody></table></div>'
}
function inputTable(rows){
 return referenceTable(['输入','原值','单位','原件位置'],rows.map(r=>[esc(r[3]),esc(r[4]),esc(r[5]),
  '<a href="'+esc(r[11])+'">'+esc(r[10])+' · '+(String(r[9]).startsWith('Countries')?esc(r[9]):'第 '+r[9]+' 行')+'</a>']))
}
function denominatorPanel(c,y){
 const a=C[c],r=a.denominator[y],status=a.years[y]?.GGR?.[1];
 if(!r)return '<p class="note">GDP 分母复核从 2012 年开始。</p>';
 if(q.actual==='1'&&[...keys].some(k=>a.years[y]?.[k]?.[1]!=='实绩'))return '<p class="note">本年含非实绩或待核项目。取消“只看实绩”后可查阅分母复核。</p>';
 const m=a.meta.GGR.months,fy=a.fy_meta.months;
 const unit='十亿 '+a.currency;
 const matched=keys.slice(4).map((k,i)=>{
  const amt=+r.basis[k][2];
  return [fields[i],fmt(amt,6),fmt(amt*100/r.gdp,6),fmt(amt*100/r.fy,6),fmt(a.fm[y][i],6)]
 });
 const boxes=[['名义 GDP',r.gdp,+r.gap_exact],['财年 GDP',r.fy,+r.fy_gap_exact]].map(([title,val,gap])=>
   '<div><span>'+title+' · '+unit+'</span><strong>'+fmt(val,6)+'</strong><span>最大偏差 '+fmt(gap,6)+' 个百分点</span></div>').join('');
 const label='GDP 分母复核 · '+y+' 年';
 return '<details class="reference panel" data-gdp><summary>'+label+'</summary>'+
 '<p>两种算法都用同一组本币金额除以 GDP。下方偏差取四项比率与财政监测报告（FM）公布比率之差的最大绝对值。</p>'+
 '<div class="basis-pair">'+boxes+'</div><p class="'+(m!==fy?'hint':'note')+'">财政收入报告月份 '+esc(m||'未注明')+'，实绩边界 '+esc(a.meta.GGR.cutoff||'未注明')+'（'+esc(status)+'）。财年 GDP 行的报告月份为 '+esc(fy||'未注明')+'。'+(m!==fy?'原表月份不同。复算仅用于核对分母，不据此认定跨年实绩。':'复算不改变原有实绩标记。')+'</p>'+
 referenceTable(['项目','金额 · '+unit,'按名义 GDP (%)','按财年 GDP (%)','FM (%)'],matched)+
 '<h3>原表输入</h3><p class="note">SDMX 金额除以 10⁹ 后统一为十亿本币。工作簿保留单元格底层精度。点击位置可联网查阅原表。</p>'+
 inputTable(basisRows(c,y))+'<button data-reference="gdp">下载本年复核输入（6 条）</button></details>'
}
function ratePanel(c,b){
 const quotes=quoteRows(c);
 if(!quotes.length)return '';
 const cur=C[c].currency,e=data.reference.ecb,usd=e.USD[0],local=c==='FRA'?'1':e[cur][0];
 const alt=Number(local)/Number(usd);
 const caption=c==='FRA'?'采用欧洲央行（ECB）每欧元美元报价的倒数。':'主表采用 IMF ER 期末汇率。欧洲央行（ECB）同日参考报价只用于交叉核对。';
 return '<details class="reference" data-fx><summary>查看年末汇率与换算</summary>'+
 '<p>'+caption+'</p><p>基准换算为 1 USD = '+fmt(b.fx,9)+' '+cur+'。美元头寸乘以此汇率，再除以 10⁹ 得到十亿本币。</p>'+
 '<p>ECB '+esc(data.reference.day)+' · '+local+' ÷ '+usd+' ≈ '+fmt(alt,9)+' '+cur+'/USD。</p>'+
 (b.near_zero?'<p class="hint">净头寸绝对值不到对外总资产的 1%。改看绝对差与占总资产比例，合成值留待人工复核。</p>':'')+
 inputTable(quotes)+'<p class="note">报价按原方向列示，倒数及交叉汇率由本站计算。来源链接需联网。</p>'+
 '<button data-reference="rates">下载本国汇率输入（'+quotes.length+' 条）</button></details>'
}

/* Reader, registry and exported rows use the same immutable definition keys. */
const termColumns=['definition_id','indicator_zh','original_code','statistical_period','definition_scope','definition_unit','definition_zh','formula_zh','limits_zh','input_ids','method_url','formula_version'];
function termFor(key){
 const all=data.catalogue.items;
 return Object.hasOwn(all,key)?all[key]:null
}
function termValues(id){
 const d=termFor(id);if(!d)throw Error('找不到指标定义 '+id);
 return [id,d.title,d.code,d.period,d.scope,d.unit,d.meaning,d.formula,d.caution,d.inputs.join(' | '),
  d.references.map(code=>data.catalogue.books[code][1]).join(' | '),data.method_version]
}
function rowTerm(head,r){
 if(head[0]==='reporter')return r[3];
 if(head[2]==='key')return r[2];
 if(head[1]==='indicator')return r[1];
 if(head[3]==='indicator')return r[11];
 const metric=r[head.indexOf('metric')];
 if(!metric)throw Error('未能定位下载指标');
 if(/^by_(type|year)\//.test(metric))return metric.split('/')[0];
 if(metric.startsWith('EXR.'))return 'EXR';
 if(head.includes('normalized')&&keys.slice(4).includes(metric))return 'basis_'+metric;
 return metric
}
function describedRows(rows){
 const head=rows[0];
 if(head.includes('definition_id')||head.includes('prior_release'))return rows;
 return rows.map((r,i)=>[...r,...(i?termValues(rowTerm(head,r)):termColumns)])
}
function termHref(id='',reset=false){
 const changes={page:'sources',dict:'1',def:id};
 if(reset)Object.assign(changes,{topic:'',find:''});
 return link(changes)
}
function termSnippet(id){
 const d=termFor(id);
 if(!d)return '';
 return '<details class="inline-meaning"><summary>查看指标释义</summary><p><strong>'+esc(d.title)+'</strong> · '+esc(d.period)+'</p><p>'+esc(d.meaning)+'</p><p>'+esc(d.formula)+'</p><p class="note">'+esc(d.caution)+'</p><a href="'+termHref(id,true)+'">查看完整定义和依据</a></details>'
}
function compactTerm(id){
 const d=termFor(id);
 return '<a href="'+termHref(id)+'" class="term-token">'+esc(d.title)+'</a>'
}
function searchTerms(){
 const cat=data.catalogue;
 const folded=x=>String(x).normalize('NFKC').toLocaleLowerCase().replace(/[\s./_·%-]/g,'');
 const parts=q.find.trim().split(/\s+/).map(folded).filter(Boolean);
 const result=[];
 for(const [id,d] of Object.entries(cat.items)){
  if(q.topic&&q.topic!==d.section)continue;
  const main=folded([id,d.title,d.code].join('|')),alias=folded([d.book,...d.references,cat.sections[d.section],...d.references.map(k=>cat.books[k][0])].join(' '));
  const other=folded([d.scope,d.unit,d.meaning,d.formula,d.caution,...d.inputs].join(' '));
  if(!parts.every(p=>main.includes(p)||alias.includes(p)||other.includes(p)))continue;
  let rank=parts.reduce((score,p)=>score+(folded(id)===p||folded(d.code)===p||folded(d.title)===p?8:main.includes(p)?4:alias.includes(p)?2:1),0);
  result.push([id,rank])
 }
 return result.sort((a,b)=>b[1]-a[1]).map(([id])=>id)
}
function dictionaryRows(ids){
 const cat=data.catalogue,header=[...termColumns,'section','data_source','terms','request_ids','original_urls','sha256','retrieved_utc','release_id','catalogue_version'];
 return [header,...ids.map(id=>{
   const d=termFor(id),receipts=d.feeds.map(feed=>data.sources[feed]);
   return [...termValues(id),cat.sections[d.section],d.references.map(k=>cat.books[k][0]).join(' | '),
    [...new Set(d.references.map(k=>cat.books[k][2]))].join(' | '),d.feeds.join(' | '),
    ...[0,1,2].map(n=>receipts.map(r=>r[n]).join(' | ')),data.release,cat.version]
 })]
}
function termBody(id){
 const d=termFor(id),cat=data.catalogue;
 if(!d)return '';
 const list=Object.entries({[d.inputs.length?'计算编号':'原始代码']:d.inputs.length?id:d.code,'时间属性':d.period,'统计范围':d.scope,'单位':d.unit,'取值与计算':d.formula});
 const used=d.inputs.length?'<h3>参与计算</h3><div class="lookup-tokens">'+d.inputs.map(compactTerm).join('')+'</div>':'';
 const children=Object.keys(cat.items).filter(k=>cat.items[k].inputs.includes(id));
 const further=children.length?'<h3>用于计算</h3><div class="lookup-tokens">'+children.map(compactTerm).join('')+'</div>':'';
 const citation=d.references.map(k=>{
    const [title,href,terms]=cat.books[k];
    const license=terms.startsWith('https://')?'<a href="'+esc(terms)+'">使用条件</a>':'<span>'+esc(terms)+'</span>';
    return '<li><a href="'+esc(href)+'">'+esc(title)+'</a> '+license+'</li>'
 }).join('');
 const raw=d.feeds.map(k=>{
   const [url,hash,t]=data.sources[k];
   return '<li><a href="'+esc(url)+'">'+esc(k)+' · 原始请求</a><span>获取于 '+statusTime(t)+'（北京时间）</span><code>SHA-256 '+esc(hash)+'</code></li>'
 }).join('');
 return '<div class="term-page"><a class="term-back" href="'+termHref()+'">← 返回查询结果</a>'+
  '<div class="term-split">'+panel(esc(d.title),'<p class="note">'+esc(cat.sections[d.section])+' · '+esc(d.references.join(' / '))+(d.inputs.length?' · 本站计算':'')+'</p><p class="meaning">'+esc(d.meaning)+'</p>'+
   '<dl class="definition-pairs">'+list.map(([a,b])=>'<dt>'+esc(a)+'</dt><dd>'+esc(b)+'</dd>').join('')+'</dl>'+
   '<p class="hint"><strong>比较时注意　</strong>'+esc(d.caution)+'</p>'+used+further)+
  panel('定义依据与原件','<p class="note">中文释义由本站根据原表和方法文件整理。项目计算另列输入。查看外部网页或原件需要联网。</p><ul class="term-links">'+citation+'</ul>'+
   '<details><summary>原始请求与校验值（'+d.feeds.length+'）</summary><ul class="term-raw">'+raw+'</ul></details>')+'</div>'+
   '<p class="note">方法版 '+data.method_version+' · 定义编号 '+esc(id)+' · 数据版本 '+data.release+'</p></div>'
}
function resultHTML(ids){
 const cat=data.catalogue;
 if(!ids.length)return '<p class="empty">没有找到匹配的指标。可改用“债务”“利息”或“NIIP”查询。</p>';
 return '<ul class="term-results">'+ids.map(id=>{
   const d=termFor(id);
   return '<li><a href="'+termHref(id)+'" data-term-id="'+esc(id)+'"><span><strong>'+esc(d.title)+'</strong><small>'+esc(cat.sections[d.section])+' · '+esc(d.inputs.length?'项目计算':d.book)+' · '+esc(d.period)+'</small></span><span class="term-code">'+esc(d.inputs.length?id:d.code)+'</span><b aria-hidden="true">›</b></a></li>'
 }).join('')+'</ul>'
}

function termGuide(compact=false){
 const groups=[
  ['收入与发债','发债增加融资，不增加财政收入。需要比较债务压力时，还要核对政府层级、计价方法和报告年度。',['GGR','GGXWDG','GGXWDG/GGR']],
  ['持仓与交易','持仓记录期末余额。交易记录一段时间的净发生额。价格与汇率波动也会影响期末余额。',['pipall','trade_p','unexplained_usd']],
  ['资产与净额','同一笔债权可能同时记作另一部门的负债。合并观察时，应先核对部门金融净额。',['four_total','ni','NN']]
 ];
 return (compact?'<details class="term-guide compact-guide"><summary>容易混淆的口径</summary>':'<aside class="panel term-guide wide-guide"><h2>容易混淆的口径</h2>')+groups.map(([title,msg,ids])=>'<section><h3>'+title+'</h3><p>'+msg+'</p><div class="guide-links">'+ids.map(i=>'<a data-related="'+esc(i)+'" href="'+termHref(i)+'">'+esc(termFor(i).title)+' →</a>').join('')+'</div></section>').join('')+(compact?'</details>':'</aside>')
}
function glossaryView(){
 const cat=data.catalogue,ids=q.def?[q.def]:searchTerms();
 exportRows=dictionaryRows(ids);
 const home=heading('来源与修订　 /　 数据与方法','指标释义');
 if(q.def)return home+termBody(q.def);
 const optionsAll=[['','全部主题'],...Object.entries(cat.sections)];
 return home+'<a class="term-back" href="'+link({dict:''})+'">← 返回来源与修订</a>'+
 '<div class="term-split"><section class="panel term-panel"><form role="search" id="term-form" aria-label="查找指标">'+
 '<label for="term-search">名称或代码<input type="search" id="term-search" spellcheck="false" maxlength="60" autocomplete="off" value="'+esc(q.find)+'" placeholder="例如 总债务、NIIP、利息"></label>'+
 '<label for="term-topic">主题<select id="term-topic">'+options(optionsAll,q.topic)+'</select></label>'+
 '<button type="button" id="term-clear">清除筛选</button></form>'+termGuide(true)+
 '<div class="term-count"><strong role="status" id="term-count">找到 '+ids.length+' 项</strong><span class="note">按空格组合关键词。下载仅含当前结果。</span></div>'+
 '<div id="term-list">'+resultHTML(ids)+'</div></section>'+termGuide()+'</div>'
}
function filterTerms(clear=false){
 const input=$('#term-search'),topic=$('#term-topic');
 if(!input||!topic)return;
 if(clear){input.value=topic.value='';input.focus()}
 q.find=input.value.slice(0,60);q.topic=topic.value;
 const ids=searchTerms();
 exportRows=dictionaryRows(ids);
 $('#term-list').innerHTML=resultHTML(ids);
 for(const el of document.querySelectorAll('[data-related]'))el.href=termHref(el.dataset.related);
 $('#term-count').textContent='找到 '+ids.length+' 项';
 $('[data-export]').disabled=!ids.length;
 try{history.replaceState(null,'',link())}catch{location.replace(link())}
}
/*DOMESTIC*/
const accountNames={cn:'中国四本预算',gg:'中国广义政府',us:'美国联邦财政'};
function validAccounts(f){
 const a=f.accounts,cat=f.catalogue.items,num=x=>typeof x==='string'&&/^-?\d{1,17}(\.\d{1,2})?$/.test(x);
 if(a?.version!==1||a.rows?.length!==135||a.checks?.length!==64)return false;
 const seen=new Set(),all=new Set();
 for(const r of a.rows){
  const id=[r.metric,r.year,r.edition].join('/');
  if(seen.has(id)||!num(r.value)||!cat[r.metric]?.feeds.includes(r.file)||cat[r.metric].unit!==r.unit||
    !['USA','CHN'].includes(r.iso3)||r.iso3!==(r.metric.startsWith('us_')?'USA':'CHN')||
    !Number.isInteger(r.year)||r.year<2021||r.year>2026||
    ![r.period_start,r.period_end,r.edition].every(t=>/^\d{4}-\d\d-\d\d$/.test(t)&&Number.isFinite(Date.parse(t)))||
    ![r.original_label,r.locator,r.status].every(t=>typeof t==='string'&&t.length))return false;
  all.add(r.metric);seen.add(id)
 }
 return all.size===89&&a.checks.every(r=>[r.left,r.right,r.delta,r.tolerance].every(num)&&Math.abs(+r.delta)<=+r.tolerance)
}
function accountNav(){
 const choices=[['','一般政府'],['cn','中国决算'],['gg','广义政府'],['us','美国联邦']];
 return '<div class="acct-nav" role="group" aria-label="预算口径">'+choices.filter(([k])=>!k||(q.c==='CHN'?(k==='cn'||k==='gg'):q.c==='USA'&&k==='us')).map(([k,t])=>{
  const selected=k===(q.accounts||'');
  return '<a '+(selected?'aria-current="page" ':'')+'data-book="'+k+'" href="'+link({accounts:k,c:k==='us'?'USA':k?'CHN':q.c,ay:k==='us'&&q.accounts==='us'?q.ay:'2025'})+'">'+t+'</a>'
 }).join('')+'</div>'
}
function accountTitle(){
 return accountNames[q.accounts]+' · '+(q.accounts==='us'?'FY '+q.ay:q.accounts==='gg'?'2021–2025 年':'2025 年')
}
function acctDisplay(r){
 return r.unit==='美元'?fmt(+r.value/1e9,3):fmt(+r.value,r.unit==='百万美元'||r.status==='月报累计'?0:2)
}
function acctScaledUnit(r){return r.unit==='美元'?'十亿美元':r.unit}
function acctDrawer(i){
 const r=data.accounts.rows[i],m=termFor(r.metric),source=data.sources[r.file],citation=data.catalogue.books[m.book];
 const vals={'统计口径':m.scope,'报告期':r.period_start===r.period_end?r.period_start:r.period_start+' 至 '+r.period_end,
   [r.iso3==='USA'?'报表截至日':'来源发布日期']:r.edition,'原表位置':r.locator,'项目原文':r.original_label,'原始金额':r.value+' '+r.unit,
   '加工说明':m.formula,'使用限制':m.caution,'获取时间（北京时间）':beijing(source[2]),'原件 SHA-256':source[1],'本站发布 ID':data.release};
 if(r.iso3==='USA')vals['上游发布日期']='接口未列明';
 detail.classList.remove('sheet');
 detail.innerHTML='<div class="row"><h2 id="drawerTitle">'+esc(m.title)+'</h2><button onclick="this.closest(\'dialog\').close()">关闭</button></div>'+
  '<p>'+esc(citation[0])+' · '+esc(r.status)+'</p><div class="big">'+esc(acctDisplay(r))+' '+esc(acctScaledUnit(r))+'</div>'+
  '<dl>'+Object.entries(vals).map(([k,s])=>'<dt>'+k+'</dt><dd>'+esc(s)+'</dd>').join('')+'</dl>'+
  '<a href="'+esc(source[0])+'">打开官方原表</a>'+termSnippet(r.metric);
 detail.showModal()
}
function accountExport(rows){
 const cols=['iso3','period','metric','label','value','unit','currency','unit_multiplier','frequency','period_start','period_end','scope','status','original_label','locator','source_version','source_url','source_sha256','retrieved_utc','release_id','source_name','terms','processing','display_unit','display_value','account_method'];
 return [cols,...rows.map(r=>{
  const d=termFor(r.metric),b=data.catalogue.books[d.book];
  return [r.iso3,r.year,r.metric,d.title,r.value,r.unit,r.iso3==='USA'?'USD':'CNY',({'亿元人民币':8,'十亿元人民币':9,'美元':0,'百万美元':6})[r.unit],
   'A',r.period_start,r.period_end,d.scope,r.status,r.original_label,r.locator,r.edition,...data.sources[r.file],data.release,
   b[0],b[2],d.formula,acctScaledUnit(r),acctDisplay(r),'A2-national-v1']
 })]
}
function accountPage(){
 const us=q.accounts==='us',gg=q.accounts==='gg',yr=us?+q.ay:2025,cc=us?'USA':'CHN',rows=data.accounts.rows;
 const subset=rows.filter(r=>r.iso3===cc&&(us?r.year===yr:gg?r.file==='acct_cn_ggo':r.year===2025));
 exportRows=accountExport(subset);
 const find=(k,year=yr,edition=year)=>rows.find(r=>r.metric===(us?'us_':'cn_')+k&&r.year===year&&(!us||+r.edition.slice(0,4)===edition));
 function val(k,y,e){return +find(k,y,e).value}
 function pointBtn(k,y,e){
  const r=find(k,y,e),id=rows.indexOf(r),v=acctDisplay(r);
  return '<button class="num acct-num'+(+r.value<0?' minus':'')+'" data-acct="'+id+'" data-field="'+r.metric+'" aria-label="'+
   esc([termFor(r.metric).title,r.year+' 年',r.status,v,acctScaledUnit(r),'查看来源'].join(' '))+'">'+esc(v)+'</button>'
 }
 const entry=(k,y,e)=>pointBtn(k,y,e);
 function line(label,k,y,e){return '<div class="acct-line"><span>'+label+'</span>'+entry(k,y,e)+'</div>'}
 function pairs(p){return p.map(([label,key])=>line(label,key)).join('')}
 const fold=(title,text)=>'<details class="acct-fold"><summary>'+title+'</summary>'+text+'</details>';
 const hint=text=>'<p class="note">'+text+'</p>';
 const note=text=>'<p>'+text+'</p>';
 function comparison(){
  const p=point(cc,'2025',2,'money');
  let text=us?'美国联邦报表覆盖上年 10 月至当年 9 月。国际主表还覆盖州和地方政府，并按自然年统计。':'广义政府年表合并四本预算，剔除内部重复项和土地使用权出让收入。国际主表有自己的编制范围与发布时间。';
  const local=us?entry('balance',2025):entry('ggo_balance');
  const unit=us?'十亿美元':'十亿元人民币';
  return panel('同为 2025 年，为什么余额不同',table(['来源',unit,'范围'],[[us?'美国财政部':'中国财政部',local,us?'联邦财年':'广义政府 · 自然年'],['IMF 世界经济展望',p.x===null?'—':value(p),'一般政府 · 自然年 · '+esc(p.status)]])+
   note(text+' 两组数值仅供核对。没有逐项调节表，无法把差额归到具体科目。')+
   '<a class="acct-link" href="'+link({page:'country',c:cc,y:'2025',m:'2',u:'money',actual:'0'})+'">查 2025 年一般政府收支余额 →</a>')
 }
 function bars(entries,unit){
  const max=Math.max(...entries.flatMap(([,a,b,y])=>[val(a,y),val(b,y)]));
  const dynamic=entries.every(([n,a,b,y])=>y)?plot20(['收入','支出'].map((name,j)=>({name,rows:entries.map(z=>({t:String(z[3]),x:val(z[1+j],z[3]),unit,status:'公布值'}))})),'年度收入与支出','bar'):categories20('预算项目',unit,entries.flatMap(([name,a,b,y])=>[[name+' · 收入',val(a,y)],[name+' · 支出',val(b,y)]]));
  return dynamic+'<details><summary>原表金额和来源</summary><div class="acct-bars"><div class="acct-key"><span>收入</span><span>支出</span><span>'+unit+'</span></div>'+
   entries.map(([name,a,b,y])=>'<div class="acct-pair"><strong>'+name+'</strong>'+[a,b].map((k,i)=>
    '<div class="acct-track"><i aria-hidden="true" style="width:'+(100*val(k,y)/max).toFixed(4)+'%"></i></div>'+entry(k,y)).join('')+'</div>').join('')+'</div>'+
   fold('查看收支数据表',table(['项目','收入','支出'],entries.map(([name,a,b,y])=>[name,entry(a,y),entry(b,y)])))+'</details>'
 }
 const headingBar=heading('预算与融资　 /　 国别原表',accountTitle())+accountNav();
 const meta=hint('点击金额查看原表、精度和统计范围。下载含当前专题的 '+subset.length+' 条记录，保留各表原单位。国际主表可在经济体页另行下载。');
 const unit='亿元人民币';
 const more='<a class="acct-link" href="'+link({accounts:'gg',c:'CHN'})+'">查看广义政府五年收支 →</a>';
 const empty=txt=>'<p class="hint">'+txt+'</p>';
 const money=(x,n=2)=>fmt(x,n);
 const pairDiff=(k,h)=>money(+exactDelta(find(h).value,find(k).value));
 const calc=(plus,minus)=>money(Number(plus.reduce((a,k)=>a+Math.round(val(k)*100),0)-minus.reduce((a,k)=>a+Math.round(val(k)*100),0))/100);
 const bridge=()=>panel('融资需求还缺什么',note('简化融资需求等于到期本金减收支余额。余额已包含当期利息，不能再加一次。现金变动和金融资产交易需要单列。')+
  empty(us?'本页没有覆盖全体联邦债务的到期本金和再融资分类。国债兑付含滚动交易，不能据此计算融资需求。':'债券月报只覆盖地方债券，一般公共预算赤字覆盖全国。缺少同一范围的到期本金和余额，融资需求暂不计算。'));

 if(!us&&!gg){
  const ledgers=[['一般公共预算','general_r','general_x'],['政府性基金','fund_r','fund_x'],['国有资本经营','capital_r','capital_x'],['社会保险基金','social_r','social_x']];
  const chart=panel('四本预算的当年收入与支出',bars(ledgers,unit)+
   note('一般公共预算支出比当年收入多 '+pairDiff('general_x','general_r')+' 亿元。调入、结转与基金补充也参与赤字核算。')+
   hint('所有条形从零开始，使用同一尺度。四本预算之间有资金往来，不能把四组数字简单相加。'));
  const recap=panel('一般公共预算赤字', '<div class="acct-big">'+entry('deficit')+'<span>亿元</span></div>'+
   pairs([['当年支出','general_x'],['＋ 补充稳定调节基金','general_save'],['− 当年收入','general_r'],['− 调入与使用结转结余','general_in']])+
   note('上面四项相抵，所得赤字与决算表一致。这里赤字列为正数。')+
   fold('对照 3 月执行报告与 9 月决算',table(['亿元','执行报告','决算','决算减执行'],[['收入','exec_r','general_r'],['支出','exec_x','general_x'],['调入及结转','exec_in','general_in'],['补充基金','exec_save','general_save'],['赤字','exec_deficit','deficit']].map(([label,a,b])=>[label,entry(a),entry(b),pairDiff(b,a)]))+
    note('两个版本的支出和调节项目有变化，赤字保持一致。这里比较两个编报阶段，尚未逐项认定变化原因。')));
  const other=panel('其余三本预算如何对账',
   fold('政府性基金 · 债务收入和上年结转',pairs([['当年收入','fund_r'],['＋ 超长期特别国债','fund_long'],['＋ 金融机构注资特别国债','fund_bank'],['＋ 地方专项债务收入','fund_special'],['＋ 上年结转','fund_open'],['− 支出','fund_x'],['＝ 结余','fund_balance']])+
   hint('进入基金预算的地方专项债务收入只覆盖部分发行。'))+
   fold('国有资本经营 · 调出和下年结转',pairs([['当年收入','capital_r'],['＋ 上年结转','capital_open'],['− 支出','capital_x'],['− 调出资金','capital_transfer'],['＝ 结转下年','capital_close']]))+
   fold('社会保险基金 · 当年与累计结余',pairs([['当年收入','social_r'],['− 支出','social_x'],['＝ 本年结余','social_balance'],['年末滚存结余','social_close']])+hint('年末滚存结余是历年累积存量。'))+hint('金额单位为亿元人民币。每个等式均按决算列单独核对。'));
  const inside=panel('哪些资金需要抵消',
   pairs([['中央国有资本经营预算调出','central_out'],['一般公共预算收到同一笔','center_capital']])+
   note('跨预算转账只改变资金所在的账本。中央一般公共预算收到的这笔钱，在国有资本经营预算中也有记录。')+
   fold('中央调入与对地方转移',pairs([['从稳定调节基金调入','center_buffer'],['加上上述转入后合计','center_in'],['一般公共预算对地方转移','transfer_general'],['政府性基金对地方转移','transfer_fund'],['国有资本经营对地方转移','transfer_capital']])+hint('中央列支、地方收到的转移，在合并中央与地方时应抵消。'))+
   fold('社保补贴与土地出让',pairs([['社保基金财政补贴收入','social_subsidy'],['国有土地使用权出让金收入','land']])+note('财政补贴也有对应的预算支出。土地使用权出让属于资产交易，财政部在广义政府收入中剔除。'))+more);
  const debtRow=(title,key)=>[title,...['open','gross','paid','interest','close'].map(k=>entry(key+'_'+k)),calc([key+'_gross'],[key+'_paid'])];
  const debt=panel('中央与地方债务 · 亿元人民币',
   table(['债务范围','上年末','本年发行','偿还本金','付息','本年末','发行减还本'],[debtRow('中央国债','debt'),debtRow('地方一般','local'),debtRow('地方专项','special')])+
   note('地方一般债务发行含中央转贷。中央国债包含外币债务，年末余额比“年初＋发行−还本”多 '+calc(['debt_close','debt_paid'],['debt_open','debt_gross'])+' 亿元。')+
   fold('核对国债内外债与地方一般债',table(['中央国债','上年末','本年发行','偿还本金','付息','本年末','发行减还本'],[debtRow('内债','internal'),debtRow('外债','external')])+
    note('差额集中在外债。财政部在表注 4 列出汇率变动和实际提款数与预算数的差异，未逐项分摊。分项付息合计与预算付息相差 '+calc(['internal_interest','external_interest'],['debt_interest'])+' 亿元。')+
    pairs([['地方一般债券发行','local_bond'],['＋ 中央转贷','local_loan'],['＝ 地方一般债务发行','local_gross']]))+
   hint('发行减还本只衡量这两项交易的净额。到期结构和中央再融资用途尚无完整核对。'));
  const financing=panel('地方债券 · 1 至 12 月累计',
   pairs([['新增债券','bond_new'],['＋ 再融资债券','bond_refi'],['＝ 发行合计','bond_gross']])+
   '<h3>到期本金如何偿还</h3>'+pairs([['发行再融资债券偿还','bond_roll'],['＋ 财政资金等偿还','bond_cash'],['＝ 到期偿还本金','bond_due'],['另列当年付息','bond_interest']])+
   note('再融资债券发行总额与用于偿还当年到期本金的金额不同。月报按亿元取整，只统计地方政府债券。'));
  const closing=panel('广义政府口径 · 十亿元人民币',pairs([['合并后收入','ggo_r'],['合并后支出','ggo_x'],['收支差额','ggo_balance']])+
   fold('融资按境内外拆分',pairs([['国内融资','domestic'],['国外融资','foreign'],['融资合计','ggo_finance']])+hint('财政部该表不含到期债券偿还数据。融资不能直接与收支差额相抵。'))+more);
  return headingBar+'<div class="acct"><div class="grid">'+chart+recap+'</div>'+meta+'<div class="grid">'+other+inside+'</div>'+debt+
    '<div class="grid">'+financing+'<div class="stack">'+closing+bridge()+'</div></div>'+comparison()+'</div>'
 }
 if(gg){
  const years=Array.from(new Set(subset.map(r=>r.year))).sort((a,b)=>b-a);
  const trends=years.map(y=>[y+' 年','ggo_r','ggo_x',y]);
  const chart=panel('合并后的收入和支出',bars(trends,'十亿元人民币')+
   note('2025 年收支差额为 '+acctDisplay(find('ggo_balance'))+' 十亿元，较 2024 年变化 '+money(+exactDelta(find('ggo_balance',2024).value,find('ggo_balance').value))+' 十亿元。'));
  const balances=panel('财政部公布的收支差额',years.map(y=>line(y+' 年','ggo_balance',y)).join('')+
   note('单位为十亿元人民币。收入和支出已按年度合并，负数表示支出超过收入。')+
   hint('2021 年和 2023 年，用已公布的收入减支出，与表列差额相差 0.01 十亿元，保留官方差额。')+
   '<a class="acct-link" href="'+link({accounts:'cn'})+'">返回四本预算和转移支付 →</a>');
  const borrowing=panel('国内和国外融资 · 十亿元人民币',table(['年份','国内融资','国外融资','融资合计'],years.map(y=>[y+' 年',entry('domestic',y),entry('foreign',y),entry('ggo_finance',y)]))+
   note('本表依照数据公布特殊标准（SDDS）列报，融资数据不含到期债券偿还。合并时剔除内部往来和国有土地使用权出让收入。')+
   '<a class="acct-link" href="'+esc(data.sources.acct_cn_ggo[0])+'">中国财政部 · 广义政府运行表及表注</a>');
  return headingBar+'<div class="acct"><div class="grid">'+chart+balances+'</div>'+meta+'<div class="grid">'+borrowing+comparison()+'</div></div>'
 }

 const choose='<div class="row acct-period">'+tabs('ay',[['2025','FY 2025'],['2026','FY 2026']])+'<span>联邦财年　'+(yr-1)+' 年 10 月至 '+yr+' 年 9 月</span></div>';
 const revenue=panel('联邦收支 · 十亿美元',bars([['联邦合计','receipts','outlays']],'十亿美元')+
   '<div class="acct-big"><span>收支余额</span>'+entry('balance')+'</div>'+
   note('本财年联邦支出超过收入 '+money(-val('balance')/1e9,3)+' 十亿美元。收支包括预算内和预算外部分。')+
   line('财政部国债利息毛额','gross_interest')+hint('利息毛额来自财政月报表 3。净利息口径另计，不能再把利息加到赤字上。'));
 const deficit=panel('联邦赤字如何融资',
   pairs([['向公众借款净额','public'],['＋ 营运现金减少额','cash'],['＋ 其他融资','other'],['＝ 融资合计','financing']])+
   note('金额单位为十亿美元。现金增加记为负数。三项相加与月报表 6 的融资合计一致，金额与收支余额相反。')+
   hint('向公众借款净额来自月报表 2，已扣除相应偿还。'));
 const date=yr+' 年 9 月 30 日';
 const daily=panel('发行和兑付毛额 · 百万美元',
   table(['财政日报累计','发行','兑付'],[['表 III-B 引用合计',entry('issue'),entry('redemption')],['其中政府账户调整',entry('issue_internal'),entry('redemption_internal')],['表 III-A 逐项加总',entry('issue_detail'),entry('redemption_detail')]])+
   note('截至 '+date+'。这些毛额包含政府账户交易和短期证券滚动。政府账户交易是向现金基础调整时的扣减项。')+
   hint('日报按百万美元取整。表 III-A 发行明细加总与表 III-B 合计相差 '+money(val('issue_detail')-val('issue'),0)+' 百万美元。逐券到期余额另见一般政府视图底部，日期为 '+esc(data.national.day)+'。')+
   '<a class="acct-link" data-mspd-jump href="'+link({accounts:'',c:'USA',part:'debt'})+'">查看美国市场化国债到期分布 →</a>');
 let cross='';
 if(yr===2025){
  const delta=k=>exactDelta(find(k,2025,2025).value,find(k,2025,2026).value);
  const list=[['收入','receipts'],['支出','outlays'],['收支余额','balance'],['融资总额','financing'],['向公众借款','public'],['营运现金','cash'],['其他融资','other'],['国债利息毛额','gross_interest']];
  const editionTable=panel('同一个财年，两次披露',
  note('2026 年 9 月月报的上年同期栏显示，FY 2025 赤字比 2025 年 9 月月报多 '+money(+delta('financing'))+' 美元。')+
  table(['FY 2025','2025 年月报 · 十亿美元','2026 年同期栏 · 十亿美元','后次减前次 · 美元'],list.map(([name,k])=>[name,entry(k,2025,2025),entry(k,2025,2026),money(+delta(k))]))+
  hint('差额按原始美元值相减，展示值经过舍入。两次披露都是历史报表，本页主图保留当年 9 月版本。上游未在这些字段中说明原因。'));
  cross=editionTable+comparison()
 }else{
  cross=panel('同年对照的范围',note('本专题已核对 FY 2026 联邦财政月报和财政日报。年度主表与另一份财年同期披露暂未纳入本期核对。')+
   '<a class="acct-link" href="'+link({ay:'2025'})+'">查看 FY 2025 的两次披露 →</a>')
 }
 return headingBar+'<div class="acct">'+choose+'<div class="grid">'+revenue+deficit+'</div>'+meta+'<div class="grid">'+daily+bridge()+'</div>'+cross+'</div>'
}
/*END_DOMESTIC*/
function validCatalogue(rows){
 const cat=rows.catalogue;
 if(cat?.version!==1||!['GGR','GGXWDG','GGXWDG/GGR','pipall','trade_p','unexplained_usd','four_total','ni','NN'].every(k=>cat.items?.[k]))return false;
 const safeURL=u=>typeof u==='string'&&u.startsWith('https://')&&new URL(u).protocol==='https:';
 return Object.entries(cat.items).every(([k,d])=>/^[A-Za-z0-9_./]+$/.test(k)&&
   ['title','meaning','scope','period','unit','code','caution','formula'].every(a=>typeof d[a]==='string'&&d[a].trim())&&
   Object.hasOwn(cat.sections,d.section)&&d.references.length&&d.references.every(b=>safeURL(cat.books[b][1]))&&
   d.inputs.every(i=>i!==k&&Object.hasOwn(cat.items,i))&&
   d.feeds.length&&d.feeds.every(f=>safeURL(rows.sources[f][0])&&/^[a-f0-9]{64}$/.test(rows.sources[f][1])))
}
/*DOMESTIC*/
const statementNames={CHN:'中国 · 对外净资产',USA:'美国 · 净财富构成',GBR:'英国 · 国民净财富',FRA:'法国 · 两套净额'};
const statementYears={CHN:Array.from({length:22},(_,i)=>String(2025-i)),USA:['2025','2024','2023'],GBR:['2024'],FRA:['2024']};
function validStatements(f){
 const a=f.statements,cat=f.catalogue.items,num=x=>typeof x==='string'&&/^-?\d{1,14}(\.\d{1,18})?$/.test(x);
 if(a?.version!==2||!Array.isArray(a.rows)||!Array.isArray(a.checks))return false;
 const matched=a.rows.filter(r=>['ev_uk_bb','ev_uk_pb'].includes(r.file));
 const years=[...new Set(matched.map(r=>r.year))].sort((x,y)=>y-x);
 if(years.length<3||years.some((y,i)=>!Number.isInteger(y)||y!==2022+years.length-i)||
  matched.length!==16*years.length||a.rows.length!==219+matched.length||a.checks.length!==64+6*years.length||
  new Set(matched.map(r=>r.edition)).size!==1)return false;
 const byCountry={...statementYears,GBR:years.map(String)};
 const seen=new Set(),coverage={},terms=new Set();
 for(const r of a.rows){
  const id=[r.file,r.year,r.metric].join('/');
  if(seen.has(id)||!num(r.value)||!Object.hasOwn(statementYears,r.iso3)||!Number.isInteger(r.year)||!byCountry[r.iso3].includes(String(r.year))||
    !cat[r.metric]?.feeds.includes(r.file)||cat[r.metric].unit!==r.unit||!f.sources?.[r.file]||
    !r.metric.startsWith(({USA:'fed_',CHN:'safe_',FRA:'insee_',GBR:'ons_'})[r.iso3])||
    r.period_start!==r.year+'-12-31'||r.period_end!==r.period_start||!/^\d{4}-\d\d-\d\d$/.test(r.edition)||
    !Number.isFinite(Date.parse(r.edition))||r.edition<=r.period_end||![r.original_label,r.locator,r.status].every(x=>typeof x==='string'&&x.trim()))return false;
  seen.add(id);terms.add(r.metric);
  const k=r.iso3+r.year;coverage[k]=(coverage[k]||0)+1
 }
 if(!years.every(y=>{
   const m=matched.filter(t=>t.year===y),d=Object.fromEntries(m.map(t=>[t.metric,+t.value]));
   const b=k=>d['ons_bb_'+k],p=k=>d['ons_pb_'+k];
   return m.length===16&&m.every(r=>r.iso3==='GBR'&&r.unit==='百万英镑'&&Number.isSafeInteger(+r.value))&&
    b('land')>=0&&b('land')<=b('other')&&b('gold')>=0&&b('gold')===p('gold')&&p('ia')>0&&
    [b('nn')-b('produced')-b('other'),b('worth')-b('nn')-b('s1'),b('s1')-b('fa')+b('fl'),
     b('s2')-b('s2a')+b('s2l'),p('iip')-p('ia')+p('il')].every(n=>Math.abs(n)<=1.5)
 }))return false;
 const valid=terms.size===73&&Object.entries(byCountry).every(([c,years])=>years.every(y=>coverage[c+y]===({USA:31,FRA:12,GBR:y==='2024'?36:16,CHN:+y>=2024?7:4})[c]))&&
  a.checks.every(r=>[r.left,r.right,r.delta,r.tolerance].every(num)&&Math.abs(+r.delta)<=+r.tolerance&&Math.abs(+r.left-+r.right-r.delta)<1e-7);
 if(valid)statementYears.GBR=byCountry.GBR;
 return valid
}
function annualReturn(c,year){
 const available=Object.keys(books[c]).filter(y=>books[c][y].audit?.position)
  .sort((u,v)=>Math.abs(+u-year)-Math.abs(+v-year)||+v-+u);
 if(!available.length)return null;
 const fy=available[0],quarter=fy+'-Q4';
 const fields={review:'',c,fy,quarter};
 if(books[c][quarter]?.financial)fields.sheet=quarter;
 return {fy,href:link(fields),reason:fy===String(year)?'':'本表未收录 '+year+' 年国际投资头寸。'}
}
function statementNav(){
 const choices=[['','部门表'],...Object.keys(statementNames).map(c=>[c,C[c].name])];
 return '<div class="acct-nav st-nav" role="group" aria-label="部门与国别核对">'+choices.map(([k,t])=>{
  const active=k===(q.review||'');
  if(!k&&q.review){
   const dest=annualReturn(q.c,q.ry);
   if(dest)return '<a data-review="" href="'+dest.href+'">部门表'+(dest.reason?' · '+dest.fy+' 年':'')+'</a>'
  }
  return '<a '+(active?'aria-current="page" ':'')+'data-review="'+k+'" href="'+link({review:k,c:k||q.c,ry:active?q.ry:'2024',fy:q.ry||q.fy||'2024'})+'">'+t+'</a>'
 }).join('')+'</div>'
}
function statementTitle(){return statementNames[q.review]+' · '+q.ry+' 年末'}
function statementBook(r){return data.catalogue.books[r.file==='ev_uk_2026'?'ONS_2026':termFor(r.metric).book]}
function stValue(r){return +r.value/(r.iso3==='GBR'?1000:1)}
function stDisplay(r){return fmt(stValue(r),r.iso3==='USA'?1:r.status==='首发公告'?0:r.iso3==='CHN'?2:3)}
function stUnit(r){return r.iso3==='GBR'?'十亿英镑':r.unit}
function statementDrawer(i){
 const r=data.statements.rows[i],m=termFor(r.metric),source=data.sources[r.file],b=statementBook(r);
 const vals={'统计口径':m.scope,'对应时点':r.period_end,'原表版次日期':r.edition,'原表位置':r.locator,'原文或代码':r.original_label,
  '原始金额':r.value+' '+r.unit,'加工说明':m.formula,'使用限制':m.caution,'获取时间（北京时间）':beijing(source[2]),'原件 SHA-256':source[1],'本站发布 ID':data.release};
 detail.classList.remove('sheet');
 detail.innerHTML='<div class="row"><h2 id="drawerTitle">'+esc(m.title)+'</h2><button onclick="this.closest(\'dialog\').close()">关闭</button></div>'+
  '<p>'+esc(b[0])+' · '+esc(r.status)+'</p><div class="big">'+esc(stDisplay(r))+' '+esc(stUnit(r))+'</div>'+
  '<dl>'+Object.entries(vals).map(([k,s])=>'<dt>'+k+'</dt><dd>'+esc(s)+'</dd>').join('')+'</dl>'+
  '<a href="'+esc(source[0])+'">打开官方原表（需联网）</a>'+termSnippet(r.metric);
 detail.showModal()
}
function statementExport(rows){
 const cols=['iso3','period','metric','label','value','unit','currency','unit_multiplier','frequency','period_start','period_end','scope','status','original_label','locator','source_version','source_url','source_sha256','retrieved_utc','release_id','source_name','terms','processing','display_unit','display_value','statement_method','source_id'];
 return [cols,...rows.map(r=>{
  const d=termFor(r.metric),b=statementBook(r);
  return [r.iso3,r.year,r.metric,d.title,r.value,r.unit,({GBR:'GBP',FRA:'EUR'})[r.iso3]||'USD',({USA:9,CHN:8,FRA:9,GBR:6})[r.iso3],
   'A',r.period_start,r.period_end,d.scope,r.status,r.original_label,r.locator,r.edition,...data.sources[r.file],data.release,
   b[0],b[2],d.formula,stUnit(r),stDisplay(r),'B2-evidence-v2',r.file]
 })]
}

// Year-end reconciliation uses one calendar year and the corresponding Q4 stock.
const matchCodes=['CAN','GBR','FRA','JPN','KOR','MEX'];
const matchLevels=['net_S11','net_S12','net_S13','net_S1M','four_total','net_S1','financial_gap','niip_local','abs_gap','ratio','asset_gap','wealth_preview'];
function matchLink(c,show=true){
 return link({page:'balance',c,match:show?'2024':'',review:'',fy:'2024',sheet:'2024-Q4',quarter:'2024-Q4'})
}
function validMatches(rows){
 const finite=x=>typeof x==='string'&&/^-?\d{1,18}(\.\d{1,65})?$/.test(x)&&Number.isFinite(+x);
 const close=(x,y)=>Number.isFinite(y)&&Math.abs(+x-y)<=1e-9*Math.max(1,Math.abs(y));
 if(!rows||!Object.entries(rows).every(([c,periods])=>Object.entries(periods).every(([period,d])=>{
  const allowed=matchCodes.includes(c)&&period==='2024';
  return allowed===Object.hasOwn(d,'year_end')&&allowed===Object.hasOwn(d,'year_inputs')
 })))return false;
 return matchCodes.every(c=>{
  const a=rows[c]?.['2024'],s=rows[c]?.['2024-Q4'],f=s?.financial,r=a?.reconcile,y=a?.year_end;
  if(!r||!y||!f?.ok||!a.audit?.position||a.ia?.[0]<=0||!a.NN||!finite(a.NN[4])||
   Object.keys(y).length!==matchLevels.length||!matchLevels.every(k=>finite(y[k])||y[k]===null&&['ratio','wealth_preview'].includes(k)))return false;
  const src=a.year_inputs;
  const inputs=[...Object.keys(org).flatMap(k=>[k+'A',k+'L']),'NN','ia','il','ni'];
  if(!src||Object.keys(src).length!==inputs.length||!inputs.every(k=>{
    const r=(k.startsWith('S1')?s:a)[k],raw=src[k];
    if(!r||!finite(r[4])||!Array.isArray(raw)||raw.length!==4||typeof raw[0]!=='string'||!/^[-]?\d+(?:\.\d+)?(?:[Ee][+-]?\d{1,2})?$/.test(raw[0]))return false;
    const [orig,unit,mult,scale]=raw;
    return k==='NN'||k.startsWith('S1')?unit===C[c].currency&&unit===r[1]&&['0','3','6','9'].includes(mult)&&scale===''&&close(r[4],+orig*10**(+mult-9)):
      unit==='USD'&&mult===''&&['0','3','6','9'].includes(scale)&&+r[4]===+orig
  }))return false;
  const near=Math.abs(a.ni[0])<.01*a.ia[0],pass=!near&&r.ratio!=null&&r.ratio<=.1;
  return r.near_zero===near&&Object.keys(org).every(k=>close(y['net_'+k],+f.net[k]))&&
   close(y.four_total,+f.total)&&close(y.financial_gap,+f.gap)&&close(y.niip_local,r.niip)&&close(y.abs_gap,r.abs_gap)&&
   close(y.asset_gap,r.asset_gap)&&(near?y.ratio===null:y.ratio!==null&&close(y.ratio,r.ratio))&&
   (pass?y.wealth_preview!==null&&close(y.wealth_preview,a.NN[0]+r.niip):y.wealth_preview===null)
 })
}
function matchInputs(c){
 const s=books[c],rows=[];
 const gather=(period,k,label,book,u)=>{
  const a=s[period][k];
  rows.push([c,period,k,label,a[4],u,a[1],a[2],book,a[3],data.verified])
 };
 const unit='十亿 '+C[c].currency;
 for(const [k,name] of Object.entries(org)){
  gather('2024-Q4',k+'A',name+'金融资产','OECD T720R_Q',unit);
  gather('2024-Q4',k+'L',name+'金融负债','OECD T720R_Q',unit)
 }
 for(const [k,label] of Object.entries({ia:'对外总资产',il:'对外总负债',ni:'公布对外净头寸'}))gather('2024',k,label,'IMF IIP','USD');
 gather('2024','NN','非金融资产','OECD TABLE9B',unit);
 return rows
}
function matchSource(r){
 const src=books[q.c]['2024'].year_inputs[r[2]],file=refKey(r),receipt=data.sources[file];
 const [raw,unit,mult,scale]=src;
 const note=mult!==''?'原表数值 '+esc(raw)+' × 10<sup>'+mult+'−9</sup> = '+esc(r[4])+' 十亿 '+unit+
  '。原表 UNIT_MULT 为 '+mult+'。':'原表数值 '+esc(raw)+' USD。IMF 已列美元全额，SCALE 为 '+scale+'，不再乘以倍率。';
 return '<div class="match-source"><h3>从原表到核对表</h3><p>'+note+'</p><p class="note">原件 SHA-256　'+esc(receipt[1])+'</p></div>'
}
function matchFormula(c,k){
 const y=books[c]['2024'].year_end,rate=c==='FRA'?'EXR.D.USD.EUR.SP00.A':'XDC_USD';
 const deps=({niip_local:['ni',rate],asset_gap:['abs_gap','ia',rate]})[k]||termFor(k).inputs;
 const title=termFor(k).title;
 const args=deps.map(t=>{
  if(Object.hasOwn(y,t))return [t,termFor(t).title,y[t],'十亿 '+C[c].currency];
  const r=matchInputs(c).find(r=>r[2]===t)||quoteRows(c).find(r=>r[2]===t);
  return [t,r[3],r[4],r[5]]
 });
 const unit=['ratio','asset_gap'].includes(k)?'%':'十亿 '+C[c].currency;
 let note=termFor(k).formula;
 if(k==='niip_local')note='已公布的美元净头寸'+(c==='FRA'?' ÷ 每欧元兑美元数':' × 每美元本币数')+' ÷ 10⁹';
 if(k==='asset_gap')note='两套净额的绝对差 ÷ 折合十亿本币的对外总资产 × 100%';
 return {title,unit,args,note}
}
function matchReason(c,k){
 const a=books[c]['2024'],v=a.year_end[k];
 if(v==null)return a.reconcile.near_zero?'净头寸接近零，改看绝对差和占对外资产比例':'差异率超过 0.1%，暂停合成';
 if(k==='wealth_preview')return a.NN[2]==='P'?'内部试算，非金融资产暂定':'内部试算，待复核';
 return '复算'
}
function matchRows(list){
 const rows=[['iso3','period','metric','label','value','unit','kind','status','basis','source','source_id','locator','source_url',
  'source_sha256','retrieved_utc','release_id','operands_used','method','terms','source_value','source_unit','source_unit_mult','source_scale']];
 for(const c of list){
  const a=books[c]['2024'];
  for(const r of matchInputs(c)){
   const k=r[2].startsWith('S1')?'base/oecd2':r[2]==='NN'?'base/assets':r[2];
   rows.push([...r.slice(0,6),'source',r[7]||'公布值',r[6],r[8],k,r[9],...data.sources[k],data.release,'',
    k.startsWith('base/')?'原表金额 × 10^(UNIT_MULT−9)':'美元原值',
    k.startsWith('base/')?'https://www.oecd.org/en/about/terms-conditions.html':refTerms.imf,...a.year_inputs[r[2]]])
  }
  for(const r of quoteRows(c)){
   const f=r[2]==='XDC_USD'?'fx':'ecb';
   rows.push([...r.slice(0,6),'source',r[15],r[18],r[10],f,r[9],...data.sources[f],data.release,'',r[19],r[20],r[4],r[5],f==='ecb'?'0':'',f==='fx'?'0':''])
  }
  for(const k of matchLevels){
   const f=matchFormula(c,k),status=matchReason(c,k);
   const period=k.startsWith('net_')||['financial_gap','four_total'].includes(k)?'2024-Q4':'2024';
   rows.push([c,period,k,f.title,a.year_end[k]??'',f.unit,'calculation',status,'2024-12-31','本机复核','','','','','',data.release,
     f.args.map(r=>r[0]).join(' | '),f.note,'仅限本机复核，按同经济体及版本查输入原件','','','',''])
  }
 }
 return rows
}
function exportMatch(all){
 if(!isLocal()||!q.match)return;
 saveCSV(matchRows(all?matchCodes:[q.c]),'year_end_'+(all?'six':q.c)+'_2024')
}
function showMatch(k){
 if(!q.match||!matchLevels.includes(k)||!isLocal())return;
 const a=books[q.c]['2024'],v=a.year_end[k];
 if(v==null)return;
 const {title,unit,args,note}=matchFormula(q.c,k);
 detail.classList.remove('sheet');
 detail.innerHTML='<div class="row"><h2 id="drawerTitle">'+esc(title)+'</h2><button data-dismiss>关闭</button></div>'+
  '<p>'+C[q.c].name+' · 2024 年末 · '+esc(matchReason(q.c,k))+'</p><p>'+esc(note)+'</p>'+
  '<strong class="match-raw">'+esc(v)+' '+unit+'</strong><h3>计算用到的数值</h3>'+
  '<dl class="match-inputs">'+args.map(([m,l,x,u])=>'<div><dt>'+esc(l)+' · '+esc(m)+'</dt><dd>'+esc(x)+' '+esc(u)+'</dd></div>').join('')+'</dl>'+
  '<p class="note">核算保留十进制计算结果。显示位数不代表原表精度。输入和计算项可在同一份下载中按指标编号核对。</p>'+
  termSnippet(k)+'<p class="note">发布 ID　'+data.release+'</p>';
 detail.querySelector('[data-dismiss]').onclick=()=>detail.close();detail.showModal()
}
function matchSummary(c){
 const y=books[c]['2024'].year_end;
 const num=(k,n=4)=>{
  if(y[k]==null)return '—';
  const text=fmt(+y[k],n);
  return '<button class="num" data-calc="'+k+'" aria-label="'+esc(termFor(k).title+' '+text+' 查看计算')+'">'+text+'</button>'
 };
 const money='十亿 '+C[c].currency;
 const a=books[c]['2024'],small=a.reconcile.near_zero,ok=y.wealth_preview!=null;
 const pair=(label,amount,highlight=false)=>'<div'+(highlight?' class="match-total"':'')+'><dt>'+label+'</dt><dd>'+amount+'</dd></div>';
 const title=small?'净头寸接近零':ok?'仅供本机试算':'两套净额差异较大';
 const hint=small?'差额约为 '+fmt(+y.abs_gap*1000,2)+' 百万 '+C[c].currency+'。净头寸绝对值占对外总资产 '+fmt(100*Math.abs(a.ni[0])/a.ia[0],4)+'%，低于 1%。只列绝对差和占总资产比例，等待人工复核。':
  ok?'差异率在 0.1% 以内，仍需核实两表的范围、估值及发布时间。':'差异率超过 0.1%，需继续核对原表版本、覆盖范围和估值。';
 const summary='<section class="panel match-hero"><div class="row"><h2>两项净额相差多少？</h2><span>'+money+'</span></div>'+
  '<dl class="match-pair">'+pair('全经济净金融资产',num('net_S1'))+pair('折合本币的对外净头寸',num('niip_local'))+pair('绝对差',num('abs_gap',6),true)+'</dl>'+
  '<p class="match-verdict"><strong>'+title+'</strong>　'+hint+'</p>'+
  '<div class="match-share">'+(small?'':'<span>差额占净头寸绝对值 '+num('ratio',8)+'%</span>')+'<span>差额占对外资产 '+num('asset_gap',8)+'%</span></div></section>';
 const sectors=Object.entries(org).slice(0,4),limit=Math.max(...sectors.map(([k])=>Math.abs(+y['net_'+k])),1);
 const bars=sectors.map(([k,t])=>{
  const x=+y['net_'+k],w=Math.abs(x)*50/limit;
  return '<div class="match-sector"><span>'+t+'</span><div class="scale" aria-hidden="true" style="--z:50%"><i class="'+(x<0?'neg':'')+
   '" style="left:'+(x<0?50-w:50)+'%;width:'+w+'%"></i></div>'+num('net_'+k)+'</div>'
 }).join('');
 const finance=panel('四部门金融净额','<p class="note">2024 年第四季度末 · '+money+'。零线左侧为负，右侧为正。</p>'+
  '<div class="match-sectors" aria-label="各部门资产减负债" role="group">'+bars+'</div>'+
  '<dl class="match-ledger">'+pair('四部门合计',num('four_total'),true)+pair('全经济总项',num('net_S1'))+pair('部门合计减总项',num('financial_gap'))+'</dl>'+
  '<p class="note">一笔由住户持有的本国国债，既是住户资产，也是政府负债。汇总净额后这两项抵消。部门合计与总项允许的绝对差为 0.0011。</p>'+
  '<details><summary>核对各部门的资产与负债</summary>'+table(['部门','金融资产','金融负债'],Object.entries(org).map(([k,t])=>[t,...['A','L'].map(side=>refValue(k+side,fmt(books[c]['2024-Q4'][k+side][0],4)))]))+'</details>');
 const iip=panel('从美元换算到本币','<p class="note">国际投资头寸 · 2024 年末。点击数字可查来源和算法。</p>'+
  '<dl class="match-ledger">'+[['对外总资产','ia'],['对外总负债','il'],['公布净头寸','ni']].map(([l,k])=>pair(l+' · 十亿美元',refValue(k,fmt(a[k][0]/1e9,4)))).join('')+
  pair('1 美元折合 '+C[c].currency,fmt(a.reconcile.fx,9))+pair('净头寸 · '+money,num('niip_local'),true)+'</dl>'+ratePanel(c,a.reconcile));
 const wealth=panel('能否试算国家净财富？','<p class="note">2024 年末 · '+money+'。非金融资产使用全经济总项，不再加计其中的土地或对外资产里的储备。</p>'+
  '<dl class="match-ledger">'+pair('非金融资产'+(a.NN[2]==='P'?' · 暂定':''),refValue('NN',fmt(a.NN[0],4)))+
  (ok?pair('加对外净头寸',num('niip_local'))+pair('本机试算',num('wealth_preview'),true):'')+'</dl>'+
  '<p class="hint">'+(ok?(a.NN[2]==='P'?'非金融资产为暂定值。':'')+'未通过发布复核。':esc(matchReason(c,'wealth_preview'))+'，隐藏合成净财富。')+'</p>'+
  (c==='GBR'||c==='FRA'?'<a class="acct-link" href="'+link({review:c,ry:'2024',match:''})+'">查看'+C[c].name+'本国原表 →</a>':''));
 return summary+'<div class="grid match-panels">'+finance+'<div class="stack">'+iip+wealth+'</div></div>'
}
function matchPage(){
 initRows();exportRows.push(...matchInputs(q.c));
 const back=matchLink(q.c,false);
 return heading('资产负债　 /　 2024 年末',C[q.c].name+' · 年末核对')+
  '<div class="controls match-controls">'+select('经济体','c',matchCodes.map(c=>[c,C[c].name]))+
  '<a class="acct-link" data-end-back href="'+back+'">查看同季部门表 →</a></div>'+
  '<div class="annual-match">'+matchSummary(q.c)+reviewGrid(true)+
  '<p class="note match-note">下载包括原始金额、倍率、汇率和计算项。指标编号可用来查找公式输入。暂停试算的项目只列原因，数值留空。不同货币不能直接比较金额。</p></div>'
}

function reviewGrid(focused=false){
 const rows=Object.entries(books).filter(([c,s])=>s['2024']?.reconcile).map(([c,s])=>{
  const r=s['2024'].reconcile;
  const decision=r.near_zero?'净额接近零，人工复核':r.ratio===null||r.ratio>.1?'差异较大，暂停合成':s['2024'].NN[2]==='P'?'仅试算，非金融资产暂定':'仅试算，待复核';
  return ['<a class="acct-link" data-paired="'+c+'" '+(focused&&c===q.c?'aria-current="page" ':'')+'href="'+matchLink(c,focused)+'">'+C[c].name+'</a>',C[c].currency,
    fmt(r.s1,4),fmt(r.niip,4),fmt(r.abs_gap,4),r.near_zero?'改看总资产':fmt(r.ratio,6)+'%',fmt(r.asset_gap,7)+'%',decision]
 });
 return panel('六国净额核对 · 2024 年末','<p>金额单位为十亿本币，点击经济体查看'+(focused?'核对过程':'同年部门分项')+'。各币种之间不按金额排序。</p>'+
  table(['经济体','币种','金融净额','对外净头寸','绝对差','差额占净头寸','差额占对外资产','核对结果'],rows)+
  '<p class="note">先核对全经济金融资产减负债，再对照按期末汇率折算的对外净头寸。绝对差占净头寸绝对值超过 0.1% 时暂停合成。净头寸绝对值低于对外资产的 1% 时，改看绝对差和总资产占比，保留人工复核。</p>',focused?'<button data-six-download>下载六国核对表</button>':'')
}
function statementPage(){
 const c=q.review,y=+q.ry,s=books[c][y],r=s?.reconcile,all=data.statements.rows,rows=all.filter(r=>r.iso3===c&&r.year===y);
 exportRows=statementExport(rows);
 const unit=stUnit(rows[0]),years=statementYears[c],choose=years.length>1?select('年末','ry',years.map(t=>[t,t+' 年'])):'<strong>2024 年末</strong>';
 const top=heading('资产负债　 /　 国别核对','<span class="st-title">'+statementNames[c].replace(' · ','')+' <span>'+q.ry+' 年末</span></span>')+statementNav()+
  '<div class="acct st"><div class="row acct-period">'+choose+'<span>单位　'+unit+'　·　本机核对</span></div>';
 const lookup=(key,file)=>rows.find(r=>r.metric===key&&(!file||r.file==='ev_'+file));
 const value=(k,f)=>stValue(lookup(k,f));
 const entry=r=>'<button class="num acct-num'+(+r.value<0?' minus':'')+'" data-evidence="'+all.indexOf(r)+'" data-field="'+r.metric+'" aria-label="'+
  esc([termFor(r.metric).title,r.year+' 年',r.status,stDisplay(r),stUnit(r),'查看来源'].join(' '))+'">'+esc(stDisplay(r))+'</button>';
 const line=(name,k,f)=>'<div class="acct-line"><span>'+name+'</span>'+entry(lookup(k,f))+'</div>';
 const big=(label,content)=>'<div class="acct-big"><span>'+label+'</span>'+content+'</div>';
 const note=t=>'<p class="note">'+t+'</p>',warning=t=>'<p class="hint">'+t+'</p>';
 const dest=annualReturn(c,y);
 const back=dest?(dest.reason?'<p class="note">'+dest.reason+'下方链接已标出可查看的最近年份。</p>':'')+
  '<a class="acct-link" data-return-period="'+dest.fy+'" href="'+dest.href+'">查看'+C[c].name+' '+dest.fy+' 年部门表与国际投资头寸 →</a>'+
  (s?.year_end?'<br><a class="acct-link" data-end-review href="'+matchLink(c)+'">查看 2024 年末两套净额的计算过程 →</a>':''):'';
 const footer=panel('逐项核对 · '+rows.length+' 条原值',
  note('点击金额核对原文、单位、位置与来源。下载仅含当前国家、当前年末的 '+rows.length+' 条国别原值，不含其他来源的对照数与计算差额。')+
  '<details class="acct-fold"><summary>展开全部项目与原表位置</summary>'+
  table(['指标','版次','原表位置',unit],rows.map(p=>[esc(termFor(p.metric).title),esc(p.status)+'<br>'+p.edition,esc(p.locator),entry(p)]))+'</details>'+back)+'</div>';
 function bars(points){
  const vals=points.map(p=>typeof p[1]==='number'?p[1]:stValue(p[1])),min=Math.min(0,...vals),max=Math.max(0,...vals),scale=100/(max-min||1);
  const item=points.find(z=>typeof z[1]!=='number');
  return categories20('项目对照',item?stUnit(item[1]):'本表单位',points.map(([name],i)=>[name,vals[i]]))+'<details><summary>核对原表</summary><div class="st-bars"  style="--zero:'+(-min*scale)+'%">'+points.map(([label,p],i)=>{
   const n=vals[i];
   return '<div class="st-mark"><span>'+label+'</span><div class="st-axis" aria-hidden="true"><i class="'+(n<0?'neg':'pos')+'" style="left:'+((Math.min(n,0)-min)*scale)+'%;width:'+(Math.abs(n)*scale)+'%"></i></div>'+
    (typeof p==='number'?'<strong>'+fmt(n,4)+'</strong>':entry(p))+'</div>'
  }).join('')+'</div></details>'
 }
 const join=(a,b)=>'<div class="grid">'+a+b+'</div>';

 if(c==='USA'){
  const g=number=>lookup('fed_'+number);
  const chart=panel('七项相加得到美国净财富',big('美联储 Z.1',entry(g(1)))+
   bars([['住户及非营利机构',g(2)],['非金融非公司企业',g(7)],['金融非公司企业',g(12)],['境内公司',g(13)],['联邦政府',g(16)],['州与地方政府',g(20)],['对外净金融债权',g(24)]])+
   note('上方六项为非金融资产，最后一项是净债权。竖线表示零，负值向左。小额项目的柱宽可能不足一个像素，请核对金额。分项与合计按原表保留一位小数。'));
  const limits=panel('住户净值单列',line('住户及非营利机构净值','fed_34')+line('本表另列消费耐用品','fed_6')+
   warning('住户净值已包含金融资产与负债。把它再加进上面的七项会重复计算。')+
   '<p>美联储用股票市值等权益项目间接估计公司非金融资产。联邦、州和地方政府项目均未包含土地等非生产性资产。这里保留美国原表口径，不加入六国可比试算。</p>'+
   note('来源为 2026 年第三季度版 S1.b，仅取 2023–2025 年末列。季度存量不相加。'));
  const abroad=panel('对外净债权怎么算',line('美国对外金融债权','fed_25')+line('减去外国对美金融债权','fed_28')+line('对外净金融债权','fed_24')+
    (s?.ni?'<p>IMF 同年末对外净头寸为 '+fmt(s.ni[0]/1e9,3)+' 十亿美元。两套口径相差 '+fmt(Math.abs(value('fed_24')-s.ni[0]/1e9),3)+' 十亿美元，估值与统计范围尚待对齐。</p>':'')+back);
  return top+join(chart,limits)+abroad+footer
 }
 if(c==='CHN'){
  const older=lookup('safe_first_net'),net=lookup('safe_net');
  const positions=panel('中国持有多少对外净资产',big('对外净头寸',entry(net))+
   bars([['对外资产',lookup('safe_assets')],['对外负债',lookup('safe_liabilities')],['资产中的储备',lookup('safe_reserves')]])+
   note('对外净头寸为对外资产减负债。储备资产已含在对外资产内。')+
   (s?.ni?'<p>同年末 IMF 净头寸折合 '+fmt(s.ni[0]/1e8,2)+' 亿美元，按未舍入数比较'+(Math.abs(s.ni[0]-value('safe_net')*1e8)<1?'相差不到 1 美元。':'相差 '+fmt(Math.abs(s.ni[0]/1e8-value('safe_net')),4)+' 亿美元。')+'</p>':''));
  const difference=older?Math.round(value('safe_net'))-value('safe_first_net'):null;
  const changes=panel(older?'同一年末的两次披露':'这一年采用时间序列',
    (older?line('首发公告 · '+older.edition,'safe_first_net')+line('时间序列 · '+net.edition,'safe_net')+
     big('按整数比较','<strong>'+(difference===0?'一致':(difference>0?'+':'')+fmt(difference,0)+' 亿美元')+'</strong>')+
     note('按首发公告精度将后期数四舍五入，再减首发数。差值反映统计修订，不计入跨境交易。'):
     '<p>当前收录的首发公告限于 2024 和 2025 年末。此前各年仅列时间序列，不能据此断言历史值未曾修订。</p>')+
    warning('外汇局统计居民与非居民间的金融资产和负债。全国非金融资产、土地等存量仍需另行核对，暂不计算中国净财富。'));
  const history=all.filter(t=>t.metric==='safe_net'),peak=Math.max(1,...history.map(t=>Math.abs(+t.value)));
  const trend=panel('对外净头寸 · 2004–2025 年末',
   plot20([{name:'对外净头寸',rows:history.map(t=>({t:String(t.year),x:stValue(t),unit:stUnit(t),status:(+t.year===2015?'统计断点 · ':'')+t.status,kind:+t.year<2015?'旧口径':'第六版'}))}],'年末对外净头寸','bar')+'<div class="st-history"  aria-label="选择年份查看对外净头寸" role="group">'+history.map(t=>
    '<a class="st-year" href="'+link({ry:t.year})+'" '+(t.year===y?'aria-current="true" ':'')+'aria-label="'+t.year+' 年 '+stDisplay(t)+' 亿美元"><i aria-hidden="true" style="height:'+(Math.abs(+t.value)*100/peak)+'%"></i><span>'+t.year+'</span></a>'
   ).join('')+'</div>'+note('按年选取，柱高表示年末净头寸。2015 年起按第六版手册列报，2017 年末起部分贸易信贷数据修订，跨期比较须留意口径。')+
   '<details class="acct-fold"><summary>查看完整年度数值</summary>'+table(['年末','对外净头寸（亿美元）'],history.map(t=>[t.year,entry(t)]))+'</details>');
  return top+join(positions,changes)+trend+footer
 }
 if(c==='GBR'){
  const bb=k=>lookup('ons_bb_'+k),pb=k=>lookup('ons_pb_'+k);
  const bn=k=>+bb(k).value,pn=k=>+pb(k).value;
  const gap=bn('s1')-pn('iip'),assets=pn('ia'),share=100*Math.abs(pn('iip'))/assets;
  const signed=n=>(n>0?'＋':'')+fmt(n,0);
  const sourceDate=bb('worth').edition,both=y===2024;
  const gridTable=(heads,lines)=>'<div class="uk-book">'+table(heads,lines.map(row=>row.map((cell,i)=>
   i?'<span class="uk-col" aria-hidden="true">'+esc(heads[i])+'</span>'+cell:cell)))+'</div>';
  const worth=panel('英国统计局 · 全经济净财富',
   big('蓝皮书 B.90',entry(bb('worth')))+
   line('非金融资产','ons_bb_nn')+line('加上金融净额','ons_bb_s1')+
   note('英国统计局直接公布的年末估计。两项组成用于同表核验。')+'<h3>非金融资产包括什么</h3>'+
   '<div class="uk-split" role="group" aria-label="非金融资产构成">'+
    line('生产资产','ons_bb_produced')+line('非生产资产','ons_bb_other')+line('其中土地','ons_bb_land')+
   '</div>'+note('土地已含在非生产资产中。版次 '+sourceDate+'。'));
  const points=both?[['2025 年表',lookup('ons_nbs_net','uk_2025')],['2026 初步年表',lookup('ons_nbs_net','uk_2026')],['英国经济账户',lookup('ons_s1')]]:[];
  points.push(['蓝皮书 · 金融净额',bb('s1')],['粉皮书 · 对外头寸',pb('iip')]);
  const chart=panel('金融净额与对外头寸',
   bars(points)+note('均为 '+y+' 年末值，竖线标出零。两部年鉴同日发布。')+
   big('同日两表绝对差','<strong>'+fmt(Math.abs(gap),0)+' 百万英镑</strong>')+
   '<p>差额占对外资产 '+fmt(100*Math.abs(gap)/assets,8)+'%，净头寸绝对值占对外资产 '+fmt(share,4)+'%。</p>'+
   warning(share<1?'净头寸占比低于 1%，须人工复核。跨库净财富试算仍留空。':'只列官方估计。跨库试算仍须核对年份、范围和汇率。'));
  // All four terms use integer millions from the same paired edition.
  const tail=bn('s1')+bn('s2a')-bn('s2l')-bn('gold');
  const asset=bn('s2l')+bn('gold')-pn('ia');
  const debt=pn('il')-bn('s2a');
  const residual=pn('ia')-pn('il')-pn('iip');
  const row=(name,n,formula)=>'<div><dt>'+name+'</dt><dd><strong>'+signed(n)+'</strong><span>'+formula+'</span></dd></div>';
  const byTool=panel('两套原表怎样对上',
   '<p>英国的对外资产对应境外部门的负债。货币黄金没有境外发行方，核对时单列。两张表都已计入这笔黄金。</p>'+
   gridTable(['年末口径','资产','负债','净额','货币黄金'],[
    ['蓝皮书 · 全经济',...['fa','fl','s1','gold'].map(k=>entry(bb(k)))],
    ['蓝皮书 · 境外部门',...['s2a','s2l','s2'].map(k=>entry(bb(k))),'不适用'],
    ['粉皮书 · 对外头寸',...['ia','il','iip','gold'].map(k=>entry(pb(k)))]])+
   '<h3>差额拆分 · 百万英镑</h3>'+
   '<dl class="uk-formula">'+[
    row('部门合计的余差',tail,'全经济金融净额 ＋ 境外资产 − 境外负债 − 货币黄金'),
    row('对外资产端',asset,'境外负债 ＋ 货币黄金 − 对外资产'),
    row('对外负债端',debt,'对外负债 − 境外资产'),
    row('粉皮书表内余差',residual,'对外资产 − 对外负债 − 公布净头寸'),
    row('四项合计',gap,'全经济金融净额 − 公布净头寸')].join('')+'</dl>'+ 
   note('正数表示该项抬高差额，负数表示拉低差额。表内等式只能定位差异，尚不能确认成因。'));
  let editions='';
  if(both){
   const nbs=(k,f)=>lookup('ons_nbs_'+k,'uk_'+f);
   const vintage=panel('2024 年末的非金融资产',
    gridTable(['项目','2025 年表','2026 初步年表','蓝皮书'],[['生产资产','produced'],['非生产资产','other'],['其中土地','land'],['合计','nn']].map(([label,k])=>
     [label,entry(nbs(k,'2025')),entry(nbs(k,'2026')),entry(bb(k))]))+
    note('三次公布日期依次为 '+nbs('nn','2025').edition+'、'+nbs('nn','2026').edition+' 和 '+sourceDate+'。')+
    '<p>蓝皮书比 2025 年表'+(bn('nn')>=+nbs('nn','2025').value?'多 ':'少 ')+fmt(Math.abs(bn('nn')-nbs('nn','2025').value)/1000,3)+' 十亿英镑。OECD 同年末非金融资产为 '+fmt(s.NN[0],3)+' 十亿英镑。</p>');
   const cross=panel('其他来源的 2024 年末净额',
    gridTable(['口径','资产','负债','净额'],[['经济账户','ons_fa','ons_fl','ons_s1'],['年鉴序列','ons_ia','ons_il','ons_iip']].map(([l,...ks])=>[l,...ks.map(k=>entry(lookup(k)))]))+
    note('英国经济账户为 '+lookup('ons_s1').edition+' 版，年鉴单序列为 '+lookup('ons_iip').edition+' 版。单序列与整表取自同一机构。')+
    '<p>OECD 全经济净额 '+fmt(r.s1,3)+'，IMF 净头寸折算为 '+fmt(r.niip,3)+' 十亿英镑。跨库判定与英国官方公布值分开。</p>');
   editions=join(vintage,cross)
  }
  return top+join(worth,chart)+byTool+editions+footer
 }
 const net=value('insee_fa','fr_24')-value('insee_fl','fr_24');
 const diff=panel('两套净额相差多少',big('绝对差','<strong>'+fmt(Math.abs(net-r.niip),4)+' 十亿欧元</strong>')+
  bars([['全经济金融净额',net],['IMF 对外净头寸',r.niip]])+
  note('竖线标出零。第一个数由法国统计局的两项金额相减，第二个按欧洲央行 2024 年末汇率折算。')+
  warning('两套净额差异尚未解释。只展示差额，暂停合成法国净财富。'));
 const methods=panel('法国统计局 · 全经济 S.1',line('金融资产','insee_fa','fr_24')+line('减去金融负债','insee_fl','fr_24')+
  big('金融净额','<strong>'+fmt(net,3)+'</strong>')+
  '<p>OECD 全经济金融净额为 '+fmt(r.s1,3)+' 十亿欧元。与法国统计局口径的绝对差为 '+fmt(Math.abs(r.s1-net)<1e-8?0:Math.abs(r.s1-net),4)+' 十亿欧元。</p>'+
  note('部门间金融资产和负债在计算净额时互相抵消。表内合计不能说明对外头寸差额的成因。'));
 const annual=panel('用两张表核对同一资产',table(['项目','8.200 全部门表','8.201 全经济历史表'],[['生产资产','produced'],['非生产资产','other'],['其中土地','land'],['非金融资产合计','nn']].map(([t,k])=>[t,...['fr_24','frs1'].map(h=>entry(lookup('insee_'+k,h)))]))+
  note('两张表由同一机构发布，只用于交叉核对定位。OECD 同年末非金融资产为 '+fmt(s.NN[0],4)+' 十亿欧元'+(s.NN[2]==='P'?'，属暂定值':'')+'。'));
 return top+join(diff,methods)+annual+footer
}
/*END_DOMESTIC*/
