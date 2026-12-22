import type { Question } from './parts';

interface QuestionSet {
  general: Question[];
  developers: Question[];
  brokerages: Question[];
  prices: Question[];
}

const pairs = (...list: [string, string][]): Question[] => list.map(([question, answer]) => ({ question, answer }));

const ar: QuestionSet = {
  general: pairs(
    ['بتاخدوا عمولة على البيع؟', 'لا. دخلنا من الاشتراكات والإعلانات بس، والإعلان بيبقى مكتوب عليه إنه إعلان. الصفقة وعمولتها بينك وبين الطرف التاني.'],
    ['بتبيعوا عقارات أو بتنافسونا؟', 'لا. إحنا منصة محايدة، ومابنبيعش أي وحدة.'],
    ['مين يقدر ينضم؟', 'شركات التطوير وشركات التسويق العقاري بس. فريقنا بيراجع كل شركة قبل ما تدخل.'],
    ['المراجعة بتاخد قد إيه؟', 'عادةً أقل من 24 ساعة، وبيوصلك الرد على الإيميل.'],
  ),
  developers: pairs(
    ['لازم أدخل الوحدات واحدة واحدة؟', 'لا. ارفع ملف Excel بتاعك زي ما هو. هتشوف كل تغيير قبل ما تأكد، ومفيش حاجة بتتغير من غير موافقتك.'],
    ['مين هيشوف أسعاري؟', 'انت اللي تحدد لكل مشروع: كل الشركات، أو ملخص بس، أو شركاء VIP بتوعك.'],
    ['المساعد بيرد منين؟', 'من بيانات شركتك وحدها. ولو السؤال محتاج حد، بيحوّل المحادثة لموظف عندك.'],
    ['هسيب جروبات الواتساب؟', 'مش لازم. ابعت لينك مشروعك على الجروبات، والبروكر يدخل منه على الأسعار الحقيقية.'],
  ),
  brokerages: pairs(
    ['الباقة المجانية فيها إيه؟', '5 موظفين في مصر، وكل الأسعار والوحدات، ومحادثة المساعد، وتسجيل العملاء بإيصال.'],
    ['لو شركتين سجلوا نفس العميل؟', 'كل تسجيل ليه إيصال بالساعة والدقيقة والثانية ومايتغيرش. فواضح مين سجل الأول.'],
    ['عمولتي بتوصل إزاي؟', 'المطور بيدفعها ليك مباشرة. إحنا بس بنوريك المستحق واللي وصلك.'],
  ),
  prices: pairs(
    ['الأسعار دي لأنهي بلد؟', 'اختار بلدك من فوق الباقات. السعر بيتحدد حسب بلد شركتك.'],
    ['خصم الإطلاق لمين؟', '25% لأول 10 مطورين وأول 10 شركات تسويق. السعر الكبير اللي في الكارت هو اللي بتدفعه.'],
    ['الاشتراك بيتجدد لوحده؟', 'لا. بتدفع لفترة محددة، ولو ماجددتش الباقة بتقف في آخرها وبياناتك بتفضل موجودة.'],
    ['بياناتي في أمان؟', 'بيانات كل شركة معزولة عن غيرها، ومابنبيعهاش. ومدير الشركة هو اللي يحدد كل موظف يشوف إيه.'],
  ),
};

const en: QuestionSet = {
  general: pairs(
    ['Do you take commission on sales?', 'No. We earn from subscriptions and adverts only, and every advert is labelled. The deal and its commission stay between you and the other company.'],
    ['Do you sell property or compete with us?', 'No. We are neutral and do not sell any units.'],
    ['Who can join?', 'Developers and real estate brokerages only. Our team reviews every company before it gets in.'],
    ['How long does the review take?', 'Usually less than 24 hours. The answer comes by email.'],
  ),
  developers: pairs(
    ['Do I have to enter units one by one?', 'No. Upload your Excel file as it is. You see every change before you confirm, and nothing changes without your approval.'],
    ['Who will see my prices?', 'You decide for each project: all companies, a summary only, or your own VIP partners.'],
    ['Where does the assistant get its answers?', 'From your company’s data only. If a question needs a person, it passes the chat to your staff.'],
    ['Do I have to leave my WhatsApp groups?', 'No. Send your project link to the groups, and brokers open the real prices from it.'],
  ),
  brokerages: pairs(
    ['What is in the free plan?', '5 staff in Egypt, all prices and units, chat with the assistant, and client receipts.'],
    ['What if two companies register the same client?', 'Every registration has a receipt with the hour, minute and second, and it cannot change. So it is clear who was first.'],
    ['How do I get my commission?', 'The developer pays you directly. We only show what is due and what you have received.'],
  ),
  prices: pairs(
    ['Which country are these prices for?', 'Choose your country above the plans. The price depends on where your company is.'],
    ['Who gets the launch offer?', '25% off for the first 10 developers and the first 10 brokerages. The big price on the card is what you pay.'],
    ['Does the subscription renew by itself?', 'No. You pay for a fixed period. If you do not renew, the plan stops at the end and your data stays.'],
    ['Is my data safe?', 'Each company’s data is kept apart from the others and we do not sell it. Your administrator decides what each employee sees.'],
  ),
};

export const questions = { ar, en };
