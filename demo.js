const app = document.querySelector("#app");
const requestedPage = new URLSearchParams(location.search).get("view") || document.body.dataset.page || "shop";
const page = ["tic","sir","admin"].includes(requestedPage) ? "sir" : requestedPage;
const STORE_KEY = "roboshop-local-demo-v1";
const money = n => new Intl.NumberFormat("en-LK",{style:"currency",currency:"LKR",maximumFractionDigits:2}).format(Number(n||0));
const esc = s => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const title = s => String(s||"").replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase());
const uid = () => (globalThis.crypto?.randomUUID?.() || ("demo-"+Date.now()+"-"+Math.random().toString(16).slice(2)));
const seed = () => ({
  settings:{
    store_name:"Robotics Club Shop — Demo",
    bank_name:"DEMO BANK — NOT REAL",
    bank_account_name:"TEST ACCOUNT ONLY",
    bank_account_number:"0000000000",
    bank_branch:"DEMO BRANCH",
    bank_instructions:"DEMO ONLY. Do not transfer money. These are example details for testing the shop.",
    shop_open:true
  },
  products:[
    {id:"demo-kit",name:"DEMO · Starter Electronics Kit",description:"Sample package for trying the order flow. Not a real offer.",price:250,icon:"▦",is_active:true},
    {id:"demo-build",name:"DEMO · Robot Build Pack",description:"Placeholder package. Sir can edit or replace this in the demo.",price:500,icon:"⚙",is_active:true},
    {id:"demo-club",name:"DEMO · Competition Practice Pack",description:"Another sample item for testing baskets and order totals.",price:750,icon:"◎",is_active:true}
  ],
  orders:[],
  expenses:[]
});
function load(){
  try{
    const raw=localStorage.getItem(STORE_KEY);
    if(!raw)return seed();
    const data=JSON.parse(raw);
    if(!data||!Array.isArray(data.products)||!Array.isArray(data.orders)||!Array.isArray(data.expenses)||!data.settings) return seed();
    return data;
  }catch{return seed()}
}
let data=load();
function save(){localStorage.setItem(STORE_KEY,JSON.stringify(data))}
function toast(message){
  const n=document.createElement("div");n.className="toast";n.textContent=message;document.body.append(n);setTimeout(()=>n.remove(),2600)
}
function banner(){
  const b=document.createElement("div");b.className="demo-banner";
  b.innerHTML="<strong>TEST MODE</strong><span>Demo only — no real payments, no live database changes. Changes are saved only in this browser.</span>";
  document.querySelector("main")?.before(b);
}
function heading(kicker,headline,sub){
  return '<section class="hero"><div><p class="eyebrow">'+esc(kicker)+'</p><h1>'+headline+'</h1><p class="lead">'+esc(sub)+'</p></div><div class="hero-note"><strong>TEST ENVIRONMENT</strong><br>Sample information only.<br>Do not use for real orders or payments.</div></section>';
}
function renderShop(){
  const s=data.settings;
  const active=data.products.filter(p=>p.is_active);
  const chosen=active.filter(p=>cart[p.id]);
  const count=chosen.reduce((n,p)=>n+cart[p.id],0);
  const total=chosen.reduce((n,p)=>n+Number(p.price)*cart[p.id],0);
  app.innerHTML=heading("Robotics Club · Parent shop","A simpler way<br>to order.","This is a safe demo of the parent shopping experience. Nothing here is a real sale or payment.")+
    '<div class="notice"><strong>Demo shop.</strong> Example packages, example prices and fake bank details. Do not send money.</div>'+
    '<div class="section-head"><div><h2>Sample packages</h2><span class="muted small">Illustrative LKR prices · not real prices</span></div></div>'+
    '<section class="grid">'+(active.length?active.map(p=>'<article class="card"><div class="product-symbol">'+esc(p.icon||"▦")+'</div><h3>'+esc(p.name)+'</h3><p>'+esc(p.description)+'</p><div class="row"><strong class="price">'+money(p.price)+'</strong><button class="btn small" data-add="'+esc(p.id)+'" '+(s.shop_open?"":"disabled")+'>Add</button></div></article>').join(""):'<div class="empty">No packages are available. Sir can add some in the demo dashboard.</div>')+'</section>'+
    '<section class="layout"><div class="panel"><div class="panel-head"><h2>Your basket</h2><span class="muted small">'+count+' item(s)</span></div>'+
    (chosen.length?chosen.map(p=>'<div class="basket-line"><div><strong>'+esc(p.name)+'</strong><br><span class="muted small">'+money(p.price)+' each</span></div><div class="actions"><button class="btn ghost small" data-qty="'+esc(p.id)+'" data-step="-1">−</button><strong>'+cart[p.id]+'</strong><button class="btn ghost small" data-qty="'+esc(p.id)+'" data-step="1">+</button></div></div>').join(""):'<div class="empty">Your basket is empty.</div>')+
    '<div class="divider"></div><div class="row"><strong>Demo total</strong><strong class="price">'+money(total)+'</strong></div></div>'+
    '<div class="panel"><div class="panel-head"><h2>Parent / guardian details</h2></div>'+
    (lastOrder?'<div class="notice"><strong>Demo order created.</strong><br>Reference: <strong>'+esc(lastOrder.order_code)+'</strong><br>It is stored only in this browser and can be viewed in the demo dashboards.</div><button class="btn secondary" id="another">Create another demo order</button>':
    '<form id="order-form" class="stack"><div class="field"><label>Parent / guardian name</label><input name="parent_name" maxlength="100" required></div><div class="form-grid"><div class="field"><label>Student name</label><input name="student_name" maxlength="100" required></div><div class="field"><label>Grade / class</label><input name="student_class" maxlength="40" placeholder="e.g. Grade 8" required></div></div><div class="field"><label>Contact number (sample only)</label><input name="phone" maxlength="30" required></div><div class="field"><label>Demo payment method</label><select name="payment_method" id="method"><option value="pay_at_school">Pay at school — demo</option><option value="bank_transfer">Bank transfer — demo only</option></select></div><div id="bankbox" class="bank hidden"></div><div id="refbox" class="field hidden"><label>Sample transfer reference</label><input name="payment_reference" maxlength="100"></div><p class="muted small">This demo does not collect money. The Sir dashboard must confirm transfers manually in a real system.</p><button class="btn" type="submit" '+(!count||!s.shop_open?"disabled":"")+'>Submit demo order</button></form>')+'</div></section>';
  document.querySelectorAll("[data-add]").forEach(b=>b.onclick=()=>{cart[b.dataset.add]=(cart[b.dataset.add]||0)+1;renderShop()});
  document.querySelectorAll("[data-qty]").forEach(b=>b.onclick=()=>{const id=b.dataset.qty;cart[id]=(cart[id]||0)+Number(b.dataset.step);if(cart[id]<=0)delete cart[id];renderShop()});
  document.querySelector("#another")?.addEventListener("click",()=>{lastOrder=null;cart={};renderShop()});
  document.querySelector("#method")?.addEventListener("change",e=>{
    const bank=e.target.value==="bank_transfer";
    document.querySelector("#bankbox").classList.toggle("hidden",!bank);
    document.querySelector("#refbox").classList.toggle("hidden",!bank);
    document.querySelector('[name="payment_reference"]').required=bank;
    if(bank)document.querySelector("#bankbox").innerHTML="<strong>"+esc(s.bank_name)+"</strong><br>Account name: "+esc(s.bank_account_name)+"<br>Account number: "+esc(s.bank_account_number)+"<br>Branch: "+esc(s.bank_branch)+"<br><em>"+esc(s.bank_instructions)+"</em>";
  });
  document.querySelector("#order-form")?.addEventListener("submit",e=>{
    e.preventDefault();
    const f=new FormData(e.currentTarget);
    const method=f.get("payment_method");
    if(method==="bank_transfer"&&!String(f.get("payment_reference")||"").trim()){toast("Enter a sample reference to test.");return}
    const items=active.filter(p=>cart[p.id]).map(p=>({product_id:p.id,name:p.name,unit_price:Number(p.price),quantity:cart[p.id]}));
    if(!items.length){toast("Add a package first.");return}
    const total=items.reduce((n,i)=>n+i.unit_price*i.quantity,0);
    const order={
      id:uid(),order_code:"DEMO-"+Math.random().toString(36).slice(2,8).toUpperCase(),
      parent_name:String(f.get("parent_name")).trim(),student_name:String(f.get("student_name")).trim(),
      student_class:String(f.get("student_class")).trim(),phone:String(f.get("phone")).trim(),
      items,total,payment_method:method,
      payment_status:method==="bank_transfer"?"verification_pending":"unpaid",
      payment_reference:method==="bank_transfer"?String(f.get("payment_reference")).trim():null,
      order_status:"new",created_at:new Date().toISOString()
    };
    data.orders.unshift(order);save();lastOrder=order;cart={};renderShop();toast("Demo order saved");
  });
}
let cart={},lastOrder=null;
function metrics(){
  const paid=data.orders.filter(o=>o.payment_status==="paid");
  const income=paid.reduce((n,o)=>n+Number(o.total),0);
  const expenses=data.expenses.reduce((n,x)=>n+Number(x.amount),0);
  const pending=data.orders.filter(o=>["unpaid","verification_pending"].includes(o.payment_status)).length;
  return '<section class="metrics"><div class="metric"><span>Confirmed demo income</span><strong>'+money(income)+'</strong><span>Approved test payments only</span></div><div class="metric"><span>Demo expenses</span><strong>'+money(expenses)+'</strong><span>Entries saved in this browser</span></div><div class="metric"><span>Demo recorded balance</span><strong>'+money(income-expenses)+'</strong><span>Income minus demo expenses</span></div><div class="metric"><span>Payments to review</span><strong>'+pending+'</strong><span>Not counted as income</span></div></section>';
}
function ordersTiles(isSir){
  const tiles=data.orders.map(o=>{
    const items=(o.items||[]).map(i=>'<div class="order-item"><span>'+esc(i.name)+' <span class="muted">× '+Number(i.quantity)+'</span></span><strong>'+money(Number(i.unit_price)*Number(i.quantity))+'</strong></div>').join("");
    const paymentLabel=o.payment_method==="bank_transfer"?"Bank transfer":"Pay at school";
    return '<article class="order-tile"><div class="order-tile-top"><div><span class="eyebrow">ORDER</span><h3>'+esc(o.order_code)+'</h3><span class="muted small">'+new Date(o.created_at).toLocaleString()+'</span></div><div class="order-total"><span class="muted small">ORDER TOTAL</span><strong>'+money(o.total)+'</strong></div></div>'+
      '<div class="order-people"><div><span class="muted small">PARENT / GUARDIAN</span><strong>'+esc(o.parent_name)+'</strong><span class="muted small">'+esc(o.phone)+'</span></div><div><span class="muted small">STUDENT</span><strong>'+esc(o.student_name)+'</strong><span class="muted small">'+esc(o.student_class)+'</span></div></div>'+
      '<div class="order-items">'+items+'</div>'+
      '<div class="order-statuses"><div><span class="muted small">PAYMENT</span><br><span class="status '+esc(o.payment_status)+'">'+title(o.payment_status)+'</span><span class="muted small status-note">'+paymentLabel+(o.payment_reference?' · Ref: '+esc(o.payment_reference):'')+'</span></div><div><span class="muted small">FULFILMENT</span><br><span class="status">'+title(o.order_status)+'</span></div></div>'+
      '<div class="order-actions"><div class="payment-actions"><button class="btn small" data-pay="'+esc(o.id)+'" data-status="paid">Confirm received</button><button class="btn danger small" data-pay="'+esc(o.id)+'" data-status="rejected">Reject payment</button><button class="btn ghost small" data-pay="'+esc(o.id)+'" data-status="unpaid">Mark unpaid</button></div><label class="status-control"><span class="muted small">Update order</span><select data-order="'+esc(o.id)+'"><option value="">Change status…</option>'+["new","processing","ready","completed","cancelled"].map(v=>'<option value="'+v+'">'+title(v)+'</option>').join("")+'</select></label></div>'+
    '</article>';
  }).join("");
  return '<section class="panel orders-panel"><div class="panel-head"><div><h2>Parent orders</h2><span class="muted small">Each order is shown as an individual tile</span></div><span class="muted small">'+data.orders.length+' order(s)</span></div>'+(tiles?'<div class="order-tiles">'+tiles+'</div>':'<div class="empty">No demo orders yet. Place one from the parent shop and it will appear here as a tile.</div>')+'</section>';
}
function productsPanel(){
  return '<section class="panel"><h2>Manage demo packages</h2><p class="muted small">Changes here affect this browser’s demo shop only.</p><form id="product-form" class="stack"><input type="hidden" name="id"><div class="field"><label>Package name</label><input name="name" maxlength="100" required></div><div class="field"><label>Description</label><textarea name="description" maxlength="500"></textarea></div><div class="form-grid"><div class="field"><label>Sample price (LKR)</label><input name="price" type="number" min="0" step=".01" required></div><div class="field"><label>Icon</label><input name="icon" maxlength="4" value="▦"></div></div><label class="small"><input name="active" type="checkbox" checked> Show in demo shop</label><button class="btn">Save demo package</button></form><div class="divider"></div>'+data.products.map(p=>'<div class="product-line"><span><strong>'+esc(p.name)+'</strong><br><span class="muted small">'+money(p.price)+' · '+(p.is_active?"Visible":"Hidden")+'</span></span><div class="actions"><button class="btn secondary small" data-edit="'+esc(p.id)+'">Edit</button><button class="btn ghost small" data-toggle="'+esc(p.id)+'" data-active="'+(!p.is_active)+'">'+(p.is_active?"Hide":"Show")+'</button></div></div>').join("")+'</section>';
}
function settingsPanel(){
  const s=data.settings;
  return '<section class="panel"><h2>Demo bank & shop details</h2><p class="muted small">These are fake details for display testing. Never enter a real school bank account in this demo.</p><form id="settings-form" class="stack"><div class="field"><label>Shop name</label><input name="store_name" value="'+esc(s.store_name)+'"></div><div class="field"><label>Demo bank name</label><input name="bank_name" value="'+esc(s.bank_name)+'"></div><div class="field"><label>Account name</label><input name="bank_account_name" value="'+esc(s.bank_account_name)+'"></div><div class="field"><label>Account number</label><input name="bank_account_number" value="'+esc(s.bank_account_number)+'"></div><div class="field"><label>Branch</label><input name="bank_branch" value="'+esc(s.bank_branch)+'"></div><div class="field"><label>Instructions</label><textarea name="bank_instructions">'+esc(s.bank_instructions)+'</textarea></div><label class="small"><input type="checkbox" name="open" '+(s.shop_open?"checked":"")+'> Demo shop is open</label><button class="btn">Save demo settings</button></form></section>';
}
function expensePanel(){
  return '<section class="panel"><h2>Record a demo expense</h2><form id="expense-form" class="stack"><div class="field"><label>Description</label><input name="title" maxlength="120" required></div><div class="field"><label>Amount (LKR)</label><input name="amount" type="number" min=".01" step=".01" required></div><div class="field"><label>Notes</label><input name="notes" maxlength="300"></div><button class="btn">Save demo expense</button></form><div class="divider"></div><h3>Demo expense entries</h3>'+(data.expenses.length?data.expenses.map(x=>'<div class="product-line"><span><strong>'+esc(x.title)+'</strong><br><span class="muted small">'+new Date(x.created_at).toLocaleDateString()+' · '+esc(x.notes||"")+'</span></span><strong>'+money(x.amount)+'</strong></div>').join(""):'<div class="empty">No demo expenses recorded.</div>')+'</section>';
}
function renderDashboard(isSir){
  const headingText=page==="admin"?"Owner / Admin dashboard":isSir?"Teacher-in-Charge dashboard":"EXCO dashboard";
  app.innerHTML='<section class="dashboard"><div><p class="eyebrow">'+headingText+' · Demo</p><h1>'+(isSir?'Orders at a glance':'Shop control centre')+'</h1><p class="muted">'+(isSir?'Your main view is the order board. Every parent order appears in its own tile, with payment and fulfilment controls.':'EXCO has full demo editing access: packages, orders, payment statuses, bank/shop settings and expense records.')+'</p></div><div class="actions"><button id="reset-demo" class="btn danger small">Reset demo data</button><a class="btn secondary" href="./index.html">Open parent shop</a></div></section>'+
    ordersTiles(isSir)+metrics()+
    '<div class="admin-grid"><div class="stack">'+productsPanel()+expensePanel()+'</div><div class="stack">'+settingsPanel()+'<section class="panel"><h2>Dashboard access</h2><p class="muted small">'+(isSir?'Sir / Owner can review every order first, confirm or reject payments, update fulfilment, and manage every shop setting.':'EXCO can manage all demo shop content and records, including packages, order statuses, payment statuses, settings and expenses. This is unrestricted demo access only.')+'</p></section></div></div>';
  document.querySelectorAll("[data-pay]").forEach(b=>b.onclick=()=>{
    const o=data.orders.find(x=>x.id===b.dataset.pay);if(!o)return;
    o.payment_status=b.dataset.status;
    if(b.dataset.status==="paid")o.payment_confirmed_at=new Date().toISOString();else o.payment_confirmed_at=null;
    save();renderDashboard(isSir);toast("Demo payment status updated");
  });
  document.querySelectorAll("[data-order]").forEach(s=>s.onchange=()=>{
    const o=data.orders.find(x=>x.id===s.dataset.order);if(!o||!s.value)return;
    o.order_status=s.value;save();renderDashboard(isSir);toast("Demo order status updated");
  });
  document.querySelector("#settings-form")?.addEventListener("submit",e=>{
    e.preventDefault();const f=new FormData(e.currentTarget);
    data.settings={...data.settings,store_name:f.get("store_name"),bank_name:f.get("bank_name"),bank_account_name:f.get("bank_account_name"),bank_account_number:f.get("bank_account_number"),bank_branch:f.get("bank_branch"),bank_instructions:f.get("bank_instructions"),shop_open:f.get("open")==="on"};
    save();toast("Demo settings saved");renderDashboard(isSir);
  });
  document.querySelector("#expense-form")?.addEventListener("submit",e=>{
    e.preventDefault();const f=new FormData(e.currentTarget);
    data.expenses.unshift({id:uid(),title:f.get("title"),amount:Number(f.get("amount")),notes:f.get("notes"),created_at:new Date().toISOString()});
    save();renderDashboard(isSir);toast("Demo expense saved");
  });
  document.querySelector("#product-form")?.addEventListener("submit",e=>{
    e.preventDefault();const f=new FormData(e.currentTarget);
    const p={id:f.get("id")||uid(),name:f.get("name"),description:f.get("description"),price:Number(f.get("price")),icon:f.get("icon")||"▦",is_active:f.get("active")==="on"};
    const i=data.products.findIndex(x=>x.id===p.id);if(i>=0)data.products[i]=p;else data.products.unshift(p);
    save();renderDashboard(isSir);toast("Demo package saved");
  });
  document.querySelectorAll("[data-edit]").forEach(b=>b.onclick=()=>{
    const p=data.products.find(x=>x.id===b.dataset.edit);const f=document.querySelector("#product-form");if(!p||!f)return;
    f.elements.id.value=p.id;f.elements.name.value=p.name;f.elements.description.value=p.description;f.elements.price.value=p.price;f.elements.icon.value=p.icon;f.elements.active.checked=p.is_active;
    f.scrollIntoView({behavior:"smooth",block:"center"});
  });
  document.querySelectorAll("[data-toggle]").forEach(b=>b.onclick=()=>{
    const p=data.products.find(x=>x.id===b.dataset.toggle);if(!p)return;
    p.is_active=b.dataset.active==="true";save();renderDashboard(isSir);
  });
  document.querySelector("#reset-demo").onclick=()=>{
    if(!confirm("Reset this browser’s RoboShop demo data? Demo orders, expenses, settings and package edits will be cleared."))return;
    data=seed();save();toast("Demo data reset");renderDashboard(isSir);
  };
}
function boot(){
  banner();
  save();
  if(page==="shop")renderShop();
  else if(page==="sir")renderDashboard(true);
  else if(page==="exco")renderDashboard(false);
  else app.innerHTML='<div class="notice">Unknown RoboShop page.</div>';
}
boot();