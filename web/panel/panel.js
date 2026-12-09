'use strict';
/* VELORA panel: one codebase for the marketplace Control Panel and each seller's Seller Studio (window.PANEL_ROLE).
   The API-backed data layer is shared/db.js. */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const themeLink=value=>{const target=String(value||'').trim();if(target.startsWith('#')||target.startsWith('/')&&!target.startsWith('//'))return target;try{const url=new URL(target,location.origin);return['http:','https:'].includes(url.protocol)?url.href:'#products'}catch{return'#products'}};
const usd=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(n);
const moneyIn=(n,c='USD')=>new Intl.NumberFormat('en-US',{style:'currency',currency:c,maximumFractionDigits:c==='USD'?2:0}).format(n);
const usd0=n=>n>=1000?'$'+(n/1000).toFixed(n%1000?1:0)+'k':'$'+Math.round(n);
const num=n=>new Intl.NumberFormat('en-US').format(n);
const fdate=d=>new Date(d).toLocaleDateString('en-GB',{day:'numeric',month:'short'});
const fdt=d=>new Date(d).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});
const cap=s=>s.charAt(0).toUpperCase()+s.slice(1);
const sum=items=>items.reduce((a,i)=>a+i.price*i.qty,0);
const IC={grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',bag:'<path d="M5 8h14l-1 12H6zM9 8a3 3 0 016 0"/>',box:'<path d="M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10"/>',store:'<path d="M4 9l1-5h14l1 5M4 9a2.5 2.5 0 005 0 2.5 2.5 0 006 0 2.5 2.5 0 005 0M5 11v9h14v-9"/>',wallet:'<path d="M3 7h16a2 2 0 012 2v10H5a2 2 0 01-2-2zM3 7l12-3v3M16 14h2"/>',users:'<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-4 14-4 14 0M17 5a3.5 3.5 0 010 7M19 14c2 1 3 3 3 6"/>',tag:'<path d="M3 12V4h8l10 10-8 8zM7.5 8.5h.01"/>',ticket:'<path d="M3 8a2 2 0 002-2h14a2 2 0 002 2v3a2 2 0 000 4v3a2 2 0 00-2 2H5a2 2 0 00-2-2v-3a2 2 0 000-4zM13 6v12"/>',gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',search:'<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',plus:'<path d="M12 5v14M5 12h14"/>'};
const ic=n=>`<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${IC[n]}</svg>`;

/* ---------- data: shared DB layer (shared/db.js) ---------- */
const ROLE=window.PANEL_ROLE||'admin';
const ST=['pending','processing','shipped','delivered','cancelled','refunded'];
const DONE=DB.DONE;
let S=DB.data,SESSION=null;
const DEFAULT_HOMEPAGE_CONFIG={
 accentColor:'#183a36',
 collectionEyebrow:'THE VELORA EDIT',
 collectionTitle:'Explore Our Collections',
 collectionCopy:'Thoughtful finds from independent stores, selected for everyday living.',
 showDeals:true,
 showBestSellers:true,
 showTopRated:true,
 showTrustSection:true,
 slides:[
  {title:'Find pieces worth keeping.',copy:'Distinctive finds from independent stores, made for everyday life.',buttonText:'Shop now',categorySlug:'all',imageUrl:null},
  {title:'Everyday, considered.',copy:'A thoughtful edit of technology and useful design.',buttonText:'Shop now',categorySlug:'all',imageUrl:null},
  {title:'Make room for calm.',copy:'Textiles, lighting and objects that make a space your own.',buttonText:'Shop now',categorySlug:'all',imageUrl:null}
 ]
};
const save=()=>DB.save();
const apiBase=location.hostname==='localhost'||location.hostname==='127.0.0.1'?'http://'+location.hostname+':4000/api':'/api';
async function adminApi(path,method='GET',body){
 const token=localStorage.getItem('velora_session_token');
 const response=await fetch(apiBase+path,{method,headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const result=await response.json();
 if(!response.ok){const error=new Error(result.error||'The request could not be completed');error.status=response.status;throw error}
 return result;
}

/* ---------- helpers ---------- */
const me=()=>ROLE==='seller'&&SESSION?SESSION.vendor.id:null;
const vend=id=>S.vendors.find(v=>v.id===id);
const vn=id=>vend(id)?.name||'Removed vendor';
const displayCurrency=()=>me()?SESSION.vendor.currency||'USD':'USD';
const usdEquivalent=(amount,currency)=>currency==='PKR'?amount/((S.settings.usdToPkrRate||28000)/100):amount;
const prod=id=>S.products.find(p=>p.id===id);
const rate=id=>vend(id)?.commission??S.settings.commission;
const thumb=p=>p?`<span class="thumb" style="background:${p.bg}">${p.imageUrl?`<img src="${esc(p.imageUrl)}" alt="" loading="lazy">`:art(p.a,p.col)}</span>`:'<span class="thumb" style="background:#eee"></span>';
const badge=s=>{const m={live:'ok',delivered:'ok',active:'ok',paid:'ok',pending:'warn',requested:'warn',processing:'info',shipped:'info',draft:'mute',inactive:'mute',cancelled:'bad',refunded:'bad',rejected:'bad',suspended:'bad'};return `<span class="badge ${m[s]||'mute'}">${esc(s)}</span>`};
function ordersView(){
 const v=me();
 return S.orders.map(o=>{
  if(!v)return{...o,sub:sum(o.items),total:sum(o.items)+o.ship-(o.discount||0),vendors:[...new Set(o.items.map(i=>i.vendor))]};
  const mine=o.items.filter(i=>i.vendor===v);if(!mine.length)return null;
  return{...o,items:mine,sub:sum(mine),total:sum(mine),vendors:[v]};
 }).filter(Boolean).sort((a,b)=>a.date<b.date?1:-1);
}
const vstats=DB.vstats;

const F={orders:{q:'',status:'all',vendor:'all'},products:{q:'',cat:'all',status:'all',vendor:'all'},customers:{q:''},vendors:{q:''}},PG={};
let PRODUCT_CATEGORIES=[],selectedProducts=new Set(),pendingImportRows=[];
const flattenCategoryTree=(items,level=0,parentName=null)=>items.flatMap(category=>[
 {...category,level,parentName},
 ...flattenCategoryTree(category.children||[],level+1,category.name)
]);
const categoryName=category=>`${'— '.repeat(category.level||0)}${category.name}`;
const categoryLabel=id=>{const category=PRODUCT_CATEGORIES.find(c=>c.id===id||c.slug===id);return category?categoryName(category):CATS.find(c=>c.id===id)?.n[0]||'Unassigned'};
const sel=(path,opts,val,label)=>`<select data-f="${path}" aria-label="${label}">${opts.map(o=>`<option value="${o[0]}" ${o[0]===val?'selected':''}>${esc(o[1])}</option>`).join('')}</select>`;
const search=(path,val,ph)=>`<div class="inp">${ic('search')}<input data-f="${path}" value="${esc(val)}" placeholder="${ph}" aria-label="${ph}"></div>`;
function paginate(key,rows,size=10){
 const pages=Math.max(1,Math.ceil(rows.length/size));PG[key]=Math.min(PG[key]||1,pages);const a=(PG[key]-1)*size;
 return{slice:rows.slice(a,a+size),pager:`<div class="pager"><span>${rows.length?`${a+1}–${Math.min(rows.length,a+size)} of ${rows.length}`:'No results'}</span><span><button class="btn sm" data-pg="${key}:-1" ${PG[key]<=1?'disabled':''}>Previous</button><button class="btn sm" data-pg="${key}:1" ${PG[key]>=pages?'disabled':''}>Next</button></span></div>`};
}
const tbl=(head,rows,pager,empty='Nothing matches these filters.')=>rows.length?`<div class="tw"><table><thead><tr>${head.map(h=>`<th class="${h[0]==='>'?'n':''}">${esc(h.replace(/^>/,''))}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>${pager}`:`<div class="empty">${empty}</div>${pager}`;
const fld=(label,name,val='',type='text',attrs='')=>`<label>${label}<input name="${name}" type="${type}" value="${esc(val)}" ${attrs}></label>`;
let toastT;function toast(m){const e=$('#toast');($('#dlg').open?$('#dlg'):document.body).append(e);e.textContent=m;e.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>e.classList.remove('on'),2200)}
const dlg=$('#dlg');
function openD(title,html,cls=''){dlg.className=cls;$('#dt').textContent=title;$('#db').innerHTML=html;if(!dlg.open)dlg.showModal();dlg.scrollTop=0}
const closeD=()=>dlg.open&&dlg.close();
dlg.addEventListener('close',()=>{
 const form=dlg.querySelector('form[data-form="product"]');
 if(form?.dataset.previewObjectUrl)URL.revokeObjectURL(form.dataset.previewObjectUrl);
 document.body.append($('#toast'));
});
dlg.addEventListener('click',e=>{if(e.target===dlg)closeD()});
function armed(b,label){if(b.dataset.armed)return true;b.dataset.armed='1';const old=b.textContent;b.textContent=label||'Click again to confirm';setTimeout(()=>{if(b.isConnected){delete b.dataset.armed;b.textContent=old}},3000);return false}

/* ---------- chart: daily sales, one series, no legend needed ---------- */
function bars(days,currency='USD',metric='Daily sales'){
 const W=720,H=230,pl=48,pb=26,pt=10,max=Math.max(1,...days.map(x=>x.v)),step=max>1500?500:max>600?200:50,top=Math.ceil(max/step)*step,bw=(W-pl)/days.length;let g='';
 [0,.5,1].forEach(f=>{const y=pt+(H-pt-pb)*(1-f);g+=`<line x1="${pl}" x2="${W}" y1="${y}" y2="${y}" stroke="#e3e0ec"/><text x="${pl-8}" y="${y+4}" text-anchor="end" font-size="11.5" fill="#6a647c">${moneyIn(top*f,currency)}</text>`});
 days.forEach((x,i)=>{const h=(H-pt-pb)*x.v/top,y=H-pb-h,w=bw-3;
  g+=`<g><rect class="b" data-tip="${fdate(x.d)}: ${moneyIn(x.v,currency)}" tabindex="0" aria-label="${fdate(x.d)}: ${moneyIn(x.v,currency)}" x="${pl+i*bw+1.5}" y="${y}" width="${w}" height="${Math.max(h,0)}" rx="3" fill="#5b3fc4"/><rect x="${pl+i*bw}" y="${pt}" width="${bw}" height="${H-pt-pb}" fill="transparent" data-tip="${fdate(x.d)}: ${moneyIn(x.v,currency)}"/></g>`});
 [0,14,29].forEach(i=>g+=`<text x="${pl+i*bw+(i===0?0:i===29?bw:bw/2)}" y="${H-6}" text-anchor="${i===0?'start':i===29?'end':'middle'}" font-size="11.5" fill="#6a647c">${fdate(days[i].d)}</text>`);
 return `<div class="chartwrap"><svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${metric} for the last 30 days in ${currency}">${g}</svg><div class="tip" id="tip"></div></div>`;
}

/* ---------- pages ---------- */
function pDashboard(){
 const v=me(),currency=displayCurrency(),os=ordersView(),good=os.filter(o=>!DONE.includes(o.status)),d30=o=>Date.now()-new Date(o.date)<30*864e5;
 const salesValue=o=>v?o.total:usdEquivalent(o.sub,o.currency||'USD');
 const rev=good.filter(d30).reduce((a,o)=>a+salesValue(o),0);
 const days=[...Array(30)].map((_,i)=>{const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()-29+i);return{d,v:0}});
 good.forEach(o=>{const t=new Date(o.date);t.setHours(0,0,0,0);const b=days.find(x=>+x.d===+t);if(b)b.v+=salesValue(o)});
 let kpis,alerts,side,activity='';
 const cnt=st=>os.filter(o=>st.includes(o.status)).length;
 const myProds=S.products.filter(p=>!v||p.vendor===v),low=myProds.filter(p=>p.status==='live'&&p.stock<10).length;
 if(!v){
  const comm=S.vendors.reduce((a,x)=>a+usdEquivalent(vstats(x.id).comm,x.currency||'USD'),0),act=S.vendors.filter(x=>x.status==='active').length,pv=S.vendors.filter(x=>x.status==='pending').length;
  kpis=[['GMV, last 30 days (USD equivalent)',moneyIn(rev,'USD'),'Product subtotal, excluding cancelled and refunded orders'],['Orders, last 30 days',num(os.filter(d30).length),`${cnt(['pending'])} waiting to be processed`],['Platform commissions (USD equivalent)',moneyIn(comm,'USD'),'Subscription fees are not included; billing is not active'],['Active vendors',act,pv?`${pv} application waiting`:'No applications waiting']];
  alerts=[['orders','orders.status=pending','Orders waiting to be processed',cnt(['pending'])],['vendors','','Vendor applications to review',pv],['payouts','','Payout requests to pay',S.payouts.filter(p=>p.status==='requested').length]];
  const rows=S.vendors.filter(x=>x.status==='active').map(x=>({x,s:vstats(x.id)})).sort((a,b)=>usdEquivalent(b.s.sales,b.x.currency||'USD')-usdEquivalent(a.s.sales,a.x.currency||'USD'));
  side=`<div class="card tight"><div class="hd" style="padding:16px 18px 0"><h2>Vendors by sales</h2><a class="link" href="#vendors">All vendors</a></div>${tbl(['Vendor','>Orders','>Sales','>Commission'],rows.map(({x,s})=>`<tr><td>${esc(x.name)}</td><td class="n">${s.orders}</td><td class="n">${moneyIn(s.sales,x.currency)}</td><td class="n">${moneyIn(s.comm,x.currency)}</td></tr>`),'')}</div>`;
  const events=[];
  S.vendors.forEach(x=>events.push({date:x.createdAt||x.joined,title:x.status==='pending'?'New seller application':'Seller registered',detail:`${x.name} · ${x.city||'Location not set'}`,href:'#vendors',kind:x.status==='pending'?'warn':'info'}));
  os.forEach(o=>events.push({date:o.date,title:usdEquivalent(o.total,o.currency||'USD')>=250?'Large order received':'New order received',detail:`${o.id} · ${moneyIn(o.total,o.currency)} · ${o.cust}`,href:'#orders',kind:'info'}));
  S.payouts.filter(p=>p.status==='requested').forEach(p=>events.push({date:p.date,title:'Payout request received',detail:`${vn(p.vendor)} · ${moneyIn(p.amount,p.currency||vend(p.vendor)?.currency||'USD')}`,href:'#payouts',kind:'warn'}));
  const recentEvents=events.filter(event=>event.date&&!Number.isNaN(new Date(event.date).getTime())).sort((a,b)=>new Date(b.date)-new Date(a.date)).slice(0,8);
  activity=`<section class="card"><div class="hd"><h2>Recent platform activity</h2><span class="hint">Latest saved seller, order and payout events</span></div>${recentEvents.length?`<div class="activity-feed">${recentEvents.map(event=>`<a href="${event.href}" class="activity-item"><span class="activity-dot ${event.kind}"></span><span class="activity-copy"><b>${esc(event.title)}</b><small>${esc(event.detail)}</small></span><time>${fdt(event.date)}</time></a>`).join('')}</div>`:'<div class="empty">No platform activity recorded yet.</div>'}</section>`;
 }else{
  const s=vstats(v);
  kpis=[['Sales, last 30 days',moneyIn(rev,currency),'Excludes cancelled and refunded'],['Orders, last 30 days',num(os.filter(d30).length),`${cnt(['pending'])} waiting to be processed`],['Available to withdraw',moneyIn(s.balance,currency),'After commission and payouts'],['Live products',myProds.filter(p=>p.status==='live').length,`${myProds.filter(p=>p.status==='pending').length} pending`]];
  alerts=[['orders','orders.status=pending','New orders to process',cnt(['pending'])],['orders','orders.status=processing','Orders to ship',cnt(['processing'])],['products','products.status=live','Live products with fewer than 10 in stock',low],['products','products.status=rejected','Rejected products to fix',myProds.filter(p=>p.status==='rejected').length]];
  const by={};good.forEach(o=>o.items.forEach(i=>by[i.pid]=(by[i.pid]||0)+i.qty));
  side=`<div class="card tight"><div class="hd" style="padding:16px 18px 0"><h2>Best-selling products</h2></div>${tbl(['Product','>Units sold'],Object.entries(by).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([id,n])=>`<tr><td><div class="th">${thumb(prod(id))}<span>${esc(prod(id)?.name||'Removed product')}</span></div></td><td class="n">${n}</td></tr>`),'')}</div>`;
 }
 const by={};os.forEach(o=>by[o.status]=(by[o.status]||0)+1);const mx=Math.max(1,...Object.values(by));
 const recent=os.slice(0,6),chartCurrency=v?currency:'USD';
 const todayOrders=os.filter(o=>new Date(o.date).toDateString()===new Date().toDateString());
 const todaySales=todayOrders.filter(o=>!DONE.includes(o.status)).reduce((a,o)=>a+o.total,0);
 const toFulfill=os.filter(o=>['pending','processing'].includes(o.status)).length;
 const pulse=v?`<section class="card"><div class="hd"><h2>Today's pulse</h2><span class="hint">${new Date().toLocaleDateString('en-GB',{weekday:'long',day:'numeric',month:'short'})}</span></div><div class="pulse"><div class="pulse-card"><span>Sales today</span><b>${moneyIn(todaySales,currency)}</b></div><div class="pulse-card"><span>Orders to fulfill</span><b>${num(toFulfill)}</b></div><div class="pulse-card"><span>Customer messages</span><b>Inbox not connected</b></div></div></section>
 <section><div class="hd"><h2>Store launch checklist</h2><span class="hint">${myProds.length?`First product is live in your studio`:'A few steps to launch your store'}</span></div><div class="checklist"><button class="launch-step ${myProds.length?'done':''}" data-act="newp"><span class="step-icon">${myProds.length?'✓':'1'}</span><span><b>Add your first product</b><small>${myProds.length?`${myProds.length} products in your catalogue`:'Add products to start selling'}</small></span></button><a class="launch-step" href="#store"><span class="step-icon">2</span><span><b>Customize storefront</b><small>Choose a brand color and layout</small></span></a><a class="launch-step" href="#payouts"><span class="step-icon">3</span><span><b>Review payouts & delivery</b><small>Courier booking needs integration setup</small></span></a></div></section>`:'';
 return{html:`${pulse}<div class="kpis">${kpis.map(k=>`<div class="kpi"><span>${k[0]}</span><b>${k[1]}</b><small>${k[2]}</small></div>`).join('')}</div>
 <div class="cols2"><div class="card"><div class="hd"><h2>${v?'Daily sales':'Daily GMV'}, last 30 days${v?'':' (USD equivalent)'}</h2><button class="btn sm" data-act="charttable">Show as table</button></div><div id="chartbox">${bars(days,chartCurrency,v?'Daily sales':'Daily GMV')}</div></div>
 <div class="card"><h2>Needs attention</h2><div class="alerts">${alerts.map(a=>`<a href="#${a[0]}" data-set="${a[1]}"><span>${a[2]}</span><b>${a[3]}</b></a>`).join('')}</div></div></div>
 ${v?'':activity}
 <div class="cols2e">${side}<div class="card"><h2>Orders by status</h2>${ST.map(s=>`<div class="stat"><span>${cap(s)}</span><span><i style="width:${(by[s]||0)/mx*100}%"></i></span><b>${by[s]||0}</b></div>`).join('')}</div></div>
 <div class="card tight"><div class="hd" style="padding:16px 18px 0"><h2>Recent orders</h2><a class="link" href="#orders">All orders</a></div>${tbl(['Order','Customer','>Total','Status',''],recent.map(o=>`<tr data-order="${o.id}"><td><b>${o.id}</b><span class="sub">${fdt(o.date)}</span></td><td>${esc(o.cust)}</td><td class="n">${moneyIn(o.total,o.currency)}</td><td>${badge(o.status)}</td><td><button class="btn sm" data-order="${o.id}">View</button></td></tr>`),'')}</div>`,
  days,currency:chartCurrency};
}

function ordersRows(){
 const f=F.orders,q=f.q.toLowerCase();
 return ordersView().filter(o=>(f.status==='all'||o.status===f.status)&&(f.vendor==='all'||o.vendors.includes(f.vendor))&&(!q||(o.id+' '+o.cust).toLowerCase().includes(q)));
}
function pOrders(){
 const v=me(),f=F.orders;let loaded=false;
 const tabs=[['all','All orders'],['pending','Unfulfilled'],['processing','Processing'],['shipped','Shipped'],['delivered','Delivered'],['refunded','Returned']];
 return{html:`${v?`<div class="order-tabs" role="tablist" aria-label="Filter orders">${tabs.map(([key,label])=>`<button role="tab" aria-selected="${f.status===key}" class="${f.status===key?'on':''}" data-order-filter="${key}">${label}</button>`).join('')}</div>`:''}<div class="bar">${search('orders.q',f.q,'Search order or customer')}${sel('orders.status',[['all','All statuses'],...ST.map(s=>[s,cap(s)])],f.status,'Status')}${v?'':sel('orders.vendor',[['all','All vendors'],...S.vendors.filter(x=>x.status!=='pending').map(x=>[x.id,x.name])],f.vendor,'Vendor')}<button class="btn push" data-act="copycsv">Copy as CSV</button></div>${v?'<p class="feature-note">Courier booking and airway bill generation require a courier API integration; no shipment is created from this panel yet.</p>':''}<div class="card tight" id="tbl"></div>`,
 draw(){const paint=()=>{const rows=ordersRows(),{slice,pager}=paginate('orders',rows);
  $('#tbl').innerHTML=tbl(['Order','Customer',...(v?[]:['Vendor']),'>Items','>Total','Payment','Status',''],slice.map(o=>`<tr data-order="${o.id}"><td><b>${o.id}</b><span class="sub">${fdt(o.date)}</span></td><td>${esc(o.cust)}<span class="sub">${esc(o.country)}</span></td>${v?'':`<td>${esc(vn(o.vendors[0]))}${o.vendors.length>1?` <span class="sub">+${o.vendors.length-1} more</span>`:''}</td>`}<td class="n">${o.items.reduce((a,i)=>a+i.qty,0)}</td><td class="n">${moneyIn(o.total,o.currency)}</td><td>${o.pay}</td><td>${badge(o.status)}</td><td><button class="btn sm" data-order="${o.id}">View</button></td></tr>`),pager)};
  paint();
  if(!loaded){loaded=true;DB.refreshManagedOrders().then(paint).catch(error=>{$('#tbl').innerHTML=`<div class="empty err">${esc(error.message)}</div>`})}
 }};
}
function orderModal(id){
 const o=ordersView().find(x=>x.id===id);if(!o)return;const v=me(),a=o.shipTo;
 const opts=ST.filter(x=>(x===o.status||DB.canMove(ROLE,o.status,x))&&!(v&&x==='shipped'&&x!==o.status));
 const shipmentInfo=v
  ?o.shipment
   ?`<div class="card shipment-details"><b>Shipment saved</b><div>${esc(o.shipment.courierName)} · Tracking <bdi>${esc(o.shipment.trackingNumber)}</bdi></div><small>${fdt(o.shipment.shippedAt)}</small></div>`
   :['pending','processing'].includes(o.status)
    ?`<form class="card form shipment-form" data-form="shipment" data-order-id="${esc(o.orderId)}"><h3>Manual courier fulfillment</h3><div class="two">${fld('Courier name','courierName','','text','required maxlength="60" placeholder="TCS, Leopards, Trax..."')}${fld('Tracking number','trackingNumber','','text','required minlength="3" maxlength="80" pattern="[A-Za-z0-9-]+"')}</div><p class="hint">Saving the tracking number marks your items as shipped. In a multi-seller order, each seller enters their own tracking details.</p><div class="acts"><button class="btn pri">Save tracking &amp; mark shipped</button></div></form>`
    :''
  :'';
 const adminShipments=!v&&(o.shipments||[]).length?`<div class="card"><b>Seller shipments</b>${o.shipments.map(shipment=>`<div class="shipment-details"><b>${esc(shipment.vendorName||vn(shipment.vendorId))}</b><div>${esc(shipment.courierName)} · Tracking <bdi>${esc(shipment.trackingNumber)}</bdi></div><small>${fdt(shipment.shippedAt)}</small></div>`).join('')}</div>`:'';
 openD('Order '+o.id,`<div class="stats4"><div><span>Customer</span><b style="font-size:15px">${esc(o.cust)}</b><span>${v?'':esc(o.email)+' · '}${esc(o.country)}</span></div><div><span>Placed</span><b style="font-size:15px">${fdt(o.date)}</b><span>Payment: ${o.pay}</span></div></div>
 ${a?`<div class="card" style="margin:0 0 12px;padding:12px 14px"><b>Ship to</b><br>${esc(a.name)}<br>${esc(a.street)}, ${esc(a.city)} ${esc(a.zip||'')}<br>${esc(a.country)}${a.phone?' · '+esc(a.phone):''}</div>`:''}
 <div class="tw"><table><thead><tr><th>Product</th>${v?'':'<th>Vendor</th>'}<th class="n">Qty</th><th class="n">Price</th><th class="n">Total</th>${v?'':'<th class="n">Commission</th>'}</tr></thead><tbody>${o.items.map(i=>{const p=prod(i.pid);return`<tr><td><div class="th">${thumb(p)}<span>${esc(p?.name||i.name||'Removed product')}</span></div></td>${v?'':`<td>${esc(vn(i.vendor))}</td>`}<td class="n">${i.qty}</td><td class="n">${moneyIn(i.price,o.currency)}</td><td class="n">${moneyIn(i.price*i.qty,o.currency)}</td>${v?'':`<td class="n">${moneyIn(i.price*i.qty*rate(i.vendor)/100,o.currency)}</td>`}</tr>`}).join('')}</tbody></table></div>
 <div class="stats4"><div><span>Subtotal</span><b>${moneyIn(o.sub,o.currency)}</b></div><div><span>Delivery</span><b>${v?'Paid to VELORA':o.ship?moneyIn(o.ship,o.currency):'Free'}</b></div>${!v&&o.discount?`<div><span>Discount ${esc(o.coupon||'')}</span><b>-${moneyIn(o.discount,o.currency)}</b></div>`:''}</div>
 ${shipmentInfo}${adminShipments}
 <div class="bar"><label>Status <select id="ostatus">${opts.map(s=>`<option ${s===o.status?'selected':''}>${s}</option>`).join('')}</select></label><button class="btn pri" data-act="setstatus" data-id="${o.orderId}" ${opts.length<2?'disabled':''}>Update status</button>${v?'<span class="hint">Enter courier details above to mark your items as shipped.</span>':''}</div>`,'wide');
}

function pProducts(){
 const v=me(),f=F.products;
 return{html:`<div class="bar">${search('products.q',f.q,'Search name or SKU')}${sel('products.cat',[['all','All collections'],...CATS.map(c=>[c.id,c.n[0]])],f.cat,'Collection')}${sel('products.status',[['all','All statuses'],...['live','draft','pending'].map(s=>[s,s==='live'?'Active':cap(s)])],f.status,'Status')}${v?'':sel('products.vendor',[['all','All vendors'],...S.vendors.filter(x=>x.status!=='pending').map(x=>[x.id,x.name])],f.vendor,'Vendor')}<button class="btn" data-act="bulkedit">Bulk edit</button>${v?'<button class="btn" data-act="dedupeProducts">Remove exact duplicates</button>':''}<button class="btn" data-act="csvpick">Import CSV</button><input id="productCsv" class="sr" type="file" accept=".csv,text/csv"><button class="btn pri push" data-act="newp">${ic('plus')}Add product</button></div><p class="feature-note">Shopify Products CSV is supported. Each color/size combination keeps its own SKU, stock, and images, with variants on one product page. Hover or tap image thumbnails to preview extra photos.</p><div class="card tight" id="tbl"><div class="empty">Loading products...</div></div>`,
 draw(){
  const load=async()=>{
   try{
    if(!v){$('#tbl').innerHTML='<div class="empty">Product management is available in Seller Studio.</div>';return}
    const [products,cats]=await Promise.all([DB.refreshProducts(),adminApi('/manage/collections')]);
    PRODUCT_CATEGORIES=flattenCategoryTree(cats.items||[]);
    drawRows(products);
   }catch(error){$('#tbl').innerHTML=`<div class="empty err">${esc(error.message)}</div>`}
  };
  const drawRows=products=>{
   const q=f.q.toLowerCase(),categoryOptions=[...new Map(PRODUCT_CATEGORIES.map(c=>[c.slug,[c.slug,categoryName(c)]])).values()];
   const categoryFilter=$('[data-f="products.cat"]');
   if(categoryFilter){const value=categoryFilter.value;categoryFilter.innerHTML=`<option value="all">All collections</option>${categoryOptions.map(c=>`<option value="${esc(c[0])}">${esc(c[1])}</option>`).join('')}`;categoryFilter.value=value}
   const rows=products.filter(p=>(!v||p.vendor===v)&&(f.cat==='all'||p.categoryPath?.includes(f.cat)||p.cat===f.cat||p.categoryId===f.cat||p.subcategorySlug===f.cat)&&(f.status==='all'||p.status===f.status)&&(v||f.vendor==='all'||p.vendor===f.vendor)&&(!q||(p.name+' '+p.sku).toLowerCase().includes(q)));
   const {slice,pager}=paginate('products',rows);
   $('#tbl').innerHTML=tbl(['Select','Product','Collection',...(v?[]:['Vendor']),'>Price','>Stock','Status',''],slice.map(p=>`<tr><td><input type="checkbox" data-product-select="${esc(p.id)}" ${selectedProducts.has(p.id)?'checked':''} aria-label="Select ${esc(p.name)}"></td><td><div class="th">${thumb(p)}<span>${esc(p.name)}${p.variantOptions?.length?`<span class="sub">${esc(p.variantOptions.map(option=>`${option.name}: ${option.value}`).join(' · '))}</span>`:''}<span class="sub">${esc(p.sku)}</span></span></div></td><td>${esc(categoryLabel(p.categoryId))}${p.subcategory?`<span class="sub">${esc(p.subcategory)}</span>`:''}</td>${v?'':`<td>${esc(vn(p.vendor))}</td>`}<td class="n">${moneyIn(p.price,p.currency)}</td><td class="n ${p.stock<10?'low':''}">${p.stock}${p.stock<10?'<span class="sub low">Low</span>':''}</td><td>${badge(p.status==='live'?'active':p.status)}</td><td class="n">${!v&&p.status==='pending'?`<button class="btn sm" data-act="pstat" data-id="${esc(p.id)}" data-s="live">Approve</button> <button class="btn sm bad" data-act="pstat" data-id="${esc(p.id)}" data-s="rejected">Reject</button> `:''}<button class="btn sm" data-act="editp" data-id="${esc(p.id)}">Edit</button></td></tr>`),pager);
  };
  load();
 }};
}
function productModal(id){
 const p=id?prod(id):null,v=me();
 const statuses=v?['live','draft','pending']:[...new Set([p?.status,'live','pending','draft','rejected'].filter(Boolean))];
 const currentStatus=statuses.includes(p?.status)?p.status:'draft';
 const currency=v?(SESSION.vendor.currency||'USD'):'USD';
 openD(p?'Edit product':'Add product',`<form class="form" data-form="product" data-id="${id||''}">${fld('Product name','name',p?.name,'text','required maxlength="120"')}
 <label>Description<textarea name="description" rows="3" maxlength="5000">${esc(p?.description||'')}</textarea></label>
 ${v?`<section class="ai-product-tools"><div><b>AI listing studio</b><span class="hint">Review AI-written details before saving.</span></div><div class="pill-row"><button type="button" class="btn sm" data-ai-action="title">Generate title (1 credit)</button><button type="button" class="btn sm" data-ai-action="description">Generate description (1 credit)</button><button type="button" class="btn sm" data-ai-action="seo">Generate SEO tags (1 credit)</button><button type="button" class="btn sm pri" data-ai-action="full_listing">Auto-fill full listing (3 credits)</button></div><label>Image prompt (optional)<input name="aiImagePrompt" maxlength="500" placeholder="Describe the studio photo you want"></label><div class="pill-row"><button type="button" class="btn sm" data-ai-action="image-generate">Generate AI product image (8 credits)</button><button type="button" class="btn sm" data-ai-action="image-edit" disabled>Improve selected image (8 credits)</button></div><span class="hint" data-ai-product-status>AI credits are shown in the top bar.</span></section>`:''}
 <label>SEO tags (comma-separated)<input name="seoTags" value="${esc(p?.seoTags||'')}" maxlength="500" placeholder="linen shirt, breathable cotton, everyday wear"></label>
 <div class="two"><label>Collection or subcategory<select name="cat" required>${PRODUCT_CATEGORIES.map(c=>`<option value="${esc(c.id)}" ${(p?.categoryId||p?.cat)===c.id?'selected':''}>${esc(categoryName(c))}</option>`).join('')}</select></label>
 ${v?`<label>Vendor<input value="${esc(vn(v))}" disabled></label>`:`<label>Vendor<select name="vendor">${S.vendors.filter(x=>x.status==='active').map(x=>`<option value="${x.id}" ${p?.vendor===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>`}</div>
 <div class="two">${fld(`Price (${currency})`,'price',p?.price,'number','required min="0.5" step="0.01"')}${fld(`Compare-at price (${currency})`,'was',p?.was,'number','min="0" step="0.01"')}</div>
 <label>Product image<input name="imageFile" data-image-upload type="file" accept="image/jpeg,image/png,image/webp"><input name="imageUrl" type="hidden" value="${esc(p?.imageUrl||'')}"><span id="imageUploadStatus" class="hint">${p?.imageUrl?'Current image saved':'JPG, PNG or WebP; maximum 2.5 MB after resizing.'}</span><span id="productImagePreview" class="product-image-preview">${p?.imageUrl?`<img src="${esc(p.imageUrl)}" alt="Product image preview">`:'<span>Image preview will appear here</span>'}</span></label>
 <div class="two">${fld('Stock','stock',p?.stock??0,'number','required min="0" step="1"')}<label>Status<select name="status">${statuses.map(s=>`<option value="${s}" ${s===currentStatus?'selected':''}>${s==='live'?'Active':cap(s)}</option>`).join('')}</select><span class="hint">Choose Active, Draft, or Pending. Changes are saved to your catalogue.</span></label></div>
 <div class="acts">${p?`<button type="button" class="btn bad" data-act="delp" data-id="${id}" data-label="Delete product">Delete product</button>`:''}<button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Save product</button></div></form>`);
 showProductImagePreview(p?.imageUrl||'');
 if(v)refreshAiCreditUI().catch(error=>toast(error.message));
}
async function refreshAiCreditUI(){
 const result=await adminApi('/manage/ai/balance');
 const badge=$('#aiCreditBadge');
 if(badge)badge.textContent=`⚡ AI Credits: ${num(result.item.aiCredits)} / ${num(result.item.aiCredits+result.item.aiCreditsUsed)}`;
 const form=$('form[data-form="product"]');
 if(form){
  const {settings}=result;
  const costs={title:settings.titleCredits,description:settings.descriptionCredits,seo:settings.seoCredits,full_listing:settings.fullListingCredits,'image-generate':settings.imageCredits,'image-edit':settings.imageCredits};
  Object.entries(costs).forEach(([feature,cost])=>{
   const button=form.querySelector(`[data-ai-action="${feature}"]`);
   if(button)button.textContent=`${feature==='full_listing'?'Auto-fill full listing':feature==='image-generate'?'Generate AI product image':feature==='image-edit'?'Improve selected image':'Generate '+feature.replace('_',' ')} (${cost} ${cost===1?'credit':'credits'})`;
  });
  form.querySelectorAll('[data-ai-action]').forEach(button=>{
   const image=button.dataset.aiAction.startsWith('image-');
   button.disabled=!settings.enabled||(image?!settings.imageEnabled:!settings.textEnabled)||(button.dataset.aiAction==='image-edit'&&!form.elements.imageFile.files?.[0]);
  });
  const status=form.querySelector('[data-ai-product-status]');
  if(status)status.textContent=settings.enabled?'Check the credit cost beside each action.': 'AI is temporarily turned off by the administrator.';
 }
 return result;
}
function showAiCreditUpsell(){
 openD('You need more AI credits',`<p>Your balance is too low for this action. You can compare subscription plans, or ask platform support about a credit top-up. Subscription checkout is not connected yet, so selecting a plan will not charge or activate it.</p><div class="acts"><button type="button" class="btn" data-act="aiTopup">Request a top-up</button><button type="button" class="btn pri" data-act="aiViewPlans">View plans</button></div>`);
}
async function runAiAction(button,action){
 const form=button.closest('form[data-form="product"]');
 if(!form||form.dataset.aiBusy)return;
 const isImage=action.startsWith('image-'),feature=isImage?'image':action;
 if(action==='image-edit'&&!form.elements.imageFile.files?.[0])return toast('Choose an image to improve first');
 form.dataset.aiBusy='true';button.disabled=true;const original=button.textContent;button.textContent='Working…';
 try{
  const textBody={
   feature:action,
   name:form.elements.name.value.trim(),
   description:form.elements.description.value.trim(),
   seoTags:form.elements.seoTags.value.trim(),
   category:form.elements.cat.selectedOptions[0]?.textContent.trim()||''
  };
  let body=textBody;
  if(isImage){
   const prompt=form.elements.aiImagePrompt.value.trim()||`${textBody.name}. ${textBody.description}`.trim();
   if(!prompt.trim())throw new Error('Enter a product name, description, or image prompt first');
   body={prompt};
   if(action==='image-edit'){
    Object.assign(body,await imageForAi(form.elements.imageFile.files[0]));
   }
  }
  const result=await adminApi(`/manage/ai/${feature}`,'POST',body);
  if(isImage){
   form.elements.imageUrl.value=result.item.imageUrl;
   showProductImagePreview(result.item.imageUrl);
   form.querySelector('#imageUploadStatus').textContent='AI image generated and uploaded. Save the product to keep it.';
  }else if(action==='full_listing'){
   form.elements.name.value=result.item.title;
   form.elements.description.value=result.item.description;
   form.elements.seoTags.value=result.item.seoTags;
  }else if(action==='title')form.elements.name.value=result.item.text;
  else if(action==='description')form.elements.description.value=result.item.text;
  else if(action==='seo')form.elements.seoTags.value=result.item.text;
  toast(`AI ${isImage?'image':'text'} generated. ${result.credits.aiCredits} credits left.`);
  await refreshAiCreditUI();
 }catch(error){
  if(error.status===402)showAiCreditUpsell();
  else toast(error.message);
 }finally{
  delete form.dataset.aiBusy;
  if(button.isConnected){button.textContent=original;await refreshAiCreditUI().catch(error=>toast(error.message))}
 }
}
function showProductImagePreview(url){
 const preview=$('#productImagePreview');if(!preview)return;
 preview.innerHTML=url?`<img src="${esc(url)}" alt="Product image preview">`:'<span>Image preview will appear here</span>';
 const image=preview.querySelector('img');
 image?.addEventListener('error',()=>{preview.innerHTML='<span>Preview unavailable. Choose another image.</span>'},{once:true});
}
async function openProductModal(id){
 try{
  const result=await adminApi(me()?'/manage/collections':'/manage/categories');
  PRODUCT_CATEGORIES=me()?flattenCategoryTree(result.items||[]):(result.items||[]);
  productModal(id);
 }catch(error){toast(error.message)}
}
function csvRows(text){
 text=text.replace(/^\uFEFF/,'');
 const rows=[];let row=[],cell='',quoted=false;
 for(let i=0;i<text.length;i++){
  const char=text[i];
  if(quoted&&char==='"'&&text[i+1]==='"'){cell+='"';i++}
  else if(char==='"')quoted=!quoted;
  else if(char===','&&!quoted){row.push(cell);cell=''}
  else if((char==='\n'||char==='\r')&&!quoted){if(char==='\r'&&text[i+1]==='\n')i++;row.push(cell);if(row.some(x=>x.trim()))rows.push(row);row=[];cell=''}
  else cell+=char;
 }
 if(quoted)throw new Error('CSV contains an unclosed quoted field');
 if(cell||row.length){row.push(cell);rows.push(row)}
 if(rows.length<2)throw new Error('CSV must include a header row and at least one product');
 const headers=rows.shift().map(x=>x.trim().toLowerCase().replace(/[^a-z0-9]/g,''));
 const col=(...aliases)=>aliases.map(alias=>headers.indexOf(alias)).find(index=>index>=0)??-1;
 const shopify=headers.includes('handle')&&headers.includes('variantprice');
 const nameAt=col('name','title','productname'),priceAt=col('price','variantprice'),stockAt=col('stock','quantity','variantinventoryqty');
 if(nameAt<0||priceAt<0||stockAt<0)throw new Error('CSV headers must include name/title, price, and stock/quantity');
 const at={description:col('description','bodyhtml'),collection:col('collection','type','category','productcategory'),subcategory:col('subcategory','subcat'),subsubcategory:col('subsubcategory','subsubcat'),imageUrl:col('imageurl','imagesrc','image'),variantImage:col('variantimage'),sku:col('sku','variantsku'),compareAt:col('compareatprice','variantcompareatprice'),handle:col('handle'),status:col('status'),published:col('published'),option1Name:col('option1name'),option1Value:col('option1value'),option2Name:col('option2name'),option2Value:col('option2value'),option3Name:col('option3name'),option3Value:col('option3value')};
 const value=(cells,index)=>index<0?'':(cells[index]||'').trim();
 const amount=(raw)=>Number(String(raw||'').replace(/(?:USD|PKR|Rs\.?|₨|\$|€|£)/gi,'').replace(/,/g,'').trim());
 const statusOf=(cells)=>{
  const status=value(cells,at.status).toLowerCase(),published=value(cells,at.published).toLowerCase();
  if(['draft','archived','inactive'].includes(status)||published==='false')return'DRAFT';
  if(['pending','unpublished'].includes(status))return'PENDING';
  if(['active','live','published'].includes(status)||published==='true')return'LIVE';
  return'';
 };
 if(!shopify){
  return rows.map((cells,index)=>{
   const price=amount(value(cells,priceAt)),stock=Number(value(cells,stockAt));
   if(!value(cells,nameAt)||!Number.isFinite(price)||price<0.5||!Number.isInteger(stock)||stock<0)throw new Error(`Invalid product details on CSV row ${index+2}`);
   const compareAt=amount(value(cells,at.compareAt)),status=statusOf(cells);
   return{name:value(cells,nameAt),description:value(cells,at.description),priceCents:Math.round(price*100),compareAtCents:compareAt>price?Math.round(compareAt*100):null,stock,collection:value(cells,at.collection),subcategory:value(cells,at.subcategory),subsubcategory:value(cells,at.subsubcategory),sku:value(cells,at.sku)||undefined,status:status||undefined,imageUrl:value(cells,at.imageUrl)||null};
  });
 }
 const grouped=new Map();let lastHandle='';
 rows.forEach((cells,index)=>{
  const title=value(cells,nameAt),handle=value(cells,at.handle)||lastHandle||title.toLowerCase();
  if(!handle)return;
  lastHandle=handle;
  let group=grouped.get(handle);
  if(!group){group={title,description:'',collection:'',imageUrl:'',imageUrls:new Set(),variants:[],variantsByKey:new Map()};grouped.set(handle,group)}
  if(title)group.title=title;
  if(!group.description)group.description=value(cells,at.description);
  if(!group.collection)group.collection=value(cells,at.collection);
  const rowImage=value(cells,at.imageUrl);if(rowImage){if(!group.imageUrl)group.imageUrl=rowImage;group.imageUrls.add(rowImage)}
  const priceText=value(cells,priceAt),sku=value(cells,at.sku),stockText=value(cells,stockAt);
  if(!priceText&&!sku&&!stockText)return;
  const price=amount(priceText),stock=stockText===''?0:Number(stockText);
  if(!group.title||!Number.isFinite(price)||price<0.5||!Number.isInteger(stock)||stock<0)throw new Error(`Invalid Shopify variant details near CSV row ${index+2}`);
  const variantOptions=[[at.option1Name,at.option1Value],[at.option2Name,at.option2Value],[at.option3Name,at.option3Value]]
   .map(([name,valueIndex],optionIndex)=>({name:value(cells,name)||`Option ${optionIndex+1}`,value:value(cells,valueIndex)}))
   .filter(option=>option.value&&option.value.toLowerCase()!=='default title');
  const variantImage=value(cells,at.variantImage);
  if(variantImage)group.imageUrls.add(variantImage);
  const variantKey=JSON.stringify(variantOptions.map(option=>[option.name.toLowerCase(),option.value.toLowerCase()]).sort(([nameA,valueA],[nameB,valueB])=>nameA.localeCompare(nameB)||valueA.localeCompare(valueB)));
  const existing=group.variantsByKey.get(variantKey);
  if(existing){
   if(!existing.imageUrl)existing.imageUrl=variantImage||rowImage||null;
   return;
  }
  const compareAt=amount(value(cells,at.compareAt)),status=statusOf(cells);
  const variant={name:group.title,variantGroupKey:handle,variantOptions,description:group.description,priceCents:Math.round(price*100),compareAtCents:compareAt>price?Math.round(compareAt*100):null,stock,collection:group.collection,subcategory:value(cells,at.subcategory),subsubcategory:value(cells,at.subsubcategory),sku:sku||undefined,status:status||undefined,imageUrl:variantImage||rowImage||null};
  group.variantsByKey.set(variantKey,variant);
  group.variants.push(variant);
 });
 const products=[...grouped.values()].flatMap(group=>group.variants.map(product=>({...product,imageUrl:product.imageUrl||group.imageUrl||null,images:[...group.imageUrls].slice(0,30)})));
 if(!products.length)throw new Error('No Shopify product variants with a price and inventory quantity were found');
 return products;
}
function openCsvImportModal(rows){
 if(!PRODUCT_CATEGORIES.length)return toast('No marketplace collections are available for this import');
 pendingImportRows=rows;
 const productCount=new Set(rows.map((row,index)=>row.variantGroupKey||`product:${index}`)).size;
 const targetCurrency=SESSION.vendor.currency||'USD',rate=(S.settings.usdToPkrRate||28000)/100;
 openD('Import Shopify products',`<form class="form" data-form="csvimport"><p>${productCount} products across ${rows.length} variants were found. Repeated Shopify image rows are combined with their product.</p><label>Prices in this CSV<select name="sourceCurrency"><option value="PKR" selected>PKR</option><option value="USD">USD</option></select><span class="hint">Prices convert automatically to your store currency (${targetCurrency}) at 1 USD = ${moneyIn(rate,'PKR')}.</span></label><label>Default marketplace collection<select name="defaultCategoryId" required><option value="">Choose a collection</option>${PRODUCT_CATEGORIES.map(category=>`<option value="${esc(category.id)}">${esc(categoryName(category))}</option>`).join('')}</select><span class="hint">Used only when a row’s Shopify category, title, or description does not match an existing marketplace collection.</span></label><div class="acts"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Import ${productCount} products</button></div></form>`);
}
function bulkProductModal(){
 const ids=[...selectedProducts];
 if(!ids.length)return toast('Select at least one product first');
 openD(`Bulk edit ${ids.length} products`,`<form class="form" data-form="bulkproduct" data-ids="${esc(JSON.stringify(ids))}">
 <p class="hint">Leave fields blank to keep those values unchanged. Percentage price changes are applied to each selected product.</p>
 <div class="two">${fld('Price change (%)','priceChangePercent','','number','min="-90" max="500" step="1"')}${fld('Set stock to','stock','','number','min="0" step="1"')}</div>
 <label>Status<select name="status"><option value="">Keep current status</option><option value="LIVE">Active</option><option value="DRAFT">Draft</option><option value="PENDING">Pending</option></select></label>
 <div class="acts"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Update selected products</button></div></form>`);
}
async function openCollectionModal(parentId=''){
 if(ROLE==='admin'){
  try{
   const {items}=await adminApi('/manage/categories');
   const parents=items.filter(category=>!category.vendorName&&category.level<2),selectedParent=parents.find(category=>category.id===parentId);
   const title=selectedParent?(selectedParent.level===1?'Add sub-sub-collection':'Add subcollection'):'Create collection';
   openD(title,`<form class="form" data-form="admincollection">${fld('Name','name','','text','required maxlength="60"')}<label>Parent collection<select name="parentId"><option value="">None — create a main collection</option>${parents.map(category=>`<option value="${esc(category.id)}" ${category.id===parentId?'selected':''}>${esc(categoryName(category))}</option>`).join('')}</select><span class="hint">Choose a main collection or subcollection. The hierarchy is limited to three levels.</span></label><label>Image (optional)<input name="collectionImageFile" data-image-upload type="file" accept="image/jpeg,image/png,image/webp"><input name="imageUrl" type="hidden"><span id="collectionImageStatus" class="hint">JPG, PNG or WebP; maximum 2.5 MB after resizing.</span></label><div class="acts"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Create</button></div></form>`);
  }catch(error){toast(error.message)}
  return;
 }
 try{
  const {items}=await adminApi('/manage/collections');
  const parents=flattenCategoryTree(items||[]).filter(category=>category.level<2),selectedParent=parents.find(category=>category.id===parentId);
  const title=selectedParent?(selectedParent.level===1?'Add sub-sub-collection':'Add subcollection'):'Create collection';
  openD(title,`<form class="form" data-form="newcollection">${fld('Collection name','name','','text','required maxlength="60"')}<label>Parent collection<select name="parentId"><option value="">Main collection</option>${parents.map(category=>`<option value="${esc(category.id)}" ${category.id===parentId?'selected':''}>${esc(categoryName(category))}</option>`).join('')}</select><span class="hint">Choose a main collection or subcollection. The hierarchy is limited to three levels.</span></label><label>Collection image (optional)<input name="collectionImageFile" data-image-upload type="file" accept="image/jpeg,image/png,image/webp"><input name="imageUrl" type="hidden"><span id="collectionImageStatus" class="hint">JPG, PNG or WebP; maximum 2.5 MB after resizing.</span></label><div class="acts"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Create collection</button></div></form>`);
 }catch(error){toast(error.message)}
}
async function resizeAndUpload(file){
 const objectUrl=URL.createObjectURL(file),image=new Image();
 try{
  await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(new Error('The selected file is not a readable image'));image.src=objectUrl});
  const scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));
  const canvas=document.createElement('canvas');
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
  canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
  canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
  const dataUrl=canvas.toDataURL('image/webp',.82);
  if(!dataUrl.startsWith('data:image/webp;base64,'))throw new Error('Your browser could not prepare the image for upload');
  return DB.uploadProductImage({name:file.name,mimeType:'image/webp',content:dataUrl.split(',')[1]});
 }finally{URL.revokeObjectURL(objectUrl)}
}
async function imageForAi(file){
 const objectUrl=URL.createObjectURL(file),image=new Image();
 try{
  await new Promise((resolve,reject)=>{image.onload=resolve;image.onerror=()=>reject(new Error('The selected file is not a readable image'));image.src=objectUrl});
  let scale=Math.min(1,1600/Math.max(image.naturalWidth,image.naturalHeight));
  for(let attempt=0;attempt<4;attempt++){
   const canvas=document.createElement('canvas');
   canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
   canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
   canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
   const dataUrl=canvas.toDataURL('image/webp',.82-attempt*.08);
   if(dataUrl.startsWith('data:image/webp;base64,')&&dataUrl.length<=3_450_000)return{content:dataUrl.split(',')[1],mimeType:'image/webp'};
   scale*=.75;
  }
  throw new Error('Choose a smaller image to use as an AI reference');
 }finally{URL.revokeObjectURL(objectUrl)}
}

function pVendors(){
 const f=F.vendors;
 return{html:`<div id="vendorApps"><div class="card"><p class="hint">Loading seller applications...</p></div></div><div class="bar">${search('vendors.q',f.q,'Search sellers')}</div><div class="card tight" id="tbl"></div>`,
 draw(){adminApi('/manage/vendors').then(({items})=>{
  const q=f.q.toLowerCase(),pending=items.filter(x=>x.status==='PENDING'),rows=items.filter(x=>x.status!=='PENDING'&&(!q||(x.businessName+' '+x.owner.name+' '+x.owner.email+' '+x.city).toLowerCase().includes(q)));
  $('#vendorApps').innerHTML=pending.length?`<div class="card apps"><h2>Applications waiting for review (${pending.length})</h2>${pending.map(x=>`<div class="row"><span><b>${esc(x.businessName)}</b> · ${esc(x.owner.name)} <span class="sub">${esc(x.owner.email)} · ${esc(x.city)} · Applied ${fdate(x.createdAt)}</span></span><span class="pill-row"><button class="btn sm pri" data-act="vapprove" data-id="${esc(x.id)}">Approve</button><button class="btn sm bad" data-act="vreject" data-id="${esc(x.id)}" data-label="Reject">Reject</button></span></div>`).join('')}</div>`:'';
  $('#tbl').innerHTML=tbl(['Seller / Store','Location','>Products','>AI credits','>Sales','>Commission rate','Status',''],rows.map(x=>`<tr><td><b>${esc(x.businessName)}</b><span class="sub">${esc(x.owner.name)} · ${esc(x.owner.email)}</span></td><td>${esc(x.city)}</td><td class="n">${x.productCount}</td><td class="n">${num(x.aiCredits)}<span class="sub">${num(x.aiCreditsUsed)} used</span></td><td class="n">${moneyIn(x.grossCents/100,x.currency)}</td><td class="n">${x.commissionBps/100}%</td><td>${badge(x.status.toLowerCase())}</td><td><button class="btn sm" data-act="editAiCredits" data-id="${esc(x.id)}">Adjust AI credits</button></td></tr>`),'','No seller accounts yet.');
 }).catch(error=>{$('#vendorApps').innerHTML=`<div class="card"><p class="err">${esc(error.message)}</p></div>`})}};
}
function vendorModal(id){
 const x=vend(id),s=vstats(id);if(!x)return;
 openD(x.name,`<p>${esc(x.owner)} · ${esc(x.email)}${x.phone?' · '+esc(x.phone):''}<br>${esc(x.city)} · joined ${fdate(x.joined)} · ${badge(x.status)}${x.about?'<br><span class="hint">'+esc(x.about)+'</span>':''}</p>
 <div class="stats4"><div><span>Sales (not cancelled)</span><b>${moneyIn(s.sales,x.currency)}</b></div><div><span>Orders</span><b>${s.orders}</b></div><div><span>Commission earned</span><b>${moneyIn(s.comm,x.currency)}</b></div><div><span>Owed to vendor</span><b>${moneyIn(s.balance,x.currency)}</b></div></div>
 <form class="form" data-form="vcomm" data-id="${id}"><label>Commission rate (%) <span class="hint">VELORA keeps this share of each delivered sale.</span><input name="commission" type="number" min="0" max="50" step="0.5" value="${x.commission}" required></label><div class="acts"><button class="btn pri">Save rate</button></div></form>
 <div class="pill-row">${x.status==='active'?`<button class="btn bad" data-act="vstatus" data-id="${id}" data-s="suspended" data-label="Suspend vendor">Suspend vendor</button>`:`<button class="btn pri" data-act="vstatus" data-id="${id}" data-s="active">Reactivate vendor</button>`}</div>`);
}

function pPayouts(){
 const v=me(),hist=S.payouts.filter(p=>!v||p.vendor===v).sort((a,b)=>a.date<b.date?1:-1);
 const currency=id=>vend(id)?.currency||hist.find(p=>p.vendor===id)?.currency||'USD';
 const histT=tbl(['Payout',...(v?[]:['Vendor']),'Date','>Amount',...(v?[]:['Payout account']),'Status',...(v?[]:[''])],hist.map(p=>`<tr><td>${esc(p.id)}</td>${v?'':`<td>${esc(vn(p.vendor))}</td>`}<td>${fdate(p.date)}</td><td class="n">${moneyIn(p.amount,p.currency||currency(p.vendor))}</td>${v?'':`<td>${esc(p.payoutMethod||'Not set')}<span class="sub">${esc(p.payoutAccountName||'')} · ${esc(p.payoutAccountNumber||'')}</span></td>`}<td>${badge(p.status)}</td>${v?'':`<td class="n">${p.status==='requested'?`<button class="btn sm pri" data-act="markpaid" data-id="${esc(p.id)}">Confirm transfer paid</button>`:''}</td>`}</tr>`),'','No payouts yet.');
 if(v){const s=vstats(v);
  const c=vend(v).currency||'USD',minimum=DB.data.payoutMinimum/100;
  return{html:`<div id="sellerPayoutPage"><div class="empty">Loading payout account...</div></div>`,
  draw(){adminApi('/manage/store').then(({item:store})=>{
   STORE_CONFIG=store;
   const saved=!!(store.payoutMethod&&store.payoutAccountName&&store.payoutAccountNumber),hasOpen=hist.some(p=>p.status==='requested');
   $('#sellerPayoutPage').innerHTML=`<div class="kpis"><div class="kpi"><span>Delivered sales</span><b>${moneyIn(s.gross,c)}</b></div><div class="kpi"><span>VELORA commission (${vend(v).commission}%)</span><b>${moneyIn(s.comm,c)}</b></div><div class="kpi"><span>Paid or requested</span><b>${moneyIn(s.paid,c)}</b></div><div class="kpi"><span>Available to withdraw</span><b>${moneyIn(s.balance,c)}</b><small>Minimum payout is ${moneyIn(minimum,c)}</small></div></div>
   <section class="card form payout-details-card"><div><h2>Manual payout details</h2><p class="hint">Save your IBAN or mobile wallet details. Only you and authorized administrators can view them.</p></div><form class="form" data-form="payout-details">
    <div class="two"><label>Payout method<select name="payoutMethod" required><option value="">Choose a method</option><option value="BANK" ${store.payoutMethod==='BANK'?'selected':''}>Bank transfer / IBAN</option><option value="JAZZCASH" ${store.payoutMethod==='JAZZCASH'?'selected':''}>JazzCash</option><option value="EASYPAISA" ${store.payoutMethod==='EASYPAISA'?'selected':''}>Easypaisa</option></select></label>${fld('Account holder name','payoutAccountName',store.payoutAccountName||'','text','required maxlength="100"')}</div>
    ${fld('IBAN / account number / wallet phone','payoutAccountNumber',store.payoutAccountNumber||'','text','required maxlength="80" autocomplete="off"')}
    <div class="acts"><button class="btn pri">Save payout details</button></div>
   </form></section>
   <div class="bar"><button class="btn pri" data-act="reqpayout" ${s.balance<minimum||!saved||hasOpen?'disabled':''}>Request payout of ${moneyIn(Math.floor(s.balance),c)}</button><span class="hint">${!saved?'Save your payout details first.':hasOpen?'A payout request is already waiting for payment.':'Earnings count once an order is delivered.'}</span></div><div class="card tight"><div class="hd" style="padding:16px 18px 0"><h2>Payout history</h2></div>${histT}</div>`;
  }).catch(error=>{$('#sellerPayoutPage').innerHTML=`<div class="empty err">${esc(error.message)}</div>`})}};
 }
 const rows=S.vendors.filter(x=>x.status!=='pending').map(x=>({x,s:vstats(x.id)}));
 return{html:`<div class="card tight"><div class="hd" style="padding:16px 18px 0"><h2>Vendor balances</h2><span class="hint">Amounts are shown in each seller's currency. Transfer to the saved account before marking a request paid.</span></div>${tbl(['Vendor','Payout account','>Delivered sales','>Commission','>Paid or requested','>Balance',''],rows.map(({x,s})=>`<tr><td>${esc(x.name)}<span class="sub">${x.commission}% commission</span></td><td>${esc(x.payoutMethod||'Not set')}<span class="sub">${esc(x.payoutAccountName||'')} · ${esc(x.payoutAccountNumber||'')}</span></td><td class="n">${moneyIn(s.gross,x.currency)}</td><td class="n">${moneyIn(s.comm,x.currency)}</td><td class="n">${moneyIn(s.paid,x.currency)}</td><td class="n"><b>${moneyIn(s.balance,x.currency)}</b></td><td class="n"><button class="btn sm pri" data-act="payvendor" data-id="${esc(x.id)}" ${s.balance<1?'disabled':''}>Record manual payout</button></td></tr>`),'')}</div>
 <div class="card tight"><div class="hd" style="padding:16px 18px 0"><h2>Payout history</h2></div>${histT}</div>`};
}

function pCustomers(){
 const v=me(),f=F.customers,spendValue=o=>v?o.total:usdEquivalent(o.total,o.currency||'USD');
 return{html:`<div class="bar">${search('customers.q',f.q,'Search customers')}</div><div class="card tight" id="tbl"></div>${v?'<p class="hint">Sellers see the customer name and country only, not contact details.</p>':''}`,
 draw(){const m=new Map(),q=f.q.toLowerCase();
  if(v)ordersView().forEach(o=>{const c=m.get(o.email)||{name:o.cust,email:o.email,country:o.country,orders:0,spent:0,last:o.date};c.orders++;if(!DONE.includes(o.status))c.spent+=spendValue(o);if(o.date>c.last)c.last=o.date;m.set(o.email,c)});
  else{S.users.filter(u=>u.role==='customer').forEach(u=>m.set(u.email,{name:u.name,email:u.email,country:'',orders:0,spent:0,last:u.createdAt}));
   ordersView().forEach(o=>{const c=m.get(o.email)||{name:o.cust,email:o.email,country:o.country,orders:0,spent:0,last:o.date};c.country=c.country||o.country;c.orders++;if(!DONE.includes(o.status))c.spent+=spendValue(o);if(c.orders===1||o.date>c.last)c.last=o.date;m.set(o.email,c)})}
  const rows=[...m.values()].filter(c=>!q||(c.name+c.email+c.country).toLowerCase().includes(q)).sort((a,b)=>b.spent-a.spent),{slice,pager}=paginate('customers',rows);
  $('#tbl').innerHTML=tbl(['Customer',...(v?[]:['Email']),'Country','>Orders',v?'>Spent':'>Spent (USD eq.)','Last order'],slice.map(c=>`<tr><td><b>${esc(c.name)}</b></td>${v?'':`<td>${esc(c.email)}</td>`}<td>${esc(c.country||'—')}</td><td class="n">${c.orders}</td><td class="n">${moneyIn(c.spent,v?SESSION.vendor.currency:'USD')}</td><td>${fdate(c.last)}</td></tr>`),pager)}};
}
function homepageConfig(value){
 const savedSlides=Array.isArray(value?.slides)&&value.slides.length?value.slides:DEFAULT_HOMEPAGE_CONFIG.slides;
 const placeholderSlides=savedSlides.length>0&&savedSlides.every(slide=>
  String(slide?.title||'').trim().toLowerCase()==='e'&&String(slide?.copy||'').trim().toLowerCase()==='e'
 );
 const slides=placeholderSlides
  ?savedSlides.map((slide,index)=>{
   const fallback=DEFAULT_HOMEPAGE_CONFIG.slides[index%DEFAULT_HOMEPAGE_CONFIG.slides.length];
   return{...fallback,...slide,title:fallback.title,copy:fallback.copy};
  })
  :savedSlides;
 return{
  ...DEFAULT_HOMEPAGE_CONFIG,
  ...value,
  collectionTitle:value?.collectionTitle&&value.collectionTitle!=='Find something worth keeping.'?value.collectionTitle:DEFAULT_HOMEPAGE_CONFIG.collectionTitle,
  slides:slides.slice(0,8).map(slide=>({
   title:typeof slide?.title==='string'?slide.title:'',
   copy:typeof slide?.copy==='string'?slide.copy:'',
   buttonText:slide?.buttonText||'Shop now',
   categorySlug:slide?.categorySlug||'all',
   imageUrl:slide?.imageUrl||null
  }))
 };
}
function bannerSlideRow(slide,index,categories){
 return`<article class="banner-builder-row" data-home-slide>
  <div class="banner-builder-heading"><b>Banner ${index+1}</b><button type="button" class="btn sm bad" data-act="removeBanner">Remove</button></div>
  ${fld('Heading (optional)','title',slide.title,'text','maxlength="100"')}
  <label>Supporting text (optional)<textarea name="copy" rows="2" maxlength="240">${esc(slide.copy||'')}</textarea></label>
  <div class="two">${fld('Button label','buttonText',slide.buttonText||'Shop now','text','required maxlength="30"')}<label>Button destination<select name="categorySlug"><option value="all" ${slide.categorySlug==='all'?'selected':''}>All products</option>${categories.map(category=>`<option value="${esc(category.slug)}" ${slide.categorySlug===category.slug?'selected':''}>${esc(categoryName(category))}</option>`).join('')}</select></label></div>
  <label>Banner image<input type="file" data-banner-image-upload accept="image/jpeg,image/png,image/webp"><input type="hidden" name="imageUrl" value="${esc(slide.imageUrl||'')}"><span class="hint" data-image-status>${slide.imageUrl?'Image saved':'Upload an image or use the selected collection photo.'}</span>${slide.imageUrl?`<img class="banner-image-preview" data-image-preview src="${esc(slide.imageUrl)}" alt="Banner preview">`:'<img class="banner-image-preview" data-image-preview alt="Banner preview" hidden>'}</label>
 </article>`;
}
function collectBannerSlides(form){
 return $$('.banner-builder-row',form).map(row=>({
  title:row.querySelector('[name="title"]').value.trim(),
  copy:row.querySelector('[name="copy"]').value.trim(),
  buttonText:row.querySelector('[name="buttonText"]').value.trim(),
  categorySlug:row.querySelector('[name="categorySlug"]').value,
  imageUrl:row.querySelector('[name="imageUrl"]').value||null
 }));
}
function adminCollectionTable(categories){
 return tbl(['Collection','>Products','>Subcollections','Status',''],categories.map(category=>`<tr><td><div class="collection-name" style="padding-left:${(category.level||0)*20}px">${category.imageUrl?`<img src="${esc(category.imageUrl)}" alt="" loading="lazy">`:''}<span><b>${esc(category.name)}</b><span class="sub">${esc(category.slug)}${category.parentName?` · Under: ${esc(category.parentName)}`:''}${category.vendorName?` · Seller: ${esc(category.vendorName)}`:''}</span></span></div></td><td class="n">${category.productCount}</td><td class="n">${category.subcategoryCount}</td><td>${badge(category.visible?'active':'inactive')}</td><td class="n">${category.vendorName||category.level>=2?'':`<button class="btn sm pri" data-act="newsubcategory" data-parent-id="${esc(category.id)}">${category.level===1?'Add sub-sub-collection':'Add subcollection'}</button> `}<button class="btn sm" data-act="cattoggle" data-id="${esc(category.id)}" data-visible="${category.visible}">${category.visible?'Hide from store':'Show in store'}</button> <button class="btn sm bad" data-act="catdelete" data-id="${esc(category.id)}" data-label="Delete collection">Delete</button></td></tr>`),'','No website collections yet. Create one to add it to the storefront.');
}
function pAdminCollections(){
 return{html:`<div id="adminCollectionsPage"><div class="empty">Loading marketplace collections...</div></div>`,
 draw(){adminApi('/manage/categories').then(({items})=>{
  const root=$('#adminCollectionsPage');if(!root)return;
  root.innerHTML=`<div class="website-intro"><div><span class="eyebrow">MARKETPLACE</span><h2>Collections</h2><p>Create and manage the collections displayed on your storefront.</p></div><button class="btn pri" data-act="newcollection">${ic('plus')}Create collection</button></div>
   <section class="card website-section collection-management"><div class="hd"><div><h2>Marketplace collections</h2><p class="hint">Visible collections appear on the storefront, Shop menu and footer.</p></div></div>
    <div id="adminCollections">${adminCollectionTable(items)}</div>
   </section>`;
 }).catch(error=>{$('#adminCollectionsPage').innerHTML=`<div class="empty err">${esc(error.message)}</div>`})}};
}
function pWebsiteDesign(){
 return{html:`<div id="websiteBuilder"><div class="empty">Loading website design settings...</div></div>`,
 draw(){Promise.all([adminApi('/manage/settings'),adminApi('/manage/categories')]).then(([settings,{items:categories}])=>{
  const root=$('#websiteBuilder');if(!root)return;
  const config=homepageConfig(settings.item.homepageConfig);
  const visibleCategories=categories.filter(category=>category.visible);
  config.slides=config.slides.map((slide,index)=>({
   ...slide,
   categorySlug:visibleCategories.some(category=>category.slug===slide.categorySlug)?slide.categorySlug:visibleCategories[index]?.slug||'all'
  }));
  root.innerHTML=`<div class="website-intro"><div><span class="eyebrow">MARKETPLACE DESIGN</span><h2>Design your website</h2><p>Manage the homepage hero, brand accent and live collections. Saved changes appear on the public store.</p></div><a class="btn sm" href="../index.html" target="_blank" rel="noopener">View storefront ↗</a></div>
   <form class="form website-design-form" data-form="homepage">
    <section class="card website-section"><div class="hd"><div><h2>Homepage slider</h2><p class="hint">Add up to 8 banners. Live slides rotate automatically; shoppers can still use the arrows.</p></div><button type="button" class="btn sm" data-act="addBanner">${ic('plus')}Add banner</button></div>
     <div class="banner-builder-list" id="bannerBuilder">${config.slides.map((slide,index)=>bannerSlideRow(slide,index,visibleCategories)).join('')}</div>
    </section>
    <section class="card website-section"><div class="hd"><div><h2>Homepage collection section</h2><p class="hint">All visible collections are listed in the homepage cards, Shop menu and footer.</p></div></div>
     <div class="two">${fld('Section eyebrow','collectionEyebrow',config.collectionEyebrow,'text','required maxlength="50"')}${fld('Section heading','collectionTitle',config.collectionTitle,'text','required maxlength="100"')}</div>
     <label>Section description<textarea name="collectionCopy" rows="2" maxlength="240">${esc(config.collectionCopy)}</textarea></label>
     <label class="color-setting">Brand accent color<input type="color" name="accentColor" value="${esc(config.accentColor)}"><span class="hint">Used on primary buttons and selected links.</span></label>
     <div class="homepage-section-toggles"><b>Show on the homepage</b><label class="chk"><input type="checkbox" name="showDeals" ${config.showDeals?'checked':''}> Flash deals</label><label class="chk"><input type="checkbox" name="showBestSellers" ${config.showBestSellers?'checked':''}> Best sellers</label><label class="chk"><input type="checkbox" name="showTopRated" ${config.showTopRated?'checked':''}> Top rated</label><label class="chk"><input type="checkbox" name="showTrustSection" ${config.showTrustSection?'checked':''}> Delivery and trust information</label></div>
    </section>
    <div class="bar"><span class="feature-note">Images upload securely to your configured Supabase Storage bucket.</span><button class="btn pri push">Save website design</button></div>
   </form>
   <section class="card website-section collection-management"><div class="hd"><div><h2>Website collections</h2><p class="hint">Create collections here; visible collections appear on the storefront. Existing product categories stay attached to their products.</p></div><button class="btn pri" data-act="newcollection">${ic('plus')}Create collection</button></div>
    <div id="adminCollections">${adminCollectionTable(categories)}</div>
   </section>`;
 }).catch(error=>{const root=$('#websiteBuilder');if(root)root.innerHTML=`<div class="empty err">${esc(error.message)}</div>`})}};
}
function pCoupons(){
 return{html:`<div class="bar"><button class="btn pri push" data-act="newc">${ic('plus')}Add coupon</button></div><div class="card tight">${tbl(['Code','Discount','>Minimum order','Expires','>Used','Status',''],S.coupons.map(c=>`<tr><td><b>${esc(c.code)}</b></td><td>${c.type==='percent'?c.value+'% off':usd(c.value)+' off'}</td><td class="n">${c.min?usd(c.min):'None'}</td><td>${fdate(c.expires)}</td><td class="n">${num(c.uses)}</td><td>${badge(c.active?'active':'inactive')}</td><td class="n"><button class="btn sm" data-act="togc" data-id="${esc(c.code)}">${c.active?'Turn off':'Turn on'}</button> <button class="btn sm bad" data-act="delc" data-id="${esc(c.code)}" data-label="Delete">Delete</button></td></tr>`),'')}</div>`};
}
function pSettings(){
 const s=S.settings;
 return{html:`<form class="card form" data-form="settings" style="max-width:640px"><h2>Store settings</h2><div class="two">${fld('Store name','name',s.name,'text','required')}${fld('Support email','email',s.email,'email','required')}</div>
 <div class="two">${fld('Default commission (%)','commission',s.commission,'number','required min="0" max="50" step="0.5"')}${fld('Free delivery from (USD)','freeShip',s.freeShip,'number','required min="0"')}</div>${fld('Delivery fee (USD)','ship',s.ship,'number','required min="0" step="0.5"')}
 <label class="chk"><input type="checkbox" name="signup" ${s.signup?'checked':''}> Let new sellers apply to join</label>
 <div class="acts"><button class="btn pri">Save settings</button></div></form>`};
}

function pProfile(){
 const x=SESSION.vendor;
 return{html:`<form class="card form" data-form="profile" style="max-width:640px"><h2>Store profile</h2><p class="hint">Shown to customers on your storefront page.</p>${fld('Store name','name',x.name,'text','required maxlength="60"')}<div class="two">${fld('City','city',x.city,'text','required')}<label>Home country<input value="${esc(x.homeCountryName||x.homeCountryCode||'Not set')}" disabled><span class="hint">Your home country was selected when you registered. Manage the countries you serve under Markets.</span></label></div><div class="two"><label>Store currency<select name="currency"><option value="USD" ${(x.currency||'USD')==='USD'?'selected':''}>USD — US Dollar</option><option value="PKR" ${x.currency==='PKR'?'selected':''}>PKR — Pakistani Rupee</option></select><span class="hint">Currency locks after you add products or make sales, preserving existing price/order history.</span></label>${fld('Phone','phone',x.phone||'','tel')}</div><label>About your store<textarea name="about" rows="4" maxlength="400">${esc(x.about||'')}</textarea></label>
 <div class="two"><label>Commission rate<input value="${x.commission}%" disabled></label><label>Payout details<input value="Added with VELORA support" disabled></label></div>
 <div class="acts"><a class="btn" href="../index.html#s-${x.id}" target="_blank" rel="noopener">View my storefront</a><button class="btn pri">Save profile</button></div></form>`};
}

function pAdminMarkets(){
 return{html:`<div id="adminMarketsPage"><div class="empty">Loading markets...</div></div>`,
 draw(){adminApi('/manage/admin/markets').then(({items})=>{
  const root=$('#adminMarketsPage');if(!root)return;
  root.innerHTML=`<div class="website-intro"><div><span class="eyebrow">MARKETPLACE</span><h2>Markets</h2><p>Only active countries appear to shoppers and sellers. Set a current exchange rate before enabling a country. Rates are managed manually; no external currency API is used.</p></div></div>
   <section class="card website-section"><div class="hd"><div><h2>Add country</h2><p class="hint">Use the two-letter country code and three-letter currency code, for example AE and AED.</p></div></div><form class="form market-create" data-form="market-create"><div class="two">${fld('Country code','code','','text','required minlength="2" maxlength="2" pattern="[A-Za-z]{2}"')}${fld('Country name','name','','text','required maxlength="80"')}</div><div class="two">${fld('Currency code','currencyCode','','text','required minlength="3" maxlength="3" pattern="[A-Za-z]{3}"')}${fld('Currency units per 1 USD','usdExchangeRate','','number','min="0.00000001" max="1000000" step="any"')}</div>${fld('Sort order','sortOrder','100','number','min="0" max="10000" step="1"')}<p class="hint">New countries start disabled. Set their exchange rate, then enable them below.</p><div class="acts"><button class="btn pri">Add country</button></div></form></section>
   <section class="card tight website-section"><div class="hd" style="padding:16px 18px 0"><h2>Country access and exchange rates</h2></div>${tbl(['Country','Codes and USD rate','Seller markets','Status',''],items.map(country=>`<tr><td><b>${esc(country.name)}</b></td><td><form class="market-country-form" data-form="market-country" data-code="${esc(country.code)}"><input type="hidden" name="name" value="${esc(country.name)}"><div class="two"><label>Currency<input name="currencyCode" value="${esc(country.currencyCode)}" required minlength="3" maxlength="3" pattern="[A-Za-z]{3}"></label><label>Units / USD<input name="usdExchangeRate" type="number" value="${country.usdExchangeRate??''}" min="0.00000001" max="1000000" step="any" required></label></div><label>Sort order<input name="sortOrder" type="number" value="${country.sortOrder}" min="0" max="10000" step="1" required></label><button class="btn sm pri">Save rate</button></form></td><td class="n">${num(country.sellerCount||0)}</td><td>${badge(country.active?'active':'inactive')}</td><td class="n"><button class="btn sm" data-act="market-toggle" data-code="${esc(country.code)}" data-active="${country.active}" ${!country.active&&!(Number(country.usdExchangeRate)>0)?'disabled title="Enter a valid exchange rate first"':''}>${country.active?'Disable':'Enable'}</button></td></tr>`),'','No countries are configured yet.')}</section>`;
 }).catch(error=>{const root=$('#adminMarketsPage');if(root)root.innerHTML=`<div class="empty err">${esc(error.message)}</div>`})}};
}

function pSellerMarkets(){
 return{html:`<div id="sellerMarketsPage"><div class="empty">Loading your markets...</div></div>`,
 draw(){adminApi('/manage/markets').then(({homeCountry,items,available})=>{
  const root=$('#sellerMarketsPage');if(!root)return;
  const configured=new Map(items.map(item=>[item.countryCode,item]));
  root.innerHTML=`<div class="website-intro"><div><span class="eyebrow">SELLER STUDIO</span><h2>Markets</h2><p>Your home country is always enabled. Add other active VELORA countries only if you can deliver there, and enter delivery fees in that market’s currency.</p></div></div><div class="card tight"><form class="form" data-form="seller-markets"><div class="tw"><table><thead><tr><th>Market</th><th>Sales currency</th><th>Delivery fee</th><th>Availability</th></tr></thead><tbody>${available.map(country=>{
   const current=configured.get(country.code),home=country.code===homeCountry.code,enabled=home||!!current?.enabled,fee=current?.deliveryFeeCents==null?'':(current.deliveryFeeCents/100);
   return`<tr><td><label class="chk"><input type="checkbox" name="market-${esc(country.code)}" ${enabled?'checked':''} ${home?'disabled':''}> <b>${esc(country.name)}</b>${home?'<span class="hint">Home market</span>':''}</label></td><td>${esc(country.currencyCode)}</td><td><label><span class="hint">${esc(country.currencyCode)}</span><input type="number" name="fee-${esc(country.code)}" value="${fee}" min="0" step="0.01" ${enabled&&!home?'required':''} ${!enabled?'disabled':''} placeholder="${home?'Platform default':'Enter fee'}" aria-label="Delivery fee in ${esc(country.currencyCode)}"></label></td><td>${badge(enabled?'active':'inactive')}</td></tr>`;
  }).join('')}</tbody></table></div><p class="hint">A blank home-market fee uses the platform’s default delivery fee. International markets need a seller-set fee. Customers only see your products in countries that are active on VELORA and enabled here.</p><div class="acts"><button class="btn pri">Save markets</button></div></form></div>`;
 }).catch(error=>{const root=$('#sellerMarketsPage');if(root)root.innerHTML=`<div class="empty err">${esc(error.message)}</div>`})}};
}

const STORE_THEMES=[
 {id:'nordic',name:'Nordic Atelier',color:'#14566A',layout:'editorial',style:'nordic',hero:'Everyday, considered.',description:'A quiet editorial storefront with considered typography and generous space.',announcement:'A quieter kind of everyday · Complimentary delivery over $75',storyTitle:'Thoughtful pieces. A little more room to breathe.',collectionTitle:'The considered wardrobe',collections:['Soft essentials','Objects for living','Made to last'],heroImage:'photo-1539109136881-3be0616acf4b',products:['photo-1523275335684-37898b6baf30','photo-1600210492486-724fe5c67fb0','photo-1539109136881-3be0616acf4b']},
 {id:'obsidian',name:'Obsidian',color:'#0F1115',layout:'grid',style:'obsidian',hero:'Objects with intention.',description:'A dark, gallery-like canvas with high contrast and a sharp architectural grid.',announcement:'OBSIDIAN / OBJECTS FOR MODERN LIVING',storyTitle:'Less noise. Better objects.',collectionTitle:'The Obsidian index',collections:['Technology','Daily objects','New forms'],heroImage:'photo-1498049794561-7780e7231661',products:['photo-1498049794561-7780e7231661','photo-1523275335684-37898b6baf30','photo-1511707171634-5f897ff02aa9']},
 {id:'olive',name:'Olive House',color:'#54634A',layout:'editorial',style:'olive',hero:'Make room for calm.',description:'Organic colour, soft corners and a relaxed, home-first editorial layout.',announcement:'A HOME THAT FEELS LIKE YOURS · EXPLORE THE LIVING EDIT',storyTitle:'A slower rhythm for the spaces you love.',collectionTitle:'Bring the outside in',collections:['Natural textures','Quiet corners','Little rituals'],heroImage:'photo-1600210492486-724fe5c67fb0',products:['photo-1600210492486-724fe5c67fb0','photo-1596462502278-27bfdc403348','photo-1539109136881-3be0616acf4b']},
 {id:'sable',name:'Sable Studio',color:'#75543B',layout:'grid',style:'sable',hero:'Made to be kept.',description:'Warm paper tones, tactile imagery and a boutique product-first presentation.',announcement:'SABLE STUDIO · SMALL DETAILS, WELL MADE',storyTitle:'The beauty of choosing fewer, finer things.',collectionTitle:'Collected by hand',collections:['Leather & form','The keepsake edit','Warm neutrals'],heroImage:'photo-1539109136881-3be0616acf4b',products:['photo-1539109136881-3be0616acf4b','photo-1596462502278-27bfdc403348','photo-1523275335684-37898b6baf30']},
 {id:'cobalt',name:'Cobalt Form',color:'#364A79',layout:'editorial',style:'cobalt',hero:'Form meets function.',description:'A graphic, asymmetrical storefront for design-led objects and modern utility.',announcement:'COBALT FORM / DESIGN FOR DAILY USE',storyTitle:'Utility can have a point of view.',collectionTitle:'Designed to work beautifully',collections:['Studio tech','Useful forms','Everyday carry'],heroImage:'photo-1519389950473-47ba0277781c',products:['photo-1498049794561-7780e7231661','photo-1511707171634-5f897ff02aa9','photo-1523275335684-37898b6baf30']},
 {id:'rose',name:'Rose Archive',color:'#9B5363',layout:'grid',style:'rose',hero:'A softer point of view.',description:'A romantic beauty and accessories edit with sculpted shapes and gentle rose tones.',announcement:'THE ROSE ARCHIVE · YOUR NEW FAVOURITES, FOUND',storyTitle:'Small rituals, made a little more special.',collectionTitle:'A softer kind of statement',collections:['Beauty rituals','Modern heirlooms','The rose edit'],heroImage:'photo-1596462502278-27bfdc403348',products:['photo-1596462502278-27bfdc403348','photo-1523275335684-37898b6baf30','photo-1539109136881-3be0616acf4b']}
];
let STORE_CONFIG=null;
function storeTheme(store){return STORE_THEMES.find(theme=>theme.color.toLowerCase()===String(store.themeColor||'').toLowerCase()&&theme.layout===store.storeLayout)||STORE_THEMES.find(theme=>theme.layout===store.storeLayout)||null}
function storePayload(store,theme){
 return{businessName:store.businessName,city:store.city,slug:store.slug,logoUrl:store.logoUrl||null,bannerUrl:store.bannerUrl||null,themeColor:store.themeColor||theme?.color||'#14566A',storeDescription:store.storeDescription||'',storeLayout:store.storeLayout||theme?.layout||'grid',whatsappNumber:store.whatsappNumber||null,whatsappEnabled:!!store.whatsappEnabled,payoutMethod:store.payoutMethod||null,payoutAccountName:store.payoutAccountName||null,payoutAccountNumber:store.payoutAccountNumber||null,currency:store.currency};
}
const themePhoto=(id,width)=>`https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=80`;
function themePreview(theme,name='Your store'){
 return`<div class="theme-demo theme-demo-${theme.style}" style="--theme-accent:${theme.color}"><div class="theme-demo-nav"><b>${esc(name)}</b><span>${esc(theme.collections.join('　 ·　 '))}</span></div><section class="theme-demo-hero"><img src="${themePhoto(theme.heroImage,900)}" alt="" loading="lazy"><div class="theme-demo-copy"><small>${esc(theme.announcement)}</small><h2>${esc(theme.hero)}</h2><span>${esc(theme.collections[0])}　↗</span></div></section><div class="theme-demo-heading"><span>${esc(theme.name.toUpperCase())}</span><b>${esc(theme.collectionTitle)}</b></div><section class="theme-demo-products">${theme.products.map((image,index)=>`<article><img src="${themePhoto(image,420)}" alt="" loading="lazy"><span>${esc(theme.collections[index])}</span></article>`).join('')}</section><div class="theme-demo-footer">${esc(theme.storyTitle)}</div></div>`;
}
function renderThemePreviewPage(themeId){
 const theme=STORE_THEMES.find(item=>item.id===themeId);if(!theme){location.replace('index.html#store');return}
 const params=new URLSearchParams(location.search),name=params.get('storeName')||'Your store',description=params.get('storeDescription')||theme.description;
 const image=(id,width=1000)=>themePhoto(id,width);
 const gallery=[...theme.products,theme.heroImage,theme.products[1]];
 document.body.classList.add('theme-preview-page');
 document.title=`${theme.name} — Store Preview`;
 $('#ptitle').textContent='Store preview';
 $('#main').innerHTML=`<div class="theme-preview-toolbar"><a href="index.html#store">← Back to themes</a><span>Full storefront preview · not published</span></div>
 <div class="full-theme-page full-theme-${theme.style}" style="--store-accent:${theme.color}">
  <div class="preview-announcement">${esc(theme.announcement)} <span>Discover the new season</span></div>
  <header class="preview-site-nav"><a class="preview-brand" href="#preview-top">${esc(name)}</a><nav aria-label="Store preview navigation"><a href="#preview-top">Home</a><a href="#preview-collections">Collections</a><a href="#preview-products">Shop</a><a href="#preview-story">Our story</a></nav><div class="preview-nav-actions"><span>⌕</span><span>♡</span><span>Bag&nbsp; 0</span></div></header>
  <div class="preview-store-main" id="preview-top">
   <section class="preview-hero"><img src="${image(theme.heroImage,1800)}" alt="${esc(theme.name)} lifestyle preview"><div class="preview-hero-copy"><span class="preview-eyebrow">${esc(theme.name.toUpperCase())} · THE LATEST EDIT</span><h1>${esc(theme.hero)}</h1><p>${esc(description)}</p><a href="#preview-products">Explore the collection</a></div></section>
   <section class="preview-benefits"><span>Thoughtful design</span><span>Independent stores</span><span>Delivery across Pakistan</span></section>
   <section class="preview-content-section" id="preview-products"><div class="preview-section-heading"><div><span class="preview-eyebrow">${esc(theme.name.toUpperCase())} · A THOUGHTFUL EDIT</span><h2>${esc(theme.collectionTitle)}</h2></div><a href="#preview-collections">Explore all</a></div><div class="preview-product-grid">${gallery.slice(0,4).map((photo,index)=>`<article><img src="${image(photo,700)}" alt="Theme sample image ${index+1}" loading="lazy"><span>${esc(theme.collections[index%theme.collections.length])}</span></article>`).join('')}</div></section>
   <section class="preview-story" id="preview-story"><img src="${image(theme.products[1],1100)}" alt="Lifestyle image for ${esc(theme.name)}" loading="lazy"><div><span class="preview-eyebrow">${esc(theme.name.toUpperCase())} · OUR POINT OF VIEW</span><h2>${esc(theme.storyTitle)}</h2><p>${esc(description)}</p><a href="#preview-collections">Discover the edit</a></div></section>
   <section class="preview-content-section" id="preview-collections"><div class="preview-section-heading"><div><span class="preview-eyebrow">SHOP BY COLLECTION</span><h2>${esc(theme.collectionTitle)}</h2></div></div><div class="preview-collection-grid">${theme.products.slice(0,3).map((photo,index)=>`<a href="#preview-products"><img src="${image(photo,800)}" alt="" loading="lazy"><b>${esc(theme.collections[index])}</b></a>`).join('')}</div></section>
   <section class="preview-newsletter"><span class="preview-eyebrow">A NOTE FROM ${esc(name.toUpperCase())}</span><h2>${esc(theme.name)} updates, occasionally.</h2><p>${esc(theme.description)}</p><div><input aria-label="Email address" placeholder="Your email address"><button type="button">Join the list</button></div></section>
  </div>
  <footer class="preview-store-footer"><div><b>${esc(name)}</b><p>${esc(description)}</p></div><div><b>Explore</b><a href="#preview-products">Shop all</a><a href="#preview-collections">Collections</a></div><div><b>Help</b><a href="#preview-top">Contact</a><a href="#preview-top">Shipping &amp; returns</a></div><div><b>Follow along</b><span>Instagram&nbsp; · &nbsp;TikTok</span></div><small>Theme preview only · Your live catalogue and store details will appear after publishing.</small></footer>
 </div>`;
}
function pStore(){
 return{html:`<div id="storeStudio" class="empty">Loading your theme library...</div>`,
 draw(){adminApi('/manage/store').then(({item:x})=>{
  STORE_CONFIG=x;
  const active=storeTheme(x);
  $('#storeStudio').innerHTML=`<div class="plan-intro"><span class="eyebrow">ONLINE STORE</span><h2>Your storefront themes</h2><p>Choose a theme, activate it for your store, then open its customizer. Your current theme is marked clearly below.</p></div>
  ${active?`<section class="active-theme-banner"><span class="active-check">✓</span><div><b>${esc(active.name)} is active</b><small>Your live storefront is using this theme.</small></div><a class="btn pri" href="#customize">Customize theme</a></section>`:'<div class="feature-note">Choose a theme and activate it before opening the customizer.</div>'}
  <div class="theme-library-grid">${STORE_THEMES.slice(0,4).map(theme=>{const isActive=active?.id===theme.id;return`<article class="theme-library-card">${themePreview(theme,x.businessName)}<div class="theme-card-content"><div class="theme-card-title"><div><h3>${esc(theme.name)}</h3><p>${esc(theme.description)}</p></div>${isActive?'<span class="theme-active-badge">Active</span>':''}</div><div class="theme-card-actions"><button class="btn sm" data-act="previewTheme" data-theme-id="${theme.id}">Preview</button><button class="btn sm ${isActive?'':'pri'}" data-act="activateTheme" data-theme-id="${theme.id}" ${isActive?'disabled':''}>${isActive?'Active':'Activate theme'}</button>${isActive?'<a class="btn sm pri" href="#customize">Customize</a>':'<button class="btn sm" type="button" disabled title="Activate this theme first">Customize</button>'}</div></div></article>`}).join('')}</div>
  <div class="feature-note">Choose one of four storefront themes, then customize your branding, colors, banner and WhatsApp button.</div>`;
 }).catch(error=>{$('#storeStudio').innerHTML=`<div class="empty err">${esc(error.message)}</div>`})}};
}
function pCustomizer(){
 return{html:`<div id="themeCustomizer" class="empty">Loading active theme...</div>`,
 draw(){adminApi('/manage/store').then(async({item:x})=>{
  STORE_CONFIG=x;
  const theme=storeTheme(x),root=$('#themeCustomizer');if(!root)return;
  if(!theme){root.innerHTML=`<div class="card"><h2>Activate a theme first</h2><p class="hint">Choose a theme from your library and activate it before customizing.</p><a class="btn pri" href="#store">Browse themes</a></div>`;return}
  const defaultTheme={
   version:1,page:'Home',
   settings:{accentColor:x.themeColor||theme.color,font:'Editorial',buttonStyle:'Rounded',logoUrl:x.logoUrl||''},
   sections:[
    {id:'header',type:'header',title:'Header',visible:true,settings:{storeName:x.businessName},blocks:[{id:'header-nav',type:'navigation',label:'Navigation',visible:true}]},
    {id:'hero',type:'hero',title:'Hero banner',visible:true,settings:{heading:theme.hero,subheading:x.storeDescription||theme.description,imageUrl:'',buttonText:'Explore the collection',buttonLink:'#products',backgroundColor:theme.color},blocks:[{id:'hero-copy',type:'text',label:'Heading and description',visible:true},{id:'hero-button',type:'button',label:'Call to action',visible:true}]},
    {id:'products',type:'products',title:'Product catalogue',visible:true,settings:{heading:theme.collectionTitle||'Shop the collection'},blocks:[{id:'product-grid',type:'product-grid',label:'Product grid',visible:true}]},
    {id:'footer',type:'footer',title:'Footer',visible:true,settings:{copy:x.storeDescription||'Thoughtful finds from independent stores.'},blocks:[{id:'footer-copy',type:'text',label:'Store description',visible:true}]}
   ]
  };
  let editorDraft=defaultTheme,editorSelected='hero',editorPanel='section',editorDevice='desktop',editorUndo=[],editorRedo=[],editorSaved=true;
  const copyDraft=()=>JSON.parse(JSON.stringify(editorDraft));
  const sectionTypes=[
   ['imageText','Image with text'],['video','Video'],['testimonials','Testimonials'],['faq','FAQ'],['countdown','Countdown banner'],['newsletter','Newsletter']
  ];
  const fieldFor=(section,key,label,type='text')=>`<label class="theme-field">${label}${type==='color'?`<input type="color" data-theme-section="${section.id}" data-theme-key="${key}" value="${esc(section.settings[key]||'#ffffff')}">`:`<input type="text" data-theme-section="${section.id}" data-theme-key="${key}" value="${esc(section.settings[key]||'')}" maxlength="500">`}</label>`;
  const renderPreview=()=>{
   const accent=/^#[0-9a-f]{6}$/i.test(editorDraft.settings.accentColor||'')?editorDraft.settings.accentColor:theme.color,sections=editorDraft.sections.filter(section=>section.visible);
   const font=editorDraft.settings.font==='Modern'?'Inter,system-ui,sans-serif':editorDraft.settings.font==='Classic'?'Times New Roman,serif':'Georgia,serif';
   const buttonRadius=editorDraft.settings.buttonStyle==='Square'?'0':editorDraft.settings.buttonStyle==='Pill'?'999px':'6px';
   return `<div class="theme-live-preview" style="--editor-accent:${esc(accent)};--editor-font:${font};--editor-button-radius:${buttonRadius}">
    ${sections.map(section=>section.type==='header'?`<header class="editor-preview-header" data-preview-section="${section.id}"><b>${editorDraft.settings.logoUrl?`<img src="${esc(editorDraft.settings.logoUrl)}" alt="${esc(section.settings.storeName||x.businessName)}">`:esc(section.settings.storeName||x.businessName)}</b><nav>Home　 Collections　 Shop　 Our story</nav><span>Bag　0</span></header>`:section.type==='hero'?`<section class="editor-preview-hero ${editorSelected===section.id?'is-selected':''}" data-preview-section="${section.id}" style="background-color:${/^#[0-9a-f]{6}$/i.test(section.settings.backgroundColor||'')?section.settings.backgroundColor:accent}">${section.settings.imageUrl?`<img src="${esc(section.settings.imageUrl)}" alt="" loading="lazy">`:''}<div><small>${esc(theme.name.toUpperCase())} · THE LATEST EDIT</small><h1>${esc(section.settings.heading||'Your headline')}</h1><p>${esc(section.settings.subheading||'Add a description for your store.')}</p><a href="${esc(themeLink(section.settings.buttonLink))}">${esc(section.settings.buttonText||'Shop now')}　↗</a></div></section>`:section.type==='products'?`<section class="editor-preview-products ${editorSelected===section.id?'is-selected':''}" data-preview-section="${section.id}" id="products"><span>THE VELORA EDIT</span><h2>${esc(section.settings.heading||'Shop the collection')}</h2><div class="editor-preview-cards"><i></i><i></i><i></i></div></section>`:section.type==='footer'?`<footer class="editor-preview-footer ${editorSelected===section.id?'is-selected':''}" data-preview-section="${section.id}"><b>${esc(x.businessName)}</b><p>${esc(section.settings.copy||'Your store, your story.')}</p></footer>`:`<section class="editor-preview-extra ${editorSelected===section.id?'is-selected':''}" data-preview-section="${section.id}"><small>${esc(section.title.toUpperCase())}</small><h2>${esc(section.settings.heading||section.title)}</h2><p>${esc(section.settings.copy||'Add your content in the settings panel.')}</p></section>`).join('')}
   </div>`;
  };
  const renderEditor=()=>{
   const selected=editorDraft.sections.find(section=>section.id===editorSelected);
   const settingsPanel=editorPanel==='theme'
    ?`<h3>Theme settings</h3>${fieldFor({id:'theme',settings:editorDraft.settings},'accentColor','Accent color','color')}<label class="theme-field">Typography<select data-theme-global="font"><option ${editorDraft.settings.font==='Editorial'?'selected':''}>Editorial</option><option ${editorDraft.settings.font==='Modern'?'selected':''}>Modern</option><option ${editorDraft.settings.font==='Classic'?'selected':''}>Classic</option></select></label><label class="theme-field">Button style<select data-theme-global="buttonStyle"><option ${editorDraft.settings.buttonStyle==='Rounded'?'selected':''}>Rounded</option><option ${editorDraft.settings.buttonStyle==='Square'?'selected':''}>Square</option><option ${editorDraft.settings.buttonStyle==='Pill'?'selected':''}>Pill</option></select></label>${fieldFor({id:'theme',settings:editorDraft.settings},'logoUrl','Logo URL')}`
    :selected?`<h3>${esc(selected.title)} settings</h3>${(selected.type==='hero'?[['heading','Heading'],['subheading','Subheading'],['imageUrl','Image URL'],['buttonText','Button text'],['buttonLink','Button link']]:selected.type==='header'?[['storeName','Store name']]:selected.type==='products'?[['heading','Section heading']]:selected.type==='footer'?[['copy','Footer text']]:[['heading','Heading'],['copy','Content']]).map(([key,label])=>fieldFor(selected,key,label,key==='backgroundColor'?'color':'text')).join('')}${selected.type==='hero'?`${fieldFor(selected,'backgroundColor','Background color','color')}<label class="theme-field">Upload hero image<input type="file" accept="image/jpeg,image/png,image/webp" data-theme-image-upload><small>JPG, PNG or WebP · max 12 MB</small></label>`:''}<div class="theme-blocks"><b>Blocks</b>${selected.blocks.map(block=>`<div class="theme-block-row"><span>⠿　${esc(block.label)}</span><button type="button" class="theme-icon-button" data-editor-block-delete="${block.id}" aria-label="Remove ${esc(block.label)}">×</button></div>`).join('')}<button class="theme-add-block" type="button" data-editor-act="add-block">＋ Add block</button></div>`
    :'<h3>Section settings</h3><p class="hint">Select a section or edit Theme settings.</p>';
   root.innerHTML=`<div class="theme-editor-shell">
    <header class="theme-editor-topbar"><a class="theme-editor-back" href="#store">← <span>Themes par wapas</span></a><div class="theme-editor-title"><b>${esc(theme.name)}</b><select aria-label="Page to edit" data-editor-page><option>Home</option><option>Product</option><option>Collection</option><option>Cart</option></select></div><div class="theme-editor-actions"><button type="button" class="theme-top-icon ${editorDevice==='desktop'?'active':''}" data-editor-act="desktop" aria-label="Desktop preview">▣</button><button type="button" class="theme-top-icon ${editorDevice==='mobile'?'active':''}" data-editor-act="mobile" aria-label="Mobile preview">▯</button><button type="button" data-editor-act="undo" ${editorUndo.length?'':'disabled'}>↶ Undo</button><button type="button" data-editor-act="redo" ${editorRedo.length?'':'disabled'}>↷ Redo</button><span class="theme-save-status">${editorSaved?'Saved':'Unsaved changes'}</span><a class="btn" href="../index.html#s-${esc(x.id)}" target="_blank" rel="noopener">View store</a><button type="button" data-editor-act="save" class="btn">Save</button><button type="button" data-editor-act="publish" class="btn pri">Publish</button></div>
    </header><div class="theme-editor-workspace">
     <aside class="theme-editor-left"><div class="theme-panel-heading"><span>HOME PAGE</span><button type="button" class="theme-icon-button" aria-label="More page actions">···</button></div><div class="theme-section-list">${editorDraft.sections.map((section,index)=>`<article class="theme-section-item ${section.id===editorSelected&&editorPanel==='section'?'selected':''}" draggable="true" data-editor-section="${section.id}"><button type="button" class="theme-section-select" data-editor-select="${section.id}"><span class="theme-drag">⠿</span><span>${esc(section.title)}</span></button><button type="button" class="theme-icon-button" data-editor-visible="${section.id}" aria-label="${section.visible?'Hide':'Show'} ${esc(section.title)}">${section.visible?'◉':'◌'}</button><button type="button" class="theme-icon-button" data-editor-delete="${section.id}" aria-label="Delete ${esc(section.title)}">×</button></article>${section.id===editorSelected&&editorPanel==='section'?`<div class="theme-block-list">${section.blocks.map(block=>`<button type="button" class="theme-block-link" data-editor-select="${section.id}">${block.visible?'◦':'◌'}　${esc(block.label)}</button>`).join('')}<button type="button" class="theme-add-block" data-editor-act="add-block">＋ Add block</button></div>`:''}`).join('')}</div><button type="button" class="theme-add-section" data-editor-act="add-section">＋ Add section</button><button type="button" class="theme-settings-tab ${editorPanel==='theme'?'selected':''}" data-editor-act="theme-settings">⚙　Theme settings</button></aside>
     <main class="theme-editor-canvas ${editorDevice==='mobile'?'mobile':''}"><div class="theme-preview-label">${esc(editorDraft.page)} · Live preview <span>${editorDevice==='desktop'?'Desktop':'Mobile'}</span></div>${renderPreview()}</main>
     <aside class="theme-editor-right">${settingsPanel}</aside>
    </div><div class="theme-editor-add-menu" ${root.dataset.addOpen==='true'?'':'hidden'}>${sectionTypes.map(([type,label])=>`<button type="button" data-editor-add="${type}">${esc(label)}</button>`).join('')}</div></div>`;
   root.dataset.addOpen='false';
  };
  const refreshEditorPreview=()=>{const preview=$('.theme-live-preview',root);if(preview)preview.outerHTML=renderPreview();$('.theme-save-status',root).textContent=editorSaved?'Saved':'Unsaved changes'};
  const remember=()=>{editorUndo.push(copyDraft());if(editorUndo.length>50)editorUndo.shift();editorRedo=[]};
  root.addEventListener('input',event=>{
   const target=event.target;
   if(target.dataset.themeGlobal){remember();editorDraft.settings[target.dataset.themeGlobal]=target.value;editorSaved=false;refreshEditorPreview();return}
   if(!target.dataset.themeSection||!target.dataset.themeKey)return;
   remember();
   if(target.dataset.themeSection==='theme')editorDraft.settings[target.dataset.themeKey]=target.value;
   else{const section=editorDraft.sections.find(item=>item.id===target.dataset.themeSection);if(section)section.settings[target.dataset.themeKey]=target.value}
   editorSaved=false;refreshEditorPreview();
  });
  root.addEventListener('change',event=>{
   if(event.target.matches('[data-editor-page]')){remember();editorDraft.page=event.target.value;editorSaved=false;$('.theme-preview-label',root).innerHTML=`${esc(editorDraft.page)} · Live preview <span>${editorDevice==='desktop'?'Desktop':'Mobile'}</span>`}
   if(event.target.matches('[data-theme-image-upload]')&&event.target.files?.[0]){
    const file=event.target.files[0];event.target.value='';
    if(!['image/jpeg','image/png','image/webp'].includes(file.type))return toast('Choose a JPG, PNG or WebP image');
    if(file.size>12*1024*1024)return toast('Choose an image smaller than 12 MB');
    resizeAndUpload(file).then(url=>{const section=editorDraft.sections.find(item=>item.id===editorSelected);if(!section)return;remember();section.settings.imageUrl=url;editorSaved=false;const imageInput=$(`[data-theme-section="${section.id}"][data-theme-key="imageUrl"]`,root);if(imageInput)imageInput.value=url;refreshEditorPreview();toast('Hero image uploaded')}).catch(error=>toast(error.message));
   }
  });
  root.addEventListener('click',async event=>{
   const button=event.target.closest('button,[data-preview-section]');if(!button)return;
   if(button.dataset.previewSection){editorSelected=button.dataset.previewSection;editorPanel='section';renderEditor();return}
   if(button.dataset.editorSelect){editorSelected=button.dataset.editorSelect;editorPanel='section';renderEditor();return}
   if(button.dataset.editorVisible){const section=editorDraft.sections.find(item=>item.id===button.dataset.editorVisible);if(section){remember();section.visible=!section.visible;editorSaved=false;renderEditor()}return}
   if(button.dataset.editorDelete){remember();editorDraft.sections=editorDraft.sections.filter(item=>item.id!==button.dataset.editorDelete);editorSelected=editorDraft.sections[0]?.id||'';editorSaved=false;renderEditor();return}
   if(button.dataset.editorBlockDelete){const section=editorDraft.sections.find(item=>item.id===editorSelected);if(section){remember();section.blocks=section.blocks.filter(block=>block.id!==button.dataset.editorBlockDelete);editorSaved=false;renderEditor()}return}
   if(button.dataset.editorAdd){const type=button.dataset.editorAdd,label=sectionTypes.find(item=>item[0]===type)?.[1]||type;remember();const section={id:`${type}-${Date.now()}`,type,title:label,visible:true,settings:{heading:label,copy:''},blocks:[{id:`block-${Date.now()}`,type:'text',label:'Text',visible:true}]};editorDraft.sections.splice(Math.max(0,editorDraft.sections.length-1),0,section);editorSelected=section.id;editorPanel='section';editorSaved=false;root.dataset.addOpen='false';renderEditor();return}
   const action=button.dataset.editorAct;if(!action)return;
   if(action==='add-section'){root.dataset.addOpen='true';renderEditor();root.dataset.addOpen='true';return}
   if(action==='add-block'){const section=editorDraft.sections.find(item=>item.id===editorSelected);if(section){remember();section.blocks.push({id:`block-${Date.now()}`,type:'text',label:`Text ${section.blocks.length+1}`,visible:true});editorSaved=false;renderEditor()}return}
   if(action==='theme-settings'){editorPanel='theme';renderEditor();return}
   if(action==='desktop'||action==='mobile'){editorDevice=action;renderEditor();return}
   if(action==='undo'&&editorUndo.length){editorRedo.push(copyDraft());editorDraft=editorUndo.pop();editorSaved=false;renderEditor();return}
   if(action==='redo'&&editorRedo.length){editorUndo.push(copyDraft());editorDraft=editorRedo.pop();editorSaved=false;renderEditor();return}
   if(action==='save'||action==='publish'){
    try{
     if(!editorSaved||action==='publish'){const saved=await adminApi('/manage/store/theme/draft','PUT',editorDraft);editorDraft=saved.item.themeDraft;editorSaved=true}
     if(action==='publish'){const published=await adminApi('/manage/store/theme/publish','POST');editorDraft=published.item.themeDraft;toast('Theme published to your live store')}
     else toast('Draft saved');
     renderEditor();
    }catch(error){toast(error.message)}
   }
  });
  root.addEventListener('dragstart',event=>{const section=event.target.closest('[data-editor-section]');if(section){event.dataTransfer.setData('text/plain',section.dataset.editorSection);event.dataTransfer.effectAllowed='move'}});
  root.addEventListener('dragover',event=>{if(event.target.closest('[data-editor-section]'))event.preventDefault()});
  root.addEventListener('drop',event=>{
   const target=event.target.closest('[data-editor-section]'),sourceId=event.dataTransfer.getData('text/plain');if(!target||!sourceId||sourceId===target.dataset.editorSection)return;
   event.preventDefault();remember();const from=editorDraft.sections.findIndex(section=>section.id===sourceId),to=editorDraft.sections.findIndex(section=>section.id===target.dataset.editorSection);if(from<0||to<0)return;
   const [moved]=editorDraft.sections.splice(from,1);editorDraft.sections.splice(to,0,moved);editorSaved=false;renderEditor();
  });
  const savedTheme=await adminApi('/manage/store/theme');
  if(savedTheme.item.themeDraft)editorDraft=savedTheme.item.themeDraft;
  else if(savedTheme.item.themePublished)editorDraft=savedTheme.item.themePublished;
  const defaultHeroImage=themePhoto(theme.heroImage,1200);
  const heroSection=editorDraft.sections.find(section=>section.type==='hero');
  if(heroSection?.settings?.imageUrl&&(
   heroSection.settings.imageUrl===defaultHeroImage||
   String(heroSection.settings.imageUrl).includes(theme.heroImage)
  ))heroSection.settings.imageUrl='';
  editorSelected=editorDraft.sections.find(section=>section.type==='hero')?.id||editorDraft.sections[0]?.id||'';
  editorSaved=true;renderEditor();
 }).catch(error=>{$('#themeCustomizer').innerHTML=`<div class="empty err">${esc(error.message)}</div>`})}};
}

function pCollections(){
 return{html:`<p class="feature-note">Marketplace collections are managed by the Super Admin. Choose one of these shared collections when adding a product; sellers cannot create separate categories.</p><div class="card tight" id="collections"><div class="empty">Loading marketplace collections...</div></div>`,
 draw(){const token=localStorage.getItem('velora_session_token'),base=location.hostname==='localhost'?'http://localhost:4000/api':'/api';fetch(base+'/manage/collections',{headers:{Authorization:'Bearer '+token}}).then(r=>r.json()).then(b=>{
  const rows=flattenCategoryTree(b.items||[]),$el=$('#collections');
  $el.innerHTML=rows.length?`<div class="tw"><table><thead><tr><th>Marketplace collection</th><th>Child collections</th><th>Products</th></tr></thead><tbody>${rows.map(category=>`<tr><td><div class="collection-name" style="padding-left:${category.level*20}px">${category.imageUrl?`<img src="${esc(category.imageUrl)}" alt="" loading="lazy">`:''}<span><b>${esc(category.name)}</b>${category.parentName?`<span class="sub">Under: ${esc(category.parentName)}</span>`:''}</span></div></td><td>${category.subcategoryCount||0}</td><td>${category._count?.products||0}</td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">No marketplace collections have been created yet. Contact the Super Admin.</div>';
 }).catch(()=>{$('#collections').innerHTML='<div class="empty">Sign in again to manage collections.</div>'})}};
}

function pSubscription(){
 return{html:`<div class="plan-intro"><span class="eyebrow">SELLER PLANS</span><h2>Choose the right plan for your store</h2><p>Start with the tools you need today and scale your catalogue as your business grows.</p></div><div class="plans" id="plans"><div class="card"><p class="hint">Loading available plans...</p></div></div><p class="billing-note">Subscription billing is not connected yet. You can compare plans, but choosing one will not charge you or activate a subscription.</p>`,
 draw(){Promise.all([adminApi('/manage/subscriptions/plans'),adminApi('/manage/subscriptions/mine')]).then(([plans,current])=>{
  const active=current.item;
  $('#plans').innerHTML=(plans.items||[]).map((plan,index)=>{
   const featured=plan.name.toLowerCase()==='growth',selected=active?.planId===plan.id||(!active&&plan.name.toLowerCase()==='basic');
   const monthly=plan.priceCents===0?'$0':moneyIn(plan.priceCents/100,'USD');
   const planName=plan.name.toLowerCase()==='basic'?'Basic (Free)':plan.name;
   const aiCreditsPeriod=plan.aiCreditsPeriod==='ONE_TIME'?'one-time':'per month';
     const caption=plan.maxProducts>=25000?'For high-volume catalogues':plan.maxProducts>=10000?'For fast-growing independent stores':plan.maxProducts>=2000?'For growing stores':'A generous free start for new stores';
     return`<article class="plan-card ${featured?'featured':''}">${featured?'<span class="plan-tag">MOST POPULAR</span>':''}<h3>${esc(planName)}</h3><p class="plan-price">${monthly}<small>${plan.priceCents===0?'':' / mo'}</small></p><p class="plan-caption">${caption}</p><ul><li>Up to ${num(plan.maxProducts)} catalogue products</li><li>CSV imports and bulk editing</li><li>${num(plan.aiCredits)} AI credits ${aiCreditsPeriod}</li><li>Orders and earnings dashboard</li></ul><button class="btn ${featured?'pri':''}" data-act="chooseplan" data-plan="${esc(plan.name)}" ${selected?'disabled':''}>${selected?'Current plan':'Choose '+esc(plan.name)}</button></article>`;
  }).join('')||'<div class="empty">No subscription plans are available.</div>';
 }).catch(error=>{$('#plans').innerHTML=`<div class="card err">${esc(error.message)}</div>`})}};
}
function pAiAdmin(){
 return{html:`<div id="aiAdminPage"><div class="empty">Loading AI controls and usage...</div></div>`,
 draw(){Promise.all([adminApi('/manage/ai/admin/settings'),adminApi('/manage/ai/admin/overview')]).then(([settings,overview])=>{
  const root=$('#aiAdminPage');if(!root)return;
  const s=settings.item;
  root.innerHTML=`<div class="website-intro"><div><span class="eyebrow">PLATFORM AI</span><h2>AI controls &amp; usage</h2><p>Control generation availability, credit prices, seller balances and plan allocations.</p><span class="hint">Models: ${esc(settings.models.text)} for text · ${esc(settings.models.image)} for images</span></div></div>
   <div class="kpis"><div class="kpi"><span>Credits used today</span><b>${num(overview.today.credits)}</b><small>${num(overview.today.requests)} successful AI calls</small></div><div class="kpi"><span>Images today</span><b>${num(overview.today.images)}</b><small>Generated or improved product images</small></div><div class="kpi"><span>Text requests today</span><b>${num(overview.today.text)}</b><small>Titles, descriptions, tags and listings</small></div><div class="kpi"><span>Lifetime AI credits</span><b>${num(overview.lifetime.credits)}</b><small>${num(overview.lifetime.requests)} successful calls</small></div></div>
   <form class="card form" data-form="ai-settings"><h2>Master switch &amp; credit rates</h2><label class="chk"><input type="checkbox" name="enabled" ${s.enabled?'checked':''}> Enable AI across the platform</label><div class="two"><label class="chk"><input type="checkbox" name="textEnabled" ${s.textEnabled?'checked':''}> Enable AI text generation</label><label class="chk"><input type="checkbox" name="imageEnabled" ${s.imageEnabled?'checked':''}> Enable AI image generation</label></div>
    <div class="two">${fld('Generate title (credits)','titleCredits',s.titleCredits,'number','required min="1" max="50"')}${fld('Generate description (credits)','descriptionCredits',s.descriptionCredits,'number','required min="1" max="50"')}</div>
    <div class="two">${fld('Generate SEO tags (credits)','seoCredits',s.seoCredits,'number','required min="1" max="50"')}${fld('Auto-fill full listing (credits)','fullListingCredits',s.fullListingCredits,'number','required min="1" max="100"')}</div>
    ${fld('Generate / improve product image (credits)','imageCredits',s.imageCredits,'number','required min="1" max="100"')}<div class="acts"><button class="btn pri">Save AI settings</button></div>
   </form>
   <section class="card website-section"><div class="hd"><div><h2>Subscription plan AI allocations</h2><p class="hint">These are plan entitlements; billing and automatic monthly renewals are not connected.</p></div></div>${settings.plans.map(plan=>`<form class="form ai-plan-row" data-form="ai-plan" data-id="${esc(plan.id)}"><b>${esc(plan.name)}</b>${fld('Credits','aiCredits',plan.aiCredits,'number','required min="0" max="1000000')}<label>Allocation period<select name="aiCreditsPeriod"><option value="ONE_TIME" ${plan.aiCreditsPeriod==='ONE_TIME'?'selected':''}>One time</option><option value="MONTHLY" ${plan.aiCreditsPeriod==='MONTHLY'?'selected':''}>Monthly</option></select></label><button class="btn sm pri">Save ${esc(plan.name)}</button></form>`).join('')}</section>
   <section class="card website-section"><div class="hd"><div><h2>Manual seller credits</h2><p class="hint">Use a positive number to grant credits or a negative number to deduct them. Every adjustment is recorded.</p></div></div><form class="form" data-form="ai-adjustment"><div class="two"><label>Seller<select name="vendorId" required>${overview.vendors.map(vendor=>`<option value="${esc(vendor.id)}">${esc(vendor.businessName)} · ${num(vendor.aiCredits)} credits</option>`).join('')}</select></label>${fld('Credit adjustment (+/-)','amount','','number','required min="-100000" max="100000" step="1"')}</div>${fld('Reason','reason','','text','required minlength="3" maxlength="200')}<div class="acts"><button class="btn pri">Apply adjustment</button></div></form></section>
   <section class="card tight"><div class="hd" style="padding:16px 18px 0"><h2>Recent AI usage and credit changes</h2></div>${tbl(['Seller','Feature / adjustment','Model / reason','>Credits','Time'],overview.logs.map(log=>`<tr><td>${esc(log.sellerName)}</td><td>${esc(log.feature.replaceAll('_',' ').toLowerCase())}</td><td>${esc(log.reason||log.model||'—')}</td><td class="n">${log.feature==='ADMIN_ADJUSTMENT'?(log.credits>0?'+':'')+num(log.credits):'-'+num(log.credits)}</td><td>${fdt(log.createdAt)}</td></tr>`),'','No AI requests recorded yet.')}</section>`;
 }).catch(error=>{$('#aiAdminPage').innerHTML=`<div class="empty err">${esc(error.message)}</div>`})}};
}

/* ---------- shell ---------- */
const PAGES={dashboard:{t:'Dashboard',i:'grid',make:pDashboard},orders:{t:'Orders',i:'bag',make:pOrders},products:{t:'Products',i:'box',seller:1,make:pProducts},collections:{t:'Collections',i:'tag',seller:1,make:pCollections},subscription:{t:'Subscription',i:'wallet',seller:1,make:pSubscription},vendors:{t:'Vendors',i:'store',admin:1,make:pVendors},ai:{t:'AI controls',i:'gear',admin:1,make:pAiAdmin},payouts:{t:'Earnings',vt:'Earnings',i:'wallet',make:pPayouts},customers:{t:'Customers',i:'users',make:pCustomers},websiteCollections:{t:'Collections',i:'tag',admin:1,make:pAdminCollections},categories:{t:'Website design',i:'store',admin:1,make:pWebsiteDesign},coupons:{t:'Coupons',i:'ticket',admin:1,make:pCoupons},settings:{t:'Settings',i:'gear',admin:1,make:pSettings},profile:{t:'Store profile',i:'store',seller:1,make:pProfile},markets:{t:'Markets',i:'store',admin:1,make:pAdminMarkets},sellerMarkets:{t:'Markets',i:'store',seller:1,make:pSellerMarkets}};
let cur=null,curKey='dashboard';
function counts(){const v=me();return{orders:ordersView().filter(o=>o.status==='pending').length,vendors:S.vendors.filter(x=>x.status==='pending').length,products:S.products.filter(p=>(!v||p.vendor===v)&&p.status==='pending').length,payouts:v?0:S.payouts.filter(p=>p.status==='requested').length}}
const LOGO='<span class="logo">VELORA<i></i></span>';
const sellerNavGroups=[
 ['Workspace',['dashboard']],
 ['Sales',['orders','customers']],
 ['Catalog',['products','collections']],
 ['Growth',['subscription']],
 ['Finance',['payouts']],
 ['Store profile',['profile','sellerMarkets']]
];
const adminNavGroups=[
 ['Command Center',['dashboard']],
 ['Marketplace',['orders','websiteCollections','categories','markets']],
 ['Sellers & buyers',['vendors','customers']],
 ['Finance',['payouts']],
 ['Growth',['coupons']],
 ['AI & automation',['ai']],
 ['Platform settings',['settings']]
];
const unavailableNav=[['Inbox','users'],['Reviews','users'],['Campaigns','tag'],['Discounts','ticket'],['Flash deals','ticket'],['Attribution','grid'],['Reports','grid'],['Live view','grid']];
const unavailableAdminNav=[['KYC verification','users'],['Seller support access','users'],['Commission rules','wallet'],['Homepage builder','store'],['Flash deal approvals','ticket'],['Theme manager','store'],['Theme security scanner','gear'],['Escrow management','wallet'],['Courier integrations','box'],['Resolution center','users']];
function navLink(k,c){
 const p=PAGES[k];
 return`<a href="#${k}" class="${k===curKey?'on':''}" ${k===curKey?'aria-current="page"':''}>${ic(p.i)}${p.vt||p.t}${c[k]?`<span class="cnt">${c[k]}</span>`:''}</a>`;
}
function openCommand(){
 if(ROLE!=='seller'||!SESSION)return;
 renderCommandResults('');
 const menu=$('#commandDialog');if(!menu.open)menu.showModal();
 $('#commandInput').value='';$('#commandInput').focus();
}
function renderCommandResults(query){
 const q=query.trim().toLowerCase(),items=[];
 const pages=Object.entries(PAGES).filter(([,p])=>!p.admin&&(!p.seller||ROLE==='seller')).map(([key,p])=>({label:p.vt||p.t,hint:'Go to page',kind:'page',value:key,icon:p.i}));
 items.push(...pages,{label:'Open settings',hint:'Settings drawer',kind:'settings',value:'settings-drawer',icon:'gear'});
 items.push({label:'Show pending orders',hint:'Filter to unfulfilled',kind:'pending',value:'pending',icon:'bag'});
 if(q)items.push(...ordersView().filter(o=>(o.id+' '+o.cust+' '+o.status).toLowerCase().includes(q)).slice(0,4).map(o=>({label:`${o.id} · ${o.cust}`,hint:cap(o.status),kind:'order',value:o.id,icon:'bag'})));
 if(q&&me())items.push(...S.products.filter(p=>p.vendor===me()&&(p.name+' '+p.sku).toLowerCase().includes(q)).slice(0,4).map(p=>({label:p.name,hint:`${p.sku} · ${cap(p.status)}`,kind:'product',value:p.name,icon:'box'})));
 const matches=items.filter(item=>!q||(item.label+' '+item.hint).toLowerCase().includes(q));
 $('#commandResults').innerHTML=matches.length?matches.slice(0,10).map(item=>`<button type="button" data-cmd-kind="${item.kind}" data-cmd-value="${esc(item.value)}">${ic(item.icon)}<span>${esc(item.label)}</span><small>${esc(item.hint)}</small></button>`).join(''):'<p class="empty">No matching commands, orders, or products.</p>';
}
function goToPage(key){
 if(key==='settings-drawer'){const settings=$('#settingsDialog');if(!settings.open)settings.showModal();return}
 if(location.hash==='#'+key){refresh();return}
 location.hash=key;
}
function handleCommand(kind,value){
 $('#commandDialog').close();
 if(kind==='settings'){goToPage('settings-drawer');return}
 if(kind==='page'){goToPage(value);return}
 if(kind==='pending'){F.orders.status='pending';goToPage('orders');return}
 if(kind==='order'){orderModal(value);return}
 if(kind==='product'){F.products.q=value;goToPage('products')}
}
function gateHTML(inner){document.body.classList.add('gate');$('#main').innerHTML=`<div class="gatebox">${inner}</div>`;$('#ptitle').textContent='';document.title=(ROLE==='seller'?'Seller Studio':'Command Center')+' — VELORA'}
function loginGate(){
 const seller=ROLE==='seller';
 gateHTML(`<div class="card form" style="padding:26px"><h1>${seller?'Seller Studio sign in':'Command Center sign in'}</h1><p class="hint">${seller?'Manage your products, orders and earnings on VELORA.':'Super Admin control room for the VELORA marketplace.'}</p>
 <form class="form" data-form="login">${fld('Email','email','','email','required autocomplete="username"')}${fld('Password','password','','password','required autocomplete="current-password"')}<div class="err" id="lerr" role="alert"></div><button class="btn pri">Sign in</button></form>
 ${seller?'<p>New to VELORA? <a class="link" href="register.html">Register as a seller</a></p>':''}<p><a class="link" href="${seller?'../index.html':'../index.html'}">Back to the store</a></p></div>`);
}
function statusGate(v){
 const m={pending:['Your application is under review','We are checking your store details. This usually takes one to two business days. You can sign in again later to see the result.'],rejected:['Your application was not approved','Your application did not meet our requirements. You can contact support at '+S.settings.email+' to ask why.'],suspended:['Your seller account is suspended','New orders are paused. Contact support at '+S.settings.email+' to resolve this.']}[v.status]||['Account unavailable','Contact support.'];
 gateHTML(`<div class="card" style="padding:26px"><h1>${m[0]}</h1><p><b>${esc(v.name)}</b> · ${badge(v.status)}</p><p>${m[1]}</p><div class="acts"><a class="btn" href="../index.html">Back to the store</a><button class="btn pri" data-act="logout">Sign out</button></div></div>`);
}
function render(){
 const previewId=new URLSearchParams(location.search).get('theme-preview');
 if(previewId)return renderThemePreviewPage(previewId);
 SESSION=DB.session();S=DB.data;
 if(!SESSION||SESSION.user.role!==ROLE||(ROLE==='seller'&&!SESSION.vendor))return loginGate();
 if(ROLE==='seller'&&SESSION.vendor.status!=='active')return statusGate(SESSION.vendor);
 document.body.classList.remove('gate');
 const v=me(),seller=ROLE==='seller';
 const h=location.hash.slice(1);curKey=PAGES[h]?h:'dashboard';
 if(PAGES[curKey].admin&&seller||PAGES[curKey].seller&&!seller)curKey='dashboard';
 const pg=PAGES[curKey],c=counts(),title=(seller&&pg.vt)||pg.t;
 document.body.classList.toggle('theme-editor-mode',seller&&curKey==='customize');
 const renderGroups=groups=>groups.map(([group,keys])=>`<div class="nav-section">${group}</div>${keys.map(k=>navLink(k,c)).join('')}`).join('');
 $('#nav').innerHTML=seller?renderGroups(sellerNavGroups)+`<div class="nav-section">Coming soon</div>${unavailableNav.map(([name,icon])=>`<span class="nav-unavailable" aria-disabled="true" title="${name} is not connected yet">${ic(icon)}${name}<small>Later</small></span>`).join('')}`:ROLE==='admin'?renderGroups(adminNavGroups)+`<div class="nav-section">Integration roadmap</div>${unavailableAdminNav.map(([name,icon])=>`<span class="nav-unavailable" aria-disabled="true" title="${name} is not connected to the platform yet">${ic(icon)}${name}<small>Later</small></span>`).join('')}`:Object.entries(PAGES).filter(([,p])=>!p.seller).map(([k])=>navLink(k,c)).join('');
 $('#ptitle').textContent=title; document.title=title+' — VELORA '+(seller?'Seller Studio':'Command Center');
 if($('#topActions'))$('#topActions').innerHTML=seller?`<span class="ai-credit-badge" id="aiCreditBadge">⚡ AI Credits: …</span><button class="command-trigger" type="button" data-act="command" aria-label="Search commands"><svg class="ic" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/></svg><span>Search anything...</span><kbd>Ctrl K</kbd></button>`:'';
 if(seller)refreshAiCreditUI().catch(error=>{const badge=$('#aiCreditBadge');if(badge){badge.textContent='AI Credits unavailable';badge.title=error.message}});
 if($('#copilot'))$('#copilot').hidden=!seller;
 $('#who').innerHTML=(v?`<span class="av">${esc(SESSION.vendor.name[0])}</span><span>${esc(SESSION.user.name)}<small>${esc(SESSION.vendor.name)}</small></span>`:`<span class="av">A</span><span>${esc(SESSION.user.name)}<small>${esc(S.settings.name)} admin</small></span>`)+(seller?'<button class="btn sm" data-act="settingsdrawer">Settings</button>':'')+'<button class="btn sm" data-act="logout" style="margin-inline-start:auto">Sign out</button>';
 cur=pg.make();$('#main').innerHTML=cur.html;cur.draw&&cur.draw();
}
const refresh=()=>{const y=scrollY;render();scrollTo(0,y)};
addEventListener('hashchange',()=>{closeD();if($('#settingsDialog')?.open)$('#settingsDialog').close();document.body.classList.remove('menu');render();scrollTo(0,0)});

/* ---------- events ---------- */
document.addEventListener('click',e=>{
 const b=e.target.closest('button,a,tr[data-order],tr[data-vendor]');if(!b)return;const d=b.dataset;
 if(d.cmdKind)return handleCommand(d.cmdKind,d.cmdValue);
 if(d.orderFilter){F.orders.status=d.orderFilter;PG.orders=1;refresh();return}
 if(d.theme){const form=$('#storeStudio form');if(form){form.elements.themeColor.value=d.theme;form.elements.layout.value=d.layout;$$('.theme-choice',form).forEach(choice=>choice.classList.toggle('selected',choice===b));$('.store-preview .preview-head',form).style.borderColor=d.theme}return}
 if(d.set){const [path,val]=d.set.split('=');if(path){const [pg,k]=path.split('.');F[pg][k]=val;PG[pg]=1}}
 if(d.order)return orderModal(d.order);
 if(d.vendor)return vendorModal(d.vendor);
 if(d.pg){const [k,n]=d.pg.split(':');PG[k]=(PG[k]||1)+ +n;return cur.draw()}
 const a=d.act;if(d.aiAction)return runAiAction(b,d.aiAction);if(!a)return;
 if(a==='close')closeD();
 else if(a==='close-settings')$('#settingsDialog').close();
 else if(a==='command')openCommand();
 else if(a==='settingsdrawer')$('#settingsDialog').showModal();
 else if(a==='previewTheme'){const theme=STORE_THEMES.find(item=>item.id===d.themeId);if(theme&&STORE_CONFIG){const url=new URL(location.href);url.hash='';url.search='';url.searchParams.set('theme-preview',theme.id);url.searchParams.set('storeName',STORE_CONFIG.businessName||'Your store');url.searchParams.set('storeDescription',STORE_CONFIG.storeDescription||theme.description);window.open(url.toString(),'_blank','noopener,noreferrer')}}
 else if(a==='activateTheme'){const theme=STORE_THEMES.find(item=>item.id===d.themeId);if(!theme||!STORE_CONFIG)return toast('Theme details are not loaded. Refresh and try again.');adminApi('/manage/store','PUT',storePayload(STORE_CONFIG,theme)).then(()=>{toast(theme.name+' is now active');refresh()}).catch(error=>toast(error.message))}
 else if(a==='csvpick')$('#productCsv').click();
 else if(a==='bulkedit')bulkProductModal();
 else if(a==='dedupeProducts')openD('Remove exact duplicate products',`<form class="form" data-form="productdedupe"><p>This checks only your products. It keeps one row when seller, title, collection, size/color options, and price all match. Other variants stay, duplicate photos are merged into the gallery, and order history is preserved.</p><div class="acts"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn bad">Remove exact duplicates</button></div></form>`);
 else if(a==='newcollection')openCollectionModal();
 else if(a==='newsubcategory')openCollectionModal(d.parentId);
 else if(a==='addBanner'){
  const form=$('#homepageBuilderForm')||$('form[data-form="homepage"]');
  if(!form)return;
  const rows=$$('.banner-builder-row',form),destination=form.querySelector('[name="categorySlug"]');
  const categories=[...(destination?.options||[])].slice(1).map(option=>({slug:option.value,name:option.textContent}));
  if(rows.length>=8)return toast('You can add up to 8 banners');
  const defaults={title:'',copy:'',buttonText:'Shop now',categorySlug:'all',imageUrl:null};
  $('#bannerBuilder',form).insertAdjacentHTML('beforeend',bannerSlideRow(defaults,rows.length,categories));
 }
 else if(a==='removeBanner'){
  const form=$('form[data-form="homepage"]'),rows=$$('.banner-builder-row',form);
  if(rows.length<=1)return toast('Keep at least one homepage banner');
  b.closest('[data-home-slide]')?.remove();
  $$('.banner-builder-row',form).forEach((row,index)=>row.querySelector('.banner-builder-heading b').textContent=`Banner ${index+1}`);
 }
 else if(a==='chooseplan')openD('Subscription billing unavailable','<p>Plans are listed for comparison, but subscription payments are not connected yet. No plan will be activated or charged until secure billing is configured.</p>');
 else if(a==='aiViewPlans'){closeD();goToPage('subscription')}
 else if(a==='aiTopup'){closeD();const email=S.settings.email||'support@velora.store';openD('Request an AI credit top-up',`<p>Contact platform support to request a manual AI credit adjustment. Administrators record every adjustment.</p><div class="acts"><button type="button" class="btn" data-act="close">Close</button><a class="btn pri" href="mailto:${esc(email)}?subject=AI%20credit%20top-up">Email support</a></div>`)}
 else if(a==='editAiCredits'){const vendor=S.vendors.find(item=>item.id===d.id);if(!vendor)return toast('Seller details could not be loaded');openD('Adjust AI credits',`<p><b>${esc(vendor.name)}</b> · Current balance: ${num(vendor.aiCredits||0)}</p><form class="form" data-form="ai-adjustment" data-id="${esc(vendor.id)}">${fld('Credit adjustment (+/-)','amount','','number','required min="-100000" max="100000" step="1"')}${fld('Reason','reason','','text','required minlength="3" maxlength="200')}<div class="acts"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Apply adjustment</button></div></form>`)}
 else if(a==='market-toggle'){
  const active=d.active==='true';
  adminApi('/manage/admin/markets/'+encodeURIComponent(d.code),'PATCH',{active:!active}).then(()=>{toast(`Market ${active?'disabled':'enabled'}`);refresh()}).catch(error=>toast(error.message));
 }
 else if(a==='menu')document.body.classList.toggle('menu');
 else if(a==='newp')openProductModal();
 else if(a==='editp')openProductModal(d.id);
 else if(a==='pstat')adminApi('/manage/products/'+encodeURIComponent(d.id)+'/review','PATCH',{status:d.s.toUpperCase()}).then(()=>DB.refreshProducts()).then(()=>{refresh();toast(d.s==='live'?'Product approved':'Product rejected')}).catch(error=>toast(error.message));
 else if(a==='delp'){if(!armed(b))return;DB.deleteProduct(d.id).then(result=>{closeD();refresh();toast(result.archived?'Product archived because it has order history':'Product deleted')}).catch(error=>toast(error.message))}
 else if(a==='vapprove'){adminApi('/manage/vendors/'+encodeURIComponent(d.id),'PATCH',{status:'ACTIVE'}).then(()=>{refresh();toast('Seller approved')}).catch(error=>toast(error.message))}
 else if(a==='vreject'){if(!armed(b,'Click again to reject'))return;adminApi('/manage/vendors/'+encodeURIComponent(d.id),'PATCH',{status:'REJECTED'}).then(()=>{refresh();toast('Application rejected')}).catch(error=>toast(error.message))}
 else if(a==='logout'){DB.logout();location.hash='';render()}
 else if(a==='vstatus'){if(d.s==='suspended'&&!armed(b))return;vend(d.id).status=d.s;save();closeD();refresh();toast(d.s==='active'?'Vendor reactivated':'Vendor suspended')}
 else if(a==='payvendor'){
  const vendor=vend(d.id);if(!vendor)return toast('Seller details could not be loaded');
  if(!vendor.payoutMethod||!vendor.payoutAccountName||!vendor.payoutAccountNumber)return toast('This seller has not saved payout details');
  openD('Confirm manual bank transfer',`<p>Transfer funds to this seller outside VELORA, then record the payment.</p><div class="card payout-account-summary"><b>${esc(vendor.name)}</b><span>${esc(vendor.payoutMethod)}</span><b>${esc(vendor.payoutAccountName)}</b><bdi>${esc(vendor.payoutAccountNumber)}</bdi><small>Available balance: ${moneyIn(vendor.balance,vendor.currency)}</small></div><div class="acts"><button class="btn" data-act="close">Cancel</button><button class="btn pri" data-act="confirmvendorpayout" data-id="${esc(d.id)}">I transferred — mark paid</button></div>`);
 }
 else if(a==='confirmvendorpayout'){if(!armed(b,'Click again after transfer'))return;adminApi('/manage/payouts','POST',{vendorId:d.id}).then(()=>DB.refreshCatalog()).then(()=>{closeD();refresh();toast('Manual payout recorded for '+vn(d.id))}).catch(error=>toast(error.message))}
 else if(a==='markpaid'){if(!armed(b,'Click again to confirm'))return;adminApi('/manage/payouts/'+encodeURIComponent(d.id)+'/pay','PATCH').then(()=>DB.refreshCatalog()).then(()=>{refresh();toast('Payout marked as paid')}).catch(error=>toast(error.message))}
 else if(a==='reqpayout')adminApi('/manage/payouts/request','POST',{}).then(()=>DB.refreshCatalog()).then(()=>{refresh();toast('Payout request submitted')}).catch(error=>toast(error.message));
 else if(a==='setstatus'){const s=$('#ostatus').value;DB.setOrderStatus(d.id,s).then(()=>DB.refreshManagedOrders()).then(()=>{closeD();refresh();toast('Order marked as '+s)}).catch(error=>toast(error.message))}
 else if(a==='cattoggle')adminApi('/manage/categories/'+encodeURIComponent(d.id),'PATCH',{visible:d.visible!=='true'}).then(()=>{refresh();DB.refreshCatalog().catch(error=>toast('Collection visibility saved, but storefront data could not refresh: '+error.message));toast(d.visible==='true'?'Collection hidden':'Collection visible')}).catch(error=>toast(error.message));
 else if(a==='catdelete'){if(!armed(b,'Click again to delete'))return;adminApi('/manage/categories/'+encodeURIComponent(d.id),'DELETE').then(()=>Promise.all([DB.refreshCatalog()])).then(()=>{refresh();toast('Collection deleted')}).catch(error=>toast(error.message))}
 else if(a==='newc')openD('Add coupon',`<form class="form" data-form="newc">${fld('Code','code','','text','required maxlength="20" style="text-transform:uppercase"')}<div class="two"><label>Type<select name="type"><option value="percent">Percent off</option><option value="fixed">Amount off (USD)</option></select></label>${fld('Value','value','','number','required min="1" step="0.5"')}</div><div class="two">${fld('Minimum order (USD)','min',0,'number','min="0"')}${fld('Expires','expires','','date','required')}</div><div class="acts"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn pri">Add coupon</button></div></form>`);
 else if(a==='togc'){const c=S.coupons.find(x=>x.code===d.id);c.active=!c.active;save();refresh()}
 else if(a==='delc'){if(!armed(b))return;S.coupons=S.coupons.filter(x=>x.code!==d.id);save();refresh();toast('Coupon deleted')}
 else if(a==='copycsv'){const rows=ordersRows(),csv=['Order,Date,Customer,Country,Items,Total,Payment,Status',...rows.map(o=>[o.id,o.date.slice(0,10),'"'+o.cust+'"',o.country,o.items.reduce((a,i)=>a+i.qty,0),o.total.toFixed(2),o.pay,o.status].join(','))].join('\n');
  (navigator.clipboard?.writeText(csv)||Promise.reject()).then(()=>toast(rows.length+' orders copied as CSV'),()=>toast('Copy was blocked by the browser'))}
 else if(a==='charttable'){const days=cur.days,chartCurrency=cur.currency,box=$('#chartbox'),showing=b.dataset.tbl==='1';b.dataset.tbl=showing?'0':'1';b.textContent=showing?'Show as table':'Show as chart';
  box.innerHTML=showing?bars(days,chartCurrency,ROLE==='admin'?'Daily GMV':'Daily sales'):`<div class="tw" style="max-height:260px;overflow:auto">${tbl(['Date','>Sales'],days.slice().reverse().map(x=>`<tr><td>${fdate(x.d)}</td><td class="n">${moneyIn(x.v,chartCurrency)}</td></tr>`),'')}</div>`}
});
$('#commandInput')?.addEventListener('input',e=>renderCommandResults(e.target.value));
$('#commandDialog')?.addEventListener('click',e=>{if(e.target===$('#commandDialog'))$('#commandDialog').close()});
$('#settingsDialog')?.addEventListener('click',e=>{if(e.target===$('#settingsDialog'))$('#settingsDialog').close()});
document.addEventListener('keydown',e=>{
 if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openCommand()}
});
$('#copilotForm')?.addEventListener('submit',e=>{
 e.preventDefault();
 const input=$('#copilotInput'),reply=$('#copilotReply'),query=input.value.trim().toLowerCase();
 if(!query)return;
 if(/coupon|discount|promo|code/.test(query)){
  reply.textContent='Discount codes are not available in the seller API yet. No coupon was created.';
 }else if(/pending|unfulfilled|to ship|orders?/.test(query)){
  const pending=/pending|unfulfilled|to ship/.test(query),matches=ordersView().filter(o=>pending?o.status==='pending':true);
  F.orders.status=pending?'pending':'all';goToPage('orders');
  reply.textContent=`Showing ${matches.length} ${pending?'unfulfilled':'total'} orders in your order list.`;
 }else if(/sales|revenue|today/.test(query)){
  const today=ordersView().filter(o=>new Date(o.date).toDateString()===new Date().toDateString()&&!DONE.includes(o.status));
  reply.textContent=`Today's recorded sales: ${moneyIn(today.reduce((total,order)=>total+order.total,0),displayCurrency())} across ${today.length} active orders.`;
 }else if(/product|catalog|inventory|stock/.test(query)){
  F.products.q='';goToPage('products');reply.textContent='Opening your product catalogue.';
 }else if(/setting|store|theme/.test(query)){
  goToPage('profile');reply.textContent='Opening your store profile settings.';
 }else{
  reply.textContent='I can find orders, products, today’s recorded sales, and settings. Coupon creation and automated actions are not connected yet.';
 }
 input.value='';
});
document.addEventListener('change',async e=>{
 if(e.target.matches('[data-product-select]')){
  if(e.target.checked)selectedProducts.add(e.target.dataset.productSelect);else selectedProducts.delete(e.target.dataset.productSelect);
 }
 if(e.target.id==='productCsv'&&e.target.files?.[0]){
  const file=e.target.files[0];e.target.value='';
  try{
   const rows=csvRows(await file.text());
   openCsvImportModal(rows);
  }catch(error){toast(error.message)}
 }
 if(e.target.matches('input[data-image-upload]')&&e.target.files?.[0]){
  const file=e.target.files[0],form=e.target.closest('form');
  const statusTarget=form.querySelector(e.target.name==='collectionImageFile'?'#collectionImageStatus':'#imageUploadStatus');
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)){toast('Choose a JPG, PNG or WebP image');e.target.value='';return}
  if(file.size>12*1024*1024){toast('Choose an image smaller than 12 MB');e.target.value='';return}
  try{
   if(e.target.name==='imageFile'){
    if(form.dataset.previewObjectUrl)URL.revokeObjectURL(form.dataset.previewObjectUrl);
    form.dataset.previewObjectUrl=URL.createObjectURL(file);
    showProductImagePreview(form.dataset.previewObjectUrl);
   }
   form.dataset.imageUploading='true';
   statusTarget.textContent='Resizing and uploading image...';
   const url=await resizeAndUpload(file);
   form.elements.imageUrl.value=url;statusTarget.textContent='Image uploaded and ready to save.';
   if(e.target.name==='imageFile'){
    URL.revokeObjectURL(form.dataset.previewObjectUrl);
    delete form.dataset.previewObjectUrl;
    showProductImagePreview(url);
   }
  }catch(error){statusTarget.textContent='Image upload failed';toast(error.message)}
  finally{delete form.dataset.imageUploading;const improve=form.querySelector('[data-ai-action="image-edit"]');if(improve)refreshAiCreditUI().catch(error=>toast(error.message))}
 }
 if(e.target.matches('input[data-store-image-upload]')&&e.target.files?.[0]){
  const file=e.target.files[0],form=e.target.closest('form'),kind=e.target.name==='logoFile'?'logo':'banner';
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)){toast('Choose a JPG, PNG or WebP image');e.target.value='';return}
  if(file.size>12*1024*1024){toast('Choose an image smaller than 12 MB');e.target.value='';return}
  form.dataset.imageUploading='true';
  form.querySelector(`[data-store-image-status="${kind}"]`).textContent='Resizing and uploading image...';
  try{
   const url=await resizeAndUpload(file),preview=form.querySelector(`[data-store-image-preview="${kind}"]`);
   form.elements[kind==='logo'?'logoUrl':'bannerUrl'].value=url;
   preview.src=url;preview.hidden=false;
   form.querySelector(`[data-store-image-status="${kind}"]`).textContent='Image uploaded and ready to save.';
  }catch(error){form.querySelector(`[data-store-image-status="${kind}"]`).textContent='Image upload failed';toast(error.message)}
  finally{delete form.dataset.imageUploading;e.target.value=''}
 }
 if(e.target.matches('input[data-banner-image-upload]')&&e.target.files?.[0]){
  const file=e.target.files[0],slide=e.target.closest('[data-home-slide]'),form=e.target.closest('form');
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)){toast('Choose a JPG, PNG or WebP image');e.target.value='';return}
  if(file.size>12*1024*1024){toast('Choose an image smaller than 12 MB');e.target.value='';return}
  slide.dataset.uploading='true';
  slide.querySelector('[data-image-status]').textContent='Resizing and uploading banner...';
  try{
   const url=await resizeAndUpload(file),preview=slide.querySelector('[data-image-preview]');
   slide.querySelector('[name="imageUrl"]').value=url;
   preview.src=url;preview.hidden=false;
   slide.querySelector('[data-image-status]').textContent='Banner image uploaded and ready to save.';
  }catch(error){slide.querySelector('[data-image-status]').textContent='Banner upload failed';toast(error.message)}
  finally{delete slide.dataset.uploading;e.target.value='';delete form.dataset.imageUploading}
 }
});
document.addEventListener('input',e=>{const p=e.target.dataset?.f;if(!p)return;const [pg,k]=p.split('.');F[pg][k]=e.target.value;PG[pg]=1;cur.draw()});
document.addEventListener('change',e=>{
 const input=e.target;
 if(!input.name?.startsWith('market-'))return;
 const code=input.name.slice(7),fee=input.form?.elements[`fee-${code}`];
 if(fee){fee.disabled=!input.checked;fee.required=input.checked&&code!==SESSION?.vendor?.homeCountryCode}
});
document.addEventListener('submit',e=>{
 e.preventDefault();const f=e.target,k=f.dataset.form,v=Object.fromEntries(new FormData(f));
 if(k==='store-customize'){
  if(f.dataset.imageUploading)return toast('Wait for store image uploads to finish');
  const store={...STORE_CONFIG,businessName:v.businessName.trim(),city:v.city.trim(),slug:v.slug.trim(),themeColor:v.themeColor,storeDescription:v.storeDescription.trim(),logoUrl:v.logoUrl||null,bannerUrl:v.bannerUrl||null,whatsappNumber:v.whatsappNumber.trim()||null,whatsappEnabled:v.whatsappEnabled==='on'};
  adminApi('/manage/store','PUT',storePayload(store,storeTheme(STORE_CONFIG))).then(({item})=>{STORE_CONFIG=item;toast('Store branding saved');refresh()}).catch(error=>toast(error.message));
 }
 else if(k==='payout-details'){
  if(!STORE_CONFIG)return toast('Store details are still loading. Refresh and try again.');
  adminApi('/manage/store','PUT',{...storePayload(STORE_CONFIG,null),payoutMethod:v.payoutMethod,payoutAccountName:v.payoutAccountName.trim(),payoutAccountNumber:v.payoutAccountNumber.trim()}).then(()=>Promise.all([DB.refreshCatalog(),DB.refreshPayouts()])).then(()=>{refresh();toast('Payout details saved securely')}).catch(error=>toast(error.message));
 }
 else if(k==='shipment'){
  DB.saveShipment(f.dataset.orderId,{courierName:v.courierName.trim(),trackingNumber:v.trackingNumber.trim()}).then(()=>DB.refreshManagedOrders()).then(()=>{closeD();refresh();toast('Tracking saved and your items marked as shipped')}).catch(error=>toast(error.message));
 }
 else if(k==='csvimport'){
  if(!pendingImportRows.length)return toast('Choose a CSV file again before importing');
  if(f.dataset.importing)return;
  f.dataset.importing='true';
  const submit=f.querySelector('button[type="submit"]');
  submit.disabled=true;
  submit.textContent='Importing…';
  const rows=pendingImportRows;
  DB.importProducts(rows,v.defaultCategoryId,v.sourceCurrency).then(result=>{
   pendingImportRows=[];selectedProducts.clear();closeD();refresh();
   const conversion=result.sourceCurrency===result.currency?'':` Prices converted from ${result.sourceCurrency} to ${result.currency}.`;
   openD('CSV import complete',`<p><b>${result.products??result.imported}</b> products and <b>${result.imported}</b> variant rows imported successfully.${conversion}</p>${result.errors?.length?`<p class="hint">${result.errors.map(x=>`Row ${x.row}: ${esc(x.message)}`).join('<br>')}</p>`:''}`);
  }).catch(error=>{delete f.dataset.importing;submit.disabled=false;submit.textContent=`Import ${rows.length} products`;toast(error.message)});
 }
 else if(k==='productdedupe'){
  if(f.dataset.running)return;
  f.dataset.running='true';
  const submit=f.querySelector('button[type="submit"]');
  submit.disabled=true;
  submit.textContent='Checking products…';
  adminApi('/manage/products/deduplicate','POST',{}).then(result=>{
   closeD();refresh();
   openD('Duplicate cleanup complete',`<p>Removed <b>${result.removedProducts}</b> duplicate product rows across <b>${result.duplicateGroups}</b> duplicate groups. <b>${result.remainingProducts}</b> product rows remain. Variant options, unique images, and order history were preserved.</p>`);
  }).catch(error=>{delete f.dataset.running;submit.disabled=false;submit.textContent='Remove exact duplicates';toast(error.message)});
 }
 else if(k==='homepage'){
  if(f.dataset.imageUploading||$$('[data-home-slide][data-uploading="true"]',f).length)return toast('Wait for banner image uploads to finish');
  const homepageConfig={
   accentColor:v.accentColor,
   collectionEyebrow:v.collectionEyebrow.trim(),
   collectionTitle:v.collectionTitle.trim(),
   collectionCopy:v.collectionCopy.trim(),
   showDeals:v.showDeals==='on',
   showBestSellers:v.showBestSellers==='on',
   showTopRated:v.showTopRated==='on',
   showTrustSection:v.showTrustSection==='on',
   slides:collectBannerSlides(f)
  };
  adminApi('/manage/settings','PUT',{homepageConfig}).then(()=>DB.refreshCatalog()).then(()=>{toast('Website design saved');refresh()}).catch(error=>toast(error.message));
 }
 else if(k==='market-create'){
  const body={code:v.code.trim().toUpperCase(),name:v.name.trim(),currencyCode:v.currencyCode.trim().toUpperCase(),usdExchangeRate:v.usdExchangeRate===''?null:Number(v.usdExchangeRate),active:false,sortOrder:Number(v.sortOrder||0)};
  adminApi('/manage/admin/markets','POST',body).then(()=>{toast('Country added; enter or confirm its rate before enabling');refresh()}).catch(error=>toast(error.message));
 }
 else if(k==='market-country'){
  const body={currencyCode:v.currencyCode.trim().toUpperCase(),usdExchangeRate:Number(v.usdExchangeRate),sortOrder:Number(v.sortOrder)};
  adminApi('/manage/admin/markets/'+encodeURIComponent(f.dataset.code),'PATCH',body).then(()=>{toast('Market settings saved');refresh()}).catch(error=>toast(error.message));
 }
 else if(k==='seller-markets'){
  adminApi('/manage/markets').then(({homeCountry,available})=>{
   const items=available.filter(country=>f.elements[`market-${country.code}`]?.checked).map(country=>{
    const raw=f.elements[`fee-${country.code}`]?.value??'';
    if(country.code!==homeCountry.code&&raw==='')throw new Error(`Enter the delivery fee for ${country.name}`);
    return{countryCode:country.code,deliveryFeeCents:raw===''?null:Math.round(Number(raw)*100)};
   });
   return adminApi('/manage/markets','PUT',{items});
  }).then(()=>{toast('Your markets and delivery fees were saved');refresh()}).catch(error=>toast(error.message));
 }
 else if(k==='admincollection'){
  if(f.dataset.imageUploading)return toast('Wait for the collection image upload to finish');
  const parentId=v.parentId||null;
  adminApi('/manage/categories','POST',{name:v.name.trim(),parentId,imageUrl:v.imageUrl||null}).then(({item})=>{
   closeD();refresh();
   return DB.refreshCatalog()
   .then(()=>toast(item.level===2?'Sub-sub-collection created and visible on your website':item.level===1?'Subcollection created and visible on your website':'Collection created and visible on your website'))
    .catch(error=>toast('Saved, but storefront data could not refresh: '+error.message));
  },error=>toast(error.message));
 }
 else if(k==='newcollection'){
  if(f.dataset.imageUploading)return toast('Wait for the collection image upload to finish');
  adminApi('/manage/collections','POST',{name:v.name,parentId:v.parentId||null,imageUrl:v.imageUrl||null}).then(()=>{closeD();toast('Collection created');refresh()},error=>toast(error.message));
 }
 else if(k==='product'){
  if(f.dataset.imageUploading)return toast('Wait for the image upload to finish');
  const price=+v.price,stock=Math.floor(+v.stock);if(!(price>0)||stock<0||!v.name.trim())return toast('Check the name, price and stock');
  const id=f.dataset.id||undefined;
  DB.saveProduct({name:v.name.trim(),description:v.description.trim(),seoTags:v.seoTags.trim(),categoryId:v.cat,vendor:me()||v.vendor,price,was:+v.was||0,stock,status:v.status,imageUrl:v.imageUrl},id)
   .then(()=>{closeD();refresh();toast(id?'Product saved':'Product added')})
   .catch(error=>toast(error.message));
 }
 else if(k==='ai-settings'){
  const body={enabled:v.enabled==='on',textEnabled:v.textEnabled==='on',imageEnabled:v.imageEnabled==='on',titleCredits:+v.titleCredits,descriptionCredits:+v.descriptionCredits,seoCredits:+v.seoCredits,fullListingCredits:+v.fullListingCredits,imageCredits:+v.imageCredits};
  adminApi('/manage/ai/admin/settings','PUT',body).then(()=>{toast('AI settings saved');refresh()}).catch(error=>toast(error.message));
 }
 else if(k==='ai-plan'){
  adminApi('/manage/ai/admin/plans/'+encodeURIComponent(f.dataset.id),'PATCH',{aiCredits:+v.aiCredits,aiCreditsPeriod:v.aiCreditsPeriod}).then(()=>{toast('Plan AI allocation saved');refresh()}).catch(error=>toast(error.message));
 }
 else if(k==='ai-adjustment'){
  const vendorId=v.vendorId||f.dataset.id;
  adminApi('/manage/ai/admin/vendors/'+encodeURIComponent(vendorId)+'/credits','POST',{amount:+v.amount,reason:v.reason.trim()}).then(()=>{closeD();toast('Seller AI credits updated');refresh()}).catch(error=>toast(error.message));
 }
 else if(k==='bulkproduct'){
  const body={ids:JSON.parse(f.dataset.ids)};
  if(v.priceChangePercent!=='')body.priceChangePercent=Number(v.priceChangePercent);
  if(v.stock!=='')body.stock=Number(v.stock);
  if(v.status)body.status=v.status;
  if(body.priceChangePercent===undefined&&body.stock===undefined&&body.status===undefined)return toast('Choose at least one field to update');
  DB.bulkUpdateProducts(body).then(result=>{selectedProducts.clear();closeD();refresh();toast(`${result.updated} products updated`)}).catch(error=>toast(error.message));
 }

 else if(k==='login'){DB.login(v.email.trim().toLowerCase(),v.password,ROLE).then(()=>{location.hash='dashboard';render()},err=>{$('#lerr').textContent=err.message})}
 else if(k==='profile'){
  adminApi('/manage/store').then(({item:store})=>adminApi('/manage/store','PUT',{...storePayload(store,null),businessName:v.name.trim(),city:v.city.trim(),currency:v.currency})).then(()=>{SESSION.vendor.name=v.name.trim();SESSION.vendor.city=v.city.trim();SESSION.vendor.currency=v.currency;refresh();toast('Store profile saved')}).catch(error=>toast(error.message));
 }
 else if(k==='vcomm'){vend(f.dataset.id).commission=+v.commission;save();closeD();refresh();toast('Commission rate saved')}
 else if(k==='newc'){const code=v.code.trim().toUpperCase();if(S.coupons.some(c=>c.code===code))return toast('That code already exists');S.coupons.unshift({code,type:v.type,value:+v.value,min:+v.min||0,expires:v.expires,active:true,uses:0});save();closeD();refresh();toast('Coupon added')}
 else if(k==='settings'){Object.assign(S.settings,{name:v.name.trim(),email:v.email,commission:+v.commission,freeShip:+v.freeShip,ship:+v.ship,signup:v.signup==='on'});save();refresh();toast('Settings saved')}
});
/* chart tooltip */
document.addEventListener('pointermove',e=>{const t=$('#tip');if(!t)return;const el=e.target.closest?.('[data-tip]');if(!el){t.style.display='none';return}const w=t.parentElement.getBoundingClientRect();t.textContent=el.dataset.tip;t.style.display='block';t.style.left=Math.min(Math.max(e.clientX-w.left,60),w.width-60)+'px';t.style.top=(e.clientY-w.top)+'px'});
document.addEventListener('focusin',e=>{const t=$('#tip');if(t&&e.target.dataset?.tip){const w=t.parentElement.getBoundingClientRect(),r=e.target.getBoundingClientRect();t.textContent=e.target.dataset.tip;t.style.display='block';t.style.left=r.left-w.left+r.width/2+'px';t.style.top=r.top-w.top+'px'}});
document.addEventListener('focusout',()=>{const t=$('#tip');if(t)t.style.display='none'});
render();
addEventListener('velora:data-ready',render);

