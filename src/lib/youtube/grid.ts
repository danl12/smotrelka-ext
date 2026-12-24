import { parseRelativeDate, type AgeRange } from './relative-date';

const FEED_PATH = /^\/feed\/subscriptions\/?$/;
const feedGrid = (state = '') =>
  `ytd-browse[page-subtype="subscriptions"]${state} ytd-rich-grid-renderer > #contents`;

/** The grid of the subscription feed, or null on any other page. */
export function findGrid(): HTMLElement | null {
  if (!FEED_PATH.test(location.pathname)) return null;
  return document.querySelector<HTMLElement>(feedGrid(':not([hidden])'));
}

/**
 * Whether the element still is the grid of the subscription feed, visible or
 * not: YouTube keeps the page hidden while a video is open, but may also reuse
 * it for another page.
 */
export function isFeedGrid(grid: HTMLElement): boolean {
  return grid.isConnected && grid.matches(feedGrid());
}

/** Video cards of the feed itself, without the shelves between them. */
export function getNativeItems(grid: HTMLElement): HTMLElement[] {
  return ([...grid.children] as HTMLElement[]).filter(
    (child) => child.localName === 'ytd-rich-item-renderer',
  );
}

export function hasMoreItems(grid: HTMLElement): boolean {
  return [...grid.children].some((child) => child.localName === 'ytd-continuation-item-renderer');
}

/** Identifies the video in a card: YouTube reuses card elements for new data. */
export function getItemKey(item: HTMLElement): string {
  return item.querySelector('a[href]')?.getAttribute('href') ?? '';
}

/**
 * Reads the publish date of a card. Looks at the text rather than at class
 * names, which YouTube changes often. Live and upcoming videos have no date.
 */
export function readAge(item: HTMLElement): AgeRange | null {
  const texts = [...item.querySelectorAll('span, div, yt-formatted-string')].filter(
    (element) => element.childElementCount === 0 && !element.closest('h3, #video-title'),
  );
  // The date goes last, after the channel name and the view count.
  for (const element of texts.reverse()) {
    const age = parseRelativeDate(element.textContent ?? '', document.documentElement.lang);
    if (age) return age;
  }
  return null;
}

/**
 * Keeps the grid from getting shorter than it is now. When YouTube redraws the
 * feed, it measures the page while our cards are gone, and the browser would
 * cut the scroll position to the height of the shorter page.
 */
export function holdHeight(grid: HTMLElement): void {
  const last = grid.lastElementChild;
  if (!last) return;
  const height = last.getBoundingClientRect().bottom - grid.getBoundingClientRect().top;
  const value = `${Math.max(0, Math.floor(height))}px`;
  if (grid.style.minHeight !== value) grid.style.minHeight = value;
}

export function releaseHeight(grid: HTMLElement): void {
  grid.style.removeProperty('min-height');
}

/**
 * Copies the sizes of a native card, so that Smotrelka cards keep matching
 * when YouTube tweaks its design. Unknown values fall back to the stylesheet.
 */
export function copyNativeStyle(item: HTMLElement, grid: HTMLElement): void {
  const set = (name: string, value: string | undefined) => {
    if (value) grid.style.setProperty(name, value);
  };

  const title = item.querySelector('h3 a, #video-title');
  if (title) {
    const style = getComputedStyle(title);
    set('--smotrelka-title-size', style.fontSize);
    set('--smotrelka-title-line', style.lineHeight);
    set('--smotrelka-title-weight', style.fontWeight);
  }

  const thumbnail = item.querySelector('yt-thumbnail-view-model, ytd-thumbnail');
  if (thumbnail) {
    const radius = getComputedStyle(thumbnail).borderRadius;
    if (parseFloat(radius) > 0) set('--smotrelka-thumb-radius', radius);
  }

  const avatar = item.querySelector('yt-avatar-shape, yt-decorated-avatar-view-model, #avatar');
  const avatarSize = avatar?.getBoundingClientRect().width ?? 0;
  if (avatarSize > 0) set('--smotrelka-avatar-size', `${avatarSize}px`);
}
