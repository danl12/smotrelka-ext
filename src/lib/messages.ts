import { browser } from 'wxt/browser';
import type { FeedResult } from './smotrelka';

interface FeedRequest {
  type: 'smotrelka:feed';
  page: number;
}

/** Asks the background script for a page of the Smotrelka subscription feed. */
export async function requestFeedPage(page: number): Promise<FeedResult> {
  const request: FeedRequest = { type: 'smotrelka:feed', page };
  return browser.runtime.sendMessage(request);
}

export function isFeedRequest(message: unknown): message is FeedRequest {
  return (
    typeof message === 'object' &&
    message !== null &&
    (message as FeedRequest).type === 'smotrelka:feed' &&
    Number.isInteger((message as FeedRequest).page)
  );
}
