---
version: 1
slug: "src-components-backup-backup-tsx"
primary_target: "src/components/backup/Backup.tsx"
related_targets: ["src/components/events/BackupLink.tsx"]
---

# Surface: all clicktracks and their backup (#/backup)

Mode: Operate. Used seldom, by a ChurchTools administrator or whoever manages all songs; phone or laptop, not on stage.

Job: see which songs already have a clicktrack, and open one to edit it; download them all as one zip; after a loss, restore a zip without harming newer work.

Constraints: established world, DESIGN.md unchanged; existing plates, rows, buttons and banners only; English and German; needs the network. Hidden from everyone without the right, which the server checks.

## Direction contract

THESIS: The hymn board of every song that is ready to play, with its spare set of plates kept in one file. It refuses the admin dashboard: no cards, no statistics, no modal wizard.

OWN-WORLD: Oak ground, board tone for the restore choice, enamel plates for every count, tempo and meter; the 3px brass rail divides the actions from the board of songs, as on stage.

STORY: The person sees how many songs have a clicktrack, downloads the backup in one tap, and finds any song below. After a loss they pick the zip, read what is missing, different and the same, and only then decide.

FIRST VIEWPORT: Phone 390x844. Top bar with back and the wordmark; "Clicktracks" 40px condensed; an enamel plate with the number of songs; "Download backup" (enamel) and "Restore backup" (outline) at the top; one hint; brass rail; search field; the first song rows with tempo and meter plates.

FORM: Actions above the board, chosen by the user over fixed bottom actions; seed: none (pinned) "Actions, then list"; "consider and respect our current design langauge". Restoring opens in place under the buttons, never over the page.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
