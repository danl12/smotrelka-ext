import './style.css';
import { requestFeedPage } from '@/lib/messages';
import { enabledSetting } from '@/lib/settings';
import { FeedController } from '@/lib/youtube/feed-controller';
import { findGrid, getNativeItems } from '@/lib/youtube/grid';
import { LabelReader } from '@/lib/youtube/label-reader';

const WATCH_MS = 1000;

export default defineContentScript({
  // The whole site: YouTube opens the feed without reloading the page.
  matches: ['https://www.youtube.com/*'],

  async main(ctx) {
    const labels = new LabelReader();
    const feed = new FeedController(requestFeedPage, labels);
    const apply = (enabled: boolean) => (enabled && ctx.isValid ? feed.start() : feed.stop());

    enabledSetting.watch(apply);
    ctx.onInvalidated(() => feed.stop());

    // Runs while the extension is off too, for two reasons. The age of a label is
    // only known if its appearance was noticed, and the extension may be switched
    // on hours later. And this timer is what tells the context that the extension
    // was updated or removed, which leaves this script without its API.
    ctx.setInterval(() => {
      const grid = findGrid();
      if (grid) getNativeItems(grid).forEach((item) => labels.read(item));
    }, WATCH_MS);

    apply(await enabledSetting.getValue());
  },
});
