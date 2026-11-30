import { DEMO_TOOLS, LOCALIZED, toneOf } from '../features.js';
import { VILLAGES } from '../data/seed.js';
import { useStored } from '../lib/storage.js';
import { useLang, useT } from '../lib/i18n.js';
import { FEATURE_ICONS } from './icons.js';

export function FeatureHead({ id }) {
  const t = useT();
  const { lang } = useLang();
  const Icon = FEATURE_ICONS[id];
  const demo = DEMO_TOOLS.includes(id);
  const untranslated = lang !== 'en' && !LOCALIZED.has(id);
  return (
    <header className={`feature-head tone-${toneOf(id)}`}>
      <span className="head-tile" aria-hidden="true">
        <Icon size={20} strokeWidth={1.75} />
      </span>
      <div className="head-text">
        <h1>{t(`tool.${id}`)}</h1>
        <p className="summary">{t(`tool.${id}.s`)}</p>
        {demo && <span className="status-chip mock">{t('screen.demo')}</span>}
        {untranslated && <span className="small muted">{t('screen.notTranslated')}</span>}
      </div>
    </header>
  );
}

// The farmer's village. Shared by every tab, so one choice drives weather, map and selling.
export function useVillage() {
  return useStored('village', 'lasalgaon');
}

export function VillagePicker({ value, onChange, label, id = 'village' }) {
  const t = useT();
  return (
    <div className="field">
      <label htmlFor={id}>{label || t('common.village')}</label>
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        {VILLAGES.map((v) => (
          <option key={v.id} value={v.id}>
            {v.name}, {v.district}
          </option>
        ))}
      </select>
    </div>
  );
}

export function villageById(id) {
  return VILLAGES.find((v) => v.id === id) || VILLAGES[0];
}
