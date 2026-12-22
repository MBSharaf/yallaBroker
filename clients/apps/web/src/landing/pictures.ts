import type { Locale } from '@yallabroker/ui';
import assistantChatAr from '../public/img/assistant-chat-ar.webp';
import assistantChatEn from '../public/img/assistant-chat-en.webp';
import clientsAr from '../public/img/clients-ar.webp';
import clientsEn from '../public/img/clients-en.webp';
import commissionsAr from '../public/img/commissions-ar.webp';
import commissionsEn from '../public/img/commissions-en.webp';
import developerHomeAr from '../public/img/developer-home-ar.webp';
import developerHomeEn from '../public/img/developer-home-en.webp';
import phoneChatAr from '../public/img/phone-chat-ar.webp';
import phoneChatEn from '../public/img/phone-chat-en.webp';
import priceImportAr from '../public/img/price-import-ar.webp';
import priceImportEn from '../public/img/price-import-en.webp';
import unitAr from '../public/img/unit-ar.webp';
import unitEn from '../public/img/unit-en.webp';

type Picture = { src: string; width: number; height: number };
const picture = (width: number, height: number, src: string): Picture => ({ src, width, height });

/** The product's screens with made-up companies, people and prices, in the language of the page. */
export const PICTURES: Record<Locale, Record<'developerHome' | 'priceImport' | 'assistantChat' | 'clients' | 'unit' | 'commissions' | 'phoneChat', Picture>> = {
  ar: {
    developerHome: picture(1700, 1062, developerHomeAr),
    priceImport: picture(1500, 817, priceImportAr),
    assistantChat: picture(698, 1085, assistantChatAr),
    clients: picture(1500, 1341, clientsAr),
    unit: picture(1500, 1327, unitAr),
    commissions: picture(1500, 374, commissionsAr),
    phoneChat: picture(624, 1251, phoneChatAr),
  },
  en: {
    developerHome: picture(1700, 1062, developerHomeEn),
    priceImport: picture(1500, 817, priceImportEn),
    assistantChat: picture(698, 1142, assistantChatEn),
    clients: picture(1500, 1341, clientsEn),
    unit: picture(1500, 1385, unitEn),
    commissions: picture(1500, 374, commissionsEn),
    phoneChat: picture(624, 1251, phoneChatEn),
  },
};
