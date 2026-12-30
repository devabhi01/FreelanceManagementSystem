const $=id=>document.getElementById(id), esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const names={home:'Dashboard',clients:'Clients',projects:'Projects',tasks:'Tasks',invoices:'Invoices',time:'Time tracking',expenses:'Expenses'}
const paths=[
'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
'M15 21v-2a6 5 0 0 0-12 0v2 M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M17 4q6 4 0 7 M18 15q4 1 3 6',
'M2 6q0-2 2-2h6l3 3h7q2 0 2 2v9q0 2-2 2H4q-2 0-2-2z',
'M20 12v8H4V4h12 M9 10l4 4 9-10',
'M5 3h14v18l-4-2-3 2-3-2-4 2z M9 8h6 M9 13h6',
'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0 M12 6v6l4 2',
'M3 5h18v14H3z M3 10h18 M7 15h3',
'M12 2v20 M18 6H9a3 3 0 0 0 0 6h6a3 3 0 0 1 0 6H6',
'M2 7l10-5 10 5-10 5z M2 12l10 5 10-5 M2 17l10 5 10-5']
const icon=i=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[i]+'"/></svg>'
let d,fields,info,page='home',period=6,filter='',editing
const now=new Date(),today=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-')
const money=n=>Number(n).toLocaleString('en-US',{style:'currency',currency:info.currency,minimumFractionDigits:0,maximumFractionDigits:2})
const date=s=>new Date(s+'T12:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'})
const find=(k,id)=>d[k].find(x=>x.id===id)
const related=r=>r.client?find('clients',r.client):r.project?find('projects',r.project):null
const status=r=>r.status==='Sent'&&r.due<today?'Overdue':r.status
const pill=s=>'<span class="pill c'+(['Paid','Active','Done','Low','Completed','Billed'].includes(s)?1:['Sent','Medium','Lead','Unbilled'].includes(s)?2:['Overdue','High'].includes(s)?4:3)+'">'+esc(s)+'</span>'
const singular=k=>k==='time'?'time entry':k.slice(0,-1)
const link=k=>`<button class="link" onclick="go('${k}')">View all →</button>`
const empty=t=>'<div class="empty">'+t+'</div>'
const apiOrigin = '' // Set by the Amplify packager
let authorization
function request(path, options={}){
 const headers=new Headers(options.headers)
 if(apiOrigin) headers.set('Authorization',authorization)
 return fetch(apiOrigin+path,{...options,headers,cache:'no-store',redirect:'error'})
}
function signIn(message=''){
 $('screen').innerHTML='<form id="login" class="panel" style="max-width:400px;margin:10vh auto"><h1>Forma</h1><p>Sign in to your workspace</p><br><label>Owner password<input type="password" autocomplete="current-password" required></label><p id="error"></p><button class="primary">Sign in</button></form>'
 $('error').textContent=message
 $('login').onsubmit=e=>{
  e.preventDefault()
  const input=$('login').querySelector('input')
  if(/[^ -~]/.test(input.value))return $('error').textContent='Use an ASCII password.'
  authorization='Basic '+btoa('owner:'+input.value)
  input.value=''
  init()
 }
}
async function init(){
 try{
 const response=await request('/api')
 if(apiOrigin&&response.status===401)return signIn('Incorrect password.')
 if(!response.ok)throw Error('API returned '+response.status)
 info=await response.json()
 d=info.data; fields=info.fields
 $('sidebar').innerHTML='<div class="brand">'+icon(8)+'Forma</div>'+Object.keys(names).map((k,i)=>(i===0?'<small>Workspace</small>':i===4?'<small>Finance</small>':'')+`<button id="nav${k}" onclick="go('${k}')">${icon(i)}${names[k]}</button>`).join('')+`<footer><b>${esc(info.business)}</b><p><small>${info.demo?'Local demo':'MongoDB Atlas'}</small></p></footer>`
 $('top').innerHTML=`<button id="menu" onclick="$('sidebar').classList.toggle('open')">☰</button><input id="search" type="search" placeholder="Search workspace…" oninput="render()"><nav><span class="muted">${date(today)}</span><span class="avatar">${esc(info.business.slice(0,2).toUpperCase())}</span></nav>`
 if(apiOrigin)$('sidebar').insertAdjacentHTML('beforeend','<button onclick="location.reload()">Sign out</button>')
 go(location.hash.slice(1))
 }catch(e){$('screen').textContent='Unable to load workspace. '+e.message}
}
function go(k){
 page=Object.hasOwn(names,k)?k:'home'
 location.hash=page
 $('sidebar').classList.remove('open')
 for(let key in names)$('nav'+key).className=key===page?'active':''
 $('search').value='';filter='';render()
}
window.onhashchange=()=>{if(location.hash.slice(1)!==page)go(location.hash.slice(1))}
function render(){
 const q=$('search').value.trim().toLowerCase()
 if(q){
 $('screen').innerHTML='<h1>Search results</h1>'+Object.keys(fields).map(k=>{
 const rows=d[k].filter(r=>[...Object.values(r),related(r)?.name].join(' ').toLowerCase().includes(q))
 return rows.length?`<br><div class="panel"><h2>${names[k]}</h2>${table(k,rows)}</div>`:''
 }).join('')
 if(!$('screen').querySelector('table'))$('screen').innerHTML+=empty('No matches')
 return
 }
 const home=page==='home'
 $('screen').innerHTML=`<div class="row"><div><h1>${names[page]}</h1><p>${home?'Here’s what’s happening in your business today.':d[page].length+' records'}</p></div><button class="primary" onclick="${home?'choose()':"edit('"+page+"')"}">＋ New ${home?'entry':singular(page)}</button></div>`+(home?dashboard():list())
}
function dashboard(){
 const paid=d.invoices.filter(r=>r.status==='Paid'),pending=d.invoices.filter(r=>r.status==='Sent')
 const tasks=d.tasks.filter(r=>r.status!=='Done').sort((a,b)=>a.due.localeCompare(b.due))
 const sum=rows=>rows.reduce((s,r)=>s+Math.round(r.amount*100),0)/100
 const stats=[['Total revenue',money(sum(paid)),7],['Outstanding',money(sum(pending)),4],['Active projects',d.projects.filter(r=>r.status==='In progress').length,2],['Active clients',d.clients.filter(r=>r.status==='Active').length,1]]
 const months=Array.from({length:period},(_,i)=>{
 const m=new Date(now.getFullYear(),now.getMonth()-period+1+i,1)
 return [m.toLocaleString('en',{month:'short'}),sum(paid.filter(r=>r.paid.startsWith(m.getFullYear()+'-'+String(m.getMonth()+1).padStart(2,'0'))))]
 })
 const step=Math.max(1,Math.ceil(Math.max(...months.map(m=>m[1]))/4/100)*100)
 return '<div class="cards">'+stats.map(([label,value,i],j)=>`<div class="panel"><div class="row muted">${label}<span class="tile c${[0,2,3,1][j]}">${icon(i)}</span></div><div class="value">${value}</div></div>`).join('')+`</div>
 <div class="split"><div class="panel"><div class="row"><h2>Revenue overview</h2><select onchange="period=+this.value;render()">${[3,6,12].map(n=>`<option value="${n}" ${period===n?'selected':''}>Last ${n} months</option>`).join('')}</select></div>
 <div class="chart">${[0,1,2,3,4].map(n=>`<div class="grid" style="bottom:${25*n}%"><span>${(step*n).toLocaleString('en',{notation:'compact'})}</span></div>`).join('')}${months.map(([m,v],i)=>`<div title="${m} · ${money(v)}" class="bar" style="height:${25*v/step}%;width:${55/period}%"><small>${period===12?m[0]:m}</small></div>`).join('')}</div></div>
 <div class="panel"><div class="row"><h2>Upcoming tasks</h2>${link('tasks')}</div>${tasks.slice(0,4).map(r=>`<div class="item"><input aria-label="Complete task" type="checkbox" onchange="completeTask('${r.id}')"><div class="grow"><button onclick="edit('tasks','${r.id}')">${esc(r.name)}</button><small>${esc(related(r).name)} · ${r.due===today?'Today':date(r.due).split(',')[0]}</small></div>${pill(r.priority)}</div>`).join('')||empty('No open tasks')}</div></div>
 <div class="panel"><div class="row"><h2>Recent invoices</h2>${link('invoices')}</div>${table('invoices',d.invoices.slice(-5).reverse())}</div>`
}
const columns={clients:['name','contact','email','phone','status'],projects:['name','client','budget','due','status'],tasks:['name','project','due','priority','status'],time:['name','project','day','hours','rate','total','status'],expenses:['name','category','day','amount'],invoices:['name','client','due','amount','status']}
function table(k,rows){
 const cols=columns[k]
 const cell=(r,c)=>c==='status'?pill(status(r)):c==='priority'?pill(r[c]):c==='total'?money(r.hours*r.rate):fields[k][c]==='$'&&c!=='hours'?money(r[c]):fields[k][c]==='date'?date(r[c]):esc(['client','project'].includes(c)?related(r).name:r[c])
 return !rows.length?empty('No records here yet'):`<div class="scroll"><table><thead><tr>${cols.map(c=>'<th>'+({name:fields[k].name,due:'Due date',day:'Date'}[c]||c)+'</th>').join('')}<th></th></tr></thead><tbody>${rows.map(r=>`<tr data-id="${r.id}" onclick="edit('${k}','${r.id}')">${cols.map(c=>'<td>'+cell(r,c)+'</td>').join('')}<td><button class="link" aria-label="Edit">•••</button></td></tr>`).join('')}</tbody></table></div>`
}
function list(){
 const rows=d[page].filter(r=>!filter||filter===status(r)).reverse()
 const total=rows.reduce((s,r)=>s+(r.amount??r.hours*r.rate),0)
 return `<br><div class="panel"><div class="row"><b>${Number.isFinite(total)&&['expenses','time','invoices'].includes(page)?'Total '+money(total):names[page]}</b><nav>${fields[page].status?`<select onchange="filter=this.value;render()"><option value="">All statuses</option>${[...new Set(d[page].map(status))].map(s=>`<option ${s===filter?'selected':''}>${s}</option>`).join('')}</select>`:''}<button onclick="exportRows()">Export CSV</button></nav></div>${table(page,rows)}</div>`
}
const modal=$('modal')
function show(title,html){
 modal.innerHTML=`<div class="row"><h2>${title}</h2><button onclick="modal.close()">×</button></div>${html}`
 if(!modal.open)modal.showModal()
}
function choose(){
 show('New entry','<div class="form">'+Object.keys(fields).map(k=>`<button onclick="edit('${k}')">New ${singular(k)}</button>`).join('')+'</div>')
}
function edit(k,id){
 const r=find(k,id)||{}
 editing={k,id}
 const form=[]
 for(const [f,t] of Object.entries(fields[k])){
 const val=r[f]??(['issued','day'].includes(f)?today:'')
 const required=['notes','address','contact','email','phone','paid'].includes(f)?'':'required'
 let control
 if(Array.isArray(t)||t.startsWith('@')){
 const choices=Array.isArray(t)?t.map(s=>[s,s]):d[t.slice(1)].map(x=>[x.id,x.name])
 if(!choices.length)return show('Add a '+f+' first',`<br><button class="primary" onclick="edit('${t.slice(1)}')">New ${f}</button>`)
 control=`<select name="${f}" required>${choices.map(([v,l])=>`<option value="${v}" ${v===val?'selected':''}>${esc(l)}</option>`).join('')}</select>`
 }else if(f==='notes')control='<textarea name="notes">'+esc(val)+'</textarea>'
 else control=`<input name="${f}" ${required} type="${t==='date'?'date':t==='$'?'number':f==='email'?'email':'text'}" ${t==='$'?'min="0" step="0.01"':''} value="${esc(val)}">`
 const title=({due:'Due date',day:'Date',issued:'Issue date',paid:'Payment date',rate:'Hourly rate',name:t}[f]||f)
 form.push(`<label class="${f==='notes'?'wide':''}">${title[0].toUpperCase()+title.slice(1)}${required?' *':''}${control}</label>`)
 }
 show((id?'Edit ':'New ')+singular(k),`<form id="editor"><div class="form">${form.join('')}</div><div id="error"></div><div class="row"><nav>${id?'<button type="button" class="danger" onclick="removeEntry()">Delete</button>':''}${id&&k==='invoices'?'<button type="button" onclick="printInvoice()">Print saved invoice</button>':''}</nav><button class="primary">Save</button></div></form>`)
 const editor=$('editor')
 if(k==='invoices'){
 const controls=editor.elements
 controls.status.onchange=()=>{
 const paid=controls.status.value==='Paid'
 controls.paid.parentElement.style.display=paid?'grid':'none'
 controls.paid.required=paid
 if(paid&&!controls.paid.value)controls.paid.value=today
 }
 controls.status.onchange()
 }
 editor.onsubmit=e=>{e.preventDefault();save(k,{...Object.fromEntries(new FormData(editor)),id})}
}
function removeEntry(){
 if(confirm('Delete this record permanently?'))save(editing.k,{id:editing.id,delete:true})
}
function completeTask(id){save('tasks',{...find('tasks',id),status:'Done'})}
async function save(k,row){
 try{
 const res=await request('/api/'+k,{method:'POST',headers:{'Content-Type':'application/json','X-Workspace':'forma'},body:JSON.stringify({...row,version:d.version})})
 const result=await res.json()
 if(!res.ok)throw Error(result.detail)
 d=result;modal.close();filter='';render()
 }catch(e){
 if(modal.open)$('error').textContent=e.message
 else{alert(e.message);render()}
 }
}
function printInvoice(){
 const r=find('invoices',editing.id),c=related(r)
 $('printout').innerHTML=`<h1>${esc(info.business)}</h1><br><h2>Invoice ${esc(r.name)}</h2><br>Issued ${date(r.issued)} · Due ${date(r.due)}<hr><br>Bill to<br><b>${esc(c.name)}</b><br>${esc([c.contact,c.address,c.email].filter(Boolean).join('\n'))}<br><br><hr><br>${esc(r.notes)}<br><br><h2>Total ${money(r.amount)} ${esc(info.currency)}</h2><br>${status(r)} ${r.paid?date(r.paid):''}`
 window.print()
}
function exportRows(){
 const keys=Object.keys(fields[page])
 const rows=d[page].filter(r=>!filter||status(r)===filter).map(r=>keys.map(f=>['client','project'].includes(f)?related(r).name:f==='status'?status(r):r[f]))
 const csv=[keys,...rows].map(row=>row.map(v=>'"'+String(v).replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"').join(',')).join('\r\n')
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv'}))
 a.download=page+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
if(apiOrigin)signIn()
else init()
