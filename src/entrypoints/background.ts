import { browser } from 'wxt/browser';
import { isFeedRequest } from '@/lib/messages';
import { enabledSetting } from '@/lib/settings';
import { fetchSubscriptionFeed, type FeedResult } from '@/lib/smotrelka';

export default defineBackground(() => {
  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!isFeedRequest(message)) return;
    loadFeedPage(message.page).then(sendResponse);
    return true; // keeps the channel open for the async response
  });

  enabledSetting.watch((enabled) => {
    if (!enabled) void setLoginBadge(false);
  });
});

async function loadFeedPage(page: number): Promise<FeedResult> {
  if (!(await enabledSetting.getValue())) return { status: 'disabled' };

  const result = await fetchSubscriptionFeed(page);
  if (result.status !== 'error') await setLoginBadge(result.status === 'not_authed');
  return result;
}

/** Marks the toolbar icon when the user has to sign in to Smotrelka. */
async function setLoginBadge(visible: boolean): Promise<void> {
  await browser.action.setBadgeBackgroundColor({ color: '#7600FF' });
  await browser.action.setBadgeTextColor({ color: '#FFFFFF' });
  await browser.action.setBadgeText({ text: visible ? '!' : '' });
}
