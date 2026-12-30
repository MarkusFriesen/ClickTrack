import { backup } from './backup';
import { changes } from './changes';
import { editor } from './editor';
import { general } from './general';
import { playing } from './playing';
import { recorder } from './recorder';
import { tour } from './tour';

/** The English texts: the base, every other language has the same keys. */
export const en = { ...general, ...playing, ...editor, ...recorder, ...changes, ...backup, ...tour };

export type Messages = Record<keyof typeof en, string>;
