import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
const db=createClient(SUPABASE_URL,SUPABASE_ANON_KEY);
const form=document.querySelector('#setup-form');
const msg=document.querySelector('#setup-msg');
const out=document.querySelector('#credentials');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
form.addEventListener('submit',async e=>{
 e.preventDefault();
 const button=form.querySelector('button');
 button.disabled=true;button.textContent='Creating accounts…';msg.textContent='';
 const code=new FormData(form).get('code');
 const {data,error}=await db.functions.invoke('exco-access',{body:{action:'bootstrap-demo',setup_code:code}});
 if(error||!data?.ok){msg.textContent=data?.error||error?.message||'Setup failed. Check the code and try again.';button.disabled=false;button.textContent='Generate test accounts';return;}
 form.classList.add('hidden');
 msg.textContent='Accounts created. Copy and save these credentials now; they will not be shown again.';
 out.classList.remove('hidden');
 out.innerHTML=data.credentials.map(x=>'<section class="panel"><h2>'+esc(x.role.toUpperCase())+'</h2><p class="small"><strong>Email</strong><br><code>'+esc(x.email)+'</code></p><p class="small"><strong>Temporary password</strong><br><code>'+esc(x.password)+'</code></p><button type="button" class="btn secondary small" data-copy="'+esc(x.role)+'">Copy credentials</button></section>').join('');
 out.querySelectorAll('[data-copy]').forEach(b=>b.addEventListener('click',async()=>{
  const x=data.credentials.find(v=>v.role===b.dataset.copy);
  await navigator.clipboard.writeText('Role: '+x.role+'\nEmail: '+x.email+'\nPassword: '+x.password);
  b.textContent='Copied';
 }));
});
