import { changes } from './changes';
import { editor } from './editor';
import { general } from './general';
import { playing } from './playing';
import { recorder } from './recorder';

/** The English texts: the base, every other language has the same keys. */
export const en = { ...general, ...playing, ...editor, ...recorder, ...changes };

export type Messages = Record<keyof typeof en, string>;
