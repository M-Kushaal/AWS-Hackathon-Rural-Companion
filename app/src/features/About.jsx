import { TASKS, DEMO_TOOLS, BUILD_STATUS } from '../features.js';
import { useT } from '../lib/i18n.js';
import { FEATURE_ICONS, ICON_PROPS } from '../components/icons.js';

// For judges and reviewers: what each module runs on. Everyday users never need this page.
export default function About({ go }) {
  const t = useT();
  const Row = ({ id }) => {
    const Icon = FEATURE_ICONS[id];
    const [status, detail] = BUILD_STATUS[id];
    const cls = status === 'Working' ? 'build' : status === 'Sample data' ? 'mock' : '';
    return (
      <tr>
        <td>
          <a href={`#${id}`} onClick={(e) => { e.preventDefault(); go?.(id); }} className="row" style={{ gap: 8, alignItems: 'center' }}>
            <Icon {...ICON_PROPS} /> {t(`tool.${id}`)}
          </a>
          <span className="meta">{detail}</span>
        </td>
        <td><span className={`status-chip ${cls}`}>{status}</span></td>
      </tr>
    );
  };

  return (
    <div className="stack">
      <section className="panel stack">
        <h2>{t('app.name')}</h2>
        <p>
          A helper for farmers and villagers in Maharashtra, built for the Techfest Campus to Cloud hackathon. The main
          journey: ask a question by voice in Marathi, see which mandi leaves the most money after transport, find a
          scheme, check land papers, and keep records on the phone.
        </p>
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
          These show how a module would work. They run on sample data or are not connected yet, so they are kept out of
          the main tasks.
        </p>
        <table className="table"><tbody>{DEMO_TOOLS.map((id) => <Row key={id} id={id} />)}</tbody></table>
      </section>

      <section className="panel stack">
        <h2>Data and AI</h2>
        <ul className="list">
          <li>Mandi prices: AGMARKNET daily report through data.gov.in. The feed holds the current day only; the last saved report is shown, with its date, until today’s reports arrive.</li>
          <li>Weather: Open-Meteo forecast and archive.</li>
          <li>Answers, translation, photo reading and document reading: Amazon Bedrock (Claude Haiku) on AWS, Google Gemini when run locally. Spoken Marathi uses Gemini, because Amazon Polly has no Marathi voice. Keys stay on the server.</li>
          <li>Health facilities: OpenStreetMap, saved as a dated file. Emergency care is shown only where OpenStreetMap records it.</li>
          <li>Records stay in this browser. Saved items has a backup download.</li>
        </ul>
      </section>
    </div>
  );
}
