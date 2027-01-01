import { router } from 'expo-router';
import SearchX from 'lucide-react-native/icons/search-x';
import { useTr } from '../session/locale';
import { Button } from '../ui/Button';
import { Empty } from '../ui/Empty';
import { LocaleButton, Screen } from '../ui/Screen';

/** Shown for an address that the app does not know. */
export default function NotFoundScreen() {
  const tr = useTr();
  return (
    <Screen noBack title={tr('Page not found', 'الصفحة مش موجودة')} action={<LocaleButton />}>
      <Empty icon={SearchX} title={tr('Nothing here', 'مفيش حاجة هنا')} text={tr('This link is wrong, or the page moved.', 'اللينك ده غلط، أو الصفحة اتنقلت.')}>
        <Button label={tr('Go to the start', 'ارجع للبداية')} onPress={() => router.replace('/')} />
      </Empty>
    </Screen>
  );
}
