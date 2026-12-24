'use client';

import { BeatPlates } from '@/components/shared/BeatPlates';
import { IconBack } from '@/components/shared/Icons';
import { deleteDraft, requestApply } from '@/lib/client/recordDraft';
import { useKeys } from '@/lib/client/useKeys';
import { useI18n } from '@/lib/i18n';
import { go } from '@/lib/routes';
import { SECTION_KINDS } from '@/lib/track';
import type { SetlistSong } from '@/lib/types';
import { RecorderActions } from './RecorderActions';
import { RecorderCapture } from './RecorderCapture';
import { RecorderCueGrid } from './RecorderCueGrid';
import { RecorderFix } from './RecorderFix';
import { RecorderHeading } from './RecorderHeading';
import { RecorderResult } from './RecorderResult';
import { RecorderSetup } from './RecorderSetup';
import { RecorderSign } from './RecorderSign';
import { RecorderStrip } from './RecorderStrip';
import { RecorderTransport } from './RecorderTransport';
import { useRecorder } from './useRecorder';

export function RecorderScreen({ eventId, index, song }: { eventId: number; index: number; song: SetlistSong }) {
  const { t } = useI18n();
  const recorder = useRecorder(song);
  const { phase, live, result } = recorder;

  const leave = () => {
    if (phase === 'live' && !window.confirm(t('rec_leave_confirm'))) return;
    recorder.stop();
    go(`#/e/${eventId}`);
  };
  const discard = async () => {
    if (!window.confirm(t('rec_discard_confirm'))) return;
    await deleteDraft(song.songId, song.arrangementId);
    go(`#/e/${eventId}`);
  };
  const review = () => {
    requestApply(song.songId, song.arrangementId);
    go(`#/e/${eventId}/edit/${index}`);
  };

  // keyboard: Space start / done, 1-0 sections, Backspace undo, arrows move the click
  useKeys((e) => {
    if (e.code === 'Space') {
      e.preventDefault();
      if (phase === 'ready') recorder.start(e.timeStamp);
      else if (phase === 'live') recorder.finish(e.timeStamp);
    } else if (/^[0-9]$/.test(e.key)) recorder.tap(SECTION_KINDS[(Number(e.key) + 9) % 10], e.timeStamp);
    else if (phase !== 'live') return;
    else if (e.key === 'Backspace') recorder.undo();
    else if (e.key === 'ArrowLeft') recorder.nudge(-1);
    else if (e.key === 'ArrowRight') recorder.nudge(1);
  });

  return (
    <div className="app fixed recorder">
      <header className="rec-top">
        <button className="icon-btn" onClick={leave} aria-label={t('back')}>
          <IconBack />
        </button>
        <RecorderSign phase={phase} live={live} title={song.title} />
      </header>
      <main className="rec-main">
        {phase !== 'done' && (
          <BeatPlates meter={recorder.meter} frame={live} eighths={song.eighths} clicks={song.clicks} />
        )}
        <RecorderHeading recorder={recorder} />
        <p className={`capture${phase === 'live' ? '' : ' wrap'}`} aria-live="polite">
          <RecorderCapture recorder={recorder} />
        </p>
        {phase === 'ready' && <RecorderSetup recorder={recorder} />}
        <RecorderStrip recorder={recorder} />
        {phase === 'live' && <RecorderFix recorder={recorder} />}
        {phase !== 'done' && <RecorderCueGrid recorder={recorder} />}
        {phase === 'done' && result.length > 0 && <RecorderResult sections={result} />}
      </main>
      {phase === 'done' ? (
        <RecorderActions
          hasResult={result.length > 0}
          onReview={review}
          onAgain={recorder.again}
          onDiscard={() => void discard()}
        />
      ) : (
        <RecorderTransport recorder={recorder} />
      )}
    </div>
  );
}
