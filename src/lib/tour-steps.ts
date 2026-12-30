import type { TourName } from './client/tour';
import type { MessageKey } from './i18n';

export interface TourStep {
  title: MessageKey;
  text: MessageKey;
  /** A picture above the text: a finger sliding sideways. */
  picture?: 'swipe';
  /** What the step points at: the first of these that is on screen. Without any the step is left out. */
  at?: string[];
  /** What the step says instead where this is on screen. */
  instead?: { at: string; title?: MessageKey; text: MessageKey };
  /** Where the text goes if there is room; else, and by default, below or above. */
  side?: 'top';
  /** The person may use it during this step. */
  usable?: boolean;
}

const at = (name: string) => `[data-tour="${name}"]`;

/** `ready`: what has to be on screen before the tour of this screen begins. */
export const TOURS: Record<TourName, { ready: string; steps: TourStep[] }> = {
  home: {
    ready: `${at('services')} > *, .page > .empty`,
    steps: [
      { title: 'tour_home_welcome', text: 'tour_home_welcome_text' },
      {
        title: 'events_title',
        text: 'tour_home_services_text',
        at: [`${at('services')} > *`],
        instead: { at: `${at('services')}[data-hub]`, text: 'tour_home_services_hub_text' },
      },
      { title: 'tour_home_filter', text: 'tour_home_filter_text', at: [at('filter')] },
      { title: 'free_title', text: 'tour_home_free_text', at: [at('free')] },
      { title: 'backup_link', text: 'tour_home_backup_text', at: [at('backup')] },
      { title: 'tour', text: 'tour_home_again_text', at: [at('help')] },
    ],
  },
  stage: {
    ready: `${at('setlist')} .song-row`,
    steps: [
      { title: 'setlist', text: 'tour_stage_setlist_text', at: [`${at('setlist')} .song-row`] },
      { title: 'tour_play', text: 'tour_stage_play_text', at: [at('play')], usable: true },
      { title: 'sections', text: 'tour_stage_sections_text', at: [at('sections')], side: 'top' },
      { title: 'tour_beats', text: 'tour_beats_text', at: [at('beats')] },
      { title: 'slideTempo', text: 'tour_swipe_text', at: [at('beats')], picture: 'swipe' },
      { title: 'tour_stage_tempo', text: 'tour_stage_tempo_text', at: [at('tempo')] },
      {
        title: 'tour_stage_switches',
        text: 'tour_stage_switches_text',
        at: [at('switches')],
        instead: { at: at('beamer'), title: 'tour_stage_switches_beamer', text: 'tour_stage_switches_beamer_text' },
      },
      {
        title: 'menu',
        text: 'tour_stage_menu_text',
        at: [at('menu')],
        instead: { at: `${at('menu')}[data-edit]`, text: 'tour_stage_menu_edit_text' },
      },
    ],
  },
  editor: {
    ready: at('song-tempo'),
    steps: [
      { title: 'tour_tempo', text: 'tour_editor_tempo_text', at: [at('song-tempo')] },
      { title: 'gen_run', text: 'tour_editor_generate_text', at: [at('generate')] },
      { title: 'rec_button', text: 'tour_editor_record_text', at: [at('record')] },
      { title: 'tour_editor_check', text: 'tour_editor_check_text', at: [`${at('rows')} > tr`, at('add-section')] },
      { title: 'save', text: 'tour_editor_save_text', at: [at('save')] },
    ],
  },
  recorder: {
    ready: at('rec-mode'),
    steps: [
      { title: 'tour_tempo', text: 'tour_rec_tempo_text', at: [at('set-tempo')] },
      { title: 'tour_rec_start', text: 'tour_rec_start_text', at: [at('rec-mode')], side: 'top' },
      { title: 'sections', text: 'tour_rec_sections_text', at: [at('cue-grid')] },
      { title: 'rec_done', text: 'tour_rec_done_text', at: [at('rec-button')] },
    ],
  },
  free: {
    ready: at('cue-grid'),
    steps: [
      { title: 'tour_tempo', text: 'tour_free_tempo_text', at: [at('set-tempo')] },
      { title: 'tour_beats', text: 'tour_beats_text', at: [at('beats')] },
      { title: 'sections', text: 'tour_free_sections_text', at: [at('cue-grid')] },
    ],
  },
  backup: {
    ready: at('saved'),
    steps: [
      { title: 'backup_section', text: 'tour_backup_actions_text', at: [at('backup-actions')] },
      { title: 'backup_title', text: 'tour_backup_list_text', at: [`${at('saved')} > *`] },
    ],
  },
};
