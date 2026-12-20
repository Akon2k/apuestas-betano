'use strict';
window.insightsData={history:{},tracking:{records:[],summary:{}},sport_status:[]};
const svgNode=(tag,attributes={})=>{const n=document.createElementNS('http://www.w3.org/2000/svg',tag);for(const [k,v] of Object.entries(attributes))n.setAttribute(k,v);return n;};
window.oddsReading=function(points,eventName,sport){
 if(!points.length)return [];
 const teams=(eventName||'').split(' - '),labels={'1':teams[0]||'Participante 1','X':'Empate','2':teams[1]||'Participante 2'};
 const first=points[0].odds,last=points.at(-1).odds,keys=['1','X','2'].filter(s=>first[s]>1&&last[s]>1),lines=[];
 if(points.length===1)return ['Hay una sola observación: aún no se puede saber si las cuotas subieron o bajaron.'];
 for(const side of keys){const change=last[side]-first[side];lines.push(labels[side]+': '+(Math.abs(change)<1e-8?'la cuota quedó igual entre el primer y el último registro.':change<0?'la cuota bajó; acertar este resultado paga menos por el mismo monto apostado.':'la cuota subió; acertar este resultado paga más por el mismo monto apostado.'));}
 const complete=Object.keys(first).sort().join()===Object.keys(last).sort().join()&&keys.length===Object.keys(first).length;
 if(complete){const total=Object.values(last).reduce((n,v)=>n+1/v,0),oldTotal=Object.values(first).reduce((n,v)=>n+1/v,0);const favorite=keys.reduce((best,s)=>last[s]<last[best]?s:best,keys[0]);const tied=keys.filter(s=>Math.abs(last[s]-last[favorite])<1e-8).length>1;
  if(tied)lines.push('La última captura no tiene un favorito único.');
  else lines.push('Comparando todas las cuotas y normalizando el margen, '+labels[favorite]+' es el favorito del mercado: pasó de '+(100/first[favorite]/oldTotal).toFixed(1)+' % a '+(100/last[favorite]/total).toFixed(1)+' % de probabilidad implícita.');
 }
 lines.push('Esto describe las cuotas entre dos observaciones. No revela cuánto dinero se apostó ni la causa del cambio, y no garantiza el resultado.');return lines;
};
function historyChart(target,eventId,market){
 const points=(window.insightsData.history[eventId]||[]).filter(p=>!market||p.market===market);
 if(!points.length){target.append(element('p','Aún no hay capturas históricas de este mercado. Se guardarán con las próximas actualizaciones.','hint'));return;}
 const sides=['1','X','2'].filter(s=>points.some(p=>p.odds[s]));
 const first=points[0],last=points.at(-1);const legend=element('div',null,'history-legend');
 const colors={'1':'var(--chart-1)','X':'var(--chart-x)','2':'var(--chart-2)'};
 const eventName=first.event||analyses.find(a=>a.event_id===eventId)?.event||'';
 for(const side of sides){
  const from=first.odds[side],to=last.odds[side];
  if(!from||!to)continue;
  const change=to-from;
  const box=element('div',null,'history-legend-box');
  box.style.color=colors[side];
  const trendText=change>0?'▲ Subió ':change<0?'▼ Bajó ':'• Sin cambio ';
  const pctText=(Math.abs(change/from)*100).toFixed(1)+' %';
  box.setAttribute('role','group');
  box.setAttribute('aria-label',`Serie ${side}: cuota de ${from.toFixed(2)} a ${to.toFixed(2)}, ${trendText.trim()} ${pctText}`);
  const swatch=element('span',undefined,'history-swatch');swatch.setAttribute('aria-hidden','true');
  box.append(
    swatch,
    element('strong',side+' · '+from.toFixed(2)+' → '+to.toFixed(2),'history-legend-quote'),
    element('small',trendText+pctText,'history-legend-change'+(change>0?' up':change<0?' down':''))
  );
  legend.append(box);
 }
 target.append(legend);
 target.append(element('p',`${points.length} ${points.length===1?'observación guardada':'observaciones guardadas'} · ${date(first.observed_utc)} a ${date(last.observed_utc)} · Chile. Hasta 60 puntos por evento dentro de 90 días. Las nuevas cuotas iguales no duplican puntos.`,'hint'));
 const current=rows.filter(r=>r.event_id===eventId&&r.market===last.market);
 if(current.length===Object.keys(last.odds).length&&current.every(r=>Number(r.odds)===last.odds[r.selection])&&Date.parse(current[0]?.observed_utc)>Date.parse(last.observed_utc))target.append(element('p','Comprobadas nuevamente sin cambios el '+date(current[0].observed_utc,true)+' · Chile.','hint'));
 const reading=element('details',null,'dialog-detail');reading.append(element('summary','Cómo leer este cambio'));
 reading.append(element('p',activeSport==='football'?'1 = local · X = empate · 2 = visita.':'1 = primer jugador/equipo · 2 = segundo jugador/equipo.'));
 for(const line of window.oddsReading(points,eventName,activeSport))reading.append(element('p',line));
 if(points.length===1)target.append(element('p','Solo hay una captura: todavía no se puede mostrar una evolución.','hint'));
 const values=points.flatMap(p=>Object.values(p.odds)),lo=Math.min(...values),hi=Math.max(...values),pad=Math.max((hi-lo)*.12,.1),min=Math.max(1,lo-pad),max=hi+pad;
 const seriesSummary=sides.filter(s=>first.odds[s]&&last.odds[s]).map(s=>`${s} de ${first.odds[s].toFixed(2)} a ${last.odds[s].toFixed(2)}`).join('; ');
 const svg=svgNode('svg',{viewBox:'0 0 760 250',role:'img','aria-label':`Evolución de cuotas de ${eventName||'el evento'} por fecha de captura: ${seriesSummary}`,class:'history-chart'});
 const t0=Date.parse(first.observed_utc),t1=Date.parse(last.observed_utc);
 const x=t=>60+(t1===t0?.5:(Date.parse(t)-t0)/(t1-t0))*675,y=v=>210-(v-min)/(max-min)*185;
 for(let i=0;i<5;i++){const value=min+(max-min)*i/4,py=y(value);svg.append(svgNode('line',{x1:60,x2:735,y1:py,y2:py,stroke:'var(--borde)'}));const label=svgNode('text',{x:8,y:py+4,fill:'var(--suave)','font-size':12});label.textContent=value.toFixed(2);svg.append(label);}
 for(const side of sides){const valid=points.filter(p=>Number.isFinite(p.odds[side]));svg.append(svgNode('polyline',{points:valid.map(p=>x(p.observed_utc)+','+y(p.odds[side])).join(' '),fill:'none',stroke:colors[side],'stroke-width':2}));for(const p of valid){const dot=svgNode('circle',{cx:x(p.observed_utc),cy:y(p.odds[side]),r:3,fill:colors[side]});const title=svgNode('title');title.textContent=side+' · '+p.odds[side].toFixed(2)+' · '+date(p.observed_utc,true);dot.append(title);svg.append(dot);}}
 for(const [px,anchor,value] of [[60,'start',first.observed_utc],[735,'end',last.observed_utc]]){const label=svgNode('text',{x:px,y:239,'text-anchor':anchor,fill:'var(--suave)','font-size':11});label.textContent=date(value);svg.append(label);}
 target.append(svg);const details=element('details',null,'dialog-detail');details.append(element('summary','Ver capturas y horas exactas'));
 for(const p of [...points].reverse().slice(0,20))details.append(element('p',date(p.observed_utc,true)+' · '+sides.filter(s=>p.odds[s]).map(s=>s+': '+p.odds[s].toFixed(2)).join(' · ')));
 target.append(details);
 target.append(reading);
}
window.renderOddsHistory=function(content,a){const section=element('section',null,'insight-box');section.append(element('h3','Historial de cuotas'));const market=rows.find(r=>r.event_id===a.event_id)?.market;historyChart(section,a.event_id,market);content.append(section);};

// Historial: lista corta con búsqueda y archivo completo plegado.
let historyOptions=[],selectedHistory='',archiveBuilt=false,historyLimit=8;
function buildHistoryOptions(){
 const history=window.insightsData.history||{},tracking=window.insightsData.tracking||{};
 const names=new Map([...analyses,...(tracking.records||[])].map(a=>[a.event_id,a.event]));
 const options=[];
 for(const [id,points] of Object.entries(history)){
  if(!Array.isArray(points)||!points.length)continue;
  const event=names.get(id)||points[0]?.event||('Evento '+id);
  const markets=new Map();
  for(const p of points){const market=p.market||'';const latest=Date.parse(p.observed_utc)||0;const prev=markets.get(market);if(!prev||latest>=prev.latest)markets.set(market,{market,latest});}
  for(const {market,latest} of markets.values()){
   const label=event+(market?' · '+market:'');
   options.push({value:JSON.stringify([id,market]),label,normalized:label.toLocaleLowerCase('es'),eventId:id,latest,current:analyses.some(a=>a.event_id===id)});
  }
 }
 options.sort((a,b)=>(Number(b.current)-Number(a.current))||b.latest-a.latest||a.label.localeCompare(b.label,'es'));
 return options;
}
function buildArchive(){
 if(archiveBuilt)return;
 const search=($('history-search').value||'').trim().toLocaleLowerCase('es'),items=search?historyOptions.filter(o=>o.normalized.includes(search)):historyOptions;
 const select=$('history-archive-select'),fragment=document.createDocumentFragment();
 for(const option of items){const item=element('option',option.label);item.value=option.value;fragment.append(item);}
 select.replaceChildren(fragment);archiveBuilt=true;
 if([...select.options].some(o=>o.value===selectedHistory))select.value=selectedHistory;
}
function renderHistoryList(){
 const search=($('history-search').value||'').trim().toLocaleLowerCase('es');
 const matched=search?historyOptions.filter(o=>o.normalized.includes(search)):historyOptions;
 let shown=matched.slice(0,historyLimit);
 const chosen=matched.find(o=>o.value===selectedHistory);
 if(chosen&&!shown.includes(chosen))shown=[chosen,...shown.slice(0,Math.max(0,historyLimit-1))];
 if(!chosen)selectedHistory=shown[0]?.value||'';
 const select=$('history-event');select.replaceChildren();
 for(const option of shown){const item=element('option',option.label);item.value=option.value;select.append(item);}
 if(shown.some(o=>o.value===selectedHistory))select.value=selectedHistory;
 const more=$('history-more');if(more)more.hidden=matched.length<=shown.length;
 const summary=search?`Mostrando ${shown.length} de ${matched.length} coincidencias entre ${historyOptions.length} eventos con historial.`:`Mostrando ${shown.length} de ${historyOptions.length} eventos con historial.`;
 $('history-count').textContent=historyOptions.length?summary+' Escribe arriba para buscar entre todos.':'No hay eventos con capturas históricas en esta disciplina.';
 $('history-archive').hidden=!historyOptions.length;
 renderHistorySelection();
}
window.renderHistorySelection=function(){
 const target=$('history-content');target.replaceChildren();
 if(!selectedHistory){target.append(element('p',historyOptions.length?'No hay eventos que coincidan con la búsqueda. Prueba con otro equipo, torneo o mercado.':'No hay eventos con capturas históricas en esta disciplina.','hint'));return;}
 const selected=JSON.parse(selectedHistory);historyChart(target,selected[0],selected[1]);
};
window.renderInsights=function(data){
 window.insightsData={history:data.history||{},tracking:data.tracking||{records:[],summary:{}},sport_status:data.sport_status||[]};
 historyOptions=buildHistoryOptions();archiveBuilt=false;$('history-archive-select').replaceChildren();
 if(!historyOptions.length){selectedHistory='';historyLimit=8;$('history-search').value='';resultsLimit=defaultResultsLimit();evaluationLimit=10;}
 else if(!historyOptions.some(o=>o.value===selectedHistory)){
  const current=analyses.find(a=>historyOptions.some(o=>o.eventId===a.event_id));
  selectedHistory=current?historyOptions.find(o=>o.eventId===current.event_id).value:historyOptions[0].value;
 }
 renderHistoryList();
 if($('history-archive').open)buildArchive();
 renderTracking();renderStatuses();
};
document.addEventListener('DOMContentLoaded',()=>{
 $('history-search').addEventListener('input',()=>{historyLimit=8;archiveBuilt=false;$('history-archive-select').replaceChildren();renderHistoryList();if($('history-archive').open)buildArchive();});
 $('history-event').addEventListener('change',()=>{selectedHistory=$('history-event').value;renderHistorySelection();});
 $('history-more').addEventListener('click',()=>{historyLimit+=8;renderHistoryList();});
 $('history-archive').addEventListener('toggle',()=>{if($('history-archive').open){archiveBuilt=false;buildArchive();}});
 $('history-archive-select').addEventListener('change',()=>{selectedHistory=$('history-archive-select').value;$('history-search').value='';historyLimit=8;archiveBuilt=false;renderHistoryList();if($('history-archive').open)buildArchive();});
});

const defaultResultsLimit=()=>window.matchMedia('(max-width: 640px)').matches?10:25;
let resultsLimit=defaultResultsLimit(),evaluationLimit=10;
function renderTracking(){
 const data=window.insightsData.tracking||{records:[],summary:{}},summary=data.summary||{};
 $('results-summary').textContent=`${summary.tracked||0} selecciones registradas · ${summary.confirmed||0} resultados confirmados · ${summary.pending||0} pendientes. Aciertos: ${summary.confirmed?percent(summary.hits/summary.confirmed):'sin resultados suficientes'}.`;
 const evaluation=$('results-evaluation');evaluation.replaceChildren();
 for(const group of summary.by_basis||[])evaluation.append(element('p',`${group.basis}: ${group.hits}/${group.confirmed} aciertos. Brier: ${group.brier.toFixed(3)}; mercado guardado en ese momento: ${group.market_brier.toFixed(3)}.`));
 const allRecords=data.records||[],filter=$('results-filter').value;
 const confirmedRecords=data.records_confirmed||allRecords.filter(r=>r.state==='confirmed');
 const pendingRecords=data.records_pending||allRecords.filter(r=>r.state!=='confirmed');
 const records=filter==='confirmed'?confirmedRecords:filter==='pending'?pendingRecords:[...confirmedRecords,...pendingRecords];
 const filtered=records.filter(r=>filter==='all'||r.state===filter);
 const shown=filtered.slice(0,resultsLimit);
 const body=$('results-rows');body.replaceChildren();
 for(const r of shown){
  const basisLabel=window.displayBasis?window.displayBasis(r.basis):r.basis;
  const tr=element('tr');tr.append(element('td',r.event),element('td',date(r.start_utc)),element('td',r.pick+' · '+Number(r.pick_odds).toFixed(2)),element('td',basisLabel),element('td',date(r.recorded_utc)));
  const result=element('td');result.append(element('strong',r.state==='confirmed'?(r.hit?'Acertada':'No acertada'):'Pendiente de confirmar'));
  if(r.state==='confirmed'){result.append(element('small',r.score.join('–'),'subline'));if(typeof r.source_url==='string'&&/^https:\/\//i.test(r.source_url.trim())){const a=element('a','Fuente','source');a.href=r.source_url;a.target='_blank';a.rel='noopener noreferrer';result.append(a);}}
  if(r.state==='pending'&&!staticMode){const button=element('button','Confirmar resultado','row-action analysis-action');button.type='button';button.disabled=Date.parse(r.start_utc)>Date.now();button.title=button.disabled?'Disponible después del inicio, cuando compruebes el resultado final.':'';button.onclick=()=>openManualResult(r);result.append(button);}
  if(r.state==='confirmed'&&r.confirmation_type==='manual')result.append(element('small','Confirmación manual','subline'));
  tr.append(result);
  for(const [i,cell] of [...tr.children].entries()){cell.dataset.label=['Partido','Inicio · Chile','Selección / cuota','Base','Registrada · Chile','Resultado'][i];cell.setAttribute('role','cell');}
  tr.setAttribute('role','row');body.append(tr);
 }
 if(!body.children.length){const tr=element('tr'),td=element('td','Todavía no hay registros con este filtro. El seguimiento empieza con capturas válidas anteriores al inicio.','empty');td.colSpan=6;tr.append(td);body.append(tr);}
 const counts=data.records_counts||{all:records.length,confirmed:records.filter(r=>r.state==='confirmed').length,pending:records.filter(r=>r.state!=='confirmed').length};
 const total=counts.all||records.length;
 const more=$('results-more');more.hidden=filtered.length<=shown.length;
 if(!filtered.length)$('results-count').textContent='Sin registros para este filtro.';
 else if(filter==='confirmed')$('results-count').textContent=`Se muestran ${shown.length} de ${filtered.length} confirmadas cargadas · ${counts.confirmed} confirmadas en total.`;
 else if(filter==='pending')$('results-count').textContent=`Se muestran ${shown.length} de ${filtered.length} pendientes cargados (los más próximos) · ${counts.pending} pendientes en total.`;
 else $('results-count').textContent=`Se muestran ${shown.length} de ${filtered.length} registros recientes cargados · ${total} en total (${counts.confirmed} confirmadas y ${counts.pending} pendientes).`;
 renderLeagueEvaluation();
}
function renderStatuses(){
 const body=$('status-rows');body.replaceChildren();const labels={catalog:'Solo catálogo',error:'Error de captura',missing:'Sin captura',stale:'Cuotas antiguas',fresh:'Actualizado'};
 for(const s of window.insightsData.sport_status){let state=s.state;if(s.capture_utc&&state!=='error'&&state!=='catalog'){const age=Date.now()-Date.parse(s.capture_utc);state=age>1800000||age<0?'stale':'fresh';}const tr=element('tr');tr.append(element('td',s.name));const stateCell=element('td');stateCell.append(element('span',labels[state]||'Sin captura','capture-state '+state));tr.append(stateCell,element('td',String(s.events||0)),element('td',s.capture_utc?date(s.capture_utc,true):'Sin datos'),element('td',s.last_attempt_utc?date(s.last_attempt_utc,true):'Sin intento registrado'),element('td',s.message||'Sin registro de actualización.'));body.append(tr);}
}
document.addEventListener('DOMContentLoaded',()=>{
 $('results-filter').onchange=()=>{resultsLimit=defaultResultsLimit();renderTracking();};
 $('results-more').onclick=()=>{resultsLimit+=50;renderTracking();};
});

let manualRecord=null;
function setResultError(message){$('result-error').textContent=message;$('result-error').hidden=!message;}
function openManualResult(record){manualRecord=record;$('result-form').reset();setResultError('');$('result-event').textContent=record.event+' · '+record.market+' · '+date(record.start_utc);$('result-dialog').showModal();}
document.addEventListener('DOMContentLoaded',()=>{
 $('result-cancel').onclick=()=>$('result-dialog').close();
 $('result-form').onsubmit=async event=>{event.preventDefault();if(staticMode||!manualRecord)return;const button=$('result-form').querySelector('[type="submit"]');button.disabled=true;
  try{
   const homeRaw=$('result-home').value,awayRaw=$('result-away').value,home=Number(homeRaw),away=Number(awayRaw),source=$('result-source').value.trim();
   if(homeRaw===''||awayRaw===''||!Number.isInteger(home)||!Number.isInteger(away)||home<0||away<0||home>10000||away>10000)throw new Error('Introduce marcadores enteros entre 0 y 10000 para ambos participantes.');
   if(!$('result-final').checked)throw new Error('Marca que comprobaste en la fuente que el encuentro terminó.');
   if(!/^https:\/\/[^\s]+$/i.test(source)||source.length>2048)throw new Error('Indica un enlace HTTPS válido a la fuente del resultado.');
   const response=await fetch('/api/result?sport='+activeSport,{method:'POST',headers:{'X-Panel-Token':token,'Content-Type':'application/json'},body:JSON.stringify({event_id:manualRecord.event_id,market:manualRecord.market,start_utc:manualRecord.start_utc,home_score:home,away_score:away,source_url:source,final:true})});
   const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||'No se pudo guardar el resultado.');
   $('result-dialog').close();signature=null;await load();
  }catch(error){setResultError(error.message||'No se pudo guardar el resultado.');}finally{button.disabled=false;}
 };
});

function renderLeagueEvaluation(){
 const data=window.insightsData.tracking?.evaluation||{},origin=$('evaluation-origin').value,all=(data[origin]||[]),groups=all.filter(g=>g.confirmed>0),hiddenCount=all.length-groups.length;
 for(const [id,key,label] of [['evaluation-league','league','Todas las ligas'],['evaluation-model','basis','Todos los modelos']]){
  const select=$(id),previous=select.value;select.replaceChildren();const allOption=element('option',label);allOption.value='all';select.append(allOption);
  for(const value of [...new Set(groups.map(g=>g[key]))].sort((a,b)=>String(a).localeCompare(String(b),'es'))){const option=element('option',key==='basis'&&window.displayBasis?window.displayBasis(value):value);option.value=value;select.append(option);}
  if([...select.options].some(o=>o.value===previous))select.value=previous;else select.value='all';
 }
 const league=$('evaluation-league').value,model=$('evaluation-model').value;
 const filtered=groups.filter(g=>(league==='all'||g.league===league)&&(model==='all'||g.basis===model));
 const visible=filtered.slice(0,evaluationLimit);
 const body=$('league-evaluation-rows');body.replaceChildren();
 for(const g of visible){
  const tr=element('tr'),modelCell=element('td',window.displayBasis?window.displayBasis(g.basis):g.basis);modelCell.append(element('small',g.version,'subline'));
  const score=v=>v===null?'Sin resultados':v.toFixed(3);
  tr.append(element('td',g.league),modelCell,element('td',g.confirmed),element('td',g.pending),element('td',g.hit_rate===null?'Sin resultados':percent(g.hit_rate)),element('td',g.hit_interval?percent(g.hit_interval[0])+' a '+percent(g.hit_interval[1]):'Sin resultados'),element('td',score(g.brier)),element('td',score(g.market_brier)),element('td',g.brier_difference===null?'Sin resultados':(g.brier_difference>0?'+':'')+g.brier_difference.toFixed(3)),element('td',g.limited?'Limitada · '+g.confirmed+'/30':'30 o más · descriptiva'));
  for(const [i,cell] of [...tr.children].entries()){cell.dataset.label=['Liga o torneo','Modelo / versión','Confirmados','Pendientes','Aciertos','Intervalo 95 %','Brier','Brier mercado','Diferencia','Muestra'][i];cell.setAttribute('role','cell');}
  tr.setAttribute('role','row');body.append(tr);
 }
 if(!body.children.length){const tr=element('tr'),td=element('td','No hay ligas con resultados confirmados para estos filtros. Las pendientes se contabilizan cuando se confirman.','empty');td.colSpan=10;tr.append(td);body.append(tr);}
 $('evaluation-more').hidden=filtered.length<=visible.length;
 $('evaluation-count').textContent=groups.length?`Mostrando ${visible.length} de ${filtered.length} ${filtered.length===1?'liga o modelo':'ligas o modelos'} con resultados confirmados${hiddenCount?`; ${hiddenCount} sin confirmaciones ${hiddenCount===1?'no se muestra':'no se muestran'}`:''}.`:'Todavía no hay ligas con resultados confirmados; las pendientes se resumen arriba.';
}
document.addEventListener('DOMContentLoaded',()=>{
 $('evaluation-origin').onchange=()=>{evaluationLimit=10;renderLeagueEvaluation();};
 $('evaluation-league').onchange=()=>{evaluationLimit=10;renderLeagueEvaluation();};
 $('evaluation-model').onchange=()=>{evaluationLimit=10;renderLeagueEvaluation();};
 $('evaluation-more').onclick=()=>{evaluationLimit+=10;renderLeagueEvaluation();};
});
