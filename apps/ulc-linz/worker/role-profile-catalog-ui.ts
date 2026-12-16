/** AP5.1: reuse compact AP4/AP5 masterdata and module-right controls. */
export const ULC_ROLE_PROFILE_HTML = `
<section class="masterdata-panel" data-masterdata-panel="role-profiles" hidden>
  <div class="section-heading masterdata-list-heading">
    <h2>Rollenvorlagen <span class="masterdata-inline-count" id="role-profile-count">(0)</span></h2>
    <button class="button button--primary masterdata-icon-action" id="role-profile-new" type="button" aria-label="Rollenvorlage anlegen" disabled><span aria-hidden="true">＋</span><span class="masterdata-icon-action__label">Vorlage</span></button>
  </div>
  <div class="ulc-list-commandbar"><label>Suche<input id="role-profile-search" type="search" placeholder="Vorlage suchen" maxlength="100" autocomplete="off"/></label></div>
  <label class="masterdata-inactive-toggle"><input id="role-profile-inactive" type="checkbox"/> Inaktive anzeigen</label>
  <p id="role-profile-status" class="settings-note" role="status" aria-live="polite"></p>
  <div class="masterdata-list" id="role-profile-list" aria-live="polite"></div>
  <dialog id="role-profile-editor" class="user-admin-dialog" aria-labelledby="role-profile-title">
    <header class="user-admin-dialog__header">
      <h2 id="role-profile-title">Rollenvorlage</h2>
      <button class="button button--secondary user-admin-dialog__close" type="button" id="role-profile-close" aria-label="Rollenvorlage schließen" title="Schließen">✕</button>
    </header>
    <form id="role-profile-form" class="form-stack">
      <label>Name der Vorlage<input name="name" maxlength="100" required autocomplete="off"/></label>
      <label>Technische Basisrolle<select name="sourceRole" required><option value="trainer">Trainer</option><option value="functionary">Funktionär</option><option value="athlete">Athlet</option><option value="parent">Eltern</option><option value="admin">Administrator</option></select></label>
      <label>Beschreibung (optional)<input name="description" maxlength="500" autocomplete="off"/></label>
      <p class="settings-note">Nur fachliche Vorlagen, keine personenbezogenen Daten. Bestehende Benutzerrechte ändern sich nicht automatisch.</p>
      <p class="user-admin-access-legend">– Kein Zugriff · Auge: Lesen · Stift: Bearbeiten</p>
      <div id="role-profile-rights" class="role-profile-rights"></div>
      <p id="role-profile-editor-status" class="settings-note" role="alert"></p>
      <div class="role-profile-actions">
        <button class="button button--secondary" type="button" id="role-profile-copy">Duplizieren</button>
        <button class="button button--secondary" type="button" id="role-profile-toggle">Deaktivieren</button>
      </div>
      <footer class="user-admin-dialog__footer">
        <button class="button button--secondary" type="button" id="role-profile-cancel">Abbrechen</button>
        <button class="button button--primary" type="submit" id="role-profile-save">Speichern</button>
      </footer>
    </form>
  </dialog>
</section>`;
export const ULC_ROLE_PROFILE_CSS = `
.role-profile-actions { display:flex; flex-wrap:wrap; gap:8px; }
#role-profile-editor { max-height: min(90dvh, 850px); overflow:auto; }
#role-profile-editor .role-profile-rights { border-top:1px solid var(--border); }
#role-profile-editor .user-admin-access-choices .button[aria-pressed="true"] { background:var(--accent); color:#fff; }
#role-profile-editor .user-admin-access-choices .button[aria-pressed="false"] { background:transparent; color:var(--secondary); }
`;
export const ULC_ROLE_PROFILE_SCRIPT = String.raw`
(function(){
  const byId=id=>document.getElementById(id);
  const tab=document.querySelector('[data-masterdata-tab="role-profiles"]');
  const dialog=byId('role-profile-editor'), form=byId('role-profile-form');
  if(!tab||!dialog||!form)return;
  const list=byId('role-profile-list'), status=byId('role-profile-status'), message=byId('role-profile-editor-status');
  const names={admin:'Administrator',trainer:'Trainer',athlete:'Athlet',parent:'Eltern',functionary:'Funktionär'};
  const levelNames={none:'Kein Zugriff',view:'Lesen',edit:'Bearbeiten'};
  let payload=null, draft=null, enabled=false, busy=false, loading=null, epoch=0, focusReturn=null;
  const field=name=>form.elements.namedItem(name);
  function node(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text);return n;}
  function tell(text){status.textContent=text;}
  function error(text){message.textContent=text;}
  function available(p){return p&&Number.isInteger(p.catalog?.revision)&&Array.isArray(p.catalog.profiles)&&
    Array.isArray(p.modules)&&p.editableByRole&&Number.isInteger(p.limit);}
  function updateButtons(){
    byId('role-profile-new').disabled=!enabled||!payload||busy||payload.catalog.profiles.length>=payload.limit;
    byId('role-profile-save').disabled=busy||!draft;
    byId('role-profile-copy').disabled=busy||!draft?.id||!payload||payload.catalog.profiles.length>=payload.limit;
    byId('role-profile-toggle').disabled=busy||!draft?.id;
    byId('role-profile-close').disabled=busy;byId('role-profile-cancel').disabled=busy;
    if(draft){field('name').disabled=busy;field('description').disabled=busy;field('sourceRole').disabled=busy||!!draft.id;}
    for(const b of dialog.querySelectorAll('[data-user-access-choice]'))b.disabled=busy;
  }
  function render(){
    list.replaceChildren();updateButtons();
    if(!payload){byId('role-profile-count').textContent='(0)';return;}
    const q=byId('role-profile-search').value.trim().toLocaleLowerCase('de-AT');
    const inactive=byId('role-profile-inactive').checked;
    const entries=payload.catalog.profiles.filter(p=>(inactive||p.active)&&
      (p.name+' '+names[p.sourceRole]).toLocaleLowerCase('de-AT').includes(q))
      .sort((a,b)=>a.name.localeCompare(b.name,'de-AT'));
    byId('role-profile-count').textContent='('+entries.length+')';
    if(!entries.length){const empty=node('div','Keine Rollenvorlagen gefunden.');empty.className='masterdata-empty';list.append(empty);return;}
    for(const p of entries){
      const row=node('article');row.className='masterdata-row masterdata-row--interactive';
      row.tabIndex=0;row.setAttribute('role','button');row.setAttribute('aria-label',p.name+' öffnen');
      const name=node('strong',p.name), meta=node('span','Basisrolle: '+names[p.sourceRole]);
      meta.className='masterdata-row__secondary';
      const right=node('span',p.active?'›':'Inaktiv');right.className='masterdata-row__right';
      row.append(name,right,meta);row.addEventListener('click',()=>open(p));
      row.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open(p);}});
      list.append(row);
    }
  }
  function readFields(){if(draft){draft.name=field('name').value;draft.description=field('description').value;}}
  function rights(){
    const host=byId('role-profile-rights');host.replaceChildren();
    if(!draft||!payload)return;
    const allowed=new Set(payload.editableByRole[draft.sourceRole]||[]);
    for(const m of payload.modules){
      const row=node('div');row.className='user-admin-access-row';row.append(node('span',m.label));
      const slot=draft.modules.find(x=>x.key===m.key);
      if(!slot)continue;
      if(!allowed.has(m.key)){
        const locked=node('span',draft.sourceRole==='admin'&&m.key==='athletes'?'Bearbeiten · geschützt':'Nicht verfügbar');
        locked.className='user-admin-access-locked';row.append(locked);
      }else{
        const buttons=node('div');buttons.className='user-admin-access-choices';
        buttons.setAttribute('role','group');buttons.setAttribute('aria-label',m.label);
        for(const value of ['none','view','edit']){
          const b=node('button');b.type='button';b.className='button button--secondary';b.dataset.userAccessChoice=value;
          b.setAttribute('aria-label',m.label+': '+levelNames[value]);b.title=levelNames[value];
          b.setAttribute('aria-pressed',String(slot.level===value));b.disabled=busy;
          b.addEventListener('click',()=>{
            if(busy||!draft)return;slot.level=value;
            buttons.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.userAccessChoice===value)));
          });buttons.append(b);
        }row.append(buttons);
      }host.append(row);
    }
  }
  function renderEditor(){
    if(!draft)return;
    byId('role-profile-title').textContent=draft.id?'Rollenvorlage bearbeiten':'Rollenvorlage anlegen';
    field('name').value=draft.name;field('description').value=draft.description;
    field('sourceRole').value=draft.sourceRole;
    byId('role-profile-copy').hidden=!draft.id;byId('role-profile-toggle').hidden=!draft.id;
    byId('role-profile-toggle').textContent=draft.active?'Deaktivieren':'Reaktivieren';
    rights();updateButtons();
  }
  function open(p){
    if(!enabled||!payload||busy||dialog.open)return;
    focusReturn=document.activeElement;
    draft={id:p?.id||null,expectedRevision:payload.catalog.revision,name:p?.name||'',description:p?.description||'',
      sourceRole:p?.sourceRole||'trainer',active:p?.active!==false,
      modules:payload.modules.map(m=>({key:m.key,level:p?.modules.find(x=>x.key===m.key)?.level||'none'}))};
    error('');renderEditor();dialog.showModal();field('name').focus();
  }
  function close(force=false){
    if(busy&&!force)return;
    if(dialog.open)dialog.close();draft=null;form.reset();error('');byId('role-profile-rights').replaceChildren();
    if(!force)focusReturn?.focus?.();focusReturn=null;
  }
  async function refresh(){
    if(!enabled||busy||draft)return;if(loading)return loading;
    const own=epoch;payload=null;render();tell('Rollenvorlagen werden geladen…');
    loading=(async()=>{try{
      // Reuse the already versioned user-admin stylesheet only when this
      // administrator-only tab is opened; ordinary masterdata stays lazy.
      const styles=ulcLoadedStyles.has('fallback')||ulcLoadedStyles.has('users')
        ? Promise.resolve() : ulcLoadStylesheet('users',ulcDeferredStylePaths.users);
      const [data]=await Promise.all([requestJson('/api/admin/role-profiles'),styles]);
      if(own!==epoch||!enabled)return;
      if(!available(data))throw Error('INVALID_CATALOG');payload=data;render();tell('');
    }catch(e){if(own!==epoch)return;payload=null;render();tell('Rollenvorlagen sind derzeit nicht verfügbar.');}
    finally{if(own===epoch)loading=null;}})();return loading;
  }
  async function save(event){
    event.preventDefault();if(!enabled||busy||!payload||!draft)return;
    readFields();if(!form.reportValidity())return;
    if(payload.catalog.profiles.some(p=>p.id!==draft.id&&
      p.name.normalize('NFC').toLocaleLowerCase('de-AT')===draft.name.trim().normalize('NFC').toLocaleLowerCase('de-AT'))) {
      error('Dieser Name ist bereits vergeben.');return;
    }
    const own=epoch;busy=true;updateButtons();error('Wird gespeichert…');
    try{
      const data=await requestJson('/api/admin/role-profiles',{method:'POST',body:JSON.stringify(draft)});
      if(own!==epoch||!enabled)return;if(!available(data))throw Error('INVALID_CATALOG');
      payload=data;busy=false;close();render();tell('Gespeichert.');
    }catch(e){
      if(own!==epoch)return;
      error(e.status===409?'Zwischenzeitlich geändert oder Name bereits vergeben. Eingaben sichern, abbrechen und neu öffnen.':
        'Speichern fehlgeschlagen. Eingaben bleiben erhalten.');
    }finally{if(own===epoch){busy=false;updateButtons();}}
  }
  function reset(){
    epoch++;enabled=false;tab.hidden=true;payload=null;loading=null;busy=false;close(true);
    if(tab.classList.contains('is-active'))showMasterdataTab('athletes');
    byId('role-profile-search').value='';byId('role-profile-inactive').checked=false;render();tell('');
  }
  document.addEventListener('ulc-role-profiles-availability',e=>{
    if(e.detail===true){enabled=true;tab.hidden=false;updateButtons();}
    else if(enabled||payload||draft){reset();if(tab.classList.contains('is-active'))showMasterdataTab('athletes');}
    else tab.hidden=true;
  });
  document.addEventListener('ulc-role-profiles-open',()=>void refresh());
  document.addEventListener('ulc-role-profiles-reset',reset);
  byId('role-profile-new').addEventListener('click',()=>open(null));
  byId('role-profile-search').addEventListener('input',render);
  byId('role-profile-inactive').addEventListener('change',render);
  byId('role-profile-close').addEventListener('click',()=>{if(!busy){close();void refresh();}});
  byId('role-profile-cancel').addEventListener('click',()=>{if(!busy){close();void refresh();}});
  dialog.addEventListener('cancel',e=>{e.preventDefault();if(!busy){close();void refresh();}});
  field('sourceRole').addEventListener('change',()=>{
    if(!draft||draft.id||busy)return;readFields();draft.sourceRole=field('sourceRole').value;
    const allowed=new Set(payload.editableByRole[draft.sourceRole]||[]);
    draft.modules.forEach(m=>{if(!allowed.has(m.key))m.level='none';});rights();
  });
  byId('role-profile-copy').addEventListener('click',()=>{
    if(!draft?.id||busy)return;readFields();
    draft={...draft,id:null,name:(draft.name.trim().slice(0,92)+' (Kopie)'),active:true,modules:draft.modules.map(m=>({...m}))};
    error('');renderEditor();field('name').focus();field('name').select();
  });
  byId('role-profile-toggle').addEventListener('click',()=>{
    if(!draft?.id||busy)return;readFields();draft.active=!draft.active;
    byId('role-profile-toggle').textContent=draft.active?'Deaktivieren':'Reaktivieren';
    error((draft.active?'Aktiv':'Inaktiv')+' – Änderung mit Speichern bestätigen.');
  });
  form.addEventListener('submit',e=>void save(e));
})();
`;
