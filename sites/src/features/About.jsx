import { TASKS, DEMO_TOOLS, BUILD_STATUS } from '../features.js';
import { useT } from '../lib/i18n.js';
import { FEATURE_ICONS, ICON_PROPS } from '../components/icons.js';

// For judges and reviewers: what each module runs on. Everyday users never need this page.
export default function About({ go }) {
  const t = useT();
  const Row = ({ id }) => {
    const Icon = FEATURE_ICONS[id];
    const [status] = BUILD_STATUS[id];
    const cls = status === 'Working' ? 'build' : status === 'Sample data' ? 'mock' : '';
    return (
      <tr>
        <td>
          <a href={`#${id}`} onClick={(e) => { e.preventDefault(); go?.(id); }} className="row" style={{ gap: 8, alignItems: 'center' }}>
            <Icon {...ICON_PROPS} /> {t(`tool.${id}`)}
          </a>
          <span className="meta">{t(`about.detail.${id}`)}</span>
        </td>
        <td><span className={`status-chip ${cls}`}>{t(`about.status.${status}`)}</span></td>
      </tr>
    );
  };

  return (
    <div className="stack">
      <section className="panel stack">
        <h2>{t('app.name')}</h2>
        <p>
          {t('about.intro')}
        </p>
      </section>

      <section className="panel stack">
        <h2>{t('about.team')}</h2>
        <p><strong>Never_Gonna_Give_You_Up</strong><br />Kushaal Matam &amp; Ganesh Preetham Vulise<br /><span className="meta">{t('about.teamId')}: TM-878C547CA32</span></p>
      </section>

      {TASKS.map((tk) => (
        <section key={tk.id} className={`panel tone-${tk.tone}`}>
          <h2>{t(`task.${tk.id}`)}</h2>
          <table className="table"><tbody>{tk.tools.map((id) => <Row key={id} id={id} />)}</tbody></table>
        </section>
      ))}

      <section className="panel tone-village">
        <h2>{t('task.demo')}</h2>
        <p className="small muted" style={{ marginBottom: 8 }}>
          {t('about.demo')}
        </p>
        <table className="table"><tbody>{DEMO_TOOLS.map((id) => <Row key={id} id={id} />)}</tbody></table>
      </section>

      <section className="panel stack">
        <h2>{t('about.dataTitle')}</h2>
        <ul className="list">
          {['priceData', 'weatherData', 'aiData', 'facilityData', 'recordData'].map((key) => <li key={key}>{t(`about.${key}`)}</li>)}
        </ul>
      </section>
    </div>
  );
}
