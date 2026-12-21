'use strict';
(function(){
 const E=window.Simulation,byId=id=>document.getElementById(id);
 const money=n=>new Intl.NumberFormat('es-CL',{style:'currency',currency:'CLP',maximumFractionDigits:0}).format(n);
 const percent=n=>(100*n).toFixed(1)+' %';
 const node=(tag,text,className)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(className)n.className=className;return n;};
 let state=null,opening=null,manualTicket=null,imported=null,saving=false,voidTicket=null;
 const feeds=new Map();
 const dbPromise=new Promise((resolve,reject)=>{
  if(!window.indexedDB){reject(new Error('Este navegador no permite guardar la cartera. Prueba en una ventana normal o restaura una copia.'));return;}
  const request=indexedDB.open('betano-simulation:'+new URL('./',location.href).pathname,1);
  request.onupgradeneeded=()=>request.result.createObjectStore('wallet');
  request.onsuccess=()=>resolve(request.result);
  request.onerror=()=>reject(new Error('No se pudo abrir la cartera privada. Revisa los permisos de almacenamiento; puedes probar en una ventana normal o restaurar una copia.'));
  request.onblocked=()=>reject(new Error('Cierra otras pestañas de esta página para abrir la cartera.'));
 });
 async function transaction(change,replace=false){
  const db=await dbPromise;
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('wallet','readwrite'),store=tx.objectStore('wallet'),request=store.get('state');let next,error;
   request.onsuccess=()=>{try{const current=replace?E.create():request.result?E.validate(request.result):E.create();next=change(current);E.validate(next);store.put(next,'state');}catch(e){error=e;tx.abort();}};
   tx.oncomplete=()=>{state=next;render();resolve(next);};
   tx.onabort=()=>reject(error||new Error('No se pudo guardar. La cartera anterior se conserva.'));
   tx.onerror=()=>{error=error||new Error('El navegador no pudo guardar la cartera. Descarga tu copia y revisa el espacio disponible.');};
  });
 }
 function showError(id,message){byId(id).textContent=message;byId(id).hidden=!message;}
 function labels(ticket){const teams=ticket.event.split(' - ',2);return {'1':teams[0]||'Participante 1','X':'Empate','2':teams[1]||'Participante 2'};}
 function options(select,ticket,voidOption=false){
  select.replaceChildren();for(const side of ['1','X','2'].filter(side=>Object.hasOwn(ticket.probabilities,side))){const option=node('option',labels(ticket)[side]);option.value=side;select.append(option);}
  if(voidOption){const option=node('option','Mercado anulado · devolver importe');option.value='void';select.append(option);}
 }
 function ticketStatus(ticket){if(!ticket.settlement)return 'Pendiente';if(ticket.settlement.actual_selection==='void')return 'Anulada';return ticket.selection===ticket.settlement.actual_selection?'Acertada':'Fallada';}
 function simulationOptions(select,analysis,rows,baseline,baselineLabel){
  select.replaceChildren();const names=labels(analysis);
  for(const side of ['1','X','2'].filter(side=>Object.hasOwn(analysis.probabilities,side))){
   const row=rows.find(r=>r.event_id===analysis.event_id&&r.selection===side),price=row?Number(row.odds):NaN;
   const text=names[side]+(Number.isFinite(price)?' · '+price.toFixed(2):'')+(side===baseline&&baselineLabel?' · '+baselineLabel:'');
   const option=node('option',text);option.value=side;select.append(option);
  }
 }
 function render(){
  if(!state)return;
  const s=E.summary(state);byId('wallet-available').textContent=money(s.available);byId('wallet-reserved').textContent=money(s.reserved);byId('wallet-profit').textContent=money(s.net_profit);
  const pendingLabel=s.pending===1?'1 pendiente':s.pending+' pendientes';
  byId('wallet-today').textContent=state.tickets.length===0?'Hoy no hay simulaciones registradas. Puedes dejar días sin apostar.':s.today_settled?'Resultado confirmado hoy: '+money(s.today_profit)+' · '+pendingLabel+'.':'Hoy todavía no hay resultados confirmados · '+pendingLabel+'.';
  byId('wallet-empty').hidden=state.tickets.length>0;
  const journal=byId('wallet-journal');journal.replaceChildren();
  for(const ticket of state.tickets.slice(-200).reverse()){
   const row=node('article',undefined,'wallet-entry'),heading=node('div',undefined,'wallet-entry-heading');
   heading.append(node('strong',ticket.event),node('span',ticketStatus(ticket),'simulation-label'));
   row.append(heading,node('p',ticket.pick+' · cuota '+ticket.odds.toFixed(2)+' · importe '+money(ticket.stake)),node('p',(window.displayBasis?window.displayBasis(ticket.basis):ticket.basis)+' · '+(sportCatalog[ticket.sport]?.name||ticket.sport)+' · '+ticket.market,'nota-suave'),node('p','Registrada '+date(ticket.recorded_utc,true)+' · inicio '+date(ticket.start_utc)+' (Chile)','nota-suave'));
   if(ticket.settlement){
    if(ticket.settlement.confirmation_type==='user'){
     row.append(node('p','Resultado neto: '+money(0)+' · anulada antes del inicio; importe devuelto a Disponible.'));
    }else{
     row.append(node('p','Resultado neto: '+money(E.payout(ticket)-ticket.stake)+' · confirmación '+(ticket.settlement.confirmation_type==='automatic'?'automática':'manual')));
     if(typeof ticket.settlement.source_url==='string'&&/^https:\/\//i.test(ticket.settlement.source_url.trim())){const source=node('a','Consultar fuente','source');source.href=ticket.settlement.source_url;source.target='_blank';source.rel='noopener noreferrer';row.append(source);}
    }
   }else if(Date.parse(ticket.start_utc)<=Date.now()){
    const actions=node('div',undefined,'wallet-entry-actions'),button=node('button','Confirmar con fuente','secondary');button.type='button';button.onclick=()=>openResult(ticket);actions.append(button);row.append(actions,node('p','Si no hay una coincidencia verificada, permanece pendiente.','nota-suave'));
   }else{
    const actions=node('div',undefined,'wallet-entry-actions'),cancel=node('button','Anular antes del inicio','secondary');cancel.type='button';cancel.setAttribute('aria-label','Anular antes del inicio: '+ticket.event);cancel.onclick=()=>openVoid(ticket);actions.append(cancel);row.append(actions);
   }
   journal.append(row);
  }
  byId('wallet-metrics').textContent=s.scored+' con resultado · '+s.pending+' pendientes · '+(s.voided||0)+' anuladas · aciertos '+(s.scored?percent(s.wins/s.scored):'sin muestra')+' · mayor caída realizada '+money(s.max_drawdown)+' ('+percent(s.max_drawdown_percent)+') · '+s.days_without_bets+' '+(s.days_without_bets===1?'día sin registros':'días sin registros')+'. El listado muestra hasta 200 registros recientes; las métricas y la copia incluyen todos.';
  const comparison=byId('wallet-comparison');comparison.replaceChildren();
  if(!s.comparison.length)comparison.append(node('p','La comparación aparecerá cuando haya resultados confirmados.','nota-suave'));
  for(const group of s.comparison)comparison.append(node('p',`${window.displayBasis?window.displayBasis(group.basis):group.basis} · ${group.version} · ${group.origin==='automatic'?'automática':'manual'} · ${group.count} registros · Brier ${group.brier.toFixed(4)} / mercado ${group.market_brier.toFixed(4)}.`));
  window.dispatchEvent(new CustomEvent('walletchange',{detail:{available:s.available}}));
 }
 async function refreshPrivate(){
  try{const next=await transaction(s=>s);showError('wallet-error','');return Boolean(next);}
  catch(error){state=null;showError('wallet-error',error.message);byId('wallet-empty').hidden=true;byId('wallet-journal').replaceChildren();byId('wallet-metrics').textContent='';byId('wallet-comparison').replaceChildren();for(const id of ['wallet-available','wallet-reserved','wallet-profit']){byId(id).textContent='—';}byId('wallet-today').textContent='';window.dispatchEvent(new CustomEvent('walletchange',{detail:{available:null}}));return false;}
 }
 function snapshot(analysis,rows,side){
  if(!analysis||analysis.stale||analysis.expired||analysis.virtual)throw new Error('Actualiza las cuotas antes de registrar este partido.');
  const group=rows.filter(r=>r.event_id===analysis.event_id),row=group.find(r=>r.selection===side);
  if(!row)throw new Error('La selección no está disponible.');
  // Reject a partially stale market, not just the selected side.
  for(const quote of group){const observed=Date.parse(quote.observed_utc);if(!Number.isFinite(observed)||observed>Date.now()||Date.now()-observed>1800000)throw new Error('La captura del mercado ya no está vigente.');}
  return {sport:analysis.sport,event_id:analysis.event_id,event:analysis.event,competition:analysis.competition||'',market:row.market,start_utc:row.start_utc,observed_utc:row.observed_utc,
   selection:side,pick:labels(analysis)[side],odds:Number(row.odds),basis:analysis.basis,model_version:analysis.model_version,
   probabilities:analysis.probabilities,market_probabilities:analysis.market_probabilities};
 }
 function updateEstimate(){
  if(!opening)return;
  try{
   const side=byId('simulation-side').value,selected=snapshot(opening.analysis,opening.rows,side),raw=byId('simulation-stake').value,stake=Number(raw);
   byId('simulation-warning').hidden=!opening.baseline||side===opening.baseline;byId('simulation-warning').textContent=opening.warningMessage||'';
   byId('simulation-evidence').textContent=selected.basis+' · '+percent(selected.probabilities[selected.selection])+' estimado · cuota '+selected.odds.toFixed(2)+' · captura '+date(selected.observed_utc,true);
   const available=E.summary(state).available;byId('simulation-return').textContent=raw===''||!Number.isSafeInteger(stake)||stake<1?'Introduce un importe entero para ver el resultado posible.':stake>available?'Máximo disponible: '+money(available)+'.':'Si acierta: ganancia '+money(Math.round(Number((stake*selected.odds).toFixed(6)))-stake)+'. Si falla: pérdida '+money(stake)+'.';
  }catch(error){showError('simulation-error',error.message);}
 }
 async function open(analysis,rows){
  try{if(!(await refreshPrivate())||!state)throw new Error('La cartera no está disponible. Revisa Cartera o restaura una copia.');const available=E.summary(state).available;if(available<1)throw new Error('No queda saldo ficticio disponible. Anula una simulación pendiente en Cartera o restaura una copia.');
   const existing=state.tickets.find(t=>t.sport===analysis.sport&&t.event_id===analysis.event_id&&t.start_utc===rows[0]?.start_utc);
   if(existing)throw new Error('Este partido ya tiene una simulación registrada ('+ticketStatus(existing)+').');
   const status=analysis.status,tied=analysis.winner==='Sin favorito único',baseline=status==='value'?(analysis.pick_selection||analysis.winner_selection||'1'):(analysis.winner_selection||analysis.pick_selection||'1');
   const baselineLabel=status==='value'?'recomendada':status==='market'?'favorito del mercado':tied?'':'';
   const warningMessage=status==='value'?'Estás simulando una selección distinta a la recomendada por el modelo.':status==='market'?'Estás simulando una selección distinta al favorito del mercado.':tied?'Estás simulando una selección distinta a la primera opción de esta fila.':'Estás simulando una selección distinta a la más probable de esta fila.';
   opening={analysis:structuredClone(analysis),rows:structuredClone(rows),baseline,baselineLabel,warningMessage};
   byId('simulation-form').reset();showError('simulation-error','');byId('simulation-warning').hidden=true;byId('simulation-event').textContent=analysis.event+' · '+date(analysis.start_utc)+' (Chile)';simulationOptions(byId('simulation-side'),analysis,opening.rows,baseline,baselineLabel);
   byId('simulation-side').value=baseline;byId('simulation-stake').max=available;
   byId('simulation-balance').textContent='Disponible: '+money(available)+'. El importe quedará reservado.';
   updateEstimate();byId('simulation-dialog').showModal();byId('simulation-stake').focus({preventScroll:true});
  }catch(error){showError('wallet-error',error.message);window.selectView('wallet');}
 }
 function openResult(ticket){manualTicket=ticket;byId('simulation-result-form').reset();showError('simulation-result-error','');byId('simulation-result-event').textContent=ticket.event+' · '+ticket.market;options(byId('simulation-result-side'),ticket,true);byId('simulation-result-dialog').showModal();}
 function openVoid(ticket){voidTicket=ticket;const amount=money(ticket.stake);byId('wallet-void-description').textContent=ticket.event+' · '+ticket.pick+' · reservado '+amount+'. Se devolverán '+amount+' a Disponible.';byId('wallet-void-dialog').showModal();}
 async function consume(data,sport){
  feeds.set(sport,data.tracking?.settlements||[]);
  try{await transaction(current=>{
   let next=current;
   for(const ticket of current.tickets){
    if(ticket.settlement||Date.parse(ticket.start_utc)>Date.now())continue;
    const candidates=(feeds.get(ticket.sport)||[]).filter(r=>r.event_id===ticket.event_id&&r.market===ticket.market&&r.start_utc===ticket.start_utc&&r.confirmation_type!=='manual');
    const unique=new Map(candidates.map(r=>[r.result_selection,r]));if(unique.size!==1)continue;
    const result=[...unique.values()][0];
    try{next=E.settle(next,ticket.id,{actual_selection:result.result_selection,source_url:result.source_url,confirmation_type:'automatic',final:true});}catch{/* No unverified result is substituted. */}
   }return next;
  });}catch(error){showError('wallet-error',error.message);}
 }
 async function refreshResults(){
  const statuses=await Promise.allSettled(Object.keys(sportCatalog).map(async sport=>{
   let data;if(staticMode)data=await window.staticData(sport,'all');else{const r=await fetch('/api/data?sport='+sport);if(!r.ok)throw new Error('Sin datos');data=await r.json();}await consume(data,sport);
  }));
  if(statuses.some(s=>s.status==='rejected'))showError('wallet-error','No se pudieron consultar todos los resultados. Los registros sin fuente permanecen pendientes.');
 }
 function download(){if(!state)return;const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));const link=node('a');link.href=url;link.download='cartera-simulada-'+E.day(Date.now())+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 byId('simulation-side').onchange=()=>{showError('simulation-error','');updateEstimate();};byId('simulation-stake').oninput=()=>{showError('simulation-error','');updateEstimate();};
 byId('simulation-cancel').onclick=()=>byId('simulation-dialog').close();byId('simulation-result-cancel').onclick=()=>byId('simulation-result-dialog').close();
 byId('simulation-form').onsubmit=async event=>{
  event.preventDefault();if(saving)return;saving=true;byId('simulation-submit').disabled=true;
  try{
   const raw=byId('simulation-stake').value,stake=Number(raw);
   if(raw===''||!Number.isSafeInteger(stake)||stake<1)throw new Error('El importe debe ser un número entero mayor que cero.');
   if(!opening||!state)throw new Error('Vuelve a abrir la selección desde Partidos.');
   const available=E.summary(state).available;if(stake>available)throw new Error('El importe no puede superar el saldo disponible ('+money(available)+').');
   const selected=snapshot(opening.analysis,opening.rows,byId('simulation-side').value);await transaction(s=>E.register(s,selected,stake));byId('simulation-dialog').close();window.selectView('wallet');
   const title=byId('wallet-title');if(title){title.tabIndex=-1;title.focus({preventScroll:true});}
  }catch(error){showError('simulation-error',error.message);}finally{saving=false;byId('simulation-submit').disabled=false;}
 };
 byId('simulation-result-form').onsubmit=async event=>{
  event.preventDefault();if(saving)return;saving=true;byId('simulation-result-submit').disabled=true;
  try{
   if(!byId('simulation-result-final').checked)throw new Error('Marca que comprobaste que el resultado es final o que el mercado fue anulado.');
   const result={actual_selection:byId('simulation-result-side').value,source_url:byId('simulation-result-source').value.trim(),confirmation_type:'manual',final:byId('simulation-result-final').checked};
   await transaction(s=>E.settle(s,manualTicket.id,result));byId('simulation-result-dialog').close();
  }catch(error){showError('simulation-result-error',error.message);}finally{saving=false;byId('simulation-result-submit').disabled=false;}
 };
 byId('wallet-void-cancel').onclick=()=>{voidTicket=null;byId('wallet-void-dialog').close();};
 let voiding=false;
 byId('wallet-void-confirm').onclick=async()=>{
  if(voiding)return;voiding=true;
  try{if(!voidTicket)return;await transaction(s=>E.voidPending(s,voidTicket.id));voidTicket=null;byId('wallet-void-dialog').close();}
  catch(error){voidTicket=null;byId('wallet-void-dialog').close();showError('wallet-error',error.message);}finally{voiding=false;}
 };
 byId('wallet-export').onclick=async()=>{if(await refreshPrivate())download();};byId('wallet-import-backup').onclick=download;
 byId('wallet-import-open').onclick=()=>byId('wallet-import').click();
 byId('wallet-import').onchange=async event=>{
  try{const file=event.target.files[0];if(!file)return;if(file.size>32000000)throw new Error('La copia supera el límite de 32 MB.');let parsed;try{parsed=JSON.parse(await file.text());}catch{throw new Error('La copia no es un archivo JSON válido.');}imported=E.validate(parsed);const s=E.summary(imported);byId('wallet-import-description').textContent=imported.tickets.length+' '+(imported.tickets.length===1?'registro':'registros')+' · saldo disponible '+money(s.available)+'.';byId('wallet-import-dialog').showModal();}
  catch(error){showError('wallet-error',error.message);}finally{event.target.value='';}
 };
 byId('wallet-import-cancel').onclick=()=>{imported=null;byId('wallet-import-dialog').close();};
 let importing=false;
 byId('wallet-import-confirm').onclick=async()=>{if(importing)return;importing=true;try{if(!imported)return;await transaction(()=>E.validate(imported),true);imported=null;byId('wallet-import-dialog').close();showError('wallet-error','');}catch(error){showError('wallet-error',error.message);}finally{importing=false;}};
 window.Wallet={open,consume,ready:()=>Boolean(state),balance:()=>state?E.summary(state).available:null,eventStatus:(sport,eventId,startUtc)=>{if(!state)return null;const ticket=state.tickets.find(t=>t.sport===sport&&t.event_id===eventId&&(!startUtc||t.start_utc===startUtc));return ticket?ticketStatus(ticket):null;},refresh:async()=>{const ok=await refreshPrivate();if(ok)await refreshResults();}};
 window.addEventListener('focus',refreshPrivate);
 refreshPrivate();
 const requestedView=new URL(location.href).searchParams.get('view');
 if(['matches','wallet','history','results','combos','status'].includes(requestedView))window.selectView(requestedView,{initial:true});
})();
