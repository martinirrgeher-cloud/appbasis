/** AP15 admin-only dashboard. No HTML is interpolated from server data. */
export const ULC_AP15_ADMIN_HTML = `
<section id="ap15-dashboard" class="ap15-dashboard" hidden aria-label="Stammdaten-Prüfung">
 <article class="card ap15-admin-card">
  <div class="section-heading"><h2>Offene Aufgaben <span id="ap15-count"></span></h2><button id="ap15-refresh" type="button" class="button button--secondary" aria-label="Offene Aufgaben aktualisieren">↻</button></div>
  <p id="ap15-status" class="settings-note" role="status"></p><div id="ap15-pending"></div>
 </article>
 <article class="card ap15-admin-card"><h2>Zuletzt angelegte Personen</h2><div id="ap15-recent"></div></article>
</section>`;
export const ULC_AP15_ADMIN_CSS = `
.ap15-dashboard{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;margin-bottom:12px}
.ap15-dashboard[hidden]{display:none!important}
.ap15-admin-card{min-width:0;padding:12px;display:grid;gap:8px}
.ap15-admin-card .section-heading{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ap15-review-row{border-top:1px solid var(--border);padding:9px 0;min-width:0}
.ap15-review-row summary{cursor:pointer;overflow-wrap:anywhere;line-height:1.45;min-height:44px}
.ap15-review-row small,.ap15-person small{display:block;color:var(--secondary);font-size:.77rem;overflow-wrap:anywhere}
.ap15-review-actions{display:grid;gap:8px;padding:8px 0}
.ap15-review-actions label{display:grid;gap:4px;min-width:0;font-size:.8rem}
.ap15-review-actions input,.ap15-review-actions select{width:100%;min-width:0;min-height:44px}
.ap15-review-row .button{min-height:44px}
.ap15-person{border-top:1px solid var(--border);padding:9px 0;overflow-wrap:anywhere}
@media(min-width:850px){.ap15-dashboard{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}}
`;
export const ULC_AP15_ADMIN_SCRIPT = String.raw`
(function(){
 var host=document.getElementById('ap15-dashboard'),pending=document.getElementById('ap15-pending'),recent=document.getElementById('ap15-recent'),msg=document.getElementById('ap15-status'),count=document.getElementById('ap15-count');
 if(!host||!pending||!recent||!msg||!count)return;
 var snapshot=null,epoch=0,loading=false,saving=false;
 var names={category:'Kategorie',subcategory:'Unterkategorie',material:'Material',parameter:'Planungsparameter',discipline:'Disziplin',interval:'Intervallschema',distance:'Distanzschema'};
 function el(tag,text){var n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;}
 function date(value){var d=new Date(value);return Number.isFinite(d.getTime())?d.toLocaleString('de-AT',{dateStyle:'short',timeStyle:'short'}):'Zeitpunkt nicht verfügbar';}
 function button(label,fn,primary){var b=el('button',label);b.type='button';b.className='button '+(primary?'button--primary':'button--secondary');b.addEventListener('click',fn);return b;}
 function videoKind(kind){return kind==='discipline'||kind==='interval'||kind==='distance';}
 function values(kind){
   if(videoKind(kind)){var key=kind==='discipline'?'disciplines':kind==='interval'?'schemas':'distanceSchemas';return (snapshot.videoCatalog[key]||[]).map(x=>({...x,revision:snapshot.videoCatalog.revision}));}
   return (snapshot.options||[]).filter(x=>x.kind===kind).map(x=>({...x,id:x.key,name:x.label,active:x.isActive}));
 }
 function compatible(kind,a,b){
   if(!b.active||a.id===b.id)return false;
   if(kind==='subcategory')return a.parentKey===b.parentKey;
   if(kind==='parameter')return a.inputType===b.inputType&&a.unit===b.unit;
   if(kind==='interval'||kind==='distance'){
     var ids=a.disciplineIds||[],other=b.disciplineIds||[];
     return ids.length===other.length&&ids.every(id=>other.includes(id))&&(kind!=='interval'||JSON.stringify(a.labels)===JSON.stringify(b.labels));
   }
   return true;
 }
 async function decide(row,item,action,extra){
   if(!snapshot||saving||loading)return;
   if((action==='merge'||action==='reject')&&!window.confirm(action==='merge'?'Eintrag zusammenführen? Historische Daten bleiben erhalten.':'Eintrag für neue Auswahlen deaktivieren? Historische Daten bleiben erhalten.'))return;
   var own=epoch;saving=true;msg.textContent='Wird gespeichert…';host.querySelectorAll('button').forEach(b=>b.disabled=true);
   try{
     await requestJson('/api/admin/ap15/review',{method:'POST',body:JSON.stringify({kind:row.kind,id:row.id,createdRevision:row.createdRevision,expectedRevision:item.revision,action,...extra})});
     if(own!==epoch)return;saving=false;await reload('Gespeichert.');
   }catch(e){if(own!==epoch)return;msg.textContent=e.status===409?'Konflikt oder inkompatible Referenzen. Bitte aktualisieren und prüfen.':'Aktion fehlgeschlagen.';saving=false;host.querySelectorAll('button').forEach(b=>b.disabled=false);}
 }
 function render(){
   pending.replaceChildren();recent.replaceChildren();
   count.textContent='('+snapshot.pending.length+')';
   if(!snapshot.pending.length)pending.append(el('p','Keine offenen Aufgaben.'));
   for(const row of snapshot.pending){
     const list=values(row.kind),item=list.find(x=>x.id===row.id);
     const details=el('details');details.className='ap15-review-row';const summary=el('summary');
     summary.append(el('strong',item?.name||'Eintrag nicht mehr verfügbar'),el('small',(names[row.kind]||row.kind)+' · '+(row.createdBy||'Benutzer nicht verfügbar')+' · '+date(row.createdAt)));details.append(summary);
     if(!item||!item.active){details.append(el('p','Eintrag geändert oder deaktiviert. Prüfung erforderlich.'));pending.append(details);continue;}
     const actions=el('div');actions.className='ap15-review-actions';
     actions.append(button('Bestätigen',()=>void decide(row,item,'confirm',{}),true));
     const rename=el('label','Neue Bezeichnung'),input=el('input');input.type='text';input.maxLength=100;input.value=item.name;rename.append(input);
     actions.append(rename,button('Umbenennen',()=>{const name=input.value.trim();if(name)void decide(row,item,'rename',{name});}));
     const candidates=list.filter(x=>compatible(row.kind,item,x));
     if(candidates.length){
       const label=el('label','Zusammenführen mit'),select=el('select');
       const placeholder=el('option','Ziel auswählen');placeholder.value='';select.append(placeholder);
       for(const candidate of candidates){const o=el('option',candidate.name);o.value=candidate.id;select.append(o);}
       label.append(select);actions.append(label,button('Zusammenführen',()=>{const target=candidates.find(x=>x.id===select.value);if(target)void decide(row,item,'merge',{target:{id:target.id,revision:target.revision}});}));
     }
     actions.append(button('Ablehnen',()=>void decide(row,item,'reject',{})));details.append(actions);pending.append(details);
   }
   if(!snapshot.recentPeople.length)recent.append(el('p','Noch keine erfassten Neuanlagen.'));
   for(var person of snapshot.recentPeople){
     var line=el('div');line.className='ap15-person';
     line.append(el('strong',[person.firstName,person.lastName].filter(Boolean).join(' ')),el('small',(person.kind==='athlete'?'Athlet':'Trainer')+' · '+((person.groups||[]).join(', ')||'Keine Gruppe')),el('small',(person.createdBy||'Benutzer nicht verfügbar')+' · '+date(person.createdAt)));recent.append(line);
   }
 }
 async function reload(notice){
   if(loading||saving)return;
   var own=epoch;loading=true;
   try{
     var value=await requestJson('/api/admin/ap15');
     if(own!==epoch)return;
     if(!Array.isArray(value.pending)||!Array.isArray(value.options)||!Array.isArray(value.recentPeople)||!value.videoCatalog)throw Error('INVALID_AP15');
     snapshot=value;host.hidden=false;msg.textContent=notice||'';render();
     host.querySelectorAll('button').forEach(b=>b.disabled=false);
   }catch(e){if(own!==epoch)return;if(e.status===403||e.status===503){host.hidden=true;snapshot=null;pending.replaceChildren();recent.replaceChildren();}else if(!host.hidden){msg.textContent='Aufgaben konnten nicht aktualisiert werden.';host.querySelectorAll('button').forEach(b=>b.disabled=false);}}
   finally{if(own===epoch)loading=false;}
 }
 host.querySelector('#ap15-refresh')?.addEventListener('click',()=>void reload());
 document.addEventListener('ulc-ap15-home-open',()=>void reload());
 document.addEventListener('ulc-ap15-session-reset',()=>{epoch++;loading=false;saving=false;snapshot=null;host.hidden=true;pending.replaceChildren();recent.replaceChildren();count.textContent='';msg.textContent='';});
})();
`;
