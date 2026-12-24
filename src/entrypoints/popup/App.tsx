import { browser } from 'wxt/browser';
import { LOGO_PATHS, LOGO_VIEW_BOX } from '@/lib/logo';
import { LOGIN_URL, SUBSCRIPTIONS_URL } from '@/lib/smotrelka';
import { useConnection, useEnabled, type ConnectionStatus } from './hooks';

const YOUTUBE_FEED_URL = 'https://www.youtube.com/feed/subscriptions';

const STATUS_TEXT: Record<ConnectionStatus, { title: string; hint: string }> = {
  checking: { title: 'Проверяем вход…', hint: 'Это займёт пару секунд' },
  ok: { title: 'Вы вошли в Смотрелку', hint: 'Новые видео появятся в ленте подписок YouTube' },
  not_authed: { title: 'Нужно войти', hint: 'Войдите на сайте Смотрелки, чтобы видеть свои подписки' },
  disabled: { title: 'Расширение выключено', hint: 'Лента YouTube выглядит как обычно' },
  error: { title: 'Смотрелка не отвечает', hint: 'Проверьте интернет и попробуйте ещё раз' },
};

export function App() {
  const [enabled, setEnabled] = useEnabled();
  const { status, retry } = useConnection(enabled);
  if (enabled === null) return null;

  const { title, hint } = STATUS_TEXT[status];

  return (
    <main className="popup">
      <header className="header">
        <Logo />
        <h1>Смотрелка в YouTube</h1>
        <Switch checked={enabled} onChange={setEnabled} label="Показывать видео в ленте YouTube" />
      </header>

      <section className="status" data-status={status} aria-live="polite">
        <span className="status__dot" aria-hidden="true" />
        <div>
          <h2>{title}</h2>
          <p>{hint}</p>
        </div>
      </section>

      {status === 'not_authed' && (
        <button className="button button--primary" onClick={() => openTab(LOGIN_URL)}>
          Войти
        </button>
      )}
      {status === 'error' && (
        <button className="button button--primary" onClick={retry}>
          Повторить
        </button>
      )}

      <nav className="links">
        <button className="button" onClick={() => openTab(YOUTUBE_FEED_URL)}>
          Лента YouTube
        </button>
        <button className="button" onClick={() => openTab(SUBSCRIPTIONS_URL)}>
          Мои подписки
        </button>
      </nav>
    </main>
  );
}

function openTab(url: string) {
  void browser.tabs.create({ url }).then(() => window.close());
}

function Logo() {
  return (
    <svg className="logo" viewBox={LOGO_VIEW_BOX} aria-hidden="true">
      {LOGO_PATHS.map((path) => (
        <path key={path.fill} {...path} />
      ))}
    </svg>
  );
}

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}

function Switch({ checked, onChange, label }: SwitchProps) {
  return (
    <button
      className="switch"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      title={checked ? 'Выключить' : 'Включить'}
      onClick={() => onChange(!checked)}
    />
  );
}
