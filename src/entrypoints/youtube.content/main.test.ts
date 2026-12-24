import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { ContentScriptContext } from 'wxt/utils/content-script-context';
import { isFeedRequest } from '@/lib/messages';
import { enabledSetting } from '@/lib/settings';
import type { FeedResult } from '@/lib/smotrelka';
import contentScript from './index';

const HOUR = 3_600_000;
const NOW = Date.UTC(2026, 11, 24, 12);

const feed: FeedResult = {
  status: 'ok',
  nextPage: null,
  videos: [
    {
      id: 'smo',
      title: 'smo',
      url: 'https://smotrelka.su/watch/smo',
      thumbnailUrl: null,
      thumbnailLargeUrl: null,
      duration: '',
      views: '',
      publishedAt: NOW - HOUR / 2,
      channel: { name: 'Канал', url: null, avatarUrl: null, verified: false },
    },
  ],
};

const item = (id: string, date: string) =>
  `<ytd-rich-item-renderer data-id="${id}"><a href="/watch?v=${id}"></a><span>${date}</span></ytd-rich-item-renderer>`;

const order = () =>
  [...document.querySelector('#contents')!.children].map(
    (child) => (child as HTMLElement).dataset.id ?? child.querySelector('.smotrelka-card__title')?.textContent,
  );

describe('YouTube content script', () => {
  let ctx: ContentScriptContext;
  const onRequest = vi.fn();

  beforeEach(() => {
    vi.useFakeTimers({ now: NOW });
    fakeBrowser.reset();
    onRequest.mockReset();
    fakeBrowser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!isFeedRequest(message)) return;
      onRequest(message.page);
      sendResponse(feed);
      return true;
    });
    document.documentElement.lang = 'ru-RU';
    history.replaceState(null, '', '/feed/subscriptions');
    document.body.innerHTML = `<ytd-browse page-subtype="subscriptions"><ytd-rich-grid-renderer><div id="contents">${
      item('yt1', '1 час назад') + item('yt2', '2 часа назад') + item('yt9', '9 часов назад')
    }</div></ytd-rich-grid-renderer></ytd-browse>`;
    ctx = new ContentScriptContext('youtube');
  });

  afterEach(() => {
    ctx.notifyInvalidated();
    vi.useRealTimers();
  });

  it('counts dates from the time they appeared, even if switched on hours later', async () => {
    await enabledSetting.setValue(false);
    await contentScript.main(ctx);
    await vi.advanceTimersByTimeAsync(3 * HOUR);
    expect(onRequest).not.toHaveBeenCalled();
    expect(order()).toEqual(['yt1', 'yt2', 'yt9']);

    await enabledSetting.setValue(true);
    await vi.advanceTimersByTimeAsync(2000);
    expect(order()).toEqual(['smo', 'yt1', 'yt2', 'yt9']);
  });

  it('cleans up after the extension has been updated', async () => {
    await contentScript.main(ctx);
    await vi.advanceTimersByTimeAsync(2000);
    expect(order()).toEqual(['smo', 'yt1', 'yt2', 'yt9']);

    fakeBrowser.runtime.id = undefined as never; // what Chrome does to the old script
    await vi.advanceTimersByTimeAsync(2000);
    expect(order()).toEqual(['yt1', 'yt2', 'yt9']);
  });
});
