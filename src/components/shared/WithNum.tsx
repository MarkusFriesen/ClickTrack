import type { ReactNode } from 'react';

/** Stands in for the number when the phrase is translated: t('key', { count: NUM_MARK }). */
export const NUM_MARK = '\u0001';

/** A translated phrase with one value set as a numeral (Barlow Condensed) where NUM_MARK was. */
export function WithNum({ text, children }: { text: string; children: ReactNode }) {
  const [before, after = ''] = text.split(NUM_MARK);
  return (
    <>
      {before}
      <span className="num">{children}</span>
      {after}
    </>
  );
}
