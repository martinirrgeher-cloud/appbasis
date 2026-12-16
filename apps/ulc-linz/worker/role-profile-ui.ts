/** AP5.1: existing masterdata list and AP5 three-level rights controls. */
export const ULC_ROLE_PROFILE_HTML = `
<section class="masterdata-panel" data-masterdata-panel="role-profiles" hidden>
  <div class="section-heading masterdata-list-heading">
    <h2>Rollenvorlagen <span class="masterdata-inline-count" id="role-profile-count">(0)</span></h2>
    <button class="button button--primary masterdata-icon-action" id="role-profile-new" type="button" aria-label="Rollenvorlage anlegen" disabled><span aria-hidden="true">＋</span><span class="masterdata-icon-action__label">Vorlage</span></button>
  </div>
  <div class="ulc-list-commandbar"><label>Suche<input id="role-profile-search" type="search" placeholder="Vorlage suchen" maxlength="100" /></label></div>
  <label class="masterdata-inactive-toggle"><input id="role-profile-inactive" type="checkbox" /> Inaktive anzeigen</label>
  <p class="settings-note" id="role-profile-status" role="status" aria-live="polite"></p>
  <div class="masterdata-list" id="role-profile-list" aria-live="polite"></div>
  <dialog class="user-admin-dialog" id="role-profile-dialog" aria-labelledby="role-profile-title">
    <header class="user-admin-dialog__header"><h2 id="role-profile-title">Rollenvorlage bearbeiten</h2><button class="button button--secondary user-admin-dialog__close" type="button" id="role-profile-close" aria-label="Schließen">✕</button></header>
    <form class="form-stack" id="role-profile-form">
      <label>Name der Vorlage<input name="name" maxlength="100" required /></label>
      <label>Technische Basisrolle<select name="sourceRole" required></select></label>
      <label>Beschreibung (optional)<input name="description" maxlength="240" /></label>
      <h3>Modulrechte</h3>
      <p class="user-admin-access-legend">– Kein Zugriff · Auge: Lesen · Stift: Bearbeiten</p>
      <div id="role-profile-rights" class="user-admin-access-list"></div>
      <div class="role-profile-actions"><button class="button button--secondary" type="button" id="role-profile-duplicate">Duplizieren</button><button class="button button--secondary" type="button" id="role-profile-toggle">Deaktivieren</button></div>
      <p class="settings-note" id="role-profile-active-label"></p>
      <p class="message message--error" id="role-profile-error" role="alert" hidden></p>
      <footer class="user-admin-dialog__footer user-admin-access-footer"><button class="button button--secondary" type="button" id="role-profile-cancel">Abbrechen</button><button class="button button--primary" type="submit" id="role-profile-save">Speichern</button></footer>
    </form>
  </dialog>
</section>
`;
export const ULC_ROLE_PROFILE_CSS = `
[data-masterdata-tab="role-profiles"][hidden]{display:none!important}
#role-profile-dialog h3{margin:8px 0 0;font-size:.95rem}
#role-profile-dialog .role-profile-actions{display:flex;gap:8px;flex-wrap:wrap}
#role-profile-dialog .role-profile-actions button{flex:1}
#role-profile-list .masterdata-row{background:transparent;color:var(--text);text-align:left;width:100%;border:0;border-bottom:1px solid var(--border);border-radius:0}
#role-profile-list .masterdata-row:last-child{border-bottom:0}
#role-profile-list .masterdata-row:disabled{opacity:.7}
`;
export const ULC_ROLE_PROFILE_SCRIPT = String.raw`

(function(){
  const q=id=>document.getElementById(id);
  const tab=document.querySelector('[data-masterdata-tab="role-profiles"]');
  const dialog=q("role-profile-dialog"),form=q("role-profile-form"),host=q("role-profile-list"),rightHost=q("role-profile-rights");
  if(!tab||!dialog||!form||!host||!rightHost)return;
  const field=name=>form.elements.namedItem(name);
  const controls={add:q("role-profile-new"),save:q("role-profile-save"),duplicate:q("role-profile-duplicate"),toggle:q("role-profile-toggle"),cancel:q("role-profile-cancel"),close:q("role-profile-close")};
  const text=(tag,value,cls)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=String(value);if(cls)n.className=cls;return n;};
  const status=message=>{q("role-profile-status").textContent=message;};
  const error=message=>{const node=q("role-profile-error");node.textContent=message;node.hidden=!message;};
  const normalize=s=>String(s).trim().normalize("NFC").toLocaleLowerCase("de-AT");
  let catalog=null,modules=[],roles=[],edit=null,loading=false,saving=false,epoch=0;
  function authorized(){return userAdminReady&&masterdataReady&&!tab.hidden;}
  function setControls(){
    controls.add.disabled=!authorized()||!catalog?.available||loading||saving;
    controls.save.disabled=saving||!edit||!catalog?.available||!authorized();
    controls.duplicate.disabled=saving||!edit||!edit.existing;
    controls.toggle.disabled=saving||!edit||!edit.existing;
    controls.cancel.disabled=saving;controls.close.disabled=saving;
    field("name").disabled=saving;field("description").disabled=saving;
    field("sourceRole").disabled=saving||!edit||edit.existing;
    for(const button of rightHost.querySelectorAll("button"))button.disabled=saving;
  }
  function loadPayload(payload){
    if(!payload?.catalog||typeof payload.catalog.available!=="boolean"||!Number.isInteger(payload.catalog.revision)||
       !Array.isArray(payload.catalog.profiles)||!Array.isArray(payload.modules)||!Array.isArray(payload.roles))
      throw Error("INVALID_ROLE_PROFILE_RESPONSE");
    catalog=payload.catalog;modules=payload.modules;roles=payload.roles;
  }
  function render(){
    host.replaceChildren();
    const showInactive=q("role-profile-inactive").checked,search=normalize(q("role-profile-search").value);
    const list=(catalog?.profiles||[]).filter(p=>(showInactive||p.active)&&normalize(p.name).includes(search))
      .slice().sort((a,b)=>a.name.localeCompare(b.name,"de-AT"));
    q("role-profile-count").textContent="("+list.length+")";
    if(!list.length)host.append(text("div",catalog?"Keine passenden Rollenvorlagen.":"Noch keine Daten geladen.","masterdata-empty"));
    for(const p of list){
      const row=text("button",undefined,"masterdata-row masterdata-row--interactive");
      row.type="button";row.disabled=!authorized()||!catalog.available||saving;
      row.append(text("strong",p.name),text("span",p.active?"":"Inaktiv","masterdata-row__right"),
        text("span","Basisrolle: "+(roles.find(r=>r.key===p.sourceRole)?.label||p.sourceRole),"masterdata-row__secondary"));
      row.addEventListener("click",()=>open(p));host.append(row);
    }
    setControls();
  }
  async function refresh(){
    if(!authorized()||loading||saving||dialog.open)return;
    const own=epoch;loading=true;catalog=null;render();status("Rollenvorlagen werden geladen…");
    try{
      const style=ulcLoadedStyles.has("fallback")||ulcLoadedStyles.has("users")?Promise.resolve():
        ulcLoadStylesheet("users",ulcDeferredStylePaths.users).catch(()=>ulcLoadStylesheet("fallback","/app.css"));
      const [payload]=await Promise.all([requestJson("/api/admin/role-profiles"),style]);
      if(own!==epoch||!authorized())return;
      loadPayload(payload);
      status(catalog.available?"":"Rollenvorlagenverwaltung noch nicht verfügbar.");
    }catch(e){if(own===epoch){catalog=null;status(e.status===403?"Keine Berechtigung.":"Rollenvorlagen konnten nicht geladen werden.");}}
    finally{if(own===epoch){loading=false;render();}}
  }
  function updateActive(){
    q("role-profile-active-label").textContent=edit?.active?"Aktiv":"Inaktiv – nicht für Benutzer auswählbar";
    controls.toggle.textContent=edit?.active?"Deaktivieren":"Reaktivieren";
    controls.toggle.hidden=!edit?.existing;controls.duplicate.hidden=!edit?.existing;
  }
  function renderRights(){
    rightHost.replaceChildren();
    if(!edit)return;
    const allowed=new Set(roles.find(r=>r.key===field("sourceRole").value)?.editableModules||[]);
    for(const m of modules){
      const row=text("div",undefined,"user-admin-access-row");row.append(text("span",m.label));
      if(!allowed.has(m.key)){
        edit.levels.set(m.key,"none");
        row.append(text("span","Geschützt","user-admin-access-locked"));
      }else{
        const buttons=text("div",undefined,"user-admin-access-choices");buttons.setAttribute("role","group");buttons.setAttribute("aria-label",m.label);
        const choices=[["none","Kein Zugriff"],["view","Lesen"],["edit","Bearbeiten"]];
        for(const [level,label] of choices){
          const selected=edit.levels.get(m.key)===level;
          const b=text("button",undefined,"button "+(selected?"button--primary":"button--secondary"));
          b.type="button";b.dataset.userAccessChoice=level;b.title=label;b.setAttribute("aria-label",m.label+": "+label);b.setAttribute("aria-pressed",String(selected));
          b.addEventListener("click",()=>{if(saving||!authorized()||!edit)return;edit.levels.set(m.key,level);
            for(const choice of buttons.querySelectorAll("button")){
              const on=choice.dataset.userAccessChoice===level;
              choice.setAttribute("aria-pressed",String(on));choice.classList.toggle("button--primary",on);choice.classList.toggle("button--secondary",!on);
            }});
          buttons.append(b);
        }
        row.append(buttons);
      }
      rightHost.append(row);
    }
    setControls();
  }
  function open(profile=null,copy=false){
    if(!authorized()||!catalog?.available||saving||loading)return;
    edit={id:profile&&!copy?profile.id:crypto.randomUUID(),existing:Boolean(profile&&!copy),revision:catalog.revision,
      active:copy||profile?.active!==false,levels:new Map(modules.map(m=>[m.key,profile?.modules.find(x=>x.key===m.key)?.level||"none"]))};
    field("name").value=copy?("Kopie von "+profile.name).slice(0,100):profile?.name||"";
    field("description").value=profile?.description||"";
    field("sourceRole").replaceChildren(...roles.map(r=>{const o=text("option",r.label);o.value=r.key;return o;}));
    field("sourceRole").value=profile?.sourceRole||"trainer";
    q("role-profile-title").textContent=edit.existing?"Rollenvorlage bearbeiten":"Rollenvorlage anlegen";
    error("");updateActive();renderRights();
    if(!dialog.open)dialog.showModal();
    field("name").focus();
  }
  function draft(){
    return {id:edit.id,name:field("name").value.trim(),description:field("description").value.trim(),sourceRole:field("sourceRole").value,
      active:edit.active,modules:modules.map(m=>({key:m.key,level:edit.levels.get(m.key)||"none"}))};
  }
  function dismiss(){
    if(saving)return;
    edit=null;error("");form.reset();rightHost.replaceChildren();setControls();
    if(dialog.open)dialog.close();
  }
  controls.add.addEventListener("click",()=>open());
  controls.cancel.addEventListener("click",dismiss);
  controls.close.addEventListener("click",dismiss);
  dialog.addEventListener("cancel",e=>{e.preventDefault();dismiss();});
  controls.duplicate.addEventListener("click",()=>{if(edit?.existing&&!saving)open(draft(),true);});
  controls.toggle.addEventListener("click",()=>{if(edit?.existing&&!saving){edit.active=!edit.active;updateActive();}});
  field("sourceRole").addEventListener("change",()=>{if(!edit||edit.existing||saving)return;edit.levels=new Map(modules.map(m=>[m.key,"none"]));renderRights();});
  q("role-profile-search").addEventListener("input",render);
  q("role-profile-inactive").addEventListener("change",render);
  form.addEventListener("submit",async e=>{
    e.preventDefault();
    if(!edit||saving||!authorized()||!catalog?.available)return;
    const own=epoch,profile=draft(),expectedRevision=edit.revision;
    if(!profile.name)return error("Bitte einen Namen eingeben.");
    if(catalog.profiles.some(p=>p.id!==profile.id&&normalize(p.name)===normalize(profile.name)))
      return error("Dieser Name ist bereits vergeben.");
    saving=true;error("");setControls();
    try{
      const payload=await requestJson("/api/admin/role-profiles",{method:"POST",body:JSON.stringify({expectedRevision,profile})});
      if(own!==epoch||!authorized())return;
      loadPayload(payload);saving=false;dismiss();render();status("Gespeichert. Bestehende Benutzerrechte bleiben unverändert.");
    }catch(e){
      if(own===epoch)error(e.code==="ROLE_PROFILE_DUPLICATE"?"Dieser Name ist bereits vergeben.":
        e.code==="ROLE_PROFILE_STALE"?"Zwischenzeitlich geändert. Bitte abbrechen und neu öffnen.":
        e.code==="ROLE_PROFILE_DENIED"?"Diese Modulrechte sind für die Basisrolle nicht zulässig.":
        e.code==="ROLE_PROFILE_LIMIT"?"Maximale Anzahl von Vorlagen erreicht.":
        "Speichern fehlgeschlagen. Eingaben bleiben erhalten.");
    }finally{if(own===epoch){saving=false;setControls();}}
  });
  document.addEventListener("ulc-role-profiles-open",()=>void refresh());
  dialog.addEventListener("close",()=>{if(!saving&&!dialog.open&&edit){edit=null;rightHost.replaceChildren();void refresh();}});
  // Explicit cancel after a stale save must reload the current catalog.
  controls.cancel.addEventListener("click",()=>void refresh());
  controls.close.addEventListener("click",()=>void refresh());
  document.addEventListener("ulc-role-profiles-session-reset",()=>{
    epoch++;loading=false;saving=false;catalog=null;modules=[];roles=[];edit=null;
    if(dialog.open)dialog.close();form.reset();rightHost.replaceChildren();host.replaceChildren();
    q("role-profile-search").value="";q("role-profile-inactive").checked=false;
    q("role-profile-count").textContent="(0)";status("");error("");tab.hidden=true;setControls();
  });
})();

`;
