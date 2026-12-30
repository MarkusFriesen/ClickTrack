// German texts: all clicktracks and their backup.

import type { backup as en } from '../en/backup';

export const backup: Record<keyof typeof en, string> = {
  backup_link: 'Clicktracks und Backup',
  backup_title: 'Clicktracks',
  backup_songs_one: 'Lied hat einen Clicktrack',
  backup_songs_other: 'Lieder haben einen Clicktrack',
  backup_tracks: '{count}\u00a0Clicktracks',
  backup_section: 'Backup',
  backup_download: 'Backup herunterladen',
  backup_restore: 'Backup wiederherstellen',
  backup_other: 'Andere Datei wählen',
  backup_notAllowed:
    'Diese Seite ist nur für ChurchTools-Administratoren und alle, die Lieder in jeder Liedkategorie bearbeiten dürfen.',
  // Wiederherstellen
  backup_from: 'Backup vom {date}',
  backup_missing_one: 'Clicktrack fehlt hier',
  backup_missing_other: 'Clicktracks fehlen hier',
  backup_changed_one: 'Clicktrack ist hier anders',
  backup_changed_other: 'Clicktracks sind hier anders',
  backup_same_one: 'Clicktrack ist hier gleich',
  backup_same_other: 'Clicktracks sind hier gleich',
  backup_settings_one: 'Lied hat hier keine oder andere Einstellungen',
  backup_settings_other: 'Lieder haben hier keine oder andere Einstellungen',
  backup_settings_what: 'Achtel, Klickmuster, Einzähler',
  backup_newer_one:
    '{count} Clicktrack wurde hier nach diesem Backup gespeichert. Beim Ersetzen geht diese neuere Version verloren.',
  backup_newer_other:
    '{count} Clicktracks wurden hier nach diesem Backup gespeichert. Beim Ersetzen gehen diese neueren Versionen verloren.',
  backup_damaged_one: '{count} Eintrag dieses Backups ist beschädigt und wird ausgelassen.',
  backup_damaged_other: '{count} Einträge dieses Backups sind beschädigt und werden ausgelassen.',
  backup_replace_hint:
    'Ersetzen überschreibt die Version hier. Clicktracks, die nicht im Backup sind, bleiben, wie sie sind.',
  backup_nothing: 'Alles aus diesem Backup ist schon hier. Es gibt nichts wiederherzustellen.',
  backup_nothing_else: 'Alles andere aus diesem Backup ist schon hier. Es gibt nichts wiederherzustellen.',
  backup_take_missing: 'Fehlende Clicktracks wiederherstellen',
  backup_take_missing_settings: 'Fehlende Einstellungen wiederherstellen',
  backup_take_missing_both: 'Alles Fehlende wiederherstellen',
  backup_take_all: 'Fehlende wiederherstellen, andere ersetzen',
  backup_take_all_settings: 'Fehlende wiederherstellen, Einstellungen ersetzen',
  backup_take_changed: 'Andere Clicktracks ersetzen',
  backup_take_changed_settings: 'Andere Einstellungen ersetzen',
  backup_take_changed_both: 'Alles Abweichende ersetzen',
  backup_cancel: 'Abbrechen',
  backup_done: 'Backup wiederhergestellt.',
  backup_done_back_one: '{count} fehlender Clicktrack ist wieder da.',
  backup_done_back_other: '{count} fehlende Clicktracks sind wieder da.',
  backup_done_replaced_one: '{count} Clicktrack ersetzt.',
  backup_done_replaced_other: '{count} Clicktracks ersetzt.',
  backup_done_settings_one: 'Einstellungen von {count} Lied wiederhergestellt.',
  backup_done_settings_other: 'Einstellungen von {count} Liedern wiederhergestellt.',
  backup_unreadable:
    'Diese Datei ist kein ClickTrack-Backup oder sie ist beschädigt. Wähle die Zip-Datei, die du hier heruntergeladen hast.',
  backup_tooLarge:
    'Diese Datei ist zu groß für ein ClickTrack-Backup. Wähle die Zip-Datei, die du hier heruntergeladen hast.',
  // die Liste
  backup_search: 'Lieder suchen',
  backup_edit_locked: 'Lieder, die du in ChurchTools nicht bearbeiten darfst, lassen sich nicht öffnen.',
  backup_song_gone: 'Dieses Lied gibt es in ChurchTools nicht mehr, oder du darfst es nicht sehen.',
  backup_song_failed: 'Das Lied konnte nicht geladen werden.',
  backup_noMatch: 'Kein Lied passt zu „{query}“.',
  backup_empty:
    'Noch kein Lied hat einen Clicktrack. Lege einen im Track-Editor eines Gottesdienstes an oder stelle ein Backup wieder her.',
  backup_list_failed: 'Die Clicktracks konnten nicht geladen werden.',
  backup_noTitle: 'Lied {id}',
  backup_noName: 'Kein Name aus ChurchTools',
};
