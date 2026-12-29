/** AP21.2 – previously prepared help catalog v0.3 with exercise-detail corrections.
 * Final wording and correspondence to the live UI remain subject to functional acceptance.
 * Static public help only; no account or athlete data.
 */
export interface UlcHelpTopic {
  id: string;
  title: string;
  purpose: string;
  steps: string[];
  notes?: string[];
  example?: string;
  related?: string[];
}

export const ULC_HELP_TOPICS: UlcHelpTopic[] = [
  {
    "id": "start",
    "title": "Start",
    "purpose": "Überblick und Schnellzugriff auf berechtigte Bereiche.",
    "steps": [
      "Öffne einen Bereich über seine Kachel oder die Navigation. VideoLab ist auch über seine Startseitenkachel erreichbar, sofern freigeschaltet.",
      "**Offene Aufgaben** zeigen ausstehende Prüfungen, sofern du dafür berechtigt bist.",
      "**Zuletzt angelegte Personen** zeigen neue Athleten und Trainer samt Ersteller und Datum.",
      "Über **Mehr** erreichst du weitere Module; über **Abmelden** wechselst du den Benutzer."
    ],
    "example": "Ein Trainer öffnet die Trainingsplanung direkt über die Startseite, statt zuerst durch das Menü zu navigieren.",
    "related": [
      "admin.review",
      "account"
    ]
  },
  {
    "id": "masterdata",
    "title": "Stammdaten",
    "purpose": "Personen, Gruppen und gemeinsame Katalogwerte verwalten.",
    "steps": [
      "Wähle den gewünschten Reiter.",
      "Suche oder filtere vorhandene Einträge und öffne ihre Details.",
      "Anlegen, Bearbeiten und Deaktivieren stehen entsprechend deinen Rechten zur Verfügung."
    ],
    "notes": [
      "Fehlende Bearbeitungsaktionen können an deinen Modulrechten liegen. Die Sichtbarkeit der Hilfe erweitert keine Berechtigungen."
    ],
    "related": [
      "masterdata.athletes",
      "masterdata.groups",
      "masterdata.options"
    ]
  },
  {
    "id": "masterdata.athletes",
    "title": "Athleten",
    "purpose": "Athletenstammdaten pflegen.",
    "steps": [
      "Über + einen Athleten anlegen; Personendaten und Gruppe erfassen.",
      "Bestehenden Athleten öffnen und Kontaktpersonen, Gruppenzuordnungen und gegebenenfalls Benutzerkonto verwalten.",
      "Inaktive Athleten über den Filter einblenden.",
      "Import und Export über die angebotenen Aktionen starten."
    ],
    "example": "Ein neuer Athlet wird angelegt und seiner Trainingsgruppe zugeordnet.",
    "related": [
      "masterdata"
    ]
  },
  {
    "id": "masterdata.coaches",
    "title": "Trainer",
    "purpose": "Trainer und ihre Gruppenzuordnungen verwalten.",
    "steps": [
      "Trainer anlegen oder vorhandenen Trainer öffnen.",
      "Gruppen zuordnen und bei Bedarf ein vorhandenes Benutzerkonto verknüpfen oder ein neues anlegen.",
      "Nicht mehr aktive Trainer deaktivieren, sofern berechtigt."
    ],
    "example": "Ein Trainer betreut zwei Gruppen; ordne ihm beide Gruppen zu.",
    "related": [
      "masterdata"
    ]
  },
  {
    "id": "masterdata.groups",
    "title": "Gruppen",
    "purpose": "Trainingsgruppen und Mitgliedschaften verwalten.",
    "steps": [
      "Gruppe anlegen oder auswählen.",
      "Athleten und Trainer zuordnen; Änderungen speichern.",
      "Trainingskalender öffnen, um Trainingstage und Einzeltermine zu pflegen."
    ],
    "example": "Eine Nachwuchsgruppe erhält ihre Athleten, Trainer und regelmäßigen Trainingstage.",
    "related": [
      "masterdata"
    ]
  },
  {
    "id": "masterdata.options",
    "title": "Auswahllisten",
    "purpose": "Gemeinsame Auswahlwerte für Training und Katalog pflegen.",
    "steps": [
      "Gewünschte Liste auswählen und vorhandene Werte prüfen.",
      "Neue Werte hinzufügen, wenn die Berechtigung vorliegt.",
      "Neue Trainervorschläge sind sofort verwendbar; die administrative Prüfung erfolgt nachgelagert."
    ],
    "example": "Ein fehlendes Trainingsmaterial kann als neuer Auswahlwert ergänzt werden.",
    "related": [
      "masterdata"
    ]
  },
  {
    "id": "masterdata.disciplines",
    "title": "Disziplinen",
    "purpose": "Bezeichnungen für die Zuordnung von Messungen.",
    "steps": [
      "Vorhandenen Eintrag auswählen oder neuen Eintrag anlegen.",
      "Neue Werte stehen berechtigten Nutzern unmittelbar zur Verfügung.",
      "Unter **Bezeichnung** den Namen der Disziplin erfassen; **Aktiv** steuert die Verfügbarkeit in der Auswahl."
    ],
    "example": "Lege beispielsweise Weitsprung als Disziplin an, um passende Messungen zuzuordnen.",
    "related": [
      "masterdata.intervals",
      "masterdata.distances",
      "admin.review"
    ],
    "notes": [
      "Neue Trainervorschläge können sofort verwendet werden; die administrative Prüfung erfolgt nachgelagert."
    ]
  },
  {
    "id": "masterdata.intervals",
    "title": "Intervallschemas",
    "purpose": "Wiederverwendbare Vorgaben für Intervallmessungen.",
    "steps": [
      "Vorhandenen Eintrag auswählen oder neuen Eintrag anlegen.",
      "Neue Werte stehen berechtigten Nutzern unmittelbar zur Verfügung.",
      "Unter **Messpunkte** je Zeile einen Namen eingeben, beispielsweise 30 m, 60 m und Ziel. Die Reihenfolge entspricht der vorgesehenen Messpunktfolge.",
      "Disziplinen auswählen, für die das Schema gelten soll. Keine Auswahl bedeutet alle Disziplinen."
    ],
    "example": "Für einen Sprint mit Zwischenzeiten bei 30 m und 60 m sowie im Ziel werden drei Messpunktnamen in dieser Reihenfolge erfasst.",
    "related": [
      "masterdata.disciplines",
      "masterdata.distances",
      "admin.review"
    ],
    "notes": [
      "Neue Trainervorschläge können sofort verwendet werden; die administrative Prüfung erfolgt nachgelagert."
    ]
  },
  {
    "id": "masterdata.distances",
    "title": "Distanzschemas",
    "purpose": "Wiederverwendbare Vorgaben für Distanzmessungen.",
    "steps": [
      "Vorhandenen Eintrag auswählen oder neuen Eintrag anlegen.",
      "Neue Werte stehen berechtigten Nutzern unmittelbar zur Verfügung.",
      "**Bezeichnung** des Schemas erfassen und passende Disziplinen auswählen. Keine Auswahl bedeutet alle Disziplinen. Anders als beim Intervallschema werden hier keine Messpunktnamen eingegeben."
    ],
    "example": "Ein Schema für Weitsprung wird der Disziplin Weitsprung zugeordnet; es benötigt keine Zwischenzeit-Messpunktnamen.",
    "related": [
      "masterdata.disciplines",
      "masterdata.intervals",
      "admin.review"
    ],
    "notes": [
      "Neue Trainervorschläge können sofort verwendet werden; die administrative Prüfung erfolgt nachgelagert."
    ]
  },
  {
    "id": "masterdata.roles",
    "title": "Rollenvorlagen",
    "purpose": "Wiederverwendbare Berechtigungsprofile verwalten.",
    "steps": [
      "Vorlage auswählen, bearbeiten oder duplizieren.",
      "Modulrechte entsprechend dem vorgesehenen Nutzerkreis festlegen.",
      "Speichern oder nicht mehr benötigte Vorlagen deaktivieren."
    ],
    "notes": [
      "Eine Vorlage ersetzt nicht die Prüfung der tatsächlich zugewiesenen Benutzerrechte."
    ],
    "example": "Eine Vorlage für Kindertrainer bündelt die vorgesehenen Modulrechte. Prüfe danach die Rechte des einzelnen Kontos.",
    "related": [
      "masterdata"
    ]
  },
  {
    "id": "users",
    "title": "Benutzerverwaltung",
    "purpose": "Zugänge und individuelle Rechte verwalten.",
    "steps": [
      "Mit + ein Konto anlegen und die passende Rolle beziehungsweise Person auswählen.",
      "Rollenvorlage und individuelle Modulrechte prüfen. Die Modulrechte sind nach Anwesenheit, Training, Organisation und VideoLab gegliedert.",
      "Speichern und Zugang über Einladung teilen oder kopieren weitergeben.",
      "Passwort zurücksetzen, wenn ein Benutzer seinen Zugang verloren hat. Temporäre Passwörter vertraulich behandeln.",
      "Filter für Rolle und Aktivstatus verwenden."
    ],
    "related": [
      "masterdata.roles",
      "account"
    ]
  },
  {
    "id": "registration",
    "title": "Trainingsanmeldung",
    "purpose": "Geplante Teilnahme am Training melden.",
    "steps": [
      "Gruppe, Athlet und Woche auswählen, soweit angeboten.",
      "**Komme**, **Vielleicht** oder **Absage** wählen; **Offen** bedeutet keine Entscheidung.",
      "Grün steht für Zusage, Gelb für **Vielleicht**, Hellrot für **Absage** und Hellgrau für keinen Status.",
      "Notiz ergänzen, falls angeboten. Meldeschluss und Speicherstatus beachten.",
      "Für Kollegen anmelden nur innerhalb der freigegebenen Gruppe verwenden.",
      "**Wochenmatrix anzeigen** öffnet die Gruppenübersicht."
    ],
    "notes": [
      "Wenn ein Trainingstag fehlt, kontrolliere die Woche und die hinterlegten Trainingstage. Nach Ablauf des Meldeschlusses kann die Änderung gesperrt sein."
    ],
    "example": "Du weißt noch nicht, ob du am Dienstag teilnehmen kannst: Wähle Vielleicht und ändere den Status, sobald du es weißt.",
    "related": [
      "registration.matrix",
      "calendar.deadline"
    ]
  },
  {
    "id": "registration.matrix",
    "title": "Wochenmatrix",
    "purpose": "Anmeldungen der Gruppe im Wochenvergleich sehen.",
    "steps": [
      "Zeilen zeigen Athleten, Spalten die Trainingstage.",
      "Status anhand der Farben vergleichen.",
      "Bei angebotener Detailansicht die letzte Änderung mit Benutzer und Zeitpunkt prüfen.",
      "Fenster schließen, um zur Anmeldung zurückzukehren."
    ],
    "example": "Prüfe vor dem Training anhand einer Tagesspalte, welche Athleten zugesagt haben.",
    "related": [
      "registration"
    ]
  },
  {
    "id": "attendance",
    "title": "Gruppenanwesenheit",
    "purpose": "Teilnahme im freigegebenen Gruppenkontext erfassen.",
    "steps": [
      "Gruppe und Woche auswählen.",
      "Den angebotenen Anwesenheits- oder Anmeldestatus je Athlet setzen.",
      "Notizen und Speicherstatus beachten."
    ],
    "notes": [
      "Anmeldung und tatsächliche Anwesenheit nicht gleichsetzen."
    ],
    "related": [
      "registration",
      "documentation"
    ]
  },
  {
    "id": "kids",
    "title": "Kindertraining – Anwesenheit",
    "purpose": "Tatsächliche Teilnahme und Trainingsinhalte erfassen.",
    "steps": [
      "Trainingstag über Datum, Pfeile oder **Heute** auswählen.",
      "Anwesende Kinder markieren und Anzahl prüfen.",
      "Bis zu fünf Trainingsinhalte erfassen und über **Inhalte zuordnen** den Kindern zuweisen.",
      "Trainer aufklappen, anwesende Trainer markieren und besondere Vorkommnisse notieren.",
      "Speicherstatus vor dem Datumswechsel prüfen; bei Fehler **Erneut versuchen** nutzen.",
      "**Statistik** öffnet die Auswertung."
    ],
    "notes": [
      "Anwesenheit und Trainingsinhalte sind unterschiedliche Angaben: Markiere die Teilnahme und ordne anschließend die tatsächlich absolvierten Inhalte zu."
    ],
    "example": "Markiere die anwesenden Teilnehmer und ordne eine Technikübung nur jenen zu, die sie absolviert haben.",
    "related": [
      "kids.contents",
      "kids.stats.sessions",
      "kids.stats.athletes",
      "kids.stats.categories",
      "kids.stats.coaches"
    ]
  },
  {
    "id": "kids.contents",
    "title": "Trainingsinhalte zuordnen",
    "purpose": "Inhalte den teilnehmenden Kindern zuweisen.",
    "steps": [
      "Erfassten Inhalt auswählen und die zutreffenden Kinder markieren.",
      "Sammelauswahl nur verwenden, wenn der Inhalt tatsächlich für alle gilt.",
      "Mit **Fertig** zurückkehren und Speicherstatus prüfen."
    ],
    "example": "Nur ein Teil der Gruppe hat Sprungtechnik trainiert: Markiere ausschließlich diese Teilnehmer.",
    "related": [
      "kids"
    ]
  },
  {
    "id": "kids.stats.sessions",
    "title": "Kindertraining – Statistik: Trainings",
    "purpose": "Einzelne Trainings und Monatsübersicht vergleichen.",
    "steps": [
      "Zeitraum einstellen und **Auswerten** wählen.",
      "Öffne den Reiter Trainings.",
      "Die **Monatsübersicht** fasst Trainings zusammen; unter **Einzelne Trainings** siehst du die Anwesenheit je Termin."
    ],
    "notes": [
      "**CSV ↓** exportiert die gesamte geladene **Statistik**, nicht nur den geöffneten Reiter."
    ],
    "example": "Vergleiche die Teilnehmerzahlen zweier erfasster Trainingstage."
  },
  {
    "id": "kids.stats.athletes",
    "title": "Kindertraining – Statistik: Athleten",
    "purpose": "Teilnahme einzelner Athleten im Zeitraum vergleichen.",
    "steps": [
      "Zeitraum einstellen und **Auswerten** wählen.",
      "Öffne den Reiter Athleten.",
      "**Anwesend / erfasst** zeigt die Teilnahme im Verhältnis zu den erfassten Trainings; die Quote ist keine Aussage über nicht erfasste Termine."
    ],
    "notes": [
      "**CSV ↓** exportiert die gesamte geladene **Statistik**, nicht nur den geöffneten Reiter."
    ],
    "example": "Prüfe, wie häufig ein Athlet im ausgewählten Zeitraum an erfassten Trainings teilgenommen hat."
  },
  {
    "id": "kids.stats.categories",
    "title": "Kindertraining – Statistik: Kategorien",
    "purpose": "Erfasste Trainingskategorien auswerten.",
    "steps": [
      "Zeitraum einstellen und **Auswerten** wählen.",
      "Öffne den Reiter Kategorien.",
      "Die Trainingskategorien zeigen die erfassten Trainingsinhalte im Zeitraum. Fehlende Zuordnungen können die Aussagekraft einschränken."
    ],
    "notes": [
      "**CSV ↓** exportiert die gesamte geladene **Statistik**, nicht nur den geöffneten Reiter."
    ],
    "example": "Prüfe, welche Trainingsinhalte im ausgewählten Zeitraum dokumentiert wurden."
  },
  {
    "id": "kids.stats.coaches",
    "title": "Kindertraining – Statistik: Trainer",
    "purpose": "Erfasste Trainerteilnahmen auswerten.",
    "steps": [
      "Zeitraum einstellen und **Auswerten** wählen.",
      "Öffne den Reiter Trainer.",
      "Die Trainer-Einsätze werden absteigend angezeigt. Die Anzahl bezieht sich auf erfasste Einsätze, nicht auf Arbeitsstunden."
    ],
    "notes": [
      "**CSV ↓** exportiert die gesamte geladene **Statistik**, nicht nur den geöffneten Reiter."
    ],
    "example": "Vergleiche die Anzahl dokumentierter Trainereinsätze im gewählten Zeitraum."
  },
  {
    "id": "u12",
    "title": "U12 – Anwesenheit",
    "purpose": "Tatsächliche Teilnahme und Trainingsinhalte erfassen.",
    "steps": [
      "Trainingstag über Datum, Pfeile oder **Heute** auswählen.",
      "Anwesende Athleten markieren und Anzahl prüfen.",
      "Bis zu fünf Trainingsinhalte erfassen und über **Inhalte zuordnen** den Athleten zuweisen.",
      "Trainer aufklappen, anwesende Trainer markieren und besondere Vorkommnisse notieren.",
      "Speicherstatus vor dem Datumswechsel prüfen; bei Fehler **Erneut versuchen** nutzen.",
      "**Statistik** öffnet die Auswertung."
    ],
    "notes": [
      "Anwesenheit und Trainingsinhalte sind unterschiedliche Angaben: Markiere die Teilnahme und ordne anschließend die tatsächlich absolvierten Inhalte zu."
    ],
    "example": "Markiere die anwesenden Teilnehmer und ordne eine Technikübung nur jenen zu, die sie absolviert haben.",
    "related": [
      "u12.contents",
      "u12.stats.sessions",
      "u12.stats.athletes",
      "u12.stats.categories",
      "u12.stats.coaches"
    ]
  },
  {
    "id": "u12.contents",
    "title": "Trainingsinhalte zuordnen",
    "purpose": "Inhalte den teilnehmenden Kindern zuweisen.",
    "steps": [
      "Erfassten Inhalt auswählen und die zutreffenden Athleten markieren.",
      "Sammelauswahl nur verwenden, wenn der Inhalt tatsächlich für alle gilt.",
      "Mit **Fertig** zurückkehren und Speicherstatus prüfen."
    ],
    "example": "Nur ein Teil der Gruppe hat Sprungtechnik trainiert: Markiere ausschließlich diese Teilnehmer.",
    "related": [
      "u12"
    ]
  },
  {
    "id": "u12.stats.sessions",
    "title": "U12 – Statistik: Trainings",
    "purpose": "Einzelne Trainings und Monatsübersicht vergleichen.",
    "steps": [
      "Zeitraum einstellen und **Auswerten** wählen.",
      "Öffne den Reiter Trainings.",
      "Die **Monatsübersicht** fasst Trainings zusammen; unter **Einzelne Trainings** siehst du die Anwesenheit je Termin."
    ],
    "notes": [
      "**CSV ↓** exportiert die gesamte geladene **Statistik**, nicht nur den geöffneten Reiter."
    ],
    "example": "Vergleiche die Teilnehmerzahlen zweier erfasster Trainingstage."
  },
  {
    "id": "u12.stats.athletes",
    "title": "U12 – Statistik: Athleten",
    "purpose": "Teilnahme einzelner Athleten im Zeitraum vergleichen.",
    "steps": [
      "Zeitraum einstellen und **Auswerten** wählen.",
      "Öffne den Reiter Athleten.",
      "**Anwesend / erfasst** zeigt die Teilnahme im Verhältnis zu den erfassten Trainings; die Quote ist keine Aussage über nicht erfasste Termine."
    ],
    "notes": [
      "**CSV ↓** exportiert die gesamte geladene **Statistik**, nicht nur den geöffneten Reiter."
    ],
    "example": "Prüfe, wie häufig ein Athlet im ausgewählten Zeitraum an erfassten Trainings teilgenommen hat."
  },
  {
    "id": "u12.stats.categories",
    "title": "U12 – Statistik: Kategorien",
    "purpose": "Erfasste Trainingskategorien auswerten.",
    "steps": [
      "Zeitraum einstellen und **Auswerten** wählen.",
      "Öffne den Reiter Kategorien.",
      "Die Trainingskategorien zeigen die erfassten Trainingsinhalte im Zeitraum. Fehlende Zuordnungen können die Aussagekraft einschränken."
    ],
    "notes": [
      "**CSV ↓** exportiert die gesamte geladene **Statistik**, nicht nur den geöffneten Reiter."
    ],
    "example": "Prüfe, welche Trainingsinhalte im ausgewählten Zeitraum dokumentiert wurden."
  },
  {
    "id": "u12.stats.coaches",
    "title": "U12 – Statistik: Trainer",
    "purpose": "Erfasste Trainerteilnahmen auswerten.",
    "steps": [
      "Zeitraum einstellen und **Auswerten** wählen.",
      "Öffne den Reiter Trainer.",
      "Die Trainer-Einsätze werden absteigend angezeigt. Die Anzahl bezieht sich auf erfasste Einsätze, nicht auf Arbeitsstunden."
    ],
    "notes": [
      "**CSV ↓** exportiert die gesamte geladene **Statistik**, nicht nur den geöffneten Reiter."
    ],
    "example": "Vergleiche die Anzahl dokumentierter Trainereinsätze im gewählten Zeitraum."
  },
  {
    "id": "u14",
    "title": "U14 – Anwesenheit",
    "purpose": "Tatsächliche Teilnahme und Trainingsinhalte erfassen.",
    "steps": [
      "Trainingstag über Datum, Pfeile oder **Heute** auswählen.",
      "Anwesende Athleten markieren und Anzahl prüfen.",
      "Bis zu fünf Trainingsinhalte erfassen und über **Inhalte zuordnen** den Athleten zuweisen.",
      "Trainer aufklappen, anwesende Trainer markieren und besondere Vorkommnisse notieren.",
      "Speicherstatus vor dem Datumswechsel prüfen; bei Fehler **Erneut versuchen** nutzen.",
      "**Statistik** öffnet die Auswertung."
    ],
    "notes": [
      "Anwesenheit und Trainingsinhalte sind unterschiedliche Angaben: Markiere die Teilnahme und ordne anschließend die tatsächlich absolvierten Inhalte zu."
    ],
    "example": "Markiere die anwesenden Teilnehmer und ordne eine Technikübung nur jenen zu, die sie absolviert haben.",
    "related": [
      "u14.contents",
      "u14.stats.sessions",
      "u14.stats.athletes",
      "u14.stats.categories",
      "u14.stats.coaches"
    ]
  },
  {
    "id": "u14.contents",
    "title": "Trainingsinhalte zuordnen",
    "purpose": "Inhalte den teilnehmenden Kindern zuweisen.",
    "steps": [
      "Erfassten Inhalt auswählen und die zutreffenden Athleten markieren.",
      "Sammelauswahl nur verwenden, wenn der Inhalt tatsächlich für alle gilt.",
      "Mit **Fertig** zurückkehren und Speicherstatus prüfen."
    ],
    "example": "Nur ein Teil der Gruppe hat Sprungtechnik trainiert: Markiere ausschließlich diese Teilnehmer.",
    "related": [
      "u14"
    ]
  },
  {
    "id": "u14.stats.sessions",
    "title": "U14 – Statistik: Trainings",
    "purpose": "Einzelne Trainings und Monatsübersicht vergleichen.",
    "steps": [
      "Zeitraum einstellen und **Auswerten** wählen.",
      "Öffne den Reiter Trainings.",
      "Die **Monatsübersicht** fasst Trainings zusammen; unter **Einzelne Trainings** siehst du die Anwesenheit je Termin."
    ],
    "notes": [
      "**CSV ↓** exportiert die gesamte geladene **Statistik**, nicht nur den geöffneten Reiter."
    ],
    "example": "Vergleiche die Teilnehmerzahlen zweier erfasster Trainingstage."
  },
  {
    "id": "u14.stats.athletes",
    "title": "U14 – Statistik: Athleten",
    "purpose": "Teilnahme einzelner Athleten im Zeitraum vergleichen.",
    "steps": [
      "Zeitraum einstellen und **Auswerten** wählen.",
      "Öffne den Reiter Athleten.",
      "**Anwesend / erfasst** zeigt die Teilnahme im Verhältnis zu den erfassten Trainings; die Quote ist keine Aussage über nicht erfasste Termine."
    ],
    "notes": [
      "**CSV ↓** exportiert die gesamte geladene **Statistik**, nicht nur den geöffneten Reiter."
    ],
    "example": "Prüfe, wie häufig ein Athlet im ausgewählten Zeitraum an erfassten Trainings teilgenommen hat."
  },
  {
    "id": "u14.stats.categories",
    "title": "U14 – Statistik: Kategorien",
    "purpose": "Erfasste Trainingskategorien auswerten.",
    "steps": [
      "Zeitraum einstellen und **Auswerten** wählen.",
      "Öffne den Reiter Kategorien.",
      "Die Trainingskategorien zeigen die erfassten Trainingsinhalte im Zeitraum. Fehlende Zuordnungen können die Aussagekraft einschränken."
    ],
    "notes": [
      "**CSV ↓** exportiert die gesamte geladene **Statistik**, nicht nur den geöffneten Reiter."
    ],
    "example": "Prüfe, welche Trainingsinhalte im ausgewählten Zeitraum dokumentiert wurden."
  },
  {
    "id": "u14.stats.coaches",
    "title": "U14 – Statistik: Trainer",
    "purpose": "Erfasste Trainerteilnahmen auswerten.",
    "steps": [
      "Zeitraum einstellen und **Auswerten** wählen.",
      "Öffne den Reiter Trainer.",
      "Die Trainer-Einsätze werden absteigend angezeigt. Die Anzahl bezieht sich auf erfasste Einsätze, nicht auf Arbeitsstunden."
    ],
    "notes": [
      "**CSV ↓** exportiert die gesamte geladene **Statistik**, nicht nur den geöffneten Reiter."
    ],
    "example": "Vergleiche die Anzahl dokumentierter Trainereinsätze im gewählten Zeitraum."
  },
  {
    "id": "planning",
    "title": "Trainingsplanung",
    "purpose": "Soll-Training für Gruppen und einzelne Athleten vorbereiten.",
    "steps": [
      "Gruppe oder Athlet wählen und mit den Wochenpfeilen navigieren.",
      "Trainingstag öffnen, Schwerpunkte, Übungen, Blöcke und Notiz ergänzen.",
      "Automatische Speicherung abwarten; bei Fehler **Erneut speichern** verwenden.",
      "**Kopieren nach**, **Übernehmen von** oder **Vorlage übernehmen** für wiederkehrende Inhalte nutzen.",
      "**Dokumentieren** öffnet die Erfassung der tatsächlichen Durchführung."
    ],
    "example": "Plane für Mittwoch einen Sprintschwerpunkt mit Aufwärmübungen und einem Sprintblock.",
    "related": [
      "planning.group",
      "planning.athlete",
      "planning.editor",
      "planning.copy",
      "planning.template",
      "documentation"
    ]
  },
  {
    "id": "planning.group",
    "title": "Planung – Gruppe",
    "purpose": "Gemeinsame Trainingsplanung bearbeiten.",
    "steps": [
      "Gruppe und Woche auswählen.",
      "Tagesplan öffnen und gemeinsame Inhalte erfassen.",
      "Beim Kopieren Zielgruppe und Zieldatum kontrollieren."
    ],
    "example": "Bereite ein gemeinsames Aufwärmprogramm für die Trainingsgruppe vor.",
    "related": [
      "planning"
    ]
  },
  {
    "id": "planning.athlete",
    "title": "Planung – Athlet",
    "purpose": "Individuelle Trainingspläne bearbeiten.",
    "steps": [
      "Athlet über Gruppen- und Athletenauswahl beziehungsweise Filter wählen.",
      "Trainingstag öffnen; mit Athletenpfeilen bei Bedarf wechseln.",
      "Anmeldestatus berücksichtigen, ohne ihn mit tatsächlicher Anwesenheit zu verwechseln.",
      "**Auf Athlet kopieren** verwenden und Ziel vor Bestätigung kontrollieren."
    ],
    "example": "Ergänze für einen einzelnen Athleten ein individuelles Techniktraining.",
    "related": [
      "planning"
    ]
  },
  {
    "id": "planning.editor",
    "title": "Tagesplan bearbeiten",
    "purpose": "Übungen und Blöcke für einen Trainingstag zusammenstellen.",
    "steps": [
      "Schwerpunkt hinzufügen und **+ Übung** oder **+ Block** verwenden.",
      "Katalogeintrag suchen oder freie Übung ohne Katalogbezug erfassen.",
      "Angebotene Planungsparameter und Satzdetails ausfüllen.",
      "Notiz ergänzen; Speicherstatus kontrollieren.",
      "Bei Konflikt aktuellen Stand neu laden und eigene Änderungen prüfen."
    ],
    "notes": [
      "Bei ungespeicherten Änderungen stehen **Speichern & verlassen**, **Änderungen verwerfen** und **Zurück zum Plan** zur Verfügung. Bei einem Speicherfehler bleibt der Entwurf erhalten."
    ],
    "example": "Ergänze unter einem Sprintschwerpunkt eine Übung und trage die für sie vorgesehenen Satzdetails ein.",
    "related": [
      "planning"
    ]
  },
  {
    "id": "planning.copy",
    "title": "Kopieren und Übernehmen",
    "purpose": "Vorhandene Planung wiederverwenden.",
    "steps": [
      "**Kopieren nach** für ein Ziel oder **Übernehmen von** für eine Quelle öffnen.",
      "Gruppe, Athlet und Datum entsprechend dem Dialog auswählen.",
      "Quelle und Ziel kontrollieren, bevor du die Übernahme bestätigst.",
      "Bei **Kopieren nach** Trainingsgruppe und Zieldatum auswählen, gewünschte Athleten markieren und **Auf Athlet kopieren** betätigen. Bestehende Tagespläne werden nicht überschrieben."
    ],
    "example": "Ein bestehender Tagesplan soll für einen weiteren Athleten verwendet werden: Prüfe Quellplan, Zielathlet und Datum vor der Bestätigung.",
    "related": [
      "planning"
    ]
  },
  {
    "id": "planning.template",
    "title": "Vorlagen und Blöcke",
    "purpose": "Wiederverwendbare Trainingsinhalte erstellen.",
    "steps": [
      "**Vorlage übernehmen** oder neue Vorlage anlegen.",
      "Beim Speichern Name, Kategorie, optionale Dauer und Notiz erfassen.",
      "Falls angeboten, Auswahl im Plan durch neuen Block ersetzen nur bewusst aktivieren.",
      "Im Dialog **Als neue Vorlage speichern** auch die Trainingsgruppen festlegen. **Neue Vorlage anlegen** erzeugt immer eine neue Blockvorlage; die Quellvorlage bleibt unverändert."
    ],
    "example": "Ein regelmäßig verwendetes Aufwärmprogramm wird als eigener Trainingsblock gespeichert.",
    "related": [
      "planning"
    ]
  },
  {
    "id": "documentation",
    "title": "Trainingsdokumentation",
    "purpose": "Tatsächliche Durchführung statt Soll-Plan erfassen.",
    "steps": [
      "Gruppe, Athlet und Trainingstag wählen; **Training laden**.",
      "Dokumentation starten und gegebenenfalls Anwesenheit übernehmen.",
      "Durchgeführte Übungen und Blöcke markieren, Ist-Werte und Abweichungen ergänzen.",
      "Weitere Übung über **+ Übung hinzufügen** erfassen; Notiz ergänzen.",
      "**Jetzt speichern** verwenden und Speicherstatus prüfen.",
      "Abschließen nach vollständiger Erfassung; **Wieder öffnen** nur bei entsprechender Berechtigung.",
      "Beim Verlassen mit offenen Änderungen **Speichern & verlassen** oder **Änderungen verwerfen** bewusst auswählen."
    ],
    "notes": [
      "Die Planung beschreibt das vorgesehene Training, die Dokumentation die tatsächliche Durchführung. Abweichungen deshalb in der Doku erfassen."
    ],
    "example": "Geplant waren sechs Läufe, absolviert wurden fünf. Erfasse die tatsächliche Durchführung in der Doku.",
    "related": [
      "planning",
      "exercises"
    ]
  },
  {
    "id": "exercises",
    "title": "Übungskatalog",
    "purpose": "Übungen suchen, pflegen und wiederverwenden.",
    "steps": [
      "Suche und Filter für Kategorie, Schwierigkeit, Favoriten, Status und weitere angebotene Merkmale verwenden.",
      "Übung öffnen oder mit + anlegen.",
      "Details in den Reitern bearbeiten und speichern.",
      "Als Vorlage für einen ähnlichen Eintrag verwenden; nicht mehr benötigte Einträge deaktivieren.",
      "Excel importieren oder exportieren über die vorgesehenen Aktionen."
    ],
    "example": "Filtere nach einer Kategorie, um passende Übungen für einen Trainingsschwerpunkt zu finden.",
    "related": [
      "exercises.options",
      "exchange",
      "blocks"
    ]
  },
  {
    "id": "exercises.base",
    "title": "Übung – Basis",
    "purpose": "Details im Reiter Basis prüfen und pflegen.",
    "steps": [
      "Name, Kategorie, Unterkategorie und weitere angebotene Basismerkmale erfassen.",
      "Material und Schwierigkeit passend auswählen.",
      "Speichere die Änderungen über die Speicherfunktion des Editors."
    ],
    "example": "Eine Sprintübung erhält eine eindeutige Bezeichnung, eine passende Kategorie und das benötigte Material.",
    "related": [
      "exercises"
    ]
  },
  {
    "id": "exercises.instructions",
    "title": "Übung – Anleitung",
    "purpose": "Details im Reiter Anleitung prüfen und pflegen.",
    "steps": [
      "Ausführung und Hinweise verständlich beschreiben.",
      "Speichere die Änderungen über die Speicherfunktion des Editors."
    ],
    "example": "Beschreibe Ausgangsposition, Bewegungsablauf und wichtige Technikhinweise.",
    "related": [
      "exercises"
    ]
  },
  {
    "id": "exercises.groups",
    "title": "Übung – Gruppen",
    "purpose": "Details im Reiter Gruppen prüfen und pflegen.",
    "steps": [
      "Zutreffende Gruppenzuordnungen auswählen.",
      "Speichere die Änderungen über die Speicherfunktion des Editors."
    ],
    "related": [
      "exercises"
    ]
  },
  {
    "id": "exercises.parameters",
    "title": "Übung – Parameter",
    "purpose": "Details im Reiter Parameter prüfen und pflegen.",
    "steps": [
      "Planungsparameter und Einheiten passend zur Übung festlegen.",
      "Speichere die Änderungen über die Speicherfunktion des Editors."
    ],
    "example": "Für eine Laufübung sind beispielsweise Distanz und Wiederholungen sinnvolle Planungsparameter, sofern verfügbar.",
    "related": [
      "exercises"
    ]
  },
  {
    "id": "exercises.similar",
    "title": "Übung – Ähnlich",
    "purpose": "Details im Reiter Ähnlich prüfen und pflegen.",
    "steps": [
      "Ähnliche Einträge prüfen, um unnötige Duplikate zu vermeiden."
    ],
    "related": [
      "exercises"
    ]
  },
  {
    "id": "exercises.usage",
    "title": "Übung – Verwendung",
    "purpose": "Details im Reiter Verwendung prüfen und pflegen.",
    "steps": [
      "Angezeigte Verwendungen prüfen, bevor du einen Eintrag änderst oder deaktivierst."
    ],
    "notes": [
      "Die Verwendungsübersicht dient der Kontrolle; Änderungen an der Übung erfolgen in den dafür vorgesehenen Bearbeitungsreitern."
    ],
    "related": [
      "exercises"
    ]
  },
  {
    "id": "exercises.videos",
    "title": "Übung – Videos",
    "purpose": "Details im Reiter Videos prüfen und pflegen.",
    "steps": [
      "Vorhandene Videolinks prüfen und angebotene Medienfunktionen nutzen.",
      "Speichere die Änderungen über die Speicherfunktion des Editors."
    ],
    "notes": [
      "Private Videos nur mit entsprechender Berechtigung und zulässigem Inhalt hochladen."
    ],
    "related": [
      "exercises"
    ]
  },
  {
    "id": "exercises.detail.base",
    "title": "Übungsinfo im Trainingsblock – Basis",
    "purpose": "Basisinformationen einer Übung ansehen.",
    "steps": [
      "Öffne die Übungsinfo (ⓘ) im Blockeditor und wähle Basis.",
      "Lies Einordnung, Schwierigkeit, Status, Beschreibung und Material, soweit hinterlegt.",
      "Mit X schließt du die Übungsinfo und kehrst zum Blockeditor zurück."
    ],
    "notes": [
      "Die Übungsinfo dient zum Ansehen; hier werden keine Daten bearbeitet."
    ],
    "related": [
      "exercises.base",
      "blocks.base"
    ]
  },
  {
    "id": "exercises.detail.notes",
    "title": "Übungsinfo im Trainingsblock – Hinweise",
    "purpose": "Trainerhinweise und typische Fehler einer Übung nachlesen.",
    "steps": [
      "Wähle Hinweise in der Übungsinfo.",
      "Lies die hinterlegten Trainerhinweise und typischen Fehler. Fehlen Angaben, wird dies angezeigt.",
      "Schließe die Übungsinfo, wenn du zum Blockeditor zurückkehren möchtest."
    ],
    "notes": [
      "Die Übungsinfo dient zum Ansehen; hier werden keine Daten bearbeitet."
    ],
    "related": [
      "exercises.instructions",
      "blocks.notes"
    ]
  },
  {
    "id": "exercises.detail.assignment",
    "title": "Übungsinfo im Trainingsblock – Zuordnung",
    "purpose": "Geeignete Gruppen und ähnliche Übungen ansehen.",
    "steps": [
      "Wähle Zuordnung in der Übungsinfo.",
      "Prüfe die geeigneten Gruppen und ähnlichen Übungen. „Für alle Gruppen“ bedeutet, dass keine Einschränkung auf bestimmte Gruppen hinterlegt ist.",
      "Schließe die Übungsinfo, um zum Blockeditor zurückzukehren."
    ],
    "notes": [
      "Die angezeigte Zuordnung betrifft die Übung, nicht die Gruppenzuordnung des Blocks. Die Übungsinfo dient zum Ansehen."
    ],
    "related": [
      "exercises.groups",
      "exercises.similar",
      "blocks.assignment"
    ]
  },
  {
    "id": "exercises.detail.parameters",
    "title": "Übungsinfo im Trainingsblock – Parameter",
    "purpose": "Katalogdefinitionen der Planungsparameter ansehen.",
    "steps": [
      "Wähle Parameter in der Übungsinfo.",
      "Prüfe die vorhandenen Definitionen: Einheit, Standardwert, Pflichtwert oder optional, Datentyp und gegebenenfalls Grenzen und Schrittweite.",
      "Wenn du konkrete Planungswerte ändern möchtest, kehre zum Blockeditor zurück und nutze die dort verfügbaren Übungsfelder."
    ],
    "notes": [
      "Die Übungsinfo selbst dient nur zum Ansehen der Katalogparameter."
    ],
    "related": [
      "exercises.parameters",
      "blocks.parameters"
    ]
  },
  {
    "id": "exercises.detail.videos",
    "title": "Übungsinfo im Trainingsblock – Videos",
    "purpose": "Vorhandene Videos einer Übung ansehen.",
    "steps": [
      "Wähle Videos in der Übungsinfo.",
      "Öffne einen angezeigten Video-Link oder spiele ein verfügbares privates Video ab.",
      "Wenn kein Video angezeigt wird, beachte den Hinweis auf fehlende oder nicht verfügbare Medien."
    ],
    "notes": [
      "In dieser Übungsinfo werden Videos nur angesehen; hier gibt es keine Upload- oder Bearbeitungsfunktion."
    ],
    "related": [
      "exercises.videos",
      "blocks.videos"
    ]
  },
  {
    "id": "exercises.options",
    "title": "Katalogwerte verwalten",
    "purpose": "Kategorien, Unterkategorien, Material und Planungsparameter pflegen.",
    "steps": [
      "Listentyp auswählen und neuen Eintrag hinzufügen.",
      "Bei Planungsparametern angebotenen Datentyp und Einheit prüfen.",
      "Bestehende Einträge nur mit entsprechender Berechtigung umbenennen, deaktivieren oder ungenutzt löschen."
    ],
    "related": [
      "exercises"
    ]
  },
  {
    "id": "blocks",
    "title": "Trainingsblöcke",
    "purpose": "Mehrere Übungen als wiederverwendbare Einheit verwalten.",
    "steps": [
      "Suche und Filter nach Gruppe, Kategorie, Status und Favoriten verwenden.",
      "Block öffnen oder mit + anlegen; Übungen hinzufügen.",
      "Details speichern, bei Bedarf duplizieren oder als Favorit markieren.",
      "Versionen laden und vergleichen; bei Konflikt aktuellen Stand neu laden.",
      "Unbenutzten Block nur bewusst löschen; sonst deaktivieren."
    ],
    "example": "Stelle mehrere Aufwärmübungen zu einem wiederverwendbaren Block zusammen.",
    "related": [
      "blocks.versions",
      "planning.template"
    ]
  },
  {
    "id": "blocks.base",
    "title": "Trainingsblock – Basis",
    "purpose": "Basisdaten im Blockeditor pflegen.",
    "steps": [
      "Name, Kategorie und angebotene Basisdaten erfassen.",
      "Übungen hinzufügen und Zusammenstellung prüfen.",
      "Änderungen speichern."
    ],
    "related": [
      "blocks",
      "blocks.notes",
      "blocks.assignment",
      "blocks.parameters",
      "blocks.videos",
      "blocks.versions"
    ]
  },
  {
    "id": "blocks.notes",
    "title": "Trainingsblock – Hinweise",
    "purpose": "Notizen im Blockeditor pflegen.",
    "steps": [
      "Hinweise für die Durchführung und Notizen ergänzen.",
      "Änderungen speichern."
    ],
    "example": "Ergänze Hinweise zur Reihenfolge oder zu erforderlichen Pausen.",
    "related": [
      "blocks"
    ]
  },
  {
    "id": "blocks.assignment",
    "title": "Trainingsblock – Zuordnung",
    "purpose": "Trainingsgruppen im Blockeditor zuordnen.",
    "steps": [
      "Passende Gruppen oder generell gültige Zuordnung wählen.",
      "Änderungen speichern."
    ],
    "related": [
      "blocks"
    ]
  },
  {
    "id": "blocks.parameters",
    "title": "Trainingsblock – Parameter",
    "purpose": "Planungswerte für die Übungen im Block pflegen.",
    "steps": [
      "Öffne im Blockeditor den Bereich Übungen.",
      "Prüfe die angebotenen Parameter je Übung und passe die Werte bei Bedarf an.",
      "Speichere den Block, um die Änderungen zu übernehmen."
    ],
    "related": [
      "blocks"
    ]
  },
  {
    "id": "blocks.videos",
    "title": "Trainingsblock – Videos",
    "purpose": "Videos der Übungen eines Trainingsblocks ansehen.",
    "steps": [
      "Öffne die Übungsinfo (ⓘ) einer Übung im Blockeditor.",
      "Wähle Videos und öffne einen vorhandenen Link oder spiele ein verfügbares privates Video ab.",
      "Schließe die Übungsinfo, um zum Blockeditor zurückzukehren."
    ],
    "related": [
      "blocks",
      "exercises.detail.videos"
    ],
    "notes": [
      "Die Übungsinfo dient zum Ansehen, nicht zum Hochladen oder Bearbeiten von Videos."
    ]
  },
  {
    "id": "blocks.versions",
    "title": "Snapshots und Vergleich",
    "purpose": "Gespeicherte Blockversionen nachvollziehen.",
    "steps": [
      "Versionen laden und die gewünschten Stände auswählen.",
      "**Vergleichen** verwenden und Unterschiede prüfen.",
      "Bei paralleler Bearbeitung aktuellen Stand neu laden."
    ],
    "example": "Vergleiche zwei gespeicherte Stände, bevor du weitere Änderungen vornimmst.",
    "related": [
      "blocks"
    ]
  },
  {
    "id": "tools",
    "title": "VideoLab",
    "purpose": "VideoLab mit der Vereins-App verbinden und zu Messungen oder Stammdaten wechseln.",
    "steps": [
      "Über die Startseitenkachel oder unter Mehr den Menüpunkt **VideoLab** öffnen, sofern angezeigt.",
      "**VideoLab verbinden und öffnen** wählen, sofern freigeschaltet.",
      "**Messungen ansehen** öffnet die Statistik, sofern berechtigt.",
      "**VideoLab-Stammdaten** öffnet bei vorhandenem Stammdatenzugriff direkt die Kategorie VideoLab mit Disziplinen, Intervall- und Distanzschemas."
    ],
    "related": [
      "videolab.connection",
      "masterdata.disciplines",
      "timing.stats"
    ]
  },
  {
    "id": "timing.stats",
    "title": "Statistik · Zeitmessung",
    "purpose": "Gespeicherte Messergebnisse ansehen.",
    "steps": [
      "Zeitraum und angebotene Filter für Gruppe, Athlet und Disziplin einstellen.",
      "Messungen ansehen und Zuordnung kontrollieren.",
      "Nur Ergebnisse im gewählten Filterkontext vergleichen."
    ],
    "example": "Vergleiche Sprintmessungen desselben Athleten innerhalb einer Disziplin und eines passenden Zeitraums."
  },
  {
    "id": "countdown",
    "title": "Intervall-Countdown",
    "purpose": "Zeitgesteuerte Trainingsintervalle durchführen.",
    "steps": [
      "Unter Mehr den Menüpunkt **Countdown** öffnen; alternativ auf der Startseite **Countdown öffnen** wählen, sofern freigeschaltet.",
      "Training konfigurieren und die angebotenen Intervallwerte einstellen.",
      "Countdown starten; **Pause** unterbricht, **Stop** beendet und **Reset** setzt zurück.",
      "Vor dem Training Einstellungen und gegebenenfalls Vollbildanzeige prüfen."
    ],
    "example": "Prüfe die Zeitvorgaben vor Beginn eines Intervalltrainings."
  },
  {
    "id": "countdown.settings",
    "title": "Countdown-Einstellungen",
    "purpose": "Ablauf des Intervalltrainings konfigurieren.",
    "steps": [
      "Einstellungsfenster öffnen und angebotene Zeit- und Wiederholungswerte eingeben.",
      "Konfiguration prüfen, bevor der Countdown gestartet wird."
    ],
    "related": [
      "countdown"
    ]
  },
  {
    "id": "calendar",
    "title": "Trainingskalender",
    "purpose": "Regelmäßige Trainingstage und abweichende Termine verwalten.",
    "steps": [
      "Berechtigte Gruppe auswählen und regelmäßige Trainingstage festlegen.",
      "Trainingstage speichern.",
      "Einzeltermin für Zusatztraining, **Absage** oder andere angebotene Abweichung erfassen und speichern.",
      "Anmeldeschluss und Hinweise entsprechend der Gruppeneinstellung prüfen."
    ],
    "example": "Erfasse eine einmalige Trainingsabsage getrennt von den regelmäßigen Trainingstagen.",
    "related": [
      "calendar.deadline",
      "registration"
    ]
  },
  {
    "id": "calendar.deadline",
    "title": "Anmeldeschluss",
    "purpose": "Zeitliche Regeln der Anmeldung einstellen.",
    "steps": [
      "**Anmeldeschluss verwenden** aktivieren, wenn die Gruppe eine Frist benötigt.",
      "Angebotene Frist und Verhalten nach Fristablauf auswählen.",
      "Speichern und Auswirkungen auf die Trainingsanmeldung prüfen."
    ],
    "example": "Prüfe vor Einführung einer Anmeldefrist, ob das gewünschte Verhalten nach Fristablauf eingestellt ist.",
    "related": [
      "calendar"
    ]
  },
  {
    "id": "people.contacts",
    "title": "Kontaktpersonen",
    "purpose": "Kontaktdaten zu einer Person verwalten.",
    "steps": [
      "Person öffnen und Kontaktperson hinzufügen.",
      "Nur erforderliche Kontaktdaten erfassen und Zuordnung speichern."
    ],
    "notes": [
      "Kontaktdaten vertraulich behandeln."
    ]
  },
  {
    "id": "people.assignment",
    "title": "Personen zuordnen",
    "purpose": "Athleten und Trainer einer Gruppe zuweisen.",
    "steps": [
      "Gruppe oder Person öffnen und Zuordnung anlegen.",
      "Zutreffende Person beziehungsweise Gruppe wählen und Zuordnung speichern."
    ]
  },
  {
    "id": "exchange",
    "title": "Import und Export",
    "purpose": "Daten kontrolliert über Dateien austauschen.",
    "steps": [
      "Vorlage herunterladen, sofern angeboten, und vorgegebene Spalten verwenden.",
      "Datei auswählen und Import prüfen.",
      "Vorschau, Fehler und Zuordnungen kontrollieren; erst dann Import anwenden.",
      "Protokoll herunterladen, sofern angeboten.",
      "Beim Export aktive Filter und Umfang prüfen; personenbezogene Dateien geschützt aufbewahren."
    ],
    "example": "Exportiere zunächst die benötigten Daten und prüfe vor einem Import die Spalten der vorgesehenen Vorlage.",
    "related": [
      "masterdata",
      "exercises"
    ]
  },
  {
    "id": "admin.review",
    "title": "Offene Aufgaben",
    "purpose": "Neue Katalogwerte administrativ prüfen.",
    "steps": [
      "Vorschlag öffnen und fachlich prüfen.",
      "Bestätigen, umbenennen oder mit einem bestehenden Wert zusammenführen, soweit angeboten.",
      "Nicht verwendete Vorschläge bei Bedarf ablehnen.",
      "Vor Änderungen mögliche bestehende Verwendungen beachten."
    ],
    "example": "Ein neu vorgeschlagener Materialname bezeichnet dasselbe Material wie ein vorhandener Wert: Prüfe, ob Zusammenführen sinnvoll ist.",
    "related": [
      "masterdata.options",
      "masterdata.disciplines"
    ]
  },
  {
    "id": "videolab.connection",
    "title": "VideoLab verbinden",
    "purpose": "VideoLab aus der ULC Linz App öffnen.",
    "steps": [
      "Über die Startseitenkachel oder unter Mehr den Menüpunkt **VideoLab** öffnen und **VideoLab verbinden und öffnen** wählen, sofern freigeschaltet.",
      "Die Vereinsverbindung ist 24 Stunden gültig. Bei einem Verbindungsfehler die angezeigte Meldung beachten."
    ],
    "notes": [
      "Die interne Bedienung von VideoLab wird in dessen eigener Hilfe beschrieben, sobald diese verfügbar ist."
    ]
  },
  {
    "id": "diagnostics",
    "title": "Verbindung und Ladezeiten",
    "purpose": "Speicher- und Verbindungsprobleme erkennen.",
    "steps": [
      "Bei unterbrochener Verbindung Speicherstatus prüfen und Verbindung wiederherstellen.",
      "Angebotene Wiederholung oder **Server prüfen** verwenden.",
      "**Ladezeiten anzeigen** öffnet lokale Diagnosewerte in Millisekunden.",
      "Werte kopieren, wenn sie für die Fehleranalyse benötigt werden; keine vertraulichen Daten weitergeben."
    ],
    "example": "Bei einem Speicherfehler zuerst die Verbindung und den Speicherstatus prüfen, bevor du die Seite verlässt.",
    "related": [
      "account"
    ]
  },
  {
    "id": "account",
    "title": "Konto und Zugang",
    "purpose": "Eigenen Zugang verwalten.",
    "steps": [
      "Passwort ändern über die angebotene Kontofunktion.",
      "Bei temporärem Passwort den verlangten Passwortwechsel durchführen.",
      "**Abmelden / Benutzer wechseln** verwenden, bevor eine andere Person das Gerät nutzt.",
      "**App installieren** nutzen, sofern das Gerät und der Browser diese Funktion anbieten."
    ]
  },
  {
    "id": "privacy",
    "title": "Datenschutzinformation",
    "purpose": "Informationen zur Verarbeitung personenbezogener Daten lesen.",
    "steps": [
      "Datenschutzinformation öffnen und Angaben zu Verantwortlichem, Zwecken, Daten, Rechtsgrundlagen, Empfängern und Speicherdauer lesen.",
      "Bei Fragen zu Betroffenenrechten die dort genannten Kontaktmöglichkeiten verwenden."
    ]
  }
];
