import { defineConfig } from 'wxt';

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  // The feed needs your own YouTube and Smotrelka sessions, so the built
  // extension is loaded into a regular profile instead of a temporary one.
  webExt: { disabled: true },
  manifest: {
    name: 'Смотрелка в ленте YouTube',
    description: 'Показывает новые видео из подписок Смотрелки в ленте подписок YouTube',
    permissions: ['storage'],
    host_permissions: ['https://smotrelka.su/*'],
  },
});
