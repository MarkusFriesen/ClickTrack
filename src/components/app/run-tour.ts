import type { Driver } from 'driver.js';
import { type TourName, isTourDue, markTourSeen, skipTour } from '@/lib/client/tour';
import type { MessageKey } from '@/lib/i18n';
import { TOURS } from '@/lib/tour-steps';
import { swipePicture } from './tour-swipe';

const LOOK_EVERY_MS = 300;

const visible = (selector: string) => {
  const el = document.querySelector(selector);
  return el && el.getClientRects().length > 0 ? el : null;
};

/**
 * Shows the tour of a screen if it is due, once the screen has settled: what it starts at has been there for two looks,
 * the launch picture is gone and no sheet is open. Returns what ends it, whether it has begun or not.
 */
export function runTour(name: TourName, t: (key: MessageKey) => string): () => void {
  const { ready, steps } = TOURS[name];
  let ended = false;
  let tour: Driver | undefined;
  let seen: Element | null = null;

  const begin = async () => {
    const { driver } = await import('driver.js');
    if (ended) return;
    const shown = steps.flatMap(({ title, text, at, instead, side, usable, picture }) => {
      const element = at?.find(visible);
      if (at && !element) return [];
      const said = { title, text, ...(instead && visible(instead.at) ? instead : {}) };
      return [
        {
          element,
          data: { picture },
          disableActiveInteraction: !usable,
          popover: { title: t(said.title), description: t(said.text), side },
        },
      ];
    });
    const last = shown.length - 1;
    tour = driver({
      steps: shown,
      animate: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      duration: 220,
      overlayColor: '#0a0806',
      overlayOpacity: 0.72,
      overlayClickBehavior: 'none',
      stagePadding: 6,
      stageRadius: 5,
      // the click can be started at any moment, whatever the tour is showing; that ends it
      allowedElements: '.transport-wrap',
      popoverClass: 'tour',
      showProgress: shown.length > 1,
      progressText: '{{current}}/{{total}}',
      nextBtnText: t('tour_next'),
      prevBtnText: t('back'),
      doneBtnText: t('tour_done'),
      closeBtnLabel: t('tour_skip'),
      onPopoverRender: (popover, { index }) => {
        popover.closeButton.textContent = t('tour_skip');
        popover.closeButton.hidden = index === last;
        popover.previousButton.hidden = index === 0;
        popover.footer.prepend(popover.closeButton);
        if (index !== undefined && shown[index].data.picture) popover.description.before(swipePicture());
      },
      onDestroyed: (_element, _step, { reason }) => {
        if (reason === 'close' || reason === 'escape') void skipTour();
        if (reason === 'api') return; // the click runs or the screen is left
        for (const el of [document.scrollingElement, ...document.querySelectorAll('main, .board')])
          if (el) el.scrollTop = 0; // the steps may have scrolled the screen
      },
    });
    void markTourSeen(name);
    tour.drive();
  };

  const look = () => {
    const found = document.documentElement.hasAttribute('data-ready') && !visible('.scrim') ? visible(ready) : null;
    const settled = found !== null && found === seen;
    seen = found;
    if (!settled) return;
    clearInterval(timer);
    void begin();
  };
  let timer: ReturnType<typeof setInterval> | undefined;
  void isTourDue(name).then((due) => {
    if (due && !ended) timer = setInterval(look, LOOK_EVERY_MS);
  });
  return () => {
    ended = true;
    clearInterval(timer);
    tour?.destroy();
  };
}
