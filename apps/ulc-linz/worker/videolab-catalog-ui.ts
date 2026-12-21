/* VL-06: use the existing athlete/trainer masterdata list and dialog design. */
function catalogPanel(kind:"disciplines"|"schemas"|"distanceSchemas",tab:string,title:string,singular:string,hint:string){
  const schema=kind==="schemas",associations=kind!=="disciplines";
  return `
<section class="masterdata-panel" data-masterdata-panel="${tab}" hidden>
  <div class="section-heading masterdata-list-heading">
    <div><p class="eyebrow">${title}</p><h2>Aktuelle ${title} <span class="masterdata-inline-count" data-vl-catalog-count="${kind}">(0)</span></h2></div>
    <label class="masterdata-inactive-toggle"><input data-vl-catalog-inactive="${kind}" type="checkbox" /> Inaktive</label>
    <button class="button button--primary masterdata-icon-action" type="button" data-vl-catalog-new="${kind}" aria-label="${singular} anlegen" disabled><span aria-hidden="true">＋</span><span class="masterdata-icon-action__label">${singular}</span></button>
  </div>
  <p class="settings-note masterdata-list-hint">${hint}</p>
  <p class="settings-note" data-vl-catalog-status role="status"></p>
  <div class="masterdata-list" data-vl-catalog-list="${kind}" aria-live="polite"></div>
  <div class="masterdata-athlete-backdrop" data-vl-catalog-overlay="${kind}" hidden>
    <section class="masterdata-athlete-dialog" role="dialog" aria-modal="true" aria-labelledby="vl-editor-${kind}">
      <header class="masterdata-athlete-header"><div><p class="eyebrow">${title}</p><h2 id="vl-editor-${kind}" data-vl-catalog-title>${singular}</h2></div><button class="button button--secondary masterdata-overlay-close" type="button" data-vl-catalog-cancel aria-label="Fenster schließen">✕</button></header>
      <div class="masterdata-athlete-body">
        <form class="card masterdata-form masterdata-overlay-form" data-vl-catalog-form="${kind}">
          <div class="settings-grid">
            <label>Bezeichnung<input name="name" maxlength="100" required /></label>
            ${schema?`<label>Messpunkte (ein Name je Zeile)<textarea name="labels" rows="5" placeholder="30 m&#10;60 m&#10;Ziel"></textarea></label>`:""}
            ${associations?`<fieldset><legend>Disziplinen (keine Auswahl = alle)</legend><div class="vl-catalog-associations" data-vl-catalog-associations></div></fieldset>`:""}
            <label class="setting-checkbox"><input name="active" type="checkbox" checked /> <span>Aktiv</span></label>
          </div>
          <p class="settings-note" data-vl-catalog-status role="status"></p>
          <div class="masterdata-form-actions"><button class="button button--primary" type="submit">Speichern</button><button class="button button--secondary" type="button" data-vl-catalog-cancel>Zurück</button></div>
        </form>
      </div>
    </section>
  </div>
</section>`;
}
export const ULC_VIDEOLAB_CATALOG_HTML=catalogPanel("disciplines","video-disciplines","Disziplinen","Disziplin","Disziplin antippen, um sie zu bearbeiten.")+
  catalogPanel("schemas","video-schemas","Intervallschemas","Schema","Schema antippen, um Messpunkte und Disziplinen zu bearbeiten.")+
  catalogPanel("distanceSchemas","video-distance-schemas","Distanzschemas","Schema","Schema antippen, um Bezeichnung und Disziplinen zu bearbeiten.");
export const ULC_VIDEOLAB_CATALOG_CSS=`
.vl-catalog-associations{display:grid;gap:6px;max-height:200px;overflow:auto}
`;
export const ULC_VIDEOLAB_CATALOG_SCRIPT = String.raw`
(function(){
 var catalog=null, canEdit=false, canPropose=false, distanceReady=false, saving=false, loading=null, epoch=0;
 var kinds=['disciplines','schemas','distanceSchemas'], forms=new Map(), activeEdits=new Map(), overlays=new Map(), returnFocus=null;
 function el(tag,text){var node=document.createElement(tag);if(text!==undefined)node.textContent=String(text);return node;}
 function status(msg){document.querySelectorAll('[data-vl-catalog-status]').forEach(n=>n.textContent=msg);}
 function control(kind){return document.querySelector('[data-vl-catalog-new="'+kind+'"]');}
 function setControls(){kinds.forEach(kind=>{var b=control(kind);if(b)b.disabled=(!canEdit&&!canPropose)||!catalog||saving||(kind==='distanceSchemas'&&!distanceReady);});}
 function close(kind,restoreFocus=true){var form=forms.get(kind),overlay=overlays.get(kind);if(!form||!overlay)return;var wasOpen=!overlay.hidden;overlay.hidden=true;form.reset();activeEdits.delete(kind);if(wasOpen&&!activeEdits.size){document.body.classList.remove('masterdata-athlete-overlay-open');if(restoreFocus)returnFocus?.focus?.();returnFocus=null;}}
 function render(){
  setControls();
  kinds.forEach(kind=>{
   var list=document.querySelector('[data-vl-catalog-list="'+kind+'"]');if(!list)return;list.replaceChildren();
   if(!catalog)return;
   var showInactive=document.querySelector('[data-vl-catalog-inactive="'+kind+'"]')?.checked;
   var items=(catalog[kind]||[]).filter(item=>showInactive||item.active).sort((a,b)=>a.name.localeCompare(b.name,'de-AT'));
   var count=document.querySelector('[data-vl-catalog-count="'+kind+'"]');if(count)count.textContent='('+items.length+')';
   if(!items.length){var empty=el('div','Noch keine Einträge vorhanden.');empty.className='masterdata-empty';list.append(empty);return;}
   items.forEach(item=>{
    var row=el('article');row.className='masterdata-row';var title=el('strong',item.name);
    var right=el('span',item.active?'':'Inaktiv');right.className='masterdata-row__right';
    var meta=el('span','');meta.className='masterdata-row__secondary';
    if(kind!=='disciplines'){var names=item.disciplineIds.map(id=>catalog.disciplines.find(d=>d.id===id)?.name||id);meta.textContent=(names.length?names.join(', '):'Alle Disziplinen')+(kind==='schemas'?' · '+(item.labels.length?item.labels.join(' → '):'Freie Messpunkte'):'');}
    row.append(title,right,meta);
    if(canEdit&&!saving&&(kind!=='distanceSchemas'||distanceReady)){row.classList.add('masterdata-row--interactive');row.tabIndex=0;row.setAttribute('role','button');row.setAttribute('aria-label',item.name+' öffnen');row.addEventListener('click',()=>open(kind,item));row.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open(kind,item);}});}
    list.append(row);
   });
  });
 }
 function open(kind,item){
  if((item?!canEdit:!canEdit&&!canPropose)||saving||!catalog||(kind==='distanceSchemas'&&!distanceReady))return;
  var form=forms.get(kind);if(!form)return;
  if(activeEdits.size)return status('Bitte zuerst die offene Bearbeitung abschließen.');
  activeEdits.set(kind,{id:item?.id||crypto.randomUUID(),revision:catalog.revision,proposal:!item&&canPropose});
  var overlay=overlays.get(kind);if(!overlay)return;
  returnFocus=document.activeElement;overlay.querySelector('[data-vl-catalog-title]').textContent=item?item.name:'Neu anlegen';
  form.elements.namedItem('name').value=item?.name||'';
  form.elements.namedItem('active').checked=item?.active!==false;form.elements.namedItem('active').disabled=!item&&canPropose;
  if(kind==='schemas')form.elements.namedItem('labels').value=(item?.labels||[]).join('\n');
  if(kind!=='disciplines'){
   var host=form.querySelector('[data-vl-catalog-associations]');host.replaceChildren();
   catalog.disciplines.filter(d=>item||!canPropose||d.active).sort((a,b)=>a.name.localeCompare(b.name,'de-AT')).forEach(d=>{
    var label=el('label');label.className='setting-checkbox';var box=el('input');box.type='checkbox';box.value=d.id;box.name='disciplineId';box.checked=Boolean(item?.disciplineIds.includes(d.id));label.append(box,el('span',d.name+(d.active?'':' (inaktiv)')));host.append(label);
   });
  }
  overlay.hidden=false;document.body.classList.add('masterdata-athlete-overlay-open');form.elements.namedItem('name').focus();
 }
 async function refresh(){
  if(loading)return loading;
  if(activeEdits.size)return;
  var ownEpoch=epoch;status('Stammdaten werden geladen…');
  loading=(async()=>{try{var [r,proposal]=await Promise.all([requestJson('/api/modules/videolab/catalog'),requestJson('/api/modules/athletes/ap15/access').catch(()=>null)]);if(ownEpoch!==epoch)return;catalog=r.catalog;canEdit=r.canEdit===true;canPropose=proposal?.canPropose===true;distanceReady=r.distancePolicy==='single-distance-m-v1';status(canPropose?'Neue Werte sind sofort verfügbar und werden vom Admin geprüft.':canEdit?'':'Nur Lesezugriff.');render();}
  catch(e){if(ownEpoch!==epoch)return;catalog=null;canEdit=false;canPropose=false;distanceReady=false;render();status('VideoLab-Stammdaten sind nicht verfügbar.');}
  finally{if(ownEpoch===epoch)loading=null;}})();return loading;
 }
 async function submit(kind,event){
  event.preventDefault();var form=forms.get(kind),edit=activeEdits.get(kind);
  if(saving||!catalog||!edit||(edit.proposal?!canPropose:!canEdit)||(kind==='distanceSchemas'&&!distanceReady))return;
  var item={id:edit.id,name:form.elements.namedItem('name').value.trim(),active:form.elements.namedItem('active').checked};
  if(!item.name)return status('Bitte eine Bezeichnung eingeben.');
  if(kind==='schemas')item.labels=form.elements.namedItem('labels').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(kind!=='disciplines')item.disciplineIds=Array.from(form.querySelectorAll('input[name=disciplineId]:checked')).map(x=>x.value);
  var draft={revision:edit.revision,disciplines:catalog.disciplines.slice(),schemas:catalog.schemas.slice(),...(distanceReady?{distanceSchemas:(catalog.distanceSchemas||[]).slice()}: {})};
  var pos=draft[kind].findIndex(x=>x.id===item.id);if(pos===-1)draft[kind].push(item);else draft[kind][pos]=item;
  if(draft[kind].some(x=>x.id!==item.id&&x.name.normalize('NFC').toLocaleLowerCase('de-AT')===item.name.normalize('NFC').toLocaleLowerCase('de-AT')))return status('Diese Bezeichnung ist bereits vergeben.');
  if(kind==='schemas'&&(item.labels.length>98||item.labels.some(x=>x.length>70)))return status('Maximal 98 Messpunkte mit je 70 Zeichen.');
  var ownEpoch=epoch;saving=true;setControls();var submitButton=form.querySelector('[type=submit]');submitButton.disabled=true;status('Wird gespeichert…');
  try{var r;
   if(edit.proposal){
     var payload={kind:kind==='disciplines'?'discipline':kind==='schemas'?'interval':'distance',name:item.name};
     if(kind!=='disciplines')payload.disciplineIds=item.disciplineIds;
     if(kind==='schemas')payload.labels=item.labels;
     r=await requestJson('/api/modules/athletes/ap15/video',{method:'POST',body:JSON.stringify({payload,expectedRevision:edit.revision})});
   }else r=await requestJson('/api/modules/videolab/catalog',{method:'POST',body:JSON.stringify(draft)});
   if(epoch!==ownEpoch)return;catalog=r.catalog;
   if(!edit.proposal){canEdit=r.canEdit===true;distanceReady=r.distancePolicy==='single-distance-m-v1';}
   close(kind);render();status(edit.proposal?'Eintrag sofort verfügbar – Admin-Prüfung offen.':'Gespeichert.');}
  catch(e){if(epoch!==ownEpoch)return;status(e.status===409?'Zwischenzeitlich geändert. Eingaben sichern, abbrechen und neu öffnen.':'Speichern fehlgeschlagen. Eingaben bleiben erhalten.');}
  finally{if(epoch===ownEpoch){saving=false;submitButton.disabled=false;setControls();render();}}
 }
 kinds.forEach(kind=>{
  var form=document.querySelector('[data-vl-catalog-form="'+kind+'"]');if(!form)return;
  var overlay=document.querySelector('[data-vl-catalog-overlay="'+kind+'"]');if(!overlay)return;
  forms.set(kind,form);overlays.set(kind,overlay);control(kind)?.addEventListener('click',()=>open(kind,null));
  form.addEventListener('submit',e=>void submit(kind,e));
  document.querySelector('[data-vl-catalog-inactive="'+kind+'"]')?.addEventListener('change',render);
  function dismiss(){if(saving)return;close(kind);void refresh();}
  overlay.querySelectorAll('[data-vl-catalog-cancel]').forEach(b=>b.addEventListener('click',dismiss));
  overlay.addEventListener('click',e=>{if(e.target===overlay)dismiss();});
  overlay.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();dismiss();}
    if(e.key==='Tab'){var controls=Array.from(overlay.querySelectorAll('button:not([disabled]),input:not([disabled]),textarea:not([disabled])'));var first=controls[0],last=controls.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}
  });
 });
 document.addEventListener('ulc-videolab-catalog-open',()=>void refresh());
 var athleteBox=document.getElementById('vl-athlete-enabled'),athleteStatus=document.getElementById('vl-athlete-selection-status');
 var athleteEpoch=0,athleteCurrent=null,athleteSaved=null;
 function resetAthlete(){athleteEpoch++;athleteCurrent=null;athleteSaved=null;if(athleteBox){athleteBox.checked=false;athleteBox.disabled=true;}if(athleteStatus)athleteStatus.textContent='';}
 async function loadAthlete(detail,notice=''){
   resetAthlete();if(!detail||!athleteBox||!athleteStatus)return;
   athleteCurrent=detail;var own=athleteEpoch;athleteStatus.textContent=notice||'VideoLab-Freigabe wird geladen…';
   try{var r=await requestJson('/api/modules/videolab/athlete-selection?'+new URLSearchParams({athleteId:detail.id}));if(own!==athleteEpoch)return;
     if(typeof r.enabled!=='boolean')throw Error('INVALID_SELECTION');
     athleteSaved=r.enabled;athleteBox.checked=r.enabled;athleteBox.disabled=!detail.editable||r.canEdit!==true;athleteStatus.textContent=notice;
   }catch(e){if(own===athleteEpoch)athleteStatus.textContent='VideoLab-Freigabe derzeit nicht verfügbar.';}
 }
 document.addEventListener('ulc-videolab-athlete-open',event=>void loadAthlete(event.detail));
 document.addEventListener('ulc-videolab-session-reset',resetAthlete);
 athleteBox?.addEventListener('change',async()=>{
   var detail=athleteCurrent,own=athleteEpoch,expected=athleteSaved,enabled=athleteBox.checked;
   if(!detail?.editable||typeof expected!=='boolean'||athleteBox.disabled)return;
   athleteBox.disabled=true;athleteStatus.textContent='Wird gespeichert…';
   try{var r=await requestJson('/api/modules/videolab/athlete-selection',{method:'POST',body:JSON.stringify({athleteId:detail.id,enabled,expectedEnabled:expected})});
     if(own!==athleteEpoch)return;if(r.enabled!==enabled)throw Error('INVALID_SELECTION');
     athleteSaved=enabled;athleteBox.checked=enabled;athleteBox.disabled=false;athleteStatus.textContent='Gespeichert.';
   }catch(e){if(own===athleteEpoch)void loadAthlete(detail,e.status===409?'Zwischenzeitlich geändert – aktueller Stand geladen.':'Speichern fehlgeschlagen – aktueller Stand geladen.');}
 });
 document.addEventListener('ulc-videolab-session-reset',()=>{epoch++;catalog=null;canEdit=false;canPropose=false;distanceReady=false;loading=null;saving=false;kinds.forEach(kind=>{close(kind,false);var btn=forms.get(kind)?.querySelector('[type=submit]');if(btn)btn.disabled=false;});render();status('');});
})();
`;
