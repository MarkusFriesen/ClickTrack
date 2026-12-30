/** Largest and smallest letter as a share of the height; below the smallest, long lines are broken instead. */
const LARGEST = 0.15;
const SMALLEST = 0.06;

/** Makes the text as large as its box allows, without scrolling. Lines stay whole unless that makes them tiny. */
export function fitText(box: HTMLElement, text: HTMLElement): void {
  const { clientWidth: width, clientHeight: height } = box;
  if (!width || !height) return;
  const setSize = (px: number) => (text.style.fontSize = `${px}px`);

  text.style.whiteSpace = 'nowrap';
  text.style.width = 'max-content';
  setSize(100);
  const whole = Math.min(
    height * LARGEST,
    (width / text.offsetWidth) * 99,
    (height / text.offsetHeight) * 99, // 99 %: rounded widths must not touch the edge
  );
  if (whole >= height * SMALLEST) {
    setSize(whole);
    return;
  }
  text.style.whiteSpace = 'normal';
  text.style.width = '100%';
  let fits = whole;
  let tooLarge = height * LARGEST;
  for (let i = 0; i < 8; i++) {
    const size = (fits + tooLarge) / 2;
    setSize(size);
    if (text.offsetHeight <= height && text.scrollWidth <= width) fits = size;
    else tooLarge = size;
  }
  setSize(fits);
}
