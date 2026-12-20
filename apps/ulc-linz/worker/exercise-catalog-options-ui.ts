export const ULC_EXERCISE_OPTIONS_CATALOG_HTML = "\n<details class=\"exercise-options-manager ab-surface\" data-exercise-options-source=\"catalog\">\n  <summary>Auswahllisten verwalten <small>+ / Bearbeiten</small></summary>\n  <div class=\"exercise-options-body\">\n    <p class=\"exercise-options-hint\">Änderungen gelten für alle Übungen dieser Organisation. Bereits gespeicherte Zuordnungen bleiben erhalten.</p>\n    <p class=\"message message--error\" data-exercise-options-error role=\"alert\" hidden></p>\n    <p class=\"message message--success\" data-exercise-options-success role=\"status\" hidden></p>\n    <label>Auswahlliste\n      <select data-exercise-options-kind>\n        <option value=\"category\">Kategorien</option>\n        <option value=\"subcategory\">Unterkategorien</option>\n        <option value=\"material\">Material</option>\n        <option value=\"parameter\">Planungsparameter</option>\n      </select>\n    </label>\n    <div class=\"exercise-options-grid\">\n      <form data-exercise-options-create class=\"exercise-options-form\">\n        <h3>Neuen Eintrag anlegen</h3>\n        <label>Kategorie (nur Unterkategorien)\n          <select data-exercise-options-parent></select>\n        </label>\n        <label>Bezeichnung <input data-exercise-options-new-label maxlength=\"100\" required /></label>\n        <div class=\"exercise-options-param-meta\" data-exercise-options-meta hidden>\n          <label>Datentyp\n            <select data-exercise-options-input-type>\n              <option value=\"number\">Zahl</option>\n              <option value=\"text\">Text</option>\n            </select>\n          </label>\n          <label>Einheit <input data-exercise-options-unit maxlength=\"20\" placeholder=\"z. B. m, s, kg\" /></label>\n        </div>\n        <button type=\"submit\" class=\"button button--primary\" data-exercise-options-create-submit>Hinzufügen</button>\n      </form>\n      <form data-exercise-options-rename class=\"exercise-options-form\">\n        <h3>Vorhandenen Eintrag verwalten</h3>\n        <label>Eintrag\n          <select data-exercise-options-existing></select>\n        </label>\n        <label>Neue Bezeichnung <input data-exercise-options-rename-label maxlength=\"100\" required /></label>\n        <button type=\"submit\" class=\"button button--secondary\" data-exercise-options-rename-submit>Umbenennen</button>\n        <label data-exercise-options-edit-unit-wrap hidden>Einheit des Planungsparameters\n          <input data-exercise-options-edit-unit maxlength=\"20\" placeholder=\"z. B. kg, m, s\" />\n        </label>\n        <button type=\"button\" class=\"button button--secondary\" data-exercise-options-edit-unit-submit hidden>Einheit speichern</button>\n        <button type=\"button\" class=\"button button--secondary\" data-exercise-options-toggle>Deaktivieren</button>\n        <button type=\"button\" class=\"button button--secondary\" data-exercise-options-delete>Ungenutzten Eintrag löschen</button>\n      </form>\n    </div>\n  </div>\n</details>";

export const ULC_EXERCISE_OPTIONS_MASTER_HTML = "\n<details class=\"exercise-options-manager ab-surface\" data-exercise-options-source=\"masterdata\">\n  <summary>Auswahllisten verwalten <small>+ / Bearbeiten</small></summary>\n  <div class=\"exercise-options-body\">\n    <p class=\"exercise-options-hint\">Änderungen gelten für alle Übungen dieser Organisation. Bereits gespeicherte Zuordnungen bleiben erhalten.</p>\n    <p class=\"message message--error\" data-exercise-options-error role=\"alert\" hidden></p>\n    <p class=\"message message--success\" data-exercise-options-success role=\"status\" hidden></p>\n    <label>Auswahlliste\n      <select data-exercise-options-kind>\n        <option value=\"category\">Kategorien</option>\n        <option value=\"subcategory\">Unterkategorien</option>\n        <option value=\"material\">Material</option>\n        <option value=\"parameter\">Planungsparameter</option>\n      </select>\n    </label>\n    <div class=\"exercise-options-grid\">\n      <form data-exercise-options-create class=\"exercise-options-form\">\n        <h3>Neuen Eintrag anlegen</h3>\n        <label>Kategorie (nur Unterkategorien)\n          <select data-exercise-options-parent></select>\n        </label>\n        <label>Bezeichnung <input data-exercise-options-new-label maxlength=\"100\" required /></label>\n        <div class=\"exercise-options-param-meta\" data-exercise-options-meta hidden>\n          <label>Datentyp\n            <select data-exercise-options-input-type>\n              <option value=\"number\">Zahl</option>\n              <option value=\"text\">Text</option>\n            </select>\n          </label>\n          <label>Einheit <input data-exercise-options-unit maxlength=\"20\" placeholder=\"z. B. m, s, kg\" /></label>\n        </div>\n        <button type=\"submit\" class=\"button button--primary\" data-exercise-options-create-submit>Hinzufügen</button>\n      </form>\n      <form data-exercise-options-rename class=\"exercise-options-form\">\n        <h3>Vorhandenen Eintrag verwalten</h3>\n        <label>Eintrag\n          <select data-exercise-options-existing></select>\n        </label>\n        <label>Neue Bezeichnung <input data-exercise-options-rename-label maxlength=\"100\" required /></label>\n        <button type=\"submit\" class=\"button button--secondary\" data-exercise-options-rename-submit>Umbenennen</button>\n        <label data-exercise-options-edit-unit-wrap hidden>Einheit des Planungsparameters\n          <input data-exercise-options-edit-unit maxlength=\"20\" placeholder=\"z. B. kg, m, s\" />\n        </label>\n        <button type=\"button\" class=\"button button--secondary\" data-exercise-options-edit-unit-submit hidden>Einheit speichern</button>\n        <button type=\"button\" class=\"button button--secondary\" data-exercise-options-toggle>Deaktivieren</button>\n        <button type=\"button\" class=\"button button--secondary\" data-exercise-options-delete>Ungenutzten Eintrag löschen</button>\n      </form>\n    </div>\n  </div>\n</details>";

export const ULC_EXERCISE_OPTIONS_CSS = "\n.exercise-options-manager {display:block;margin:10px 0;border:1px solid var(--border);border-radius:11px;background:var(--card);max-width:100%;min-width:0;}\n.exercise-options-manager>summary {cursor:pointer;min-height:44px;display:flex;align-items:center;gap:8px;padding:8px 12px;font-weight:750;}\n.exercise-options-manager>summary small {margin-left:auto;font-size:.73rem;color:var(--secondary);}\n.exercise-options-body {padding:8px 12px 14px;display:grid;gap:11px;min-width:0;}\n.exercise-options-hint {font-size:.77rem;line-height:1.45;color:var(--secondary);margin:0;}\n.exercise-options-body>label,.exercise-options-form label {display:grid;gap:5px;font-size:.8rem;font-weight:700;min-width:0;}\n.exercise-options-body input,.exercise-options-body select {box-sizing:border-box;min-width:0;width:100%;min-height:44px;border:1px solid var(--border-strong);border-radius:8px;background:var(--card);color:var(--text);padding:7px;}\n.exercise-options-grid {display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:10px;align-items:start;}\n.exercise-options-form {display:grid;gap:10px;padding:10px;border:1px solid var(--border);border-radius:9px;min-width:0;}\n.exercise-options-form h3 {margin:0;font-size:.9rem;}\n.exercise-options-form button {min-height:44px;}\n.exercise-options-form [data-exercise-options-delete] {border-color:var(--danger,#b93838);}\n.exercise-options-form [data-exercise-options-toggle] {font-weight:700;}\n.exercise-options-param-meta {display:grid;gap:8px;grid-template-columns:repeat(2,minmax(0,1fr));}\n.exercise-options-param-meta[hidden],.exercise-options-body [hidden] {display:none!important;}\n.exercise-catalog-equipment-choices {display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,150px),1fr));gap:4px;padding:4px;border:1px solid var(--border);border-radius:9px;max-height:210px;overflow-y:auto;}\n.exercise-catalog-equipment-choices label {display:flex;align-items:center;gap:6px;min-height:44px;padding:4px 8px;font-size:.84rem;cursor:pointer;border-radius:7px;}\n.exercise-catalog-equipment-choices label:has(input:checked) {background:var(--muted);}\n.exercise-catalog-equipment-choices input {width:20px;height:20px;flex:none;}\n.exercise-options-manager[hidden],#exercise-catalog-subcategory[hidden],#exercise-catalog-subcategory-legacy[hidden],#exercise-catalog-equipment[hidden],#exercise-catalog-equipment-legacy[hidden] {display:none!important;}\n";

export const ULC_EXERCISE_OPTIONS_SCRIPT = String.raw`
const EXERCISE_OPTIONS_ENDPOINTS={
 catalog:"/api/modules/exercise-catalog/options",
 masterdata:"/api/modules/athletes/masterdata/exercise-options",
};
const exerciseOptionRoots=[...document.querySelectorAll("[data-exercise-options-source]")];
const exerciseOptionCaches={catalog:[],masterdata:[]};
const exerciseOptionProposal={catalog:false,masterdata:false};
const exerciseOptionProposalBase={catalog:"/api/modules/exercise-catalog/ap15",masterdata:"/api/modules/athletes/ap15"};
let exerciseOptionEpoch=0;
document.addEventListener("ulc-ap15-session-reset",()=>{
 exerciseOptionEpoch++;exerciseOptionProposal.catalog=false;exerciseOptionProposal.masterdata=false;
 exerciseOptionCaches.catalog=[];exerciseOptionCaches.masterdata=[];exerciseOptionSaving=false;
});
let exerciseOptionSaving=false;
function exerciseOptionMessage(root,kind,text){
 const element=root.querySelector("[data-exercise-options-"+kind+"]");
 if(!element)return;
 element.textContent=text;
 element.hidden=!text;
}
function exerciseOptionKinds(root){
 const kind=root.querySelector("[data-exercise-options-kind]")?.value||"category";
 return ["category","subcategory","material","parameter"].includes(kind)?kind:"category";
}
function exerciseOptionReplaceSelect(select,values){
 if(!select)return;
 const prior=select.value;
 select.replaceChildren();
 for(const x of values){
   const el=document.createElement("option");
   el.value=x.value;el.textContent=x.label;select.append(el);
 }
 if(values.some(x=>x.value===prior))select.value=prior;
}
function renderExerciseOptionsPanel(root){
 const source=root.dataset.exerciseOptionsSource;
 const options=exerciseOptionCaches[source]||[];
 const kind=exerciseOptionKinds(root);
 const categoryList=options.filter(o=>o.kind==="category"&&o.isActive);
 const existing=options.filter(o=>o.kind===kind).sort((a,b)=>
   a.label.localeCompare(b.label,"de",{sensitivity:"base"}));
 const existingSelect=root.querySelector("[data-exercise-options-existing]");
 exerciseOptionReplaceSelect(existingSelect,existing.map(o=>({
   value:o.key,
   label:(kind==="subcategory"
     ? ((options.find(c=>c.kind==="category"&&c.key===o.parentKey)?.label||o.parentKey)+" · "+o.label)
     : o.label+(o.unit&&kind==="parameter"?" ("+o.unit+")":""))+
     (o.isActive?"":" · inaktiv"),
 })));
 exerciseOptionReplaceSelect(root.querySelector("[data-exercise-options-parent]"),
   categoryList.map(c=>({value:c.key,label:c.label})));
 const parentField=root.querySelector("[data-exercise-options-parent]")?.closest("label");
 if(parentField)parentField.hidden=kind!=="subcategory";
 const meta=root.querySelector("[data-exercise-options-meta]");
 if(meta)meta.hidden=kind!=="parameter";
 const option=existing.find(o=>o.key===existingSelect?.value);
 const renameInput=root.querySelector("[data-exercise-options-rename-label]");
 if(renameInput)renameInput.value=option?.label||"";
 const editUnit=root.querySelector("[data-exercise-options-edit-unit]");
 if(editUnit)editUnit.value=option?.unit||"";
 const unitWrap=root.querySelector("[data-exercise-options-edit-unit-wrap]");
 const unitSubmit=root.querySelector("[data-exercise-options-edit-unit-submit]");
 if(unitWrap)unitWrap.hidden=kind!=="parameter";
 if(unitSubmit)unitSubmit.hidden=kind!=="parameter";
 const toggle=root.querySelector("[data-exercise-options-toggle]");
 if(toggle)toggle.textContent=option?.isActive?"Deaktivieren":"Wieder aktivieren";
 for(const button of root.querySelectorAll("button")){
   button.disabled=exerciseOptionSaving||
     (!(source==="catalog"?exerciseCatalogCanEdit:masterdataCanEdit)&&!(button.hasAttribute("data-exercise-options-create-submit")&&exerciseOptionProposal[source]))||
     ((button.hasAttribute("data-exercise-options-rename-submit")||
       button.hasAttribute("data-exercise-options-edit-unit-submit")||
       button.hasAttribute("data-exercise-options-toggle")||
       button.hasAttribute("data-exercise-options-delete"))&&!option);
 }
}
async function loadExerciseOptionsPanel(root){
 const source=root.dataset.exerciseOptionsSource;
 const own=exerciseOptionEpoch;
 const proposal=await requestJson(exerciseOptionProposalBase[source]+"/access").catch(()=>null);
 if(own!==exerciseOptionEpoch)return;
 exerciseOptionProposal[source]=proposal?.canPropose===true&&proposal?.optionsEnabled===true;
 if(source==="catalog"&&exerciseCatalogVocabulary.length){
   exerciseOptionCaches.catalog=exerciseCatalogVocabulary.slice();
   renderExerciseOptionsPanel(root);return;
 }
 if(source==="masterdata"&&!masterdataReady)return;
 try {
   const payload=await requestJson(EXERCISE_OPTIONS_ENDPOINTS[source]);
   if(own!==exerciseOptionEpoch)return;
   if(!Array.isArray(payload?.options))throw new Error("INVALID_EXERCISE_OPTIONS");
   exerciseOptionCaches[source]=payload.options;
   if(source==="catalog")applyExerciseCatalogVocabulary(payload.options);
   renderExerciseOptionsPanel(root);
 }catch(error){
   exerciseOptionMessage(root,"error",error?.status===403
     ?"Für diese Auswahlliste fehlt die Berechtigung."
     :"Auswahllisten konnten nicht geladen werden.");
 }
}
async function saveExerciseOptionsPanel(root,action){
 const source=root.dataset.exerciseOptionsSource;
 if(exerciseOptionSaving||
    (!(source==="catalog"?exerciseCatalogCanEdit:masterdataCanEdit)&&!(action==="create"&&exerciseOptionProposal[source])))return;
 const kind=exerciseOptionKinds(root);
 const selectedKey=root.querySelector("[data-exercise-options-existing]")?.value;
 const existing=(exerciseOptionCaches[source]||[]).find(o=>o.kind===kind&&o.key===selectedKey);
 const label=action==="create"
   ?root.querySelector("[data-exercise-options-new-label]")?.value.trim()
   :action==="rename"
     ?root.querySelector("[data-exercise-options-rename-label]")?.value.trim()
     :existing?.label;
 if(!label)return;
 const data={action,kind,label};
 if(action==="create"){
   if(kind==="subcategory")data.parentKey=root.querySelector("[data-exercise-options-parent]")?.value||"";
   if(kind==="parameter"){
     data.inputType=root.querySelector("[data-exercise-options-input-type]")?.value||"number";
     data.unit=root.querySelector("[data-exercise-options-unit]")?.value.trim()||"";
   }
 }else{
   if(!existing)return;
   data.key=existing.key;data.expectedRevision=existing.revision;
   if(action==="updateUnit")
     data.unit=root.querySelector("[data-exercise-options-edit-unit]")?.value.trim()||"";
 }
 const own=exerciseOptionEpoch;
 const proposal=action==="create"&&exerciseOptionProposal[source];
 exerciseOptionSaving=true;
 exerciseOptionMessage(root,"error","");exerciseOptionMessage(root,"success","");
 renderExerciseOptionsPanel(root);
 try {
   let response;
   if(proposal){
     await requestJson(exerciseOptionProposalBase[source]+"/options",{method:"POST",body:JSON.stringify({payload:data})});
     if(own!==exerciseOptionEpoch)return;
     response=await requestJson(EXERCISE_OPTIONS_ENDPOINTS[source]);
   }else response=await requestJson(EXERCISE_OPTIONS_ENDPOINTS[source],{
     method:"POST",body:JSON.stringify(data),
   });
   if(own!==exerciseOptionEpoch)return;
   if(!Array.isArray(response?.options))throw new Error("INVALID_EXERCISE_OPTION_SAVE");
   exerciseOptionCaches[source]=response.options;
   if(source==="catalog")applyExerciseCatalogVocabulary(response.options);
   else if(exerciseCatalogReady){
     // The central editor may update catalog options while the catalog is open.
     exerciseOptionCaches.catalog=response.options;
     applyExerciseCatalogVocabulary(response.options);
   }
   renderExerciseOptionsPanel(root);
   if(action==="create"){
     const newLabel=root.querySelector("[data-exercise-options-new-label]");
     if(newLabel)newLabel.value="";
   }
   exerciseOptionMessage(root,"success",{
     create:proposal?"Eintrag sofort verfügbar – Admin-Prüfung offen.":"Eintrag hinzugefügt.",
     rename:"Eintrag umbenannt.",
     activate:"Eintrag wieder aktiviert.",
     deactivate:"Eintrag deaktiviert. Bestehende Übungen bleiben unverändert.",
     updateUnit:"Einheit gespeichert. Bestehende Übungswerte behalten ihre bisherige Einheit.",
     delete:"Ungenutzter Eintrag gelöscht.",
   }[action]||"Änderung gespeichert.");
 }catch(error){
   if(own!==exerciseOptionEpoch)return;
   exerciseOptionMessage(root,"error",error?.status===409
     ?"Eintrag wird noch verwendet, hat Unterkategorien oder wurde zwischenzeitlich geändert. Bitte prüfen und neu laden."
     :error?.status===403?"Keine Bearbeitungsberechtigung."
     :"Der Eintrag konnte nicht gespeichert werden.");
 }finally{
   if(own===exerciseOptionEpoch){exerciseOptionSaving=false;renderExerciseOptionsPanel(root);}
 }
}
for(const root of exerciseOptionRoots){
 root.addEventListener("toggle",()=>{
   if(root.open)void loadExerciseOptionsPanel(root);
 });
 root.querySelector("[data-exercise-options-kind]")?.addEventListener("change",()=>renderExerciseOptionsPanel(root));
 root.querySelector("[data-exercise-options-existing]")?.addEventListener("change",()=>{
   // Sync label, mutable unit, active state and all action buttons at once.
   renderExerciseOptionsPanel(root);
 });
 root.querySelector("[data-exercise-options-create]")?.addEventListener("submit",event=>{
   event.preventDefault();void saveExerciseOptionsPanel(root,"create");
 });
 root.querySelector("[data-exercise-options-rename]")?.addEventListener("submit",event=>{
   event.preventDefault();void saveExerciseOptionsPanel(root,"rename");
 });
 root.querySelector("[data-exercise-options-edit-unit-submit]")?.addEventListener("click",()=>{
   void saveExerciseOptionsPanel(root,"updateUnit");
 });
 root.querySelector("[data-exercise-options-toggle]")?.addEventListener("click",()=>{
   const source=root.dataset.exerciseOptionsSource;
   const key=root.querySelector("[data-exercise-options-existing]")?.value;
   const item=(exerciseOptionCaches[source]||[]).find(o=>o.kind===exerciseOptionKinds(root)&&o.key===key);
   if(item)void saveExerciseOptionsPanel(root,item.isActive?"deactivate":"activate");
 });
 root.querySelector("[data-exercise-options-delete]")?.addEventListener("click",()=>{
   const source=root.dataset.exerciseOptionsSource;
   const key=root.querySelector("[data-exercise-options-existing]")?.value;
   const item=(exerciseOptionCaches[source]||[]).find(o=>o.kind===exerciseOptionKinds(root)&&o.key===key);
   if(item&&window.confirm('Eintrag "'+item.label+'" endgültig löschen? Nur ungenutzte Einträge dürfen gelöscht werden.'))
     void saveExerciseOptionsPanel(root,"delete");
 });
}
`;