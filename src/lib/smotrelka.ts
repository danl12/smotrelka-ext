export const SITE_URL = 'https://smotrelka.su';
export const LOGIN_URL = `${SITE_URL}/login`;
export const SUBSCRIPTIONS_URL = `${SITE_URL}/subscriptions`;

const FEED_ENDPOINT = `${SITE_URL}/api/v1/subscription_feed.list`;
const REQUEST_TIMEOUT_MS = 15_000;

export interface SmotrelkaVideo {
  id: string;
  title: string;
  url: string;
  thumbnailUrl: string | null;
  thumbnailLargeUrl: string | null;
  duration: string;
  views: string;
  /** Unix time in milliseconds. */
  publishedAt: number;
  channel: {
    name: string;
    url: string | null;
    avatarUrl: string | null;
    verified: boolean;
  };
}

export type FeedResult =
  | { status: 'ok'; videos: SmotrelkaVideo[]; nextPage: number | null }
  | { status: 'not_authed' }
  | { status: 'disabled' }
  | { status: 'error'; message: string };

/**
 * Loads one page of the subscription feed using the session cookie of the site.
 * Must run in an extension context: only there does the browser attach the
 * cookie to a cross-site request (thanks to host permissions).
 */
export async function fetchSubscriptionFeed(page: number): Promise<FeedResult> {
  try {
    const response = await fetch(FEED_ENDPOINT, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ page }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (response.status === 401) return { status: 'not_authed' };
    if (!response.ok) return { status: 'error', message: `HTTP ${response.status}` };
    return parseFeedResponse(await response.json(), page);
  } catch (error) {
    return { status: 'error', message: error instanceof Error ? error.message : String(error) };
  }
}

export function parseFeedResponse(body: unknown, page: number): FeedResult {
  if (!isRecord(body)) return { status: 'error', message: 'Unexpected response' };
  // The API reports a missing session as HTTP 200 with an error code.
  if (body.error === 'not_authed') return { status: 'not_authed' };
  if (body.ok !== true || !Array.isArray(body.videos)) {
    return { status: 'error', message: text(body.error) || 'Unexpected response' };
  }

  const pagination = isRecord(body.pagination) ? body.pagination : {};
  const next = pagination.next_page;
  const hasNext = pagination.is_last_page !== true && typeof next === 'number' && next > page;

  return {
    status: 'ok',
    videos: body.videos.map(parseVideo).filter((video) => video !== null),
    nextPage: hasNext ? next : null,
  };
}

function parseVideo(raw: unknown): SmotrelkaVideo | null {
  if (!isRecord(raw)) return null;

  const id = text(raw.id);
  const title = text(raw.title);
  const url = siteUrl(raw.watch_path);
  const publishedAt = parsePublishedAt(raw.published_at);
  if (!id || !title || !url || publishedAt === null) return null;

  const channel = isRecord(raw.channel) ? raw.channel : {};
  const large = httpsUrl(raw.cover_image_horizontal_url);

  return {
    id,
    title,
    url,
    thumbnailUrl: httpsUrl(raw.cover_image_horizontal_small_url) ?? large,
    thumbnailLargeUrl: large,
    duration: text(raw.duration_formatted),
    views: text(raw.view_count_formated),
    publishedAt,
    channel: {
      name: text(channel.name) || text(channel.handle),
      url: siteUrl(channel.channel_path),
      avatarUrl: httpsUrl(channel.avatar_url),
      verified: channel.verified === true,
    },
  };
}

function parsePublishedAt(raw: unknown): number | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.timestamp === 'number') return raw.timestamp * 1000;
  const parsed = Date.parse(text(raw.utc) || text(raw.iso8601));
  return Number.isNaN(parsed) ? null : parsed;
}

/** Resolves a site path and rejects anything that leads away from the site. */
function siteUrl(path: unknown): string | null {
  if (!text(path)) return null;
  const url = URL.parse(text(path), SITE_URL);
  return url?.origin === SITE_URL ? url.href : null;
}

function httpsUrl(value: unknown): string | null {
  const url = URL.parse(text(value));
  return url?.protocol === 'https:' ? url.href : null;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
