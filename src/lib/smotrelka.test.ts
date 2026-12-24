import { describe, expect, it } from 'vitest';
import { parseFeedResponse } from './smotrelka';

const video = {
  id: '8but75ozvewf',
  title: 'Первая сборка',
  watch_path: '/watch/8but75ozvewf',
  duration_formatted: '10:30',
  view_count_formated: '29 просмотров',
  cover_image_horizontal_small_url: 'https://smotrelka.su/img/small.webp',
  cover_image_horizontal_url: 'https://smotrelka.su/img/large.webp',
  published_at: { timestamp: 1798097640, utc: '2026-12-24T07:34:00Z' },
  channel: { name: 'HappyPC', channel_path: '/@happypcspb', verified: true, avatar_url: null },
};

function parse(overrides: object, page = 1) {
  return parseFeedResponse({ ok: true, videos: [video], ...overrides }, page);
}

describe('parseFeedResponse', () => {
  it('maps a video', () => {
    expect(parse({ pagination: { is_last_page: false, next_page: 2 } })).toEqual({
      status: 'ok',
      nextPage: 2,
      videos: [
        {
          id: '8but75ozvewf',
          title: 'Первая сборка',
          url: 'https://smotrelka.su/watch/8but75ozvewf',
          thumbnailUrl: 'https://smotrelka.su/img/small.webp',
          thumbnailLargeUrl: 'https://smotrelka.su/img/large.webp',
          duration: '10:30',
          views: '29 просмотров',
          publishedAt: Date.UTC(2026, 11, 24, 7, 34),
          channel: {
            name: 'HappyPC',
            url: 'https://smotrelka.su/@happypcspb',
            avatarUrl: null,
            verified: true,
          },
        },
      ],
    });
  });

  it('recognises a missing session, which comes as HTTP 200', () => {
    expect(parseFeedResponse({ ok: false, error: 'not_authed' }, 1)).toEqual({ status: 'not_authed' });
  });

  it('reports other failures', () => {
    expect(parseFeedResponse({ ok: false, error: 'oops' }, 1)).toEqual({ status: 'error', message: 'oops' });
    expect(parseFeedResponse('<html>', 1).status).toBe('error');
  });

  it.each([
    ['the last page', { is_last_page: true, next_page: 2 }],
    ['a page that does not advance', { is_last_page: false, next_page: 1 }],
    ['missing pagination', undefined],
  ])('stops on %s', (_name, pagination) => {
    expect(parse({ pagination })).toMatchObject({ nextPage: null });
  });

  it.each([
    ['no date', { published_at: null }],
    ['a script link', { watch_path: 'javascript:alert(1)' }],
    ['a link to another site', { watch_path: '//evil.example/watch' }],
  ])('skips a video with %s', (_name, overrides) => {
    expect(parse({ videos: [{ ...video, ...overrides }, video] })).toMatchObject({
      videos: [{ id: video.id }],
    });
  });
});
