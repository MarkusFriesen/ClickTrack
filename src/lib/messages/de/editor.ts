// German texts: the track editor and the generator.

import type { editor as en } from '../en/editor';

export const editor: Record<keyof typeof en, string> = {
  editor_track: 'Track',
  tempo: 'Tempo (BPM)',
  meter_simple: 'Im {meter}-Takt zählt das Tempo Viertel, {beats} Schläge pro Takt.',
  meter_compound:
    'Im {meter}-Takt zählt das Tempo Achtel (wie in den meisten Metronom-Apps). Alle {clicks} Achtel klicken gleich, nur das erste ist betont.',
  meter_compound_off:
    'Im {meter}-Takt zählt das Tempo Achtel (wie in den meisten Metronom-Apps). Ohne Achtel klicken nur die {beats} Hauptschläge (jedes dritte Achtel).',
  eighths_song: 'Achtel für dieses Lied (wird sofort gespeichert)',
  ct_has: 'ChurchTools: {bpm} BPM, {meter}.',
  source_saved: 'Gespeichert von {who} am {date}.',
  source_ct:
    'Noch nicht gespeichert: Tempo und Takt kommen aus ChurchTools. Teile gibt es erst, wenn du sie erzeugst, aufnimmst oder von Hand einträgst.',
  source_other:
    'Dieser Track wurde für ein anderes Arrangement des Liedes gespeichert und gilt hier, bis du einen eigenen speicherst. Prüfen und speichern, damit er für dieses Arrangement erhalten bleibt.',
  source_empty: 'Über dieses Lied ist noch nichts bekannt. Trage das Tempo ein und erzeuge oder ergänze die Teile.',
  col_section: 'Teil',
  col_number: 'Nr.',
  col_bars: 'Takte',
  col_actions: 'Aktionen',
  bars_less: 'Ein Takt weniger',
  bars_more: 'Ein Takt mehr',
  move_up: 'Nach oben',
  move_down: 'Nach unten',
  addSection: 'Teil hinzufügen',
  sections_empty:
    'Noch keine Teile. Erzeuge sie aus dem Liedtext oder füge sie von Hand hinzu. Ohne Teile gespeichert, spielt das Lied als reiner Klick in diesem Tempo.',
  preview: 'Probehören',
  preview_from: 'Probehören ab {name}',
  reset: 'Gespeicherten Track entfernen (wieder ChurchTools-Daten nutzen)',
  reset_confirm: 'Den gespeicherten Track dieses Liedes entfernen? Dann gelten wieder die Daten aus ChurchTools.',
  undo_deleted: 'Track von „{title}“ gelöscht.',
  undo: 'Rückgängig',
  undo_replaced:
    'Für dieses Lied wurde inzwischen ein neuer Track gespeichert. Der gelöschte wurde nicht zurückgeholt.',
  undo_gone: 'Der gelöschte Track ist nicht mehr in der Sicherung.',
  edit_notAllowed:
    'Nur wer in ChurchTools Dateien zu diesem Lied hochladen darf, kann seinen Track anlegen oder ändern.',
  discard_confirm: 'Ohne Speichern verlassen?',
  save_failed: 'Speichern fehlgeschlagen.',
  conf_measured: 'gemessen',
  conf_inferred: 'abgeleitet',
  conf_guessed: 'geschätzt',
  conf_measured_hint: 'Anfang und Ende wurden im Transkript gefunden.',
  conf_inferred_hint: 'Nur teilweise gefunden; der Rest wurde nach Zeilenzahl verteilt. Bitte prüfen.',
  conf_guessed_hint: 'Aus der Zahl der Textzeilen geschätzt. Bitte prüfen.',
  gen_title: 'Aus Liedtext und Aufnahme erzeugen',
  gen_intro:
    'Die Reihenfolge kommt aus dem Liedtext. Die Taktzahlen kommen daher, wann jeder Teil in der Aufnahme beginnt, gelesen aus ihrem Transkript. Jede Zahl zeigt, wie sicher sie ist.',
  gen_lyrics: 'Liedtext mit Teil-Überschriften',
  gen_lyrics_ph: '[Strophe 1]\nErste Zeile\nZweite Zeile\n\n[Refrain]\n…',
  gen_lyrics_from:
    'Aus {file} in ChurchTools übernommen, in der gesungenen Reihenfolge. Überschriften vor dem Erzeugen anpassen (z. B. einen Pre-Chorus von der Strophe abtrennen).',
  gen_lyrics_load: 'Text aus ChurchTools laden',
  gen_lyrics_replace: 'Deinen bearbeiteten Text durch den Text aus ChurchTools ersetzen?',
  gen_lyrics_failed:
    'In ChurchTools gibt es eine SongBeamer-Datei zu diesem Lied, sie konnte aber nicht geladen werden. Erneut versuchen oder den Liedtext mit Überschriften wie [Strophe 1] einfügen.',
  gen_lyrics_none:
    'Keine SongBeamer-Datei in ChurchTools. Füge den Liedtext mit Überschriften wie [Strophe 1], Refrain: oder Verse 2 ein. Akkordzeilen werden ignoriert.',
  gen_recording: 'Aufnahme',
  gen_noLink: 'In ChurchTools ist keine Aufnahme verlinkt.',
  gen_transcript: 'Transkript (optional)',
  gen_transcript_help:
    'Auf YouTube das Video öffnen, „…“ → „Transkript anzeigen“, alle Zeilen mit Zeiten markieren und kopieren, dann „Transkript einfügen“ tippen. Es wird kein Audio heruntergeladen.',
  gen_openVideo: 'Video öffnen',
  gen_paste: 'Transkript einfügen',
  gen_paste_done: 'Transkript eingefügt: {count} Zeilen mit Zeit. Jetzt „Teile erzeugen“ tippen.',
  gen_paste_none:
    'In der Zwischenablage ist kein Transkript mit Zeiten. Auf YouTube „Transkript anzeigen“ öffnen, alle Zeilen kopieren und noch einmal tippen.',
  gen_paste_blocked: 'Der Browser erlaubt das Einfügen hier nicht. Lange in das Feld tippen und „Einfügen“ wählen.',
  gen_downbeat: 'Takt 1 beginnt bei',
  gen_end: 'Lied endet bei',
  gen_barsPerLine: 'Takte pro Zeile (ohne Zeiten)',
  gen_run: 'Teile erzeugen',
  gen_undo: 'Rückgängig',
  gen_done: '{count} Teile, {measured} davon aus dem Transkript gemessen.',
  gen_matched_one: '{count} Teil im Transkript gefunden',
  gen_matched_other: '{count} Teile im Transkript gefunden',
  warn_noTranscript: 'Ohne Transkript sind alle Taktzahlen aus der Zeilenzahl geschätzt.',
  warn_noMatches: 'Keine Liedzeile wurde im Transkript gefunden. Ist es dasselbe Lied in derselben Sprache?',
  warn_splitInferred:
    'Einige Teile fehlten im Transkript (oft der laute Mittelteil). Ihre Takte wurden nach Zeilenzahl verteilt.',
  warn_endUnknown:
    'Das Ende des letzten Teils ist unbekannt. Trage „Lied endet bei“ ein oder korrigiere die Takte von Hand.',
  warn_orderMismatch: 'Die Reihenfolge im Transkript passt nicht zum Liedtext. Bitte die Reihenfolge prüfen.',
  warn_timingOnly:
    'Die Wörter im Transkript passen nicht zum Liedtext (andere Sprache?). Die Teile wurden nach Zeit, Pausen und wiederholten Refrains gesetzt: bitte jede Zahl prüfen.',
  warn_extraRepeat:
    'Im Video wird ein Refrain öfter gesungen, als der Liedtext ihn aufführt. Die Wiederholung wurde als eigener Teil eingefügt: lösche ihn, wenn ihr ihn nicht singt.',
  limits_title: 'Was das kann und was nicht',
  limits_1:
    'Es braucht ein gleichmäßiges Tempo: eine Aufnahme, die schneller oder langsamer wird, ergibt falsche Zahlen.',
  limits_2:
    'Instrumentale Teile haben keine Worte: Intro, Zwischenspiele und Schluss werden nur zwischen gesungenen Zeilen gemessen oder geschätzt.',
  limits_3:
    'Automatische Untertitel sind in lauten Stellen unzuverlässig; Sänger beginnen oft mit einem Auftakt kurz vor dem Taktstrich (es wird auf den nächsten Takt gerundet).',
  limits_4:
    'Teile, die das Leadsheet nicht benennt (etwa ein Pre-Chorus innerhalb der Strophe), müssen in den Überschriften ergänzt werden. Immer einmal durchhören und von Hand korrigieren.',
};
