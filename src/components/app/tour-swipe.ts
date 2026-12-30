/** The picture of the step about sliding: a finger that goes sideways between slower and faster. */
const SWIPE = `
<span class="end">−</span>
<span class="way"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
  stroke-linecap="round" stroke-linejoin="round">
  <path class="hand" d="M10 10V4a2 2 0 0 0-4 0v11l-1.8-1.8a2 2 0 0 0-2.8 2.8l3.6 3.6C6.5 21.1 8.2 22 11 22h3a8 8 0 0 0
    8-8v-3a2 2 0 0 0-4 0v-1a2 2 0 0 0-4 0V9a2 2 0 0 0-4 0z" />
  <path d="M10 9v2M14 10v1M18 11v1" />
</svg></span>
<span class="end">+</span>`;

/** Says nothing the text of the step does not say, so it is left out for screen readers. */
export function swipePicture(): HTMLElement {
  const el = document.createElement('div');
  el.className = 'tour-swipe';
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = SWIPE;
  return el;
}
