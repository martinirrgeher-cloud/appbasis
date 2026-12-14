/* VL-04: same-origin masterdata editor. No independent local vocabulary. */
export const ULC_VIDEOLAB_CATALOG_HTML = `
<section class="masterdata-panel" data-masterdata-panel="video-disciplines" hidden>
  <div class="section-heading masterdata-list-heading"><h2>Disziplinen</h2><button class="button button--primary" type="button" data-vl-catalog-new="disciplines" disabled>+ Disziplin</button></div>
  <p class="settings-note">Zentrale Auswahlliste für VideoLab.</p>
  <div class="vl-catalog-status" data-vl-catalog-status role="status"></div>
  <div class="masterdata-list" data-vl-catalog-list="disciplines"></div>
  <form class="card vl-catalog-form" data-vl-catalog-form="disciplines" hidden>
    <h3 data-vl-catalog-title>Disziplin</h3>
    <label>Bezeichnung<input name="name" maxlength="100" required></label>
    <label class="vl-catalog-check"><input name="active" type="checkbox" checked> Aktiv</label>
    <div class="vl-catalog-actions"><button class="button button--primary" type="submit">Speichern</button><button class="button button--secondary" type="button" data-vl-catalog-cancel>Abbrechen</button></div>
  </form>
</section>
<section class="masterdata-panel" data-masterdata-panel="video-schemas" hidden>
  <div class="section-heading masterdata-list-heading"><h2>Intervallschemas</h2><button class="button button--primary" type="button" data-vl-catalog-new="schemas" disabled>+ Schema</button></div>
  <p class="settings-note">Messpunkte in ihrer Reihenfolge. Start ist automatisch; der letzte vorgegebene Messpunkt benennt das Ziel. Ohne Vorgaben sind freie Messpunkte möglich.</p>
  <div class="vl-catalog-status" data-vl-catalog-status role="status"></div>
  <div class="masterdata-list" data-vl-catalog-list="schemas"></div>
  <form class="card vl-catalog-form" data-vl-catalog-form="schemas" hidden>
    <h3 data-vl-catalog-title>Intervallschema</h3>
    <label>Bezeichnung<input name="name" maxlength="100" required></label>
    <label>Messpunkte (ein Name je Zeile)<textarea name="labels" rows="5" placeholder="30 m&#10;60 m&#10;Ziel"></textarea></label>
    <fieldset><legend>Disziplinen (keine Auswahl = alle)</legend><div class="vl-catalog-associations" data-vl-catalog-associations></div></fieldset>
    <label class="vl-catalog-check"><input name="active" type="checkbox" checked> Aktiv</label>
    <div class="vl-catalog-actions"><button class="button button--primary" type="submit">Speichern</button><button class="button button--secondary" type="button" data-vl-catalog-cancel>Abbrechen</button></div>
  </form>
</section>`;
export const ULC_VIDEOLAB_CATALOG_CSS = `
.vl-catalog-status{min-height:1.4em;font-size:.86rem;color:var(--text-muted,#64748b)}
.vl-catalog-form{display:grid;gap:12px;padding:14px;margin-top:12px}
.vl-catalog-form[hidden]{display:none!important}
.vl-catalog-form label{display:grid;gap:5px}
.vl-catalog-form input:not([type=checkbox]),.vl-catalog-form textarea{width:100%;min-height:40px;padding:8px;font:inherit;border:1px solid #cbd5e1;border-radius:8px;background:var(--surface,#fff);color:inherit}
.vl-catalog-form fieldset{margin:0;padding:8px;border:1px solid #cbd5e1;border-radius:8px;min-width:0}
.vl-catalog-associations{display:grid;gap:6px;max-height:200px;overflow:auto}
.vl-catalog-form .vl-catalog-check{display:flex;align-items:center;gap:8px}
.vl-catalog-actions{display:flex;flex-wrap:wrap;gap:8px}
.vl-catalog-row{display:flex;gap:10px;justify-content:space-between;align-items:center;padding:10px;border-bottom:1px solid #e2e8f0}
.vl-catalog-row small{display:block;color:var(--text-muted,#64748b);overflow-wrap:anywhere}
.vl-catalog-row button{flex-shrink:0}
`;
export const ULC_VIDEOLAB_CATALOG_SCRIPT = String.raw`
(function(){
 var catalog=null, canEdit=false, saving=false, loading=null, epoch=0;
 var kinds=['disciplines','schemas'], forms=new Map(), activeEdits=new Map();
 function el(tag,text){var node=document.createElement(tag);if(text!==undefined)node.textContent=String(text);return node;}
 function status(msg){document.querySelectorAll('[data-vl-catalog-status]').forEach(n=>n.textContent=msg);}
 function control(kind){return document.querySelector('[data-vl-catalog-new="'+kind+'"]');}
 function setControls(){kinds.forEach(kind=>{var b=control(kind);if(b)b.disabled=!canEdit||!catalog||saving;});}
 function close(kind){var form=forms.get(kind);if(!form)return;form.hidden=true;form.reset();activeEdits.delete(kind);}
 function render(){
  setControls();
  kinds.forEach(kind=>{
   var list=document.querySelector('[data-vl-catalog-list="'+kind+'"]');if(!list)return;list.replaceChildren();
   if(!catalog)return;
   var items=catalog[kind].slice().sort((a,b)=>a.name.localeCompare(b.name,'de-AT'));
   if(!items.length){list.append(el('p','Noch keine Einträge vorhanden.'));return;}
   items.forEach(item=>{
    var row=el('div');row.className='vl-catalog-row';var label=el('div');label.append(el('strong',item.name+(item.active?'':' (inaktiv)')));
    if(kind==='schemas'){var names=item.disciplineIds.map(id=>catalog.disciplines.find(d=>d.id===id)?.name||id);label.append(el('small',(names.length?names.join(', '):'Alle Disziplinen')+' · '+(item.labels.length?item.labels.join(' → '):'Freie Messpunkte')));}
    var b=el('button','Bearbeiten');b.type='button';b.className='button button--secondary';b.hidden=!canEdit;b.disabled=saving;b.onclick=()=>open(kind,item);row.append(label,b);list.append(row);
   });
  });
 }
 function open(kind,item){
  if(!canEdit||saving||!catalog)return;
  var form=forms.get(kind);if(!form)return;
  if(activeEdits.size)return status('Bitte zuerst die offene Bearbeitung abschließen.');
  activeEdits.set(kind,{id:item?.id||crypto.randomUUID(),revision:catalog.revision});
  form.querySelector('[data-vl-catalog-title]').textContent=item?'Bearbeiten':'Neu anlegen';
  form.elements.namedItem('name').value=item?.name||'';
  form.elements.namedItem('active').checked=item?.active!==false;
  if(kind==='schemas'){
   form.elements.namedItem('labels').value=(item?.labels||[]).join('\n');
   var host=form.querySelector('[data-vl-catalog-associations]');host.replaceChildren();
   catalog.disciplines.slice().sort((a,b)=>a.name.localeCompare(b.name,'de-AT')).forEach(d=>{
    var label=el('label');label.className='vl-catalog-check';var box=el('input');box.type='checkbox';box.value=d.id;box.name='disciplineId';box.checked=Boolean(item?.disciplineIds.includes(d.id));label.append(box,el('span',d.name+(d.active?'':' (inaktiv)')));host.append(label);
   });
  }
  form.hidden=false;form.elements.namedItem('name').focus();
 }
 async function refresh(){
  if(loading)return loading;
  if(activeEdits.size)return;
  var ownEpoch=epoch;status('Stammdaten werden geladen…');
  loading=(async()=>{try{var r=await requestJson('/api/modules/videolab/catalog');if(ownEpoch!==epoch)return;catalog=r.catalog;canEdit=r.canEdit===true;status(canEdit?'':'Nur Lesezugriff.');render();}
  catch(e){if(ownEpoch!==epoch)return;catalog=null;canEdit=false;render();status('VideoLab-Stammdaten sind nicht verfügbar.');}
  finally{if(ownEpoch===epoch)loading=null;}})();return loading;
 }
 async function submit(kind,event){
  event.preventDefault();var form=forms.get(kind),edit=activeEdits.get(kind);
  if(!canEdit||saving||!catalog||!edit)return;
  var item={id:edit.id,name:form.elements.namedItem('name').value.trim(),active:form.elements.namedItem('active').checked};
  if(!item.name)return status('Bitte eine Bezeichnung eingeben.');
  if(kind==='schemas'){item.labels=form.elements.namedItem('labels').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);item.disciplineIds=Array.from(form.querySelectorAll('input[name=disciplineId]:checked')).map(x=>x.value);}
  var draft={revision:edit.revision,disciplines:catalog.disciplines.slice(),schemas:catalog.schemas.slice()};
  var pos=draft[kind].findIndex(x=>x.id===item.id);if(pos===-1)draft[kind].push(item);else draft[kind][pos]=item;
  if(draft[kind].some(x=>x.id!==item.id&&x.name.normalize('NFC').toLocaleLowerCase('de-AT')===item.name.normalize('NFC').toLocaleLowerCase('de-AT')))return status('Diese Bezeichnung ist bereits vergeben.');
  if(kind==='schemas'&&(item.labels.length>98||item.labels.some(x=>x.length>70)))return status('Maximal 98 Messpunkte mit je 70 Zeichen.');
  var ownEpoch=epoch;saving=true;setControls();var submitButton=form.querySelector('[type=submit]');submitButton.disabled=true;status('Wird gespeichert…');
  try{var r=await requestJson('/api/modules/videolab/catalog',{method:'POST',body:JSON.stringify(draft)});if(epoch!==ownEpoch)return;catalog=r.catalog;canEdit=r.canEdit===true;close(kind);render();status('Gespeichert.');}
  catch(e){if(epoch!==ownEpoch)return;status(e.status===409?'Zwischenzeitlich geändert. Eingaben sichern, abbrechen und neu öffnen.':'Speichern fehlgeschlagen. Eingaben bleiben erhalten.');}
  finally{if(epoch===ownEpoch){saving=false;submitButton.disabled=false;setControls();render();}}
 }
 kinds.forEach(kind=>{
  var form=document.querySelector('[data-vl-catalog-form="'+kind+'"]');if(!form)return;
  forms.set(kind,form);control(kind)?.addEventListener('click',()=>open(kind,null));
  form.addEventListener('submit',e=>void submit(kind,e));
  form.querySelector('[data-vl-catalog-cancel]')?.addEventListener('click',()=>{if(saving)return;close(kind);void refresh();});
 });
 document.addEventListener('ulc-videolab-catalog-open',()=>void refresh());
 document.querySelectorAll('#app-sign-out,#app-header-sign-out,#password-sign-out').forEach(b=>b.addEventListener('click',()=>{epoch++;catalog=null;canEdit=false;loading=null;saving=false;kinds.forEach(kind=>{close(kind);var btn=forms.get(kind)?.querySelector('[type=submit]');if(btn)btn.disabled=false;});render();status('');}));
})();
`;
