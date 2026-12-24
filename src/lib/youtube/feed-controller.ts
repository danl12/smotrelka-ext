import type { FeedResult, SmotrelkaVideo } from '../smotrelka';
import { createCard } from './card';
import {
  copyNativeStyle,
  findGrid,
  getNativeItems,
  hasMoreItems,
  holdHeight,
  isFeedGrid,
  releaseHeight,
} from './grid';
import { LabelReader } from './label-reader';
import { feedHorizon, planPlacement, type Anchor } from './placement';

const TICK_MS = 500;
const REFRESH_AFTER_MS = 2 * 60_000;
const RETRY_AFTER_MS = 30_000;
const MAX_PAGES = 20;

/** Turns on the grid layout from the content script stylesheet. */
const GRID_ATTRIBUTE = 'data-smotrelka';

interface Entry {
  video: SmotrelkaVideo;
  publishedAt: number;
  card: HTMLElement;
}

/** Keeps Smotrelka cards in the YouTube subscription feed while it is open. */
export class FeedController {
  #loadPage: (page: number) => Promise<FeedResult>;
  #labels: LabelReader;
  #timer: ReturnType<typeof setInterval> | undefined;
  #observer = new MutationObserver(() => this.#sync());

  /** Stays set while the feed is hidden behind another page. */
  #grid: HTMLElement | null = null;
  #visible = false;
  #signature = '';
  #horizon = Infinity;
  /** The first dated card with its label: a new one means a refreshed feed. */
  #head = '';

  #entries = new Map<string, Entry>();
  /** Entries of the previous round of loading, shown until it is replaced. */
  #outdated = new Set<string>();
  #nextPage: number | null = 1;
  #pagesLoaded = 0;
  #oldestLoaded = Infinity;
  /** When this round got its first page; 0 before that. */
  #loadedAt = 0;
  #loading = false;
  #blockedUntil = 0;
  /** Changes with every round, so that late responses can be told apart. */
  #round = {};

  constructor(loadPage: (page: number) => Promise<FeedResult>, labels = new LabelReader()) {
    this.#loadPage = loadPage;
    this.#labels = labels;
  }

  start(): void {
    if (this.#timer !== undefined) return;
    this.#timer = setInterval(this.#tick, TICK_MS);
    window.addEventListener('focus', this.#unblock);
    document.addEventListener('visibilitychange', this.#unblock);
    this.#tick();
  }

  stop(): void {
    clearInterval(this.#timer);
    this.#timer = undefined;
    window.removeEventListener('focus', this.#unblock);
    document.removeEventListener('visibilitychange', this.#unblock);
    this.#detach();
    this.#entries.clear();
    this.#startRound();
  }

  /**
   * YouTube is a single-page app that fills cards in asynchronously and reuses
   * its elements, so a cheap periodic check is more reliable than its events.
   */
  #tick = (): void => {
    const grid = findGrid();
    if (grid && grid !== this.#grid) {
      this.#detach();
      this.#attach(grid);
    } else if (this.#grid && !isFeedGrid(this.#grid)) {
      this.#detach();
    }

    const opened = grid !== null && !this.#visible;
    this.#visible = grid !== null;
    if (!grid) return;

    if (opened && this.#isOld()) this.#startRound();
    if (this.#getSignature(grid) !== this.#signature) this.#sync();
    if (grid.hasAttribute(GRID_ATTRIBUTE)) holdHeight(grid);
    this.#loadIfNeeded();
  };

  /** Retries at once when the user comes back, e.g. after signing in. */
  #unblock = (): void => {
    if (document.visibilityState === 'visible') this.#blockedUntil = 0;
  };

  #attach(grid: HTMLElement): void {
    this.#grid = grid;
    this.#observer.observe(grid, { childList: true });
  }

  /**
   * Not needed when the user just opens a video: YouTube hides the feed and
   * restores its scroll position later, which only works at the same height.
   */
  #detach(): void {
    this.#observer.disconnect();
    for (const { card } of this.#entries.values()) card.remove();
    if (this.#grid) {
      this.#grid.removeAttribute(GRID_ATTRIBUTE);
      releaseHeight(this.#grid);
    }
    this.#grid = null;
    this.#visible = false;
    this.#signature = '';
    this.#horizon = Infinity;
    this.#head = '';
  }

  /** Every card counts: YouTube may fill in the dates in any order. */
  #getSignature(grid: HTMLElement): string {
    const labels = getNativeItems(grid).map((item) => {
      const { key, age } = this.#labels.read(item);
      return `${key} ${age?.minAge}`;
    });
    return [...labels, hasMoreItems(grid)].join('\n');
  }

  /**
   * Puts every card in its place. YouTube removes foreign elements whenever it
   * loads more videos; the observer calls this before the next paint, so the
   * cards come back without flicker.
   */
  #sync(): void {
    const grid = this.#grid;
    if (!grid) return;
    if (!isFeedGrid(grid)) return this.#detach();

    this.#signature = this.#getSignature(grid);
    const items = getNativeItems(grid);
    const anchors = this.#readAnchors(items);
    const feedEnded = !hasMoreItems(grid);
    this.#horizon = feedHorizon(anchors, feedEnded);
    this.#checkHead(anchors[0]);

    const plan = planPlacement(anchors, [...this.#entries.values()], feedEnded);
    const placed = new Set(plan.map(({ video }) => video));
    for (const entry of this.#entries.values()) {
      if (!placed.has(entry)) entry.card.remove();
    }

    if (plan.length > 0 && items[0]) copyNativeStyle(items[0], grid);
    grid.toggleAttribute(GRID_ATTRIBUTE, plan.length > 0);

    // Backwards, so that the next sibling of each card is already in place.
    let next: { before: HTMLElement | null; card: HTMLElement } | undefined;
    for (const { video: entry, before } of plan.reverse()) {
      const sibling: HTMLElement | null = next && next.before === before ? next.card : before;
      if (entry.card.parentNode !== grid || entry.card.nextSibling !== sibling) {
        grid.insertBefore(entry.card, sibling);
      }
      next = { before, card: entry.card };
    }

    this.#observer.takeRecords(); // our own changes need no reaction
  }

  #readAnchors(items: HTMLElement[]): Anchor<HTMLElement>[] {
    return items.flatMap((item) => {
      const { age, seenAt } = this.#labels.read(item);
      return age ? [{ ref: item, seenAt, ...age }] : [];
    });
  }

  /** YouTube can refresh the open feed in place; Smotrelka has to follow. */
  #checkHead(first: Anchor<HTMLElement> | undefined): void {
    if (!first) return;
    const head = `${this.#labels.read(first.ref).key} ${first.minAge}`;
    if (head === this.#head) return;
    if (this.#head && this.#loadedAt && this.#isOld()) this.#startRound();
    this.#head = head;
  }

  #isOld(): boolean {
    return Date.now() - this.#loadedAt > REFRESH_AFTER_MS;
  }

  /** Loads the list anew. The cards stay until there is something to replace them. */
  #startRound(): void {
    this.#outdated = new Set(this.#entries.keys());
    this.#nextPage = 1;
    this.#pagesLoaded = 0;
    this.#oldestLoaded = Infinity;
    this.#loadedAt = 0;
    this.#loading = false;
    this.#blockedUntil = 0;
    this.#round = {};
  }

  /** Whether the loaded part of the feed goes further back than the videos. */
  #needsMore(): boolean {
    return (
      this.#nextPage !== null &&
      this.#pagesLoaded < MAX_PAGES &&
      this.#oldestLoaded > this.#horizon
    );
  }

  #loadIfNeeded(): void {
    if (this.#loading || this.#nextPage === null || !this.#needsMore()) return;
    if (Date.now() < this.#blockedUntil) return;
    void this.#load(this.#nextPage);
  }

  async #load(page: number): Promise<void> {
    const round = this.#round;
    this.#loading = true;
    const result = await this.#loadPage(page).catch(
      (error: unknown): FeedResult => ({ status: 'error', message: String(error) }),
    );
    if (round !== this.#round) return;
    this.#loading = false;

    if (result.status === 'error') {
      this.#blockedUntil = Date.now() + RETRY_AFTER_MS;
      console.warn('[Смотрелка]', result.message);
      return;
    }
    if (result.status !== 'ok') {
      // Without a session there is no point in retrying until the user returns.
      this.#blockedUntil = Infinity;
      this.#dropOutdated();
      this.#sync();
      return;
    }

    this.#loadedAt ||= Date.now();
    this.#pagesLoaded++;
    this.#nextPage = result.nextPage;
    for (const video of result.videos) this.#addEntry(video);
    if (!this.#needsMore()) this.#dropOutdated();
    this.#sync();
  }

  #addEntry(video: SmotrelkaVideo): void {
    const { id, publishedAt } = video;
    this.#oldestLoaded = Math.min(this.#oldestLoaded, publishedAt);
    this.#outdated.delete(id);

    // An unchanged card is kept, so that its images do not blink.
    let card = createCard(video);
    const known = this.#entries.get(id)?.card;
    if (known?.isEqualNode(card)) card = known;
    else known?.remove();
    this.#entries.set(id, { video, publishedAt, card });
  }

  #dropOutdated(): void {
    for (const id of this.#outdated) {
      this.#entries.get(id)?.card.remove();
      this.#entries.delete(id);
    }
    this.#outdated.clear();
  }
}
