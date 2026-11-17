import { useEffect, useRef, useState } from 'react';
import { PanelLeftClose, PanelLeftOpen, Sprout, Phone, ChevronRight, TriangleAlert } from 'lucide-react';
import { TASKS, DEMO_TOOLS, REDIRECTS, taskOf } from './features.js';
import { readStored, writeStored, useStored, STORAGE_FAILED } from './lib/storage.js';
import { LangContext, UI_LANGS, defaultLang, translate } from './lib/i18n.js';
import { FeatureHead } from './components/Shell.jsx';
import { FEATURE_ICONS, TASK_ICONS, ICON_PROPS } from './components/icons.js';
import ReadAloud from './components/ReadAloud.jsx';
import VoiceAssistant from './features/Voice.jsx';
import SellCrop from './features/Sell.jsx';
import Saved from './features/Saved.jsx';
import About from './features/About.jsx';
import { Weather, PriceOutlook, CropPhoto } from './features/Agri.jsx';
import { Facilities, Sos, Abha, HealthTrends } from './features/Health.jsx';
import { LandCheck, Complaints, SchemeFinder, Tracker } from './features/Land.jsx';
import { VillageMap, Alerts, DuesLedger } from './features/Village.jsx';

const SCREENS = {
  voice: VoiceAssistant,
  sell: SellCrop,
  weather: Weather,
  'crop-photo': CropPhoto,
  sos: Sos,
  schemes: SchemeFinder,
  complaints: Complaints,
  land: LandCheck,
  tracker: Tracker,
  dues: DuesLedger,
  saved: Saved,
  'price-outlook': PriceOutlook,
  facilities: Facilities,
  'health-trends': HealthTrends,
  twin: VillageMap,
  alerts: Alerts,
  abha: Abha,
  about: About,
};

const THEMES = ['auto', 'light', 'dark'];

// Defined outside App so the buttons are not recreated (and do not lose focus) on every render.
function ToolButton({ id, active, collapsed, t, go }) {
  const Icon = FEATURE_ICONS[id];
  return (
    <button
      type="button"
      className="tab"
      aria-current={id === active ? 'page' : undefined}
      aria-label={collapsed ? t(`tool.${id}`) : undefined}
      title={collapsed ? t(`tool.${id}`) : undefined}
      onClick={() => go(id)}
    >
      <Icon {...ICON_PROPS} />
      <span className="tab-label">{t(`tool.${id}`)}</span>
    </button>
  );
}

function toolFromHash() {
  let id = window.location.hash.replace('#', '').split('?')[0];
  if (REDIRECTS[id]) id = REDIRECTS[id];
  return SCREENS[id] ? id : 'voice';
}

export default function App() {
  const [active, setActive] = useState(toolFromHash);
  const [theme, setTheme] = useState(() => readStored('theme', 'auto'));
  const [lang, setLang] = useStored('ui.lang', defaultLang());
  const [collapsed, setCollapsed] = useStored('sidebar.collapsed', false);
  const [storageFailed, setStorageFailed] = useState(false);
  const lastInTask = useRef({});
  const mainRef = useRef(null);
  const t = (key, vars) => translate(lang, key, vars);
  const Screen = SCREENS[active];
  const task = active === 'about' ? null : taskOf(active);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'auto') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
    writeStored('theme', theme);
  }, [theme]);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // The hash is the source of truth, so links, reloads and the back button all work.
  useEffect(() => {
    const onHash = () => setActive(toolFromHash());
    window.addEventListener('hashchange', onHash);
    const onFail = () => setStorageFailed(true);
    window.addEventListener(STORAGE_FAILED, onFail);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener(STORAGE_FAILED, onFail);
    };
  }, []);

  useEffect(() => {
    document.title = `${t(`tool.${active}`)} · ${t('app.name')}`;
    if (task) lastInTask.current[task.id] = active;
  }, [active, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  function go(id) {
    if (id === active) return;
    window.location.hash = id;
    window.scrollTo(0, 0);
    mainRef.current?.focus({ preventScroll: true });
  }

  const goTask = (tk) => go(lastInTask.current[tk.id] || tk.tools[0]);
  const ToggleIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  const subTools = task && task.tools.length > 1 ? task.tools : null;

  return (
    <LangContext.Provider value={{ lang, setLang }}>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); mainRef.current?.focus(); }}>
        {t('shell.skip')}
      </a>

      {/* Phone: top bar with language and emergency call; tasks live in the bottom bar */}
      <header className="phone-nav">
        <div className="phone-top">
          <div className="brand">
            <span className="brand-mark"><Sprout {...ICON_PROPS} /></span>
            <span className="brand-name">{t('app.name')}</span>
          </div>
          <label htmlFor="phone-lang" className="sr-only">{t('shell.language')}</label>
          <select id="phone-lang" value={lang} onChange={(e) => setLang(e.target.value)} className="lang-select">
            {UI_LANGS.map((l) => <option key={l.code} value={l.code}>{l.label}</option>)}
          </select>
          <a className="btn sos call-chip" href="tel:112" aria-label={t('shell.call112')}>
            <Phone {...ICON_PROPS} /> 112
          </a>
        </div>
      </header>

      <div className={`layout${collapsed ? ' collapsed' : ''}`}>
        <nav className="sidebar" aria-label={t('app.name')}>
          <div className="brand-row">
            {!collapsed && (
              <div className="brand">
                <span className="brand-mark"><Sprout {...ICON_PROPS} /></span>
                <span className="brand-name">{t('app.name')}</span>
              </div>
            )}
            <button
              type="button"
              className="icon-btn"
              onClick={() => setCollapsed(!collapsed)}
              aria-label={collapsed ? t('shell.expand') : t('shell.collapse')}
              aria-expanded={!collapsed}
              title={collapsed ? t('shell.expand') : t('shell.collapse')}
            >
              <ToggleIcon {...ICON_PROPS} />
            </button>
          </div>

          {!collapsed && (
            <div className="side-tools">
              <div className="segmented lang-switch" role="group" aria-label={t('shell.language')}>
                {UI_LANGS.map((l) => (
                  <button key={l.code} type="button" aria-pressed={lang === l.code} onClick={() => setLang(l.code)}>{l.label}</button>
                ))}
              </div>
              <a className="btn sos" href="tel:112"><Phone {...ICON_PROPS} /> {t('shell.call112')}</a>
            </div>
          )}

          {TASKS.map((tk) => (
            <div key={tk.id} className={`group tone-${tk.tone}`}>
              {tk.tools.length > 1 && <div className="group-title">{t(`task.${tk.id}`)}</div>}
              {tk.tools.map((id) => <ToolButton key={id} id={id} active={active} collapsed={collapsed} t={t} go={go} />)}
            </div>
          ))}

          {!collapsed && (
            <details className="group demo-group tone-village" open={DEMO_TOOLS.includes(active)}>
              <summary className="group-title">
                <ChevronRight size={14} strokeWidth={1.75} className="chev" aria-hidden="true" /> {t('task.demo')}
              </summary>
              {DEMO_TOOLS.map((id) => <ToolButton key={id} id={id} active={active} collapsed={collapsed} t={t} go={go} />)}
            </details>
          )}

          {!collapsed && (
            <div className="theme-switch">
              <span className="small muted" id="theme-label">{t('shell.theme')}</span>
              <div className="segmented" role="group" aria-labelledby="theme-label">
                {THEMES.map((code) => (
                  <button key={code} type="button" aria-pressed={theme === code} onClick={() => setTheme(code)}>{t(`shell.${code}`)}</button>
                ))}
              </div>
            </div>
          )}
        </nav>

        <main className="content" id="main" ref={mainRef} tabIndex={-1} style={{ outline: 'none' }}>
          {storageFailed && (
            <div className="alert-line" role="alert" style={{ marginBottom: 16 }}>
              <TriangleAlert {...ICON_PROPS} />
              <p>{t('shell.storageFailed')}</p>
            </div>
          )}

          {subTools && (
            <div className={`subtabs tone-${task.tone}`} role="tablist" aria-label={t(`task.${task.id}`)}>
              {subTools.map((id) => {
                const Icon = FEATURE_ICONS[id];
                return (
                  <button key={id} type="button" role="tab" aria-selected={id === active} onClick={() => go(id)}>
                    <Icon {...ICON_PROPS} /> {t(`tool.${id}`)}
                  </button>
                );
              })}
            </div>
          )}

          <FeatureHead id={active} />
          <Screen key={active} go={go} />

          <p className="page-foot">
            <a href="#about" onClick={(e) => { e.preventDefault(); go('about'); }}>{t('shell.demoInfo')}</a>
          </p>
        </main>
      </div>

      <nav className="bottom-nav" aria-label={t('app.name')}>
        {TASKS.map((tk) => {
          const Icon = TASK_ICONS[tk.id];
          const current = task && task.id === tk.id;
          return (
            <button key={tk.id} type="button" className={`tone-${tk.tone}`} aria-current={current ? 'page' : undefined} onClick={() => goTask(tk)}>
              <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
              <span>{t(`tab.${tk.id}`)}</span>
            </button>
          );
        })}
      </nav>

      <ReadAloud />
    </LangContext.Provider>
  );
}
