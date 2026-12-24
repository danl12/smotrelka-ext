import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  // The feed needs your own YouTube and Smotrelka sessions, so the built
  // extension is loaded into a regular profile instead of a temporary one.
  webExt: { disabled: true },
  manifest: {
    name: 'Подписки Смотрелки для YouTube™',
    description: 'Неофициальное расширение: новые видео из ваших подписок на Смотрелке появляются прямо в ленте подписок YouTube™.',
    // URL.parse appeared in Chrome 126.
    minimum_chrome_version: '126',
    permissions: ['storage'],
    host_permissions: ['https://smotrelka.su/*'],
  },
});
