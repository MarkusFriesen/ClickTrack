import type { Messages } from '../en';
import { changes } from './changes';
import { editor } from './editor';
import { general } from './general';
import { playing } from './playing';
import { recorder } from './recorder';

/** The German texts. */
export const de: Messages = { ...general, ...playing, ...editor, ...recorder, ...changes };
