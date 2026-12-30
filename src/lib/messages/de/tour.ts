// German texts: the guided tour.

import type { tour as en } from '../en/tour';

export const tour: Record<keyof typeof en, string> = {
  tour: 'Rundgang',
  tour_next: 'Weiter',
  tour_done: 'Fertig',
  tour_skip: 'Überspringen',
  tour_play: 'Start',
  tour_beats: 'Schläge',
  tour_beats_text: 'Tippe einen Schlag an, um ihn zu betonen oder stumm zu schalten.',
  tour_swipe_text:
    'Wische seitlich über die Schläge, während der Klick läuft: nach rechts schneller, nach links langsamer.',
  tour_tempo: 'Tempo',
  // Gottesdienste
  tour_home_welcome: 'Willkommen bei ClickTrack',
  tour_home_welcome_text: 'Ein kurzer Rundgang. Jede Seite zeigt dir beim ersten Öffnen, was sie kann.',
  tour_home_services_text: 'Öffne einen Gottesdienst einmal mit Netz. Danach läuft er auch ohne.',
  tour_home_services_hub_text:
    'Die Gottesdienste auf dem Computer der Gemeinde. Lass ClickTrack im Gottesdienst offen: Zum erneuten Öffnen braucht es diesen Computer.',
  tour_home_filter: 'Tage und Wochen',
  tour_home_filter_text: 'Wähle, welche Wochentage hier stehen und wie viele Wochen im Voraus.',
  tour_home_free_text: 'Ein Klick ohne Lied. Die Teile sagst du von Hand an.',
  tour_home_backup_text: 'Alle Lieder mit Clicktrack: einzeln bearbeiten oder zusammen in einer Datei sichern.',
  tour_home_again_text: 'Hier startest du den Rundgang jederzeit neu.',
  // Bühne
  tour_stage_setlist_text:
    'Tippe ein Lied an, um es zu wählen. Läuft gerade ein anderes, startet es nach dem laufenden Takt; nochmal tippen bricht ab.',
  tour_stage_play_text: 'Der Einzähler beginnt mit der letzten Zahl. So hörst du, wie lang der Takt ist: 4 2 3 4.',
  tour_stage_sections_text:
    'Vor dem Start: tippe an, wo das Lied beginnt. Während es läuft: der Teil wird angesagt und beginnt einen Takt später.',
  tour_stage_tempo: 'Tempo für diesen Gottesdienst',
  tour_stage_tempo_text: 'Tippe die Zahl an, um es zu ändern. Nur für diesen Gottesdienst, nur auf diesem Gerät.',
  tour_stage_switches: 'Achtel und Endlos',
  tour_stage_switches_text:
    'Die Note fügt bei diesem Lied die Achtel zwischen den Schlägen hinzu. Die Schleife lässt den Klick weiterlaufen, ohne Ansagen und ohne Ende.',
  tour_stage_switches_beamer: 'Achtel, Endlos, Beamer',
  tour_stage_switches_beamer_text:
    'Die Note fügt bei diesem Lied die Achtel zwischen den Schlägen hinzu. Die Schleife lässt den Klick weiterlaufen, ohne Ansagen und ohne Ende. Der Bildschirm zeigt den Text jedes Teils auf einem Beamer, der als zweiter Bildschirm angeschlossen ist.',
  tour_stage_menu_text: 'Einzähler, Ansagen, eigene Stimmaufnahmen und Sprache.',
  tour_stage_menu_edit_text:
    'Den Track des Liedes bearbeiten oder aufnehmen. Dazu Einzähler, Ansagen, eigene Stimmaufnahmen und Sprache.',
  // Editor
  tour_editor_tempo_text: 'Im 6/8, 9/8 und 12/8 zählt das Tempo Achtel, wie in den meisten Metronom-Apps.',
  tour_editor_generate_text:
    'Der Liedtext gibt die Reihenfolge, ein YouTube-Transkript die Taktzahlen. Das Tempo muss gleichmäßig sein.',
  tour_editor_record_text: 'Oder tippe die Teile selbst mit, während du das Lied hörst.',
  tour_editor_check: 'Takte prüfen',
  tour_editor_check_text:
    'Korrigiere Takte und Reihenfolge von Hand. Zahlen mit „geschätzt“ oder „abgeleitet“ solltest du prüfen.',
  tour_editor_save_text: 'Gespeichert ist der Track für das ganze Team da.',
  // Aufnahme
  tour_rec_tempo_text: 'Eintippen, schrittweise ändern oder zum Lied mittippen.',
  tour_rec_start: 'So geht es los',
  tour_rec_start_text: '„Auf die Eins“: drück Start genau auf den ersten Schlag. „Mit Einzähler“: du wirst eingezählt.',
  tour_rec_sections_text: 'Wähle den ersten Teil. Tippe dann jeden neuen Teil an, sobald er beginnt.',
  tour_rec_done_text:
    'Drück am Ende des Liedes noch einmal und prüfe die Takte im Editor. Bis dahin bleibt die Aufnahme auf diesem Gerät.',
  // Freies Spielen
  tour_free_tempo_text: 'Eintippen, schrittweise ändern oder mittippen.',
  tour_free_sections_text:
    'Tippe einen Teil an, während der Klick läuft: er wird angesagt und beginnt einen Takt später.',
  // Clicktracks und Backup
  tour_backup_actions_text:
    'Eine Zip-Datei mit allen Clicktracks. Bewahre sie nicht auf dem ClickTrack-Server auf. Vor dem Wiederherstellen siehst du, was sich ändern würde.',
  tour_backup_list_text: 'Tippe ein Lied an, um seinen Clicktrack zu bearbeiten.',
};
