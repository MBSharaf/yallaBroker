import { useLocale } from '@yallabroker/ui';
import { Lock, Scale, ShieldCheck, Wallet } from '@yallabroker/ui/icons';
import { CallBanner } from '../landing/sections';
import { PageHead, SiteFrame } from '../public/SiteFrame';
import { companyCopy } from './companyCopy';

const VALUE_ICONS = [ShieldCheck, Wallet, Scale, Lock];

export function AboutPage() {
  const { locale } = useLocale();
  const { title, lead, why, values } = companyCopy[locale].about;
  return (
    <SiteFrame title={title}>
      <PageHead title={title} lead={lead} view="side" />
      <section className="pub-wrap pub-section pt-5">
        <div className="pub-box is-deep">
          <h2 className="pub-h2 is-small">{why.title}</h2>
          {why.text.map((line) => (
            <p key={line} className="pub-lead">
              {line}
            </p>
          ))}
        </div>
      </section>
      <section className="pub-wrap pub-section pt-5">
        <h2 className="pub-h2 pub-center">{values.title}</h2>
        <ul className="pub-row is-4">
          {values.items.map((value, index) => {
            const Icon = VALUE_ICONS[index] ?? ShieldCheck;
            return (
              <li key={value.title} className="pub-box">
                <span className="pub-badge">
                  <Icon aria-hidden className="pub-icon" />
                </span>
                <h3>{value.title}</h3>
                <p>{value.text}</p>
              </li>
            );
          })}
        </ul>
      </section>
      <CallBanner />
    </SiteFrame>
  );
}
