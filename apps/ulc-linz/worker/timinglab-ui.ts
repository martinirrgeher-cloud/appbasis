import { audience, prefix } from "./timinglab";

export const timingCard = `
<article class="card utility-card">
  <div><p class="eyebrow">Lichtschranke</p><h2>TimingLab</h2>
    <p>Nur im isolierten Test verfügbar. Die Verbindung gilt zehn Minuten. Übernahme nur beim Trainingsabschluss.</p>
  </div>
  <button class="button button--primary" id="tl-link" type="button">TimingLab öffnen</button>
  <button class="button button--secondary" id="tl-unlink" type="button">Freigabe widerrufen</button>
  <small id="tl-status" role="status"></small>
</article>`;

export const timingStats = `
<h2>Messmethode · Lichtschranke</h2>
<button class="button button--secondary" type="button" id="tl-load">Lichtschrankenzeiten im Zeitraum laden</button>
<div id="tl-rows" aria-live="polite"></div>`;

export const timingScript = `
(function () {
  const button = document.getElementById("tl-link");
  if (!button) return;
  const status = document.getElementById("tl-status");
  const rows = document.getElementById("tl-rows");
  const post = (path, data = {}) => requestJson("${prefix}" + path, {method:"POST",body:JSON.stringify(data)});
  let epoch = 0, generation = 0, pending = null;
  function reset() {
    epoch++;
    generation++;
    if (pending) pending();
    rows.replaceChildren();
    status.textContent = "";
    button.disabled = false;
  }
  document.addEventListener("ulc-videolab-session-reset", reset);
  button.addEventListener("click", async () => {
    const current = epoch;
    const popup = window.open("about:blank","_blank");
    if (!popup) { status.textContent = "Bitte Pop-ups erlauben."; return; }
    button.disabled = true;
    try {
      const grant = await post("/link");
      if (current !== epoch) { popup.close(); return; }
      const target = grant.appOrigin;
      if (new URL(target).origin !== target || !target.startsWith("https://") ||
          target === location.origin || grant.audience !== "${audience}") throw Error();
      const finish = () => {
        clearTimeout(timer);
        window.removeEventListener("message",ready);
        pending = null;
        button.disabled = false;
      };
      const ready = event => {
        if (event.origin !== target || event.source !== popup || current !== epoch ||
            event.data?.type !== "timinglab-ready" || event.data?.audience !== grant.audience) return;
        finish();
        popup.postMessage({type:"timinglab-grant",...grant},target);
        status.textContent = "Freigabe übermittelt.";
      };
      const timer = setTimeout(() => {
        finish();
        status.textContent = "Keine Antwort von TimingLab.";
      },30000);
      pending = finish;
      window.addEventListener("message",ready);
      popup.location.replace(target + "/");
      status.textContent = "Warte auf TimingLab …";
    } catch {
      popup.close();
      if (current === epoch) {
        if (pending) pending();
        button.disabled = false;
        status.textContent = "TimingLab ist nicht freigegeben.";
      }
    }
  });
  document.getElementById("tl-unlink").addEventListener("click", async () => {
    reset();
    const current = epoch;
    try {
      await post("/unlink");
      if (current === epoch) status.textContent = "Freigabe widerrufen.";
    } catch {
      if (current === epoch) status.textContent = "Widerruf nicht bestätigt.";
    }
  });
  function clear() { generation++; rows.replaceChildren(); }
  for (const id of ["vl-stats-from","vl-stats-to","vl-stats-athlete","vl-stats-discipline"]) {
    document.getElementById(id).addEventListener("change",clear);
  }
  document.getElementById("vl-stats-load").addEventListener("click",clear);
  document.addEventListener("ulc-videolab-statistics-open",clear);
  document.getElementById("tl-load").addEventListener("click",async () => {
    clear();
    const current = generation;
    const value = id => document.getElementById("vl-stats-" + id).value;
    try {
      const data = await post("/statistics",{from:value("from"),to:value("to")});
      if (current !== generation) return;
      for (const row of data.measurements) {
        if ((value("athlete") && row.athleteId !== value("athlete")) ||
            (value("discipline") && row.disciplineId !== value("discipline"))) continue;
        const card = document.createElement("article");
        card.className = "card";
        const line = text => {
          const p = document.createElement("p");
          p.textContent = text;
          card.append(p);
        };
        line([row.date,row.firstName,row.lastName,row.discipline,row.method,row.schema].join(" · "));
        line("Messstrecke " + row.courseMm/1000 + " m · Gesamt / Abschnitt");
        for (const s of row.splits) line(s.distanceMm/1000 + " m · " + s.elapsedMs + " / " + s.sectionMs + " ms");
        if (row.generalNote) line("Training · " + row.generalNote);
        if (row.individualNote) line("Versuch · " + row.individualNote);
        if (data.canDelete) {
          const remove = document.createElement("button");
          remove.type = "button";
          remove.textContent = "Versuch löschen";
          remove.addEventListener("click",async () => {
            if (current !== generation || !confirm("Diesen Versuch endgültig löschen?")) return;
            try {
              await post("/delete",{id:row.id,confirm:true,organizationId:data.organizationId,partitionId:data.partitionId});
              if (current === generation) card.remove();
            } catch {
              if (current === generation) rows.textContent = "Löschen nicht bestätigt.";
            }
          });
          card.append(remove);
        }
        rows.append(card);
      }
      if (!rows.childElementCount) rows.textContent = "Keine Lichtschrankenzeiten.";
    } catch {
      if (current === generation) rows.textContent = "Lichtschrankenzeiten nicht verfügbar.";
    }
  });
})();
`;
