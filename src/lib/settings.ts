import { storage } from 'wxt/utils/storage';

/** Master switch: when off, no cards are shown and no requests are made. */
export const enabledSetting = storage.defineItem<boolean>('local:enabled', { fallback: true });
