import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const db = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
const app = document.querySelector('#app');
const requestedView = new URLSearchParams(location.search).get('view') || 'shop';
const page = ['tic','sir'].includes(requestedView) ? 'sir' : ['exco','admin'].includes(requestedView) ? requestedView : 'shop';
const expectedRole = page === 'admin' ? 'owner' : page === 'sir' ? 'sir' : page === 'exco' ? 'exco' : '';
function updateActiveNavigation(){
  const active = page === 'sir' ? 'tic' : page;
  const staffNav=document.querySelector('.role-nav');
  if(staffNav) staffNav.hidden=page==='shop';
  document.querySelectorAll('[data-nav]').forEach(link=>{
    const selected = link.dataset.nav === active;
    link.classList.toggle('active',selected);
    if(selected) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  });
}
updateActiveNavigation();
const state = { products: [], settings: null, basket: {}, lastOrder: null, orders: [], expenses: [], user: null };
const money = n => new Intl.NumberFormat('en-LK',{style:'currency',currency:'LKR',maximumFractionDigits:2}).format(Number(n||0));
const esc = s => String(s ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const title = s => String(s||'').replaceAll('_',' ').replace(/\b\w/g,c=>c.toUpperCase());
const role = u => u?.app_metadata?.role || '';
const loginEmailStorageKey='roboshop.last-login.'+expectedRole;
function getSavedLoginEmail(){try{return localStorage.getItem(loginEmailStorageKey)||''}catch{return ''}}
function enhancePasswordInputs(root=app){
  root.querySelectorAll('input[type="password"]').forEach(input=>{
    if(input.parentElement?.classList.contains('password-control'))return;
    const wrapper=document.createElement('div');wrapper.className='password-control';
    input.parentNode.insertBefore(wrapper,input);wrapper.append(input);
    const toggle=document.createElement('button');toggle.type='button';toggle.className='password-visibility';toggle.textContent='Show';toggle.setAttribute('aria-label','Show password');toggle.setAttribute('aria-pressed','false');
    toggle.addEventListener('click',()=>{const reveal=input.type==='password';input.type=reveal?'text':'password';toggle.textContent=reveal?'Hide':'Show';toggle.setAttribute('aria-label',reveal?'Hide password':'Show password');toggle.setAttribute('aria-pressed',String(reveal))});
    wrapper.append(toggle);
  });
}
function slowScrollTo(target,duration=1350){
  if(!target)return;
  const root=document.documentElement,previous=root.style.scrollBehavior;root.style.scrollBehavior='auto';
  const startY=window.scrollY,targetY=target.getBoundingClientRect().top+startY-18,distance=targetY-startY,started=performance.now();
  const step=now=>{const progress=Math.min(1,(now-started)/duration),eased=progress<.5?4*progress*progress*progress:1-Math.pow(-2*progress+2,3)/2;window.scrollTo(0,startY+distance*eased);if(progress<1)requestAnimationFrame(step);else root.style.scrollBehavior=previous};
  requestAnimationFrame(step);
}
function telegramUrl(contact){
  const raw=String(contact||'').trim();
  if(/^https?:\/\/t\.me\//i.test(raw))return raw;
  const value=raw.replace(/^@/,'');
  if(/^\+?[\d\s().-]+$/.test(value)){
    const digits=value.replace(/\D/g,'');
    return digits?'https://t.me/+'+digits:'';
  }
  return 'https://t.me/'+encodeURIComponent(value);
}
function toast(message){const n=document.createElement('div');n.className='toast';n.textContent=message;document.body.append(n);setTimeout(()=>n.remove(),2800)}
async function copyToClipboard(value){
  if(navigator.clipboard?.writeText){
    await navigator.clipboard.writeText(value);
    return;
  }
  const field=document.createElement('textarea');
  field.value=value;
  field.setAttribute('readonly','');
  field.style.position='fixed';
  field.style.opacity='0';
  document.body.append(field);
  field.select();
  const copied=document.execCommand('copy');
  field.remove();
  if(!copied) throw new Error('Clipboard access is unavailable.');
}
async function loadPublic(){
  const [s,p]=await Promise.all([db.from('shop_settings').select('*').eq('singleton',true).single(),db.from('products').select('*').eq('is_active',true).order('created_at',{ascending:false})]);
  if(s.error)throw s.error;if(p.error)throw p.error;state.settings=s.data;state.products=p.data||[];
}
function renderShop(){
  const s=state.settings||{};
  const telegramHref=telegramUrl(s.contact_telegram);
  const telegramLink=telegramHref?'<a href="'+esc(telegramHref)+'" target="_blank" rel="noopener noreferrer">'+esc(s.contact_telegram)+'</a>':'';
  const chosen=state.products.filter(p=>state.basket[p.id]);
  const count=chosen.reduce((a,p)=>a+state.basket[p.id],0);
  const total=chosen.reduce((a,p)=>a+Number(p.price)*state.basket[p.id],0);
  const cards=state.products.map(p=>'<article class="shop-product"><div class="shop-product-art"><span>'+esc(p.icon||'▦')+'</span><small>ROBOTICS CLUB</small></div><div class="shop-product-info"><h3>'+esc(p.name)+'</h3><p>'+esc(p.description||'Robotics Club package')+'</p><div class="shop-product-bottom"><strong class="shop-price">'+money(p.price)+'</strong><button class="btn shop-add" data-add="'+p.id+'" '+(s.shop_open?'':'disabled')+'>Add to basket <span aria-hidden="true">+</span></button></div></div></article>').join('');
  const basket=chosen.length?chosen.map(p=>'<div class="shop-basket-line"><div class="shop-basket-name"><strong>'+esc(p.name)+'</strong><small>'+money(p.price)+' each</small></div><div class="shop-quantity"><button class="btn ghost small" data-qty="'+p.id+'" data-step="-1" aria-label="Remove one '+esc(p.name)+'">−</button><strong>'+state.basket[p.id]+'</strong><button class="btn ghost small" data-qty="'+p.id+'" data-step="1" aria-label="Add one '+esc(p.name)+'">+</button></div></div>').join(''):'<div class="shop-empty-basket"><span aria-hidden="true">▱</span><strong>Your basket is empty</strong><small>Add a package above to begin your order.</small></div>';
  const orderPanel=state.lastOrder
    ? '<div class="shop-order-success"><span class="shop-success-icon">✓</span><h3>Order received!</h3><p>Your order has been submitted to the Robotics Club.</p><div class="shop-reference"><small>YOUR ORDER REFERENCE</small><strong>'+esc(state.lastOrder.order_code)+'</strong></div><p class="muted small">Keep this order reference. You can use it with the contact number entered at checkout to check progress below.</p><div class="shop-success-actions"><button class="btn secondary" type="button" id="copy-order-reference">Copy reference</button><button class="btn" type="button" id="track-my-order">Track this order</button></div><button class="btn secondary" id="another">Place another order</button></div>'
    : '<form id="order-form" class="shop-order-form"><div class="field"><label>Parent / guardian name</label><input name="parent_name" maxlength="100" autocomplete="name" placeholder="Enter your full name" required></div><div class="form-grid"><div class="field"><label>Student name</label><input name="student_name" maxlength="100" placeholder="Student full name" required></div><div class="field"><label>Grade / class</label><input name="student_class" maxlength="40" placeholder="e.g. Grade 8 I" required></div></div><div class="field"><label>Contact number (Telegram)</label><input name="phone" maxlength="30" type="tel" autocomplete="tel" placeholder="A Telegram number we can reach you on" required></div><div class="field"><label>Payment method</label><select id="method" name="payment_method"><option value="pay_at_school">Pay at school</option><option value="bank_transfer">Bank transfer</option></select></div><div id="bankbox" class="bank hidden"></div><div id="refbox" class="field hidden"><label for="ref">Bank transaction / receipt reference (required)</label><input id="ref" name="payment_reference" maxlength="100" placeholder="Enter the transaction reference"><small class="shop-field-help">Use the transaction/reference ID printed on your bank receipt. This is different from your RoboShop order reference.</small><small class="shop-field-help">Enter it here, then send a copy of the receipt to the Robotics Club on Telegram below.</small></div><p class="shop-payment-note">Your order will only be marked as paid after the Teacher-in-Charge confirms that the payment has been received.</p><button class="btn shop-submit" type="submit" '+(!count||!s.shop_open?'disabled':'')+'>Submit order <span aria-hidden="true">→</span></button><div id="order-msg" class="muted small" role="status"></div></form>';
  app.innerHTML='<div class="storefront">'+
    '<section class="shop-hero"><div class="shop-hero-copy"><div class="shop-kicker"><span></span> THE OFFICIAL ROBOTICS CLUB STORE</div><h1>Curiosity starts<br>with a <em>creation.</em></h1><p>Explore Robotics Club packages and place your order online. A simple way for parents and guardians to get involved.</p><div class="shop-hero-actions"><a class="shop-primary-link" href="#packages">Explore packages <span>↓</span></a><span class="shop-hero-caption">Simple ordering · LKR pricing</span></div></div><div class="shop-hero-art" aria-hidden="true"><div class="shop-art-orbit shop-orbit-one"></div><div class="shop-art-orbit shop-orbit-two"></div><div class="shop-art-core"><span>⚙</span><small>MAKE IT<br>HAPPEN</small></div><div class="shop-art-tag shop-tag-one">IDEAS</div><div class="shop-art-tag shop-tag-two">BUILD</div><div class="shop-art-tag shop-tag-three">CREATE</div></div><div class="shop-hero-foot"><span>ROBOTICS CLUB</span><span>LEARN · BUILD · INNOVATE</span></div></section>'+
    (s.shop_open?'':'<div class="shop-closed notice">The shop is temporarily closed. Please check back later.</div>')+
    '<section class="shop-steps" aria-label="How to order"><article><span>01</span><div><strong>Choose your items</strong><small>Browse the available club packages.</small></div></article><article><span>02</span><div><strong>Enter student details</strong><small>Provide the parent and student information.</small></div></article><article><span>03</span><div><strong>Submit your order</strong><small>Keep the reference for follow-up.</small></div></article></section>'+
    '<section class="shop-catalogue" id="packages"><div class="shop-section-heading"><div><span class="shop-overline">THE COLLECTION</span><h2>Find your next favourite.</h2><p>Available packages from the Robotics Club.</p></div><span class="shop-item-count">'+state.products.length+' '+(state.products.length===1?'ITEM':'ITEMS')+'</span></div><div class="shop-product-grid">'+(cards||'<div class="shop-no-products">No packages are available right now. Please check again soon.</div>')+'</div></section>'+
    '<section class="shop-checkout" id="checkout"><div class="shop-section-heading"><div><span class="shop-overline">READY WHEN YOU ARE</span><h2>Complete your order.</h2><p>Review your basket and add the details below.</p></div></div><div class="shop-checkout-grid"><section class="shop-box shop-basket-box"><div class="shop-box-heading"><div><span class="shop-overline">YOUR SELECTION</span><h3>Your basket</h3></div><span class="shop-basket-count">'+count+' '+(count===1?'ITEM':'ITEMS')+'</span></div>'+basket+'<div class="shop-total-row"><span>Order total</span><strong>'+money(total)+'</strong></div><a class="shop-back-link" href="#packages">← Continue browsing</a></section><section class="shop-box shop-details-box"><div class="shop-box-heading"><div><span class="shop-overline">ORDER INFORMATION</span><h3>Parent / guardian details</h3></div><span class="shop-step-mark">02</span></div>'+orderPanel+'</section></div></section>'+
    '<section class="shop-track" id="track-order"><div class="shop-section-heading"><div><span class="shop-overline">ORDER UPDATES</span><h2>Track your order.</h2><p>Enter the order reference and the same contact number used at checkout.</p></div></div><div class="shop-track-panel"><form id="track-order-form" class="shop-track-form"><div class="field"><label for="track-order-code">Order reference</label><input id="track-order-code" name="order_code" maxlength="19" placeholder="e.g. RB-1A2B3C4D" autocomplete="off" required></div><div class="field"><label for="track-order-phone">Contact number used at checkout</label><input id="track-order-phone" name="phone" type="tel" maxlength="30" placeholder="Enter the same number" autocomplete="tel" required></div><button class="btn shop-track-submit" type="submit">Check order status <span aria-hidden="true">→</span></button></form><div id="track-result" class="shop-track-result-area" aria-live="polite"></div></div></section>'+
    '<section class="shop-help"><span class="shop-help-icon">?</span><div><strong>Need a little help?</strong><p>For package or order questions, contact the Robotics Club'+(telegramLink?' on Telegram at '+telegramLink:' through the school')+'. For bank transfers, share a copy of the payment receipt using this Telegram contact.</p></div></section>'+
    '</div>';
  document.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>{state.basket[b.dataset.add]=Math.min(20,(state.basket[b.dataset.add]||0)+1);renderShop();document.querySelector('#checkout')?.scrollIntoView({behavior:'smooth',block:'nearest'})});
  document.querySelectorAll('[data-qty]').forEach(b=>b.onclick=()=>{const id=b.dataset.qty;state.basket[id]=(state.basket[id]||0)+Number(b.dataset.step);if(state.basket[id]<=0)delete state.basket[id];renderShop()});
  document.querySelector('#another')?.addEventListener('click',()=>{state.lastOrder=null;state.basket={};renderShop();document.querySelector('#packages')?.scrollIntoView({behavior:'smooth'})});
  document.querySelector('#copy-order-reference')?.addEventListener('click',async()=>{try{await copyToClipboard(state.lastOrder?.order_code||'');toast('Order reference copied')}catch(error){toast('Could not copy the reference')}});
  document.querySelector('#track-my-order')?.addEventListener('click',()=>{const code=document.querySelector('#track-order-code');const phone=document.querySelector('#track-order-phone');if(code)code.value=state.lastOrder?.order_code||'';if(phone)phone.value=state.lastOrder?.phone||'';document.querySelector('#track-order')?.scrollIntoView({behavior:'smooth',block:'start'});document.querySelector('#track-order-form')?.requestSubmit()});
  document.querySelector('.shop-back-link')?.addEventListener('click',e=>{e.preventDefault();slowScrollTo(document.querySelector('#packages'),1350)});
  document.querySelector('.shop-primary-link')?.addEventListener('click',e=>{e.preventDefault();slowScrollTo(document.querySelector('#packages'),1350)});
  document.querySelector('#method')?.addEventListener('change',e=>{const bank=e.target.value==='bank_transfer';document.querySelector('#bankbox').classList.toggle('hidden',!bank);document.querySelector('#refbox').classList.toggle('hidden',!bank);document.querySelector('#ref').required=bank;if(bank){const x=s.bank_account_number?'<strong>Approved account details</strong><br>Bank: '+esc(s.bank_name)+'<br>Account name: '+esc(s.bank_account_name)+'<br>Account number: '+esc(s.bank_account_number)+'<br>Branch: '+esc(s.bank_branch)+'<br>'+esc(s.bank_instructions)+'<br><br><strong>Payment reference:</strong> Enter the transaction ID printed on your receipt. It is not the RoboShop order reference.'+(telegramLink?'<br>Send a copy of the receipt to '+telegramLink+'.':''):'Bank transfer details have not been added. Please choose Pay at school.';document.querySelector('#bankbox').innerHTML=x}});
  document.querySelector('#track-order-form')?.addEventListener('submit',async e=>{
    e.preventDefault();
    const form=e.currentTarget,button=form.querySelector('button[type="submit"]'),result=document.querySelector('#track-result');
    const values=new FormData(form);
    button.disabled=true;button.textContent='Checking…';
    result.innerHTML='<p class="muted small">Looking up your order securely…</p>';
    const {data,error}=await db.functions.invoke('order-status',{body:{order_code:values.get('order_code'),phone:values.get('phone')}});
    button.disabled=false;button.innerHTML='Check order status <span aria-hidden="true">→</span>';
    if(error||!data?.ok){
      result.innerHTML='<div class="shop-track-error">We could not find an order with that reference and contact number. Check both details and try again.'+(data?.error?'<span>'+esc(data.error)+'</span>':'')+'</div>';
      return;
    }
    const order=data.order;
    const paymentLabels={unpaid:'Awaiting payment',verification_pending:'Transfer awaiting verification',paid:'Payment confirmed',rejected:'Payment needs review'};
    const fulfilmentLabels={new:'Order received',processing:'Being prepared',ready:'Ready for collection',completed:'Completed',cancelled:'Cancelled'};
    const itemRows=(order.items||[]).map(item=>'<li><span>'+esc(item.name)+'</span><strong>× '+Number(item.quantity||0)+'</strong></li>').join('');
    result.innerHTML='<article class="shop-track-card"><div class="shop-track-card-head"><div><span class="shop-overline">ORDER FOUND</span><h3>'+esc(order.order_code)+'</h3><small>'+new Date(order.created_at).toLocaleString()+'</small></div><strong>'+money(order.total)+'</strong></div><div class="shop-track-statuses"><div><small>PAYMENT</small><strong class="track-payment-'+esc(order.payment_status)+'">'+esc(paymentLabels[order.payment_status]||title(order.payment_status))+'</strong></div><div><small>COLLECTION / FULFILMENT</small><strong>'+esc(fulfilmentLabels[order.order_status]||title(order.order_status))+'</strong></div></div><div class="shop-track-items"><strong>Items in this order</strong><ul>'+itemRows+'</ul></div><p class="shop-track-note">Payment is only confirmed after the Teacher-in-Charge verifies that the funds have reached the school.</p></article>';
  });
  document.querySelector('#order-form')?.addEventListener('submit',async e=>{
    e.preventDefault();const f=new FormData(e.currentTarget);const msg=document.querySelector('#order-msg');const method=f.get('payment_method');
    if(!state.products.length||!Object.keys(state.basket).length){msg.textContent='Add a package first.';return}
    if(method==='bank_transfer'&&!s.bank_account_number){msg.textContent='Bank transfer is not available yet.';return}
    if(method==='bank_transfer'&&!String(f.get('payment_reference')||'').trim()){msg.textContent='Enter your bank transfer reference.';return}
    const items=state.products.filter(p=>state.basket[p.id]).map(p=>({product_id:p.id,quantity:state.basket[p.id]}));
    const btn=e.currentTarget.querySelector('button[type=submit]');btn.disabled=true;btn.textContent='Submitting…';
    const {data,error}=await db.rpc('place_order',{p_parent_name:f.get('parent_name'),p_student_name:f.get('student_name'),p_student_class:f.get('student_class'),p_phone:f.get('phone'),p_payment_method:method,p_payment_reference:f.get('payment_reference')||null,p_items:items});
    if(error){console.error(error);msg.textContent='Could not submit. Please check the details and try again.';btn.disabled=false;btn.textContent='Submit order →';return}
    state.lastOrder={...data,phone:String(f.get('phone')||'')};state.basket={};await loadPublic();renderShop();toast('Order submitted');
  });
}
async function login(){
  const savedLoginEmail=getSavedLoginEmail();
  app.innerHTML='<section class="login panel"><p class="eyebrow">Authorised staff access</p><h1 style="font-size:30px">Welcome back.</h1><p class="muted small">'+(page==='exco'?'Sign in with your individual EXCO email and password assigned by ADMIN.':page==='admin'?'Sign in with the Owner/Admin account.':'Sign in with the Teacher-in-Charge account.')+'</p><form id="login" class="stack"><div class="field"><label>'+(page==='exco'?'EXCO email':page==='admin'?'Admin email':'TIC email')+'</label><input name="email" type="email" autocomplete="username" value="'+esc(savedLoginEmail)+'" '+(savedLoginEmail?'readonly':'')+' required>'+(savedLoginEmail?'<button type="button" id="change-login-email" class="inline-link">Use a different email</button>':'')+'</div><div class="field"><label>Password</label><input name="password" type="password" autocomplete="current-password" required></div><button class="btn" type="submit">Sign in</button><div id="login-msg" class="muted small"></div></form>'+(page==='disabled'?'<div class="divider"></div><details><summary class="small"><strong>First time? Set the team password</strong></summary><p class="muted small">Enter the shared email and one-time setup code supplied by Sir. The first EXCO member chooses the password; the whole team then uses it.</p><form id="activate-exco" class="stack"><div class="field"><label>Shared EXCO email</label><input name="email" type="email" required></div><div class="field"><label>One-time setup code</label><input name="code" autocomplete="one-time-code" required></div><div class="field"><label>Choose shared password (at least 6 characters)</label><input name="password" type="password" minlength="6" maxlength="128" autocomplete="new-password" required></div><button class="btn secondary" type="submit">Set EXCO password</button><div id="activate-msg" class="muted small" role="status"></div></form></details>':'')+'</section>';
  enhancePasswordInputs(app);
  document.querySelector('#change-login-email')?.addEventListener('click',()=>{const input=document.querySelector('#login [name="email"]');if(!input)return;input.readOnly=false;input.focus();input.select();document.querySelector('#change-login-email')?.remove()});
  document.querySelector('#login').onsubmit=async e=>{e.preventDefault();const f=new FormData(e.currentTarget);const b=e.currentTarget.querySelector('button[type="submit"]');b.disabled=true;b.textContent='Signing in…';const {data,error}=await db.auth.signInWithPassword({email:f.get('email'),password:f.get('password')});if(error){document.querySelector('#login-msg').textContent='Sign-in failed. Check the email and password.';b.disabled=false;b.textContent='Sign in';return}if(role(data.user)!==expectedRole){await db.auth.signOut();document.querySelector('#login-msg').textContent='This account does not have access to this dashboard.';b.disabled=false;b.textContent='Sign in';return}try{localStorage.setItem(loginEmailStorageKey,String(f.get('email')||'').trim().toLowerCase())}catch{}state.user=data.user;await dashboard()};
  document.querySelector('#activate-exco')?.addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.currentTarget);const b=e.currentTarget.querySelector('button');const msg=document.querySelector('#activate-msg');b.disabled=true;b.textContent='Setting password…';const {data,error}=await db.functions.invoke('exco-access',{body:{action:'activate',email:f.get('email'),code:f.get('code'),password:f.get('password')}});if(error||!data?.ok){msg.textContent=data?.error||error?.message||'Could not activate the shared EXCO account. Ask Sir for a new code.';b.disabled=false;b.textContent='Set EXCO password';return}msg.textContent='Shared password set. Signing in…';const {data:authData,error:signInError}=await db.auth.signInWithPassword({email:f.get('email'),password:f.get('password')});if(signInError){msg.textContent='Password set successfully. Now sign in above with the shared email and password.';b.disabled=false;b.textContent='Set EXCO password';return}state.user=authData.user;await dashboard()});
}
async function dashboard(){
  const canManageShop = page==='exco' || page==='admin';
  const [o,x,p,s]=await Promise.all([
    db.from('orders').select('*').order('created_at',{ascending:false}).limit(250),
    canManageShop ? db.from('expenses').select('*').order('created_at',{ascending:false}).limit(250) : Promise.resolve({data:[],error:null}),
    canManageShop ? db.from('products').select('*').order('created_at',{ascending:false}) : Promise.resolve({data:[],error:null}),
    db.from('shop_settings').select('*').eq('singleton',true).single()
  ]);
  for(const r of [o,x,p,s])if(r.error)throw r.error;state.orders=o.data||[];state.expenses=x.data||[];state.products=p.data||[];state.settings=s.data;
  const completedOrders=state.orders.filter(a=>a.order_status==='completed');
  const activeOrders=state.orders.filter(a=>a.order_status!=='completed');
  // Cancelled orders remain in the audit trail but never count as sales or balance.
  const nonCancelledOrders=state.orders.filter(a=>a.order_status!=='cancelled');
  const paid=nonCancelledOrders.filter(a=>a.payment_status==='paid');
  const income=paid.reduce((a,b)=>a+Number(b.total),0);
  const costs=state.expenses.reduce((a,b)=>a+Number(b.amount),0);
  const pending=nonCancelledOrders.filter(a=>['unpaid','verification_pending'].includes(a.payment_status)).length;
  const verification=nonCancelledOrders.filter(a=>a.payment_status==='verification_pending').length;
  const ready=state.orders.filter(a=>a.order_status==='ready').length;
  const activeProducts=state.products.filter(a=>a.is_active).length;
  const metrics = page==='sir'
    ? `<section class="metrics"><div class="metric"><span>Incoming orders</span><strong>${activeOrders.length}</strong><span>Active orders · completed orders stored separately</span></div><div class="metric"><span>Payment review</span><strong>${pending}</strong><span>Awaiting confirmation</span></div><div class="metric"><span>Transfers to verify</span><strong>${verification}</strong><span>Bank transfer orders</span></div><div class="metric"><span>Ready for collection</span><strong>${ready}</strong><span>Active orders marked ready</span></div></section>`
    : page==='exco'
      ? `<section class="metrics"><div class="metric"><span>Active packages</span><strong>${activeProducts}</strong><span>Visible in parent shop</span></div><div class="metric"><span>Total packages</span><strong>${state.products.length}</strong><span>Visible and hidden</span></div><div class="metric"><span>Recorded expenses</span><strong>${money(costs)}</strong><span>Expenses entered</span></div><div class="metric"><span>Confirmed sales</span><strong>${money(income)}</strong><span>Paid orders only</span></div></section>`
      : `<section class="metrics"><div class="metric"><span>Confirmed received</span><strong>${money(income)}</strong><span>Paid orders only</span></div><div class="metric"><span>Expenses recorded</span><strong>${money(costs)}</strong><span>Expenses entered</span></div><div class="metric"><span>Recorded balance</span><strong>${money(income-costs)}</strong><span>Income less expenses</span></div><div class="metric"><span>Needs payment review</span><strong>${pending}</strong><span>Not counted as income</span></div></section><p class="muted small">Bank transfers confirmed: ${money(paid.filter(a=>a.payment_method==='bank_transfer').reduce((x,y)=>x+Number(y.total),0))} · Paid at school: ${money(paid.filter(a=>a.payment_method==='pay_at_school').reduce((x,y)=>x+Number(y.total),0))}</p>`;

  const renderOrders=records=>records.map(a=>{
    const canReviewPayment=page==='sir'||page==='admin';
    const paymentLabel={unpaid:'Awaiting payment',verification_pending:'Transfer to verify',paid:'Confirmed',rejected:'Rejected'}[a.payment_status]||title(a.payment_status);
    const fulfilmentLabel={new:'New',processing:'Processing',ready:'Ready',completed:'Completed',cancelled:'Cancelled'}[a.order_status]||title(a.order_status);
    const itemRows=(a.items||[]).map(i=>'<li><span>'+esc(i.name)+'</span><strong>× '+Number(i.quantity)+'</strong></li>').join('');
    const paymentControls=canReviewPayment
      ? (a.payment_status==='paid'
        ? '<span class="order-action-complete">✓ Payment confirmed</span>'
        : a.payment_status==='rejected'
          ? '<div class="order-action-stack"><span class="order-action-warning">Payment rejected</span><button class="btn small" data-pay="'+a.id+'" data-status="paid">Confirm if resolved</button></div>'
          : '<div class="order-payment-buttons"><button class="btn small" data-pay="'+a.id+'" data-status="paid">'+(a.payment_method==='bank_transfer'?'Confirm transfer received':'Confirm payment received')+'</button><button class="btn danger small" data-pay="'+a.id+'" data-status="rejected">Reject payment</button></div>')
      : '<p class="order-action-help">Payment confirmation is handled by the Teacher-in-Charge after checking the school records.</p>';
    const paymentReference=(a.payment_reference&&(page==='sir'||page==='admin'))
      ? '<div class="order-transfer-reference"><span>Bank receipt reference</span><strong>'+esc(a.payment_reference)+'</strong></div>'
      : '';
    const deleteControls=page==='admin'
      ? '<div class="order-delete-area"><button type="button" class="btn danger small" data-delete-order>Delete order</button><div class="inline-delete-confirm hidden"><p>Delete this order permanently? Its full order details and saved item list will be removed.</p><div class="staff-action-buttons"><button type="button" class="btn danger small" data-delete-order-confirm="'+a.id+'">Delete permanently</button><button type="button" class="btn secondary small" data-delete-order-cancel>Cancel</button></div></div></div>'
      : '';
    const cancelControl=a.order_status!=='cancelled'
      ? '<div class="order-cancel-area"><button type="button" class="order-cancel-x" data-cancel-order="'+a.id+'" aria-label="Cancel order '+esc(a.order_code)+'" title="Cancel this order">×</button><div class="order-cancel-confirm hidden"><span>Cancel this order?</span><button type="button" class="btn danger small" data-cancel-order-confirm="'+a.id+'">Yes, cancel order</button><button type="button" class="btn secondary small" data-cancel-order-dismiss>Keep order</button></div></div>'
      : '<span class="order-cancelled-label">Cancelled</span>';
    return '<article class="order-tile" data-search="'+esc([a.order_code,a.parent_name,a.student_name,a.student_class,a.phone].join(' '))+'" data-payment="'+esc(a.payment_status)+'" data-order-status="'+esc(a.order_status)+'" data-method="'+esc(a.payment_method)+'">'+
      '<div class="order-top"><div><span class="eyebrow">ORDER</span><h3>'+esc(a.order_code)+'</h3><span class="muted small">'+new Date(a.created_at).toLocaleString()+'</span></div><div class="order-top-actions"><strong class="order-total">'+money(a.total)+'</strong>'+cancelControl+'</div></div>'+
      '<div class="order-details"><div><span class="detail-label">Parent / guardian</span><strong>'+esc(a.parent_name)+'</strong></div><div><span class="detail-label">Student</span><strong>'+esc(a.student_name)+'</strong><span class="muted small">'+esc(a.student_class)+'</span></div><div><span class="detail-label">Contact</span><strong>'+esc(a.phone)+'</strong></div><div class="order-items-cell"><span class="detail-label">Items</span><ul class="order-item-list">'+itemRows+'</ul></div></div>'+
      '<div class="order-status-row"><span class="status '+esc(a.payment_status)+'">Payment · '+esc(paymentLabel)+'</span><span class="status">Fulfilment · '+esc(fulfilmentLabel)+'</span><span class="status">'+esc(title(a.payment_method))+'</span></div>'+
      paymentReference+
      '<div class="order-workflow"><section class="order-workflow-block"><div class="order-action-heading"><span>PAYMENT REVIEW</span><small>'+(canReviewPayment?'TIC / ADMIN':'READ ONLY')+'</small></div>'+paymentControls+'</section>'+
      '<section class="order-workflow-block"><div class="order-action-heading"><span>FULFILMENT</span><small>Current: '+esc(fulfilmentLabel)+'</small></div><label class="order-fulfilment-label" for="order-status-'+a.id+'">Update collection status</label><div class="order-select-wrap"><select id="order-status-'+a.id+'" data-order="'+a.id+'"><option value="" selected disabled>Choose next status…</option>'+['new','processing','ready','completed','cancelled'].map(z=>'<option value="'+z+'">'+title(z)+'</option>').join('')+'</select><span aria-hidden="true">⌄</span></div></section></div>'+
      deleteControls+
      '</article>';
  }).join('');
  const orders=renderOrders(activeOrders);
  const completedOrderTiles=renderOrders(completedOrders);
  const orderToolbar='<div class="orders-toolbar"><input id="order-search" type="search" placeholder="Search active order code, parent or student…" aria-label="Search active orders"><select id="order-filter" aria-label="Filter active orders"><option value="all">All active orders</option><option value="payment-review">Needs payment review</option><option value="bank-transfer">Bank transfers to verify</option><option value="paid">Paid</option><option value="new">New</option><option value="processing">Processing</option><option value="ready">Ready</option><option value="cancelled">Cancelled</option><option value="payment-rejected">Payment rejected</option></select></div>'
  let extra=page==='sir' ? `<section class="panel tic-guidance"><div class="panel-head"><h2>TIC workflow</h2><span class="status">Orders & payments</span></div><div class="tic-steps"><article><span>01</span><div><strong>Review each order</strong><p>Check the student, package list and parent contact details.</p></div></article><article><span>02</span><div><strong>Verify payment</strong><p>Confirm a payment only after the school verifies that the money arrived.</p></div></article><article><span>03</span><div><strong>Update collection status</strong><p>Move each order through processing, ready and completed.</p></div></article></div><p class="muted small">Catalogue, bank settings and expense controls are reserved for EXCO and Owner/Admin.</p></section>` : '<div class="admin-grid"><div class="stack"><section class="panel"><h2>Manage packages</h2><p class="muted small">EXCO manages the package catalogue here. Owner/Admin also has full control.</p><form id="product" class="stack"><input type="hidden" name="id"><div class="field"><label>Package name</label><input name="name" maxlength="100" required></div><div class="field"><label>Description</label><textarea name="description" maxlength="500"></textarea></div><div class="form-grid"><div class="field"><label>Price (LKR)</label><input name="price" type="number" min="0" step=".01" required></div><div class="field"><label>Icon</label><input name="icon" maxlength="4" value="▦"></div></div><label class="small"><input name="active" type="checkbox" checked> Visible in parent shop</label><button class="btn">Save package</button></form><div class="divider"></div>'+state.products.map(v=>'<div class="product-line"><span><strong>'+esc(v.name)+'</strong><br><span class="muted small">'+money(v.price)+' · '+(v.is_active?'Visible':'Hidden')+'</span></span><button class="btn secondary small" data-edit="'+v.id+'">Edit</button><button class="btn ghost small" data-toggle="'+v.id+'" data-active="'+(!v.is_active)+'">'+(v.is_active?'Hide':'Show')+'</button><button class="btn danger small" data-product-delete="'+v.id+'">Delete</button></div>').join('')+'</section><section class="panel"><h2>Expenses</h2><p class="muted small">EXCO records purchases and keeps the expense list updated.</p><form id="expense" class="form-grid"><input type="hidden" name="id"><div class="field"><label>Description</label><input name="title" maxlength="120" required></div><div class="field"><label>Amount (LKR)</label><input name="amount" type="number" min=".01" step=".01" required></div><div class="field full"><label>Notes</label><input name="notes" maxlength="300"></div><div class="full"><button class="btn">Save expense</button></div></form><div class="divider"></div>'+state.expenses.map(v=>'<div class="product-line"><span><strong>'+esc(v.title)+'</strong><br><span class="muted small">'+esc(v.notes||'')+' · '+new Date(v.created_at).toLocaleDateString()+'</span></span><strong>'+money(v.amount)+'</strong><button class="btn danger small" data-expense-edit="'+v.id+'">Edit</button><button class="btn danger small" data-expense-delete="'+v.id+'">Delete</button></div>').join('')+'</section></div><div class="stack"><section class="panel"><h2>Shop & bank settings</h2><p class="muted small">EXCO manages shop and payment display settings. Confirm bank details with the school before publishing.</p><form id="settings" class="stack"><div class="field"><label>Shop name</label><input name="store_name" value="'+esc(state.settings.store_name)+'"></div><div class="field"><label>Bank</label><input name="bank_name" value="'+esc(state.settings.bank_name)+'"></div><div class="field"><label>Account name</label><input name="bank_account_name" value="'+esc(state.settings.bank_account_name)+'"></div><div class="field"><label>Account number</label><input name="bank_account_number" value="'+esc(state.settings.bank_account_number)+'"></div><div class="field"><label>Branch</label><input name="bank_branch" value="'+esc(state.settings.bank_branch)+'"></div><div class="field"><label>Instructions for parents</label><textarea name="bank_instructions">'+esc(state.settings.bank_instructions)+'</textarea></div><div class="field"><label>Telegram contact (username or phone number)</label><input name="contact_telegram" maxlength="100" placeholder="@RoboticsClub" value="'+esc(state.settings.contact_telegram||'')+'"><small class="muted small">Add the official Telegram username or contact number parents should use to ask questions and send bank receipts.</small></div><label class="small"><input type="checkbox" name="open" '+(state.settings.shop_open?'checked':'')+'> Shop is open</label><button class="btn">Save settings</button></form></section>'+(page==='disabled'?'<section class="panel"><h2>EXCO team access</h2><p class="muted small">Add the shared EXCO email when you are ready.</p><form id="exco-access-form" class="stack"><div class="field"><label>Shared EXCO email</label><input name="email" type="email" maxlength="254" value="'+esc(state.staff?.exco_email||'')+'" '+(state.staff?.activated_at?'readonly':'')+' required></div><button class="btn secondary">'+(state.staff?.activated_at?'Generate password reset code':'Generate first-time setup code')+'</button></form><div id="exco-code-result" class="notice hidden" style="margin-top:12px;overflow-wrap:anywhere"></div></section>':'<section class="panel"><h2>EXCO controls</h2><p class="muted small">Manage products, orders, shop settings and expenses here.</p></section>')+'</div></div>';
  if(page==='admin') extra+='<section class="panel admin-security-panel"><h2>Admin password</h2><p class="muted small">Change the password for the Owner/Admin account. Your current password is checked before the new one is saved.</p><form id="admin-password-form" class="stack"><div class="field"><label>Current password</label><input name="current_password" type="password" autocomplete="current-password" required></div><div class="form-grid"><div class="field"><label>New password (at least 8 characters)</label><input name="new_password" type="password" minlength="8" maxlength="128" autocomplete="new-password" required></div><div class="field"><label>Confirm new password</label><input name="confirm_password" type="password" minlength="8" maxlength="128" autocomplete="new-password" required></div></div><button class="btn" type="submit">Change admin password</button><p id="admin-password-message" class="muted small" role="status"></p></form></section>';
  if(page==='admin') extra+='<section class="panel"><h2>Staff account management</h2><p class="muted small">Create separate TIC and EXCO accounts. Each person gets an individual email and password. Only Owner/Admin can use these controls.</p><form id="staff-create" class="stack"><div class="form-grid"><div class="field"><label>Staff role</label><select name="role"><option value="exco">EXCO member</option><option value="sir">Teacher-in-Charge (TIC)</option></select></div><div class="field"><label>Email address</label><input name="email" type="email" maxlength="254" required></div></div><div class="field"><label>Temporary password (minimum 6 characters)</label><input name="password" type="password" minlength="6" maxlength="128" autocomplete="new-password" required></div><button class="btn">Create staff account</button><p id="staff-create-msg" class="muted small" role="status"></p></form><div id="staff-created-details" class="staff-created-details hidden" aria-live="polite"></div><div class="divider"></div><div class="panel-head"><h3>Existing staff accounts</h3><button id="staff-refresh" class="btn ghost small" type="button">Refresh</button></div><div id="staff-list"><p class="muted small">Loading staff accounts…</p></div><div id="staff-action-panel" class="staff-action-panel hidden" aria-live="polite"></div></section>';
  app.innerHTML='<div id="dashboard-main"><section class="dashboard"><div><p class="eyebrow">'+(page==='sir'?'TIC dashboard':page==='admin'?'Admin dashboard':'EXCO management')+'</p><h1>'+(page==='sir'?'Orders at a glance':page==='admin'?'Full shop control':'Shop operations')+'</h1><p class="muted">'+(page==='sir'?'Review parent orders, confirm payments and update fulfilment.':page==='admin'?'Owner access to orders, packages, payments, finances and individual staff accounts.':'Manage packages, shop settings and expenses. Track orders and fulfilment progress.')+'</p></div><button id="signout" class="btn secondary">Sign out</button></section>'+
    metrics+
    '<section class="orders-section" id="active-orders-section"><div class="panel-head"><div><h2>Active parent orders</h2><span class="muted small">'+activeOrders.length+' active · Completed orders are stored separately below</span></div></div>'+orderToolbar+'<div class="orders-grid">'+(orders||'<div class="empty">No active orders. Completed orders are stored on the separate completed orders page.</div>')+'</div><p id="orders-filter-empty" class="empty hidden">No matching active orders. Try another search or filter.</p></section>'+
    extra+
    '<section class="completed-orders-launch panel"><div><span class="eyebrow">ORDER ARCHIVE</span><h2>Completed orders</h2><p class="muted small">Completed orders are kept here and removed from the active order queue.</p></div><button id="show-completed-orders" type="button" class="btn secondary">View completed orders ('+completedOrders.length+') →</button></section>'+
    '</div>'+
    '<section id="completed-orders-page" class="completed-orders-page hidden"><div class="completed-orders-head"><div><span class="eyebrow">ORDER ARCHIVE</span><h1>Completed orders</h1><p class="muted">'+completedOrders.length+' completed orders stored separately from the active queue.</p></div><button id="back-to-dashboard" type="button" class="btn secondary">← Back to dashboard</button></div><div class="orders-grid">'+(completedOrderTiles||'<div class="empty">No completed orders yet. Orders marked Completed will appear here.</div>')+'</div></section>';
  enhancePasswordInputs(app);
  const orderSearch=document.querySelector('#order-search');
  const orderFilter=document.querySelector('#order-filter');
  const applyOrderFilters=()=>{
    const q=(orderSearch?.value||'').trim().toLowerCase();
    const filter=orderFilter?.value||'all';
    const cards=Array.from(document.querySelectorAll('#active-orders-section .order-tile'));
    let visible=0;
    cards.forEach(card=>{
      const matchesText=!q || (card.dataset.search||'').toLowerCase().includes(q);
      const payment=card.dataset.payment;
      const status=card.dataset.orderStatus;
      const method=card.dataset.method;
      const matchesFilter=filter==='all'
        || (filter==='payment-review' && ['unpaid','verification_pending'].includes(payment))
        || (filter==='bank-transfer' && method==='bank_transfer' && payment==='verification_pending')
        || (filter==='paid' && payment==='paid')
        || (filter==='payment-rejected' && payment==='rejected')
        || ['new','processing','ready','cancelled'].includes(filter) && status===filter;
      card.classList.toggle('hidden',!(matchesText&&matchesFilter));
      if(matchesText&&matchesFilter) visible++;
    });
    const noMatch=document.querySelector('#orders-filter-empty');
    if(noMatch) noMatch.classList.toggle('hidden',visible>0 || cards.length===0);
  };
  orderSearch?.addEventListener('input',applyOrderFilters);
  orderFilter?.addEventListener('change',applyOrderFilters);
  applyOrderFilters();
  document.querySelector('#show-completed-orders')?.addEventListener('click',()=>{
    document.querySelector('#dashboard-main')?.classList.add('hidden');
    document.querySelector('#completed-orders-page')?.classList.remove('hidden');
    window.scrollTo({top:0,behavior:'smooth'});
  });
  document.querySelector('#back-to-dashboard')?.addEventListener('click',()=>{
    document.querySelector('#completed-orders-page')?.classList.add('hidden');
    document.querySelector('#dashboard-main')?.classList.remove('hidden');
    window.scrollTo({top:0,behavior:'smooth'});
  });
  document.querySelectorAll('[data-cancel-order]').forEach(button=>button.addEventListener('click',()=>{
    button.closest('.order-cancel-area')?.querySelector('.order-cancel-confirm')?.classList.remove('hidden');
    button.classList.add('hidden');
  }));
  document.querySelectorAll('[data-cancel-order-dismiss]').forEach(button=>button.addEventListener('click',()=>{
    const area=button.closest('.order-cancel-area');
    area?.querySelector('.order-cancel-confirm')?.classList.add('hidden');
    area?.querySelector('[data-cancel-order]')?.classList.remove('hidden');
  }));
  document.querySelectorAll('[data-cancel-order-confirm]').forEach(button=>button.addEventListener('click',async()=>{
    const orderId=button.dataset.cancelOrderConfirm;
    button.disabled=true;button.textContent='Cancelling…';
    const result=page==='exco'
      ? await db.rpc('exco_update_order_status',{p_order_id:orderId,p_order_status:'cancelled'})
      : await db.rpc('sir_update_order',{p_order_id:orderId,p_payment_status:null,p_order_status:'cancelled',p_internal_note:null});
    if(result.error){
      button.disabled=false;button.textContent='Yes, cancel order';
      toast('Could not cancel this order. Please refresh and try again.');
      return;
    }
    toast('Order cancelled. It will not count towards recorded sales or balance.');
    await dashboard();
  }));
  document.querySelectorAll('[data-delete-order]').forEach(button=>button.addEventListener('click',()=>{
    const area=button.closest('.order-delete-area');
    area?.querySelector('.inline-delete-confirm')?.classList.remove('hidden');
    button.classList.add('hidden');
  }));
  document.querySelectorAll('[data-delete-order-cancel]').forEach(button=>button.addEventListener('click',()=>{
    const area=button.closest('.order-delete-area');
    area?.querySelector('.inline-delete-confirm')?.classList.add('hidden');
    area?.querySelector('[data-delete-order]')?.classList.remove('hidden');
  }));
  document.querySelectorAll('[data-delete-order-confirm]').forEach(button=>button.addEventListener('click',async()=>{
    const orderId=button.dataset.deleteOrderConfirm;
    button.disabled=true;button.textContent='Deleting…';
    const {data,error}=await db.from('orders').delete().eq('id',orderId).select('id').maybeSingle();
    if(error||!data?.id){
      button.disabled=false;button.textContent='Delete permanently';
      toast('Could not delete this order. Refresh the dashboard and try again.');
      return;
    }
    toast('Order and its saved details permanently deleted');
    await dashboard();
  }));
  if(page==='admin'){
    const passwordForm=document.querySelector('#admin-password-form');
    passwordForm?.addEventListener('submit',async event=>{
      event.preventDefault();
      const values=new FormData(passwordForm);
      const currentPassword=String(values.get('current_password')||'');
      const newPassword=String(values.get('new_password')||'');
      const confirmPassword=String(values.get('confirm_password')||'');
      const message=document.querySelector('#admin-password-message');
      const submit=passwordForm.querySelector('button[type="submit"]');
      if(newPassword.length<8){message.textContent='Use a new password with at least 8 characters.';return}
      if(newPassword!==confirmPassword){message.textContent='The new passwords do not match.';return}
      submit.disabled=true;submit.textContent='Updating password…';message.textContent='';
      const {error}=await db.auth.updateUser({password:newPassword,current_password:currentPassword});
      submit.disabled=false;submit.textContent='Change admin password';
      if(error){message.textContent=error.message||'The password could not be changed. Check the current password and try again.';return}
      passwordForm.reset();
      message.textContent='Your Owner/Admin password has been changed successfully.';
      toast('Admin password changed');
    });
    const list=document.querySelector('#staff-list'),form=document.querySelector('#staff-create'),msg=document.querySelector('#staff-create-msg');
    const detailsBox=document.querySelector('#staff-created-details');
    const actionPanel=document.querySelector('#staff-action-panel');
    const showStaffDetails=(roleValue,email,password,heading)=>{
      const staffRole=roleValue==='sir'?'TIC':'EXCO';
      const view=roleValue==='sir'?'tic':'exco';
      const loginUrl=new URL('./index.html?view='+view,location.href).toString();
      const message='RoboShop '+staffRole+' login details\n\nDashboard: '+loginUrl+'\nEmail: '+email+'\nTemporary password: '+password+'\n\nPlease keep these login details private.';
      detailsBox.replaceChildren();
      const title=document.createElement('h3');
      title.textContent=heading||staffRole+' account is ready';
      const intro=document.createElement('p');
      intro.className='muted small';
      intro.textContent='Share these details privately with the staff member. The temporary password is shown only here and is not stored in the staff list.';
      const grid=document.createElement('div');
      grid.className='staff-detail-grid';
      const addDetail=(label,value)=>{
        const item=document.createElement('div');
        item.className='staff-detail-item';
        const caption=document.createElement('span');
        caption.className='detail-label';
        caption.textContent=label;
        const strong=document.createElement('strong');
        strong.textContent=value;
        item.append(caption,strong);
        grid.append(item);
      };
      addDetail('Role',staffRole);
      addDetail('Login page',loginUrl);
      addDetail('Email',email);
      addDetail('Temporary password',password);
      const copy=document.createElement('button');
      copy.type='button';
      copy.className='btn small';
      copy.textContent='Copy login details';
      copy.addEventListener('click',async()=>{
        try{await copyToClipboard(message);copy.textContent='Copied!';toast('Login details copied');}
        catch(error){toast('Could not copy automatically. Please copy the details manually.');}
      });
      detailsBox.append(title,intro,grid,copy);
      detailsBox.classList.remove('hidden');
      detailsBox.scrollIntoView({behavior:'smooth',block:'nearest'});
    };
    const openStaffAction=(action,account)=>{
      if(!account)return;
      const roleLabel=account.role==='sir'?'TIC':'EXCO';
      const headings={email:'Change staff email',password:'Reset staff password',disable:'Disable staff account',enable:'Enable staff account',delete:'Delete staff account'};
      const descriptions={
        email:'Update the email address this staff member uses to sign in.',
        password:'Set a new temporary password. The new password will be shown once so you can copy it.',
        disable:'This staff member will no longer be able to sign in until the account is enabled.',
        enable:'This will restore sign-in access for this staff member.',
        delete:'This permanently deletes the staff login and cannot be undone.'
      };
      const confirmLabels={email:'Save email',password:'Reset password',disable:'Disable account',enable:'Enable account',delete:'Delete permanently'};
      let fields='';
      if(action==='email')fields='<div class="field"><label for="staff-action-email">New email address</label><input id="staff-action-email" name="email" type="email" maxlength="254" value="'+esc(account.email)+'" autocomplete="email" required></div>';
      if(action==='password')fields='<div class="field"><label for="staff-action-password">New temporary password (minimum 6 characters)</label><input id="staff-action-password" name="password" type="password" minlength="6" maxlength="128" autocomplete="new-password" required></div>';
      actionPanel.innerHTML='<section class="staff-action-card"><div class="staff-action-heading"><div><span class="eyebrow">'+roleLabel+' ACCOUNT</span><h3>'+headings[action]+'</h3><p class="muted small">'+esc(descriptions[action])+'</p></div><span class="status">'+esc(account.email)+'</span></div><form id="staff-action-form" class="stack">'+fields+'<div class="staff-action-buttons"><button class="btn '+(action==='delete'?'danger':'')+'" type="submit">'+confirmLabels[action]+'</button><button class="btn secondary" type="button" data-staff-action-cancel>Cancel</button></div><p class="muted small" id="staff-action-message" role="status"></p></form></section>';
      actionPanel.classList.remove('hidden');
      enhancePasswordInputs(actionPanel);
      actionPanel.scrollIntoView({behavior:'smooth',block:'nearest'});
      actionPanel.querySelector('[data-staff-action-cancel]').onclick=()=>{actionPanel.classList.add('hidden');actionPanel.replaceChildren()};
      actionPanel.querySelector('#staff-action-form').onsubmit=async event=>{
        event.preventDefault();
        const actionForm=event.currentTarget;
        const msg=actionPanel.querySelector('#staff-action-message');
        const submit=actionForm.querySelector('button[type="submit"]');
        const values=new FormData(actionForm);
        let payload={action,id:account.id};
        let password='';
        if(action==='email')payload={action:'update',id:account.id,email:String(values.get('email')||'').trim().toLowerCase()};
        if(action==='password'){
          password=String(values.get('password')||'');
          if(password.length<6){msg.textContent='Use at least 6 characters.';return}
          payload={action:'update',id:account.id,password};
        }
        submit.disabled=true;submit.textContent='Saving…';msg.textContent='';
        const {data,error}=await db.functions.invoke('staff-admin',{body:payload});
        submit.disabled=false;submit.textContent=confirmLabels[action];
        if(error||!data?.ok){msg.textContent=data?.error||error?.message||'The account could not be updated.';return}
        actionPanel.classList.add('hidden');actionPanel.replaceChildren();
        if(action==='password')showStaffDetails(account.role,account.email,password,'Password updated — share the new login details');
        toast(action==='email'?'Staff email updated':action==='password'?'Staff password reset':action==='delete'?'Staff account deleted':action==='disable'?'Account disabled':'Account enabled');
        await refreshStaff();
      };
    };
    const refreshStaff=async()=>{
      list.innerHTML='<p class="muted small">Loading…</p>';
      const {data,error}=await db.functions.invoke('staff-admin',{body:{action:'list'}});
      if(error||!data?.ok){list.innerHTML='<p class="notice">Could not load staff accounts. '+esc(data?.error||error?.message||'')+'</p>';return}
      if(!data.staff.length){list.innerHTML='<p class="empty">No staff accounts created yet.</p>';return}
      list.innerHTML=data.staff.map(s=>'<article class="product-line"><span><strong>'+esc(s.email)+'</strong><br><span class="muted small">'+(s.role==='sir'?'TIC':'EXCO')+' · '+(s.disabled?'Disabled':'Active')+'</span></span><div class="actions"><button class="btn ghost small" data-staff-email="'+s.id+'">Change email</button><button class="btn secondary small" data-staff-password="'+s.id+'">Reset password</button><button class="btn '+(s.disabled?'secondary':'danger')+' small" data-staff-toggle="'+s.id+'" data-disabled="'+s.disabled+'">'+(s.disabled?'Enable':'Disable')+'</button><button class="btn danger small" data-staff-delete="'+s.id+'">Delete</button></div></article>').join('');
      list.querySelectorAll('[data-staff-email]').forEach(b=>b.onclick=()=>openStaffAction('email',data.staff.find(item=>item.id===b.dataset.staffEmail)));
      list.querySelectorAll('[data-staff-password]').forEach(b=>b.onclick=()=>openStaffAction('password',data.staff.find(item=>item.id===b.dataset.staffPassword)));
      list.querySelectorAll('[data-staff-toggle]').forEach(b=>b.onclick=()=>openStaffAction(b.dataset.disabled==='true'?'enable':'disable',data.staff.find(item=>item.id===b.dataset.staffToggle)));
      list.querySelectorAll('[data-staff-delete]').forEach(b=>b.onclick=()=>openStaffAction('delete',data.staff.find(item=>item.id===b.dataset.staffDelete)));
    };
    document.querySelector('#staff-refresh').onclick=refreshStaff;
    form.onsubmit=async e=>{
      e.preventDefault();
      const f=new FormData(form);
      const email=String(f.get('email')||'').trim().toLowerCase();
      const password=String(f.get('password')||'');
      const staffRole=String(f.get('role')||'');
      const button=form.querySelector('button');
      button.disabled=true;
      button.textContent='Creating…';
      msg.textContent='';
      detailsBox.classList.add('hidden');
      const {data,error}=await db.functions.invoke('staff-admin',{body:{action:'create',role:staffRole,email,password}});
      button.disabled=false;
      button.textContent='Create staff account';
      if(error||!data?.ok){msg.textContent=data?.error||error?.message||'Could not create account';return}
      form.reset();
      msg.textContent='Account created. Copy the login details below and send them privately to the staff member.';
      showStaffDetails(staffRole,data.staff?.email||email,password);
      toast('Staff account created');
      await refreshStaff();
    };
    await refreshStaff();
  }
  document.querySelector('#signout').onclick=async()=>{await db.auth.signOut();location.reload()};
  document.querySelectorAll('[data-pay]').forEach(b=>b.onclick=async()=>{const {error}=await db.rpc('sir_update_order',{p_order_id:b.dataset.pay,p_payment_status:b.dataset.status,p_order_status:null,p_internal_note:null});if(error){toast('Could not update payment.');return}toast('Payment status updated');await dashboard()});
  document.querySelectorAll('[data-order]').forEach(sel=>sel.onchange=async()=>{if(!sel.value)return;let result;if(page!=='exco')result=await db.rpc('sir_update_order',{p_order_id:sel.dataset.order,p_payment_status:null,p_order_status:sel.value,p_internal_note:null});else result=await db.rpc('exco_update_order_status',{p_order_id:sel.dataset.order,p_order_status:sel.value});if(result.error){toast('Could not update order status');return}toast('Order status updated');await dashboard()});
  document.querySelector('#settings')?.addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.currentTarget);const {error}=await db.from('shop_settings').update({store_name:f.get('store_name'),bank_name:f.get('bank_name'),bank_account_name:f.get('bank_account_name'),bank_account_number:f.get('bank_account_number'),bank_branch:f.get('bank_branch'),bank_instructions:f.get('bank_instructions'),contact_telegram:f.get('contact_telegram'),shop_open:f.get('open')==='on',updated_at:new Date().toISOString()}).eq('singleton',true);if(error){toast('Could not save settings');return}toast('Settings saved');await dashboard()});
  document.querySelector('#exco-access-form')?.addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.currentTarget);const email=String(f.get('email')||'').trim().toLowerCase();const b=e.currentTarget.querySelector('button');const result=document.querySelector('#exco-code-result');b.disabled=true;b.textContent='Generating…';result.classList.add('hidden');const {data,error}=await db.functions.invoke('exco-access',{body:{action:'generate-code',email}});b.disabled=false;b.textContent=state.staff?.activated_at?'Generate password reset code':'Generate first-time setup code';if(error||!data?.ok){toast(data?.error||'Could not generate EXCO code');return}result.innerHTML='<strong>One-time EXCO setup code</strong><p style="font-size:20px;letter-spacing:.08em;font-weight:800;margin:10px 0">'+esc(data.setup_code)+'</p><p class="small">For: '+esc(data.email)+' · Expires: '+new Date(data.expires_at).toLocaleString()+'</p><button type="button" class="btn small" id="copy-exco-code">Copy code</button>';result.classList.remove('hidden');document.querySelector('#copy-exco-code').onclick=async()=>{await navigator.clipboard.writeText(data.setup_code);toast('Setup code copied')};toast('One-time code generated')});
  document.querySelectorAll('[data-expense-edit]').forEach(b=>b.onclick=()=>{const v=state.expenses.find(x=>x.id===b.dataset.expenseEdit);const f=document.querySelector('#expense');f.elements.id.value=v.id;f.elements.title.value=v.title;f.elements.amount.value=v.amount;f.elements.notes.value=v.notes||'';f.scrollIntoView({behavior:'smooth'})});
  document.querySelectorAll('[data-product-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('Permanently delete this package?'))return;const {error}=await db.from('products').delete().eq('id',b.dataset.productDelete);if(error){toast('Could not delete package: '+error.message);return}toast('Package deleted');await dashboard()});
  document.querySelectorAll('[data-expense-delete]').forEach(b=>b.onclick=async()=>{if(!confirm('Delete this expense?'))return;const {error}=await db.from('expenses').delete().eq('id',b.dataset.expenseDelete);if(error){toast('Could not delete expense: '+error.message);return}toast('Expense deleted');await dashboard()});
  document.querySelector('#expense')?.addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.currentTarget);const values={title:f.get('title'),amount:Number(f.get('amount')),notes:f.get('notes')||null};const id=f.get('id');const res=id?await db.from('expenses').update(values).eq('id',id):await db.from('expenses').insert({...values,created_by:state.user.id});if(res.error){toast('Could not save expense: '+res.error.message);return}toast(id?'Expense updated':'Expense saved');await dashboard()});
  document.querySelector('#product')?.addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.currentTarget);const v={name:f.get('name'),description:f.get('description'),price:Number(f.get('price')),icon:f.get('icon')||'▦',is_active:f.get('active')==='on'};const id=f.get('id');const res=id?await db.from('products').update(v).eq('id',id):await db.from('products').insert(v);if(res.error){toast('Could not save package');return}toast('Package saved');await dashboard()});
  document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{const p=state.products.find(v=>v.id===b.dataset.edit);const f=document.querySelector('#product');f.elements.id.value=p.id;f.elements.name.value=p.name;f.elements.description.value=p.description;f.elements.price.value=p.price;f.elements.icon.value=p.icon;f.elements.active.checked=p.is_active;f.scrollIntoView({behavior:'smooth'})});
  document.querySelectorAll('[data-toggle]').forEach(b=>b.onclick=async()=>{const {error}=await db.from('products').update({is_active:b.dataset.active==='true'}).eq('id',b.dataset.toggle);if(error){toast('Could not update package');return}await dashboard()});
}
async function boot(){
  if(page==='shop'){await loadPublic();renderShop();return}
  const {data:{session}}=await db.auth.getSession();
  if(session?.user && role(session.user)===expectedRole){state.user=session.user;await dashboard()}
  else {if(session?.user) await db.auth.signOut(); await login();}
}
boot().catch(e=>{console.error(e);app.innerHTML='<div class="notice">The shop could not load. Please refresh or contact the administrator.</div>'});