import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FeedResult, SmotrelkaVideo } from '../smotrelka';
import { FeedController } from './feed-controller';

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 24, 12);

const video = (id: string, ageHours: number, now = NOW): SmotrelkaVideo => ({
  id,
  title: id,
  url: `https://smotrelka.su/watch/${id}`,
  thumbnailUrl: null,
  thumbnailLargeUrl: null,
  duration: '1:00',
  views: '',
  publishedAt: now - ageHours * HOUR,
  channel: { name: 'Канал', url: null, avatarUrl: null, verified: false },
});

const page = (nextPage: number | null, ...videos: SmotrelkaVideo[]): FeedResult => ({
  status: 'ok',
  videos,
  nextPage,
});

const item = (id: string, hours: number) =>
  `<ytd-rich-item-renderer data-id="${id}"><a href="/watch?v=${id}"></a><h3>${id}</h3><span>${hours} часов назад</span></ytd-rich-item-renderer>`;

const MORE = '<ytd-continuation-item-renderer></ytd-continuation-item-renderer>';

function openFeed(...children: string[]) {
  history.replaceState(null, '', '/feed/subscriptions');
  document.body.innerHTML = `<ytd-browse page-subtype="subscriptions"><ytd-rich-grid-renderer><div id="contents">${children.join('')}</div></ytd-rich-grid-renderer></ytd-browse>`;
}

const grid = () => document.querySelector<HTMLElement>('#contents')!;

/** Feed order: native cards by id, Smotrelka cards by title, the rest by tag. */
const order = () =>
  [...grid().children].map(
    (child) =>
      (child as HTMLElement).dataset.id ??
      child.querySelector('.smotrelka-card__title')?.textContent ??
      child.localName,
  );

/** What YouTube does on scroll: drops foreign elements and appends new cards. */
function loadMore(...children: string[]) {
  grid().querySelectorAll('.smotrelka-card, ytd-continuation-item-renderer').forEach((el) => el.remove());
  grid().insertAdjacentHTML('beforeend', children.join(''));
}

/** What YouTube does when the user opens a video and comes back. */
function leaveFeed() {
  history.replaceState(null, '', '/watch');
  document.querySelector('ytd-browse')!.setAttribute('hidden', '');
}

function returnToFeed() {
  history.replaceState(null, '', '/feed/subscriptions');
  document.querySelector('ytd-browse')!.removeAttribute('hidden');
}

describe('FeedController', () => {
  let controller: FeedController;
  const loadPage = vi.fn<(page: number) => Promise<FeedResult>>();

  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    document.documentElement.lang = 'ru-RU';
    loadPage.mockReset();
    controller = new FeedController(loadPage);
  });

  afterEach(() => {
    controller.stop();
    vi.useRealTimers();
  });

  const settle = () => vi.advanceTimersByTimeAsync(600);

  it('puts videos in their places and opens them in a new tab', async () => {
    openFeed(item('yt1', 1), item('yt5', 5), item('yt9', 9));
    loadPage.mockResolvedValue(page(null, video('smo3', 3), video('smo8', 8), video('smo20', 20)));
    controller.start();
    await settle();

    expect(order()).toEqual(['yt1', 'smo3', 'yt5', 'smo8', 'yt9', 'smo20']);
    const link = grid().querySelector<HTMLAnchorElement>('.smotrelka-card__title')!;
    expect([link.href, link.target]).toEqual(['https://smotrelka.su/watch/smo3', '_blank']);
  });

  it('restores cards when YouTube loads more, before any timer runs', async () => {
    openFeed(item('yt1', 1), item('yt5', 5), item('yt6', 6), MORE);
    loadPage.mockResolvedValue(page(null, video('smo3', 3), video('smo8', 8)));
    controller.start();
    await settle();
    expect(order()).toEqual(['yt1', 'smo3', 'yt5', 'yt6', 'ytd-continuation-item-renderer']);

    loadMore(item('yt9', 9), item('yt12', 12), MORE);
    await Promise.resolve();
    expect(order()).toEqual(['yt1', 'smo3', 'yt5', 'yt6', 'smo8', 'yt9', 'yt12', 'ytd-continuation-item-renderer']);
  });

  it('loads only as many pages as the visible part of the feed needs', async () => {
    openFeed(item('yt1', 1), item('yt9', 9), item('yt10', 10), MORE);
    loadPage.mockImplementation(async (n) => page(n + 1, video(`smo${n * 4}`, n * 4)));
    controller.start();
    await vi.advanceTimersByTimeAsync(5000);
    expect(loadPage.mock.calls).toEqual([[1], [2], [3]]); // 4, 8 and 12 hours ago
  });

  it('asks again after signing in, when the user returns to the tab', async () => {
    openFeed(item('yt1', 1), item('yt9', 9));
    loadPage.mockResolvedValue({ status: 'not_authed' });
    controller.start();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(loadPage).toHaveBeenCalledTimes(1);

    loadPage.mockResolvedValue(page(null, video('smo3', 3)));
    window.dispatchEvent(new Event('focus'));
    await settle();
    expect(order()).toEqual(['yt1', 'smo3', 'yt9']);
  });

  it('leaves no trace and makes no requests after being switched off', async () => {
    openFeed(item('yt1', 1), item('yt9', 9));
    loadPage.mockResolvedValue(page(2, video('smo3', 3)));
    controller.start();
    await settle();
    controller.stop();
    loadPage.mockClear();
    await vi.advanceTimersByTimeAsync(60_000);

    expect(order()).toEqual(['yt1', 'yt9']);
    expect(grid().hasAttribute('data-smotrelka')).toBe(false);
    expect(loadPage).not.toHaveBeenCalled();
  });

  it('ignores a response that arrives after being switched off', async () => {
    openFeed(item('yt1', 1), item('yt9', 9));
    let respond!: (result: FeedResult) => void;
    loadPage.mockReturnValue(new Promise((resolve) => (respond = resolve)));
    controller.start();
    controller.stop();
    respond(page(null, video('smo3', 3)));
    await settle();
    expect(order()).toEqual(['yt1', 'yt9']);
  });

  it('asks for new videos when YouTube refreshes the open feed', async () => {
    openFeed(item('yt1', 1), item('yt9', 9));
    loadPage.mockResolvedValue(page(null, video('smo3', 3), video('smo4', 4)));
    controller.start();
    await vi.advanceTimersByTimeAsync(3 * HOUR);
    expect(loadPage).toHaveBeenCalledTimes(1);

    // Three hours later: one new video, and the channel of smo4 is no longer followed.
    const later = NOW + 3 * HOUR;
    loadPage.mockResolvedValue(page(null, video('new2', 2, later), video('smo3', 6, later)));
    grid().innerHTML = item('yt0', 1) + item('yt1', 4) + item('yt9', 12);
    await vi.advanceTimersByTimeAsync(2000);
    expect(order()).toEqual(['yt0', 'new2', 'yt1', 'smo3', 'yt9']);
    expect(loadPage).toHaveBeenCalledTimes(2);
  });

  it('keeps cards in the hidden feed, so that the scroll position survives a visit to a video', async () => {
    openFeed(item('yt1', 1), item('yt9', 9));
    loadPage.mockResolvedValue(page(null, video('smo3', 3)));
    controller.start();
    await settle();
    leaveFeed();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(order()).toEqual(['yt1', 'smo3', 'yt9']);

    // Outdated by now: the old card stays until the new list arrives.
    let respond!: (result: FeedResult) => void;
    loadPage.mockReturnValue(new Promise((resolve) => (respond = resolve)));
    returnToFeed();
    await settle();
    expect(loadPage).toHaveBeenCalledTimes(2);
    expect(order()).toEqual(['yt1', 'smo3', 'yt9']);

    respond(page(null, video('smo5', 5)));
    await settle();
    expect(order()).toEqual(['yt1', 'smo5', 'yt9']);
  });

  it('puts cards back at once when YouTube redraws the feed on return', async () => {
    openFeed(item('yt1', 1), item('yt9', 9));
    loadPage.mockResolvedValue(page(null, video('smo3', 3)));
    controller.start();
    await settle();
    leaveFeed();
    await settle();
    returnToFeed();
    loadMore();
    await Promise.resolve();
    expect(order()).toEqual(['yt1', 'smo3', 'yt9']);
  });

  it('does not let the feed get shorter while YouTube redraws it', async () => {
    openFeed(item('yt1', 1), item('yt9', 9));
    loadPage.mockResolvedValue(page(null, video('smo3', 3)));
    const bottom = vi.spyOn(grid().lastElementChild!, 'getBoundingClientRect');
    bottom.mockReturnValue({ bottom: 1500 } as DOMRect);
    controller.start();
    await vi.advanceTimersByTimeAsync(2000);
    expect(grid().style.minHeight).toBe('1500px');

    controller.stop();
    expect(grid().style.minHeight).toBe('');
  });

  it('removes cards when YouTube reuses the hidden feed for another page', async () => {
    openFeed(item('yt1', 1), item('yt9', 9));
    loadPage.mockResolvedValue(page(null, video('smo3', 3)));
    controller.start();
    await settle();
    leaveFeed();
    document.querySelector('ytd-browse')!.setAttribute('page-subtype', 'home');
    await settle();
    expect(order()).toEqual(['yt1', 'yt9']);
    expect(grid().hasAttribute('data-smotrelka')).toBe(false);
  });

  it('notices dates that appear late in the middle of the feed', async () => {
    const live = '<ytd-rich-item-renderer data-id="live"><span>Смотрят: 120</span></ytd-rich-item-renderer>';
    openFeed(item('yt1', 1), item('yt5', 5), item('yt6', 6), MORE);
    loadPage.mockResolvedValue(page(null, video('smo3', 3), video('smo8', 8)));
    controller.start();
    await settle();

    loadMore(item('yt7', 7), item('yt12', 12), item('yt13', 13), live, MORE);
    const dates = [...grid().querySelectorAll('[data-id=yt7] span, [data-id=yt12] span, [data-id=yt13] span')];
    const texts = dates.map((date) => date.textContent);
    dates.forEach((date) => (date.textContent = ''));
    await settle();
    dates.forEach((date, index) => (date.textContent = texts[index]!));
    await settle();
    expect(order()).toEqual([
      'yt1', 'smo3', 'yt5', 'yt6', 'yt7', 'smo8', 'yt12', 'yt13', 'live', 'ytd-continuation-item-renderer',
    ]);
  });

  it('is not misled by a very old card at the end of the loaded part', async () => {
    openFeed(item('yt1', 1), item('yt5', 5), item('old', 20_000), MORE);
    loadPage.mockImplementation(async (n) => page(n + 1, video(`smo${n * 4}`, n * 4)));
    controller.start();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(loadPage).toHaveBeenCalledTimes(2); // 4 and 8 hours ago
    expect(order()).toEqual(['yt1', 'smo4', 'yt5', 'old', 'ytd-continuation-item-renderer']);
  });

  it('does nothing on other pages', async () => {
    openFeed(item('yt1', 1));
    history.replaceState(null, '', '/@channel/videos');
    controller.start();
    await settle();
    expect(loadPage).not.toHaveBeenCalled();
  });
});
