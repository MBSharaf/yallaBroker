import { buttonClass, GlassCard, useLocale } from '@yallabroker/ui';
import { Download } from '@yallabroker/ui/icons';

/** Built and published by .github/workflows/android-apk.yml. */
export const ANDROID_APK_URL = 'https://github.com/MBSharaf/yallaBroker/releases/download/android-latest/yallabroker.apk';

const COPY = {
  en: {
    android: 'Android phone',
    download: 'Download the app',
    androidSteps: [
      'Open this page on the phone and press the button.',
      'When the download ends, open the file.',
      'If the phone asks, allow your browser to install apps, then press Install.',
    ],
    androidNote: 'This is a trial copy from outside Google Play, so the phone can show a warning.',
    ios: 'iPhone',
    iosIntro: 'There is no iPhone app yet. You can put the website on your home screen:',
    iosSteps: ['Open this website in Safari.', 'Press Share, then “Add to Home Screen”.', 'Press Add.'],
    iosNote: 'Notifications do not reach the iPhone this way.',
  },
  ar: {
    android: 'موبايل أندرويد',
    download: 'نزّل التطبيق',
    androidSteps: [
      'افتح الصفحة دي من الموبايل ودوس على الزرار.',
      'لما التنزيل يخلص، افتح الملف.',
      'لو الموبايل سألك، اسمح للمتصفح بتثبيت التطبيقات، وبعدين دوس «تثبيت».',
    ],
    androidNote: 'دي نسخة تجريبية من برّه Google Play، فممكن الموبايل يطلّع تحذير.',
    ios: 'آيفون',
    iosIntro: 'لسه مفيش تطبيق للآيفون. تقدر تحط الموقع على الشاشة الرئيسية:',
    iosSteps: ['افتح الموقع من Safari.', 'دوس «مشاركة»، وبعدين «إضافة إلى الشاشة الرئيسية».', 'دوس «إضافة».'],
    iosNote: 'الإشعارات مش بتوصل للآيفون بالطريقة دي.',
  },
} as const;

function Steps({ items }: { items: readonly string[] }) {
  return (
    <ol className="list-decimal space-y-2 ps-5 text-sm">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ol>
  );
}

export function GetAppPage() {
  const { locale } = useLocale();
  const t = COPY[locale];
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <GlassCard className="flex flex-col items-start gap-4">
        <h2 className="text-lg font-semibold">{t.android}</h2>
        <a href={ANDROID_APK_URL} className={buttonClass()}>
          <Download aria-hidden className="size-5" />
          {t.download}
        </a>
        <Steps items={t.androidSteps} />
        <p className="text-sm text-ink-soft">{t.androidNote}</p>
      </GlassCard>
      <GlassCard className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">{t.ios}</h2>
        <p className="text-sm">{t.iosIntro}</p>
        <Steps items={t.iosSteps} />
        <p className="text-sm text-ink-soft">{t.iosNote}</p>
      </GlassCard>
    </div>
  );
}
