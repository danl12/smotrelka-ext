# Подписки Смотрелки для YouTube™

Неофициальное расширение для Chrome: показывает новые видео из подписок [Смотрелки](https://smotrelka.su) прямо в ленте подписок YouTube, на своих местах по дате. Видео открывается в новой вкладке на сайте Смотрелки.

Видео со Смотрелки отмечены значком рядом с названием канала.

В окне расширения видно, вошли ли вы в Смотрелку, и там же расширение можно выключить:

<table>
  <tr valign="top">
    <td align="center">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/popup-dark.png">
        <img src="docs/popup-light.png" width="260" alt="Окно расширения: вы вошли в Смотрелку, показ видео включён">
      </picture>
      <br>Вход выполнен
    </td>
    <td align="center">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/popup-login-dark.png">
        <img src="docs/popup-login-light.png" width="260" alt="Окно расширения: нужно войти в Смотрелку, есть кнопка «Войти»">
      </picture>
      <br>Нужно войти
    </td>
    <td align="center">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/popup-off-dark.png">
        <img src="docs/popup-off-light.png" width="260" alt="Окно расширения: показ видео выключен">
      </picture>
      <br>Расширение выключено
    </td>
  </tr>
</table>

## Установка

Нужны Chrome 126 или новее и Node.js 22 или новее.

```sh
npm install
npm run build
```

1. Откройте `chrome://extensions` и включите «Режим разработчика».
2. Нажмите «Загрузить распакованное расширение» и выберите папку `.output/chrome-mv3`.
3. Нажмите на значок расширения и войдите в Смотрелку.
4. Откройте [ленту подписок YouTube](https://www.youtube.com/feed/subscriptions).

После новой сборки нажмите «Обновить» на карточке расширения и перезагрузите вкладку YouTube.

## Разработка

| Команда | Что делает |
| --- | --- |
| `npm run dev` | Сборка в `.output/chrome-mv3-dev` с обновлением при изменениях |
| `npm test` | Тесты |
| `npm run typecheck` | Проверка типов |
| `npm run zip` | Архив для публикации |

## Публикация

`npm run zip` собирает архив для Chrome Web Store. Перед каждым обновлением нужно увеличить `version` в `package.json`.

[Политика конфиденциальности](PRIVACY.md)

## Как это устроено

- `src/entrypoints/background.ts` загружает подписки. Запрос идёт из фонового скрипта: только там браузер прикладывает cookie Смотрелки. Пароли и cookie расширение не читает и не хранит.
- `src/entrypoints/youtube.content` запускает на YouTube `FeedController`, который держит карточки в ленте.
- `src/entrypoints/popup` — окно расширения на React: выключатель, статус входа, ссылки.
- `src/lib/youtube/placement.ts` считает место видео.

### Ограничения

- YouTube показывает только примерные даты («3 часа назад»), поэтому место видео точно до часа, дня или недели. Видео с одинаковой подписью считаются распределёнными равномерно.
- Используется внутренний API Смотрелки (`subscription_feed.list`). Он не документирован и может измениться.
- Если в Chrome заблокированы сторонние cookie, вход в Смотрелку может не определяться.
