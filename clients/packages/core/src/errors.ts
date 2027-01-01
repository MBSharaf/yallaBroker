import { ApiError } from './client';

export type Locale = 'ar' | 'en';

const MESSAGES: Record<string, Record<Locale, string>> = {
  NETWORK: {
    en: 'No connection. Check your internet and try again.',
    ar: 'مفيش اتصال. اتأكد من النت وحاول تاني.',
  },
  RATE_LIMITED: {
    en: 'Too many attempts. Wait a minute, then try again.',
    ar: 'محاولات كتير. استنى دقيقة وحاول تاني.',
  },
  ACCESS_FORBIDDEN: {
    en: 'You do not have permission to do this.',
    ar: 'معندكش صلاحية تعمل ده.',
  },
  UNAUTHENTICATED: {
    en: 'Your session ended. Sign in again.',
    ar: 'وقت دخولك خلص. سجّل الدخول تاني.',
  },
  VALIDATION_FAILED: {
    en: 'Some values are not accepted. Check them and try again.',
    ar: 'فيه بيانات مش مظبوطة. راجعها وحاول تاني.',
  },
  CONCURRENCY_CONFLICT: {
    en: 'Someone else just changed this. Reload and try again.',
    ar: 'فيه حد غيرك عدّل البيانات دي حالًا. حدّث الصفحة وحاول تاني.',
  },
  SERVICE_NOT_OPEN: {
    en: 'This service is not open yet. Nothing was sent.',
    ar: 'الخدمة دي لسه مش مفتوحة، ومفيش حاجة اتبعتت.',
  },
  SUPPORT_TICKET_NOT_FOUND: {
    en: 'We could not find this ticket.',
    ar: 'مش لاقيين التذكرة دي.',
  },
  CLIENT_ALREADY_PROTECTED: {
    en: 'Another company already registered this client on this project, and their protection period has not ended. Try another project, or try again later.',
    ar: 'شركة تانية سجلت العميل ده على المشروع قبلك، ومدة حمايته لسه ماخلصتش. جرّب مشروع تاني، أو حاول بعدين.',
  },
  CLIENT_ALREADY_IN_YOUR_COMPANY: {
    en: 'Your company already registered this client on this project. Look for them in Clients.',
    ar: 'شركتك مسجلة العميل ده على المشروع قبل كده. دوّر عليه في صفحة العملاء.',
  },
  CLIENT_HELD_ON_PROJECT: {
    en: 'This client already has another open registration on this project.',
    ar: 'العميل ده عنده تسجيل تاني مفتوح على نفس المشروع.',
  },
  NO_CLIENTS_TO_MOVE: {
    en: 'This employee has no clients to move.',
    ar: 'الموظف ده معندوش عملاء يتنقلوا.',
  },
  FOLLOW_UP_NOT_FOUND: {
    en: 'We could not find this reminder.',
    ar: 'مش لاقيين التذكير ده.',
  },
  UNIT_HOLD_NOT_FOUND: {
    en: 'We could not find this hold request.',
    ar: 'مش لاقيين طلب الحجز ده.',
  },
  UNIT_HOLD_CLOSED: {
    en: 'This hold request was already answered or ended.',
    ar: 'طلب الحجز ده اترد عليه أو خلص.',
  },
  UNIT_HOLD_ALREADY_OPEN: {
    en: 'Your company already has an open request on this unit.',
    ar: 'شركتك عندها طلب مفتوح على الوحدة دي.',
  },
  MFA_REQUIRED_FOR_ADMINS: {
    en: 'Two-step sign-in is required for platform admins and cannot be turned off.',
    ar: 'التحقق بخطوتين إجباري لمسؤولي المنصة، ومينفعش يتقفل.',
  },
  PRICE_NEEDS_APPROVAL: {
    en: 'This price is below the limit of your company. A manager must approve it.',
    ar: 'السعر ده أقل من الحد اللي شركتك محدداه، ولازم مدير يوافق عليه.',
  },
  PRICE_APPROVAL_ALREADY_WAITING: {
    en: 'There is already a price waiting for approval on this unit.',
    ar: 'فيه سعر تاني على الوحدة دي مستني موافقة.',
  },
  PRICE_APPROVAL_CLOSED: {
    en: 'This request was already answered.',
    ar: 'الطلب ده اترد عليه خلاص.',
  },
  PRICE_CHANGED_SINCE_REQUEST: {
    en: 'The price of the unit changed after this request. Refuse it and ask for a new one.',
    ar: 'سعر الوحدة اتغير بعد الطلب ده. ارفضه واطلب واحد جديد.',
  },
  OBJECTION_ALREADY_OPEN: {
    en: 'There is already an objection waiting for an answer on this commission.',
    ar: 'فيه اعتراض على العمولة دي لسه مستني رد.',
  },
  OBJECTION_ALREADY_ANSWERED: {
    en: 'This objection was already answered.',
    ar: 'الاعتراض ده اترد عليه خلاص.',
  },
  TARGET_SUBJECT_NOT_FOUND: {
    en: 'Choose an active employee or a brokerage.',
    ar: 'اختار موظف شغال أو شركة تسويق.',
  },
  DISCOUNT_CODE_NOT_USABLE: {
    en: 'This discount code is not valid for this plan, or it ended.',
    ar: 'كود الخصم ده مش شغال على الباقة دي، أو خلص.',
  },
  DISCOUNT_CODE_ALREADY_USED: {
    en: 'Your company already used this discount code.',
    ar: 'شركتك استخدمت كود الخصم ده قبل كده.',
  },
  DISCOUNT_CODE_EXISTS: {
    en: 'This discount code already exists.',
    ar: 'كود الخصم ده موجود بالفعل.',
  },
  DISCOUNT_CODE_NOT_FOUND: {
    en: 'We could not find this discount code.',
    ar: 'مش لاقيين كود الخصم ده.',
  },
  PLAN_FREE_STATE_LOCKED: {
    en: 'A free plan stays free, and a paid plan stays paid.',
    ar: 'الباقة المجانية بتفضل مجانية، والمدفوعة بتفضل مدفوعة.',
  },
  PROJECT_HIDDEN_BY_PLATFORM: {
    en: 'The platform team hid this project. Contact support to publish it again.',
    ar: 'إدارة المنصة أخفت المشروع ده. كلم الدعم عشان يرجع يتنشر.',
  },
  PROJECT_STATE_CHANGED: {
    en: 'This project changed in the meantime. Reload the page.',
    ar: 'المشروع حالته اتغيرت. حدّث الصفحة.',
  },
  INVALID_CREDENTIALS: {
    en: 'The email or password is not correct.',
    ar: 'الإيميل أو كلمة السر غلط.',
  },
  ACCOUNT_LOCKED: {
    en: 'This account is locked after several failed attempts. Try again in 15 minutes.',
    ar: 'الحساب اتقفل بعد كذا محاولة غلط. حاول تاني بعد 15 دقيقة.',
  },
  ACCOUNT_DISABLED: {
    en: 'This account is deactivated. Contact your company administrator.',
    ar: 'الحساب ده موقوف. كلم مدير شركتك.',
  },
  COMPANY_SUSPENDED: {
    en: 'Your company account is suspended.',
    ar: 'حساب شركتك موقوف دلوقتي.',
  },
  MFA_INVALID_CODE: {
    en: 'This code is not correct. Use the newest code in your authenticator app.',
    ar: 'الكود غلط. اكتب آخر كود ظاهر في تطبيق الأكواد.',
  },
  MFA_CHALLENGE_INVALID: {
    en: 'This sign-in attempt expired. Start again.',
    ar: 'محاولة الدخول دي وقتها خلص. ابدأ من الأول.',
  },
  EMAIL_TOKEN_INVALID: {
    en: 'This link is not valid or has expired.',
    ar: 'اللينك ده مش شغال أو وقته خلص.',
  },
  RESET_TOKEN_INVALID: {
    en: 'This link is not valid or has expired. Ask for a new one.',
    ar: 'اللينك ده مش شغال أو وقته خلص. اطلب لينك جديد.',
  },
  INVITATION_INVALID: {
    en: 'This invitation link is not valid.',
    ar: 'لينك الدعوة ده مش شغال.',
  },
  INVITATION_CANCELLED: {
    en: 'Your company cancelled this invitation.',
    ar: 'شركتك لغت الدعوة دي.',
  },
  INVITATION_ALREADY_ACCEPTED: {
    en: 'This invitation was already used. Sign in instead.',
    ar: 'الدعوة دي اتستخدمت قبل كده. سجّل الدخول.',
  },
  INVITATION_EXPIRED: {
    en: 'This invitation expired. Ask your company to send it again.',
    ar: 'الدعوة وقتها خلص. اطلب من شركتك تبعتها تاني.',
  },
  PENDING_INVITATION_EXISTS: {
    en: 'This person already has a pending invitation.',
    ar: 'الشخص ده عنده دعوة لسه مستنية.',
  },
  USER_EMAIL_ALREADY_REGISTERED: {
    en: 'This email already has an account on the platform.',
    ar: 'الإيميل ده عليه حساب على المنصة.',
  },
  DUPLICATE_EMAIL: {
    en: 'An account with this email already exists.',
    ar: 'فيه حساب بالإيميل ده.',
  },
  DUPLICATE_COMMERCIAL_REGISTER: {
    en: 'This commercial register number is already registered.',
    ar: 'رقم السجل التجاري ده متسجل قبل كده.',
  },
  MISSING_REQUIRED_DOCUMENTS: {
    en: 'This company cannot be approved until it sends every required document.',
    ar: 'مينفعش نقبل الشركة قبل ما تبعت كل المستندات المطلوبة.',
  },
  INVALID_STATUS_TRANSITION: {
    en: 'The company status changed. Reload to see it.',
    ar: 'حالة الشركة اتغيرت. حدّث الصفحة عشان تشوفها.',
  },
  FILE_CONTENT_MISMATCH: {
    en: 'This file is damaged or is not the type its name says.',
    ar: 'الملف تالف، أو نوعه غير اللي مكتوب في اسمه.',
  },
  PRIVILEGE_ESCALATION_BLOCKED: {
    en: 'You cannot give access that you do not have yourself.',
    ar: 'مينفعش تدي حد صلاحية مش معاك.',
  },
  ROLE_ABOVE_YOUR_PERMISSIONS: {
    en: 'This role has permissions you do not have, so you cannot change it.',
    ar: 'الدور ده فيه صلاحيات مش معاك، فمينفعش تعدّله.',
  },
  CANNOT_MODIFY_COMPANY_OWNER: {
    en: 'Only a company owner can change another owner.',
    ar: 'صاحب الشركة بس هو اللي يقدر يعدّل صاحب شركة تاني.',
  },
  LAST_COMPANY_OWNER_PROTECTED: {
    en: 'The company must keep at least one active owner.',
    ar: 'لازم يفضل للشركة صاحب واحد شغال على الأقل.',
  },
  OWNER_ROLE_CORE_PERMISSIONS_REQUIRED: {
    en: 'The owner role must keep its team and role permissions.',
    ar: 'دور صاحب الشركة لازم يفضل معاه صلاحيات الفريق والأدوار.',
  },
  ROLE_IN_USE: {
    en: 'Move the people who have this role to another one first.',
    ar: 'انقل الموظفين اللي على الدور ده لدور تاني الأول.',
  },
  DUPLICATE_ROLE_NAME: {
    en: 'A role with this name already exists.',
    ar: 'فيه دور بالاسم ده.',
  },
  DUPLICATE_TEAM_NAME: {
    en: 'A team with this name already exists.',
    ar: 'فيه فريق بالاسم ده.',
  },
  PROJECT_NAME_TAKEN: {
    en: 'You already have a project with this name.',
    ar: 'عندك مشروع بالاسم ده.',
  },
  UNIT_CODE_TAKEN: {
    en: 'This project already has a unit with this code.',
    ar: 'المشروع فيه وحدة بالكود ده.',
  },
  UNIT_ROWVERSION_CONFLICT: {
    en: 'A colleague changed this unit a moment ago. Close this window to see the new values.',
    ar: 'زميلك عدّل الوحدة دي حالًا. اقفل النافذة دي عشان تشوف الجديد.',
  },
  PROJECT_ROWVERSION_CONFLICT: {
    en: 'A colleague changed this project a moment ago. Close this window to see the new values.',
    ar: 'زميلك عدّل المشروع ده حالًا. اقفل النافذة دي عشان تشوف الجديد.',
  },
  PROJECT_HAS_RESERVED_OR_SOLD_UNITS: {
    en: 'This project has reserved or sold units. Archive it instead.',
    ar: 'المشروع ده فيه وحدات محجوزة أو مباعة. أرشفه بدل ما تحذفه.',
  },
  UNIT_RESERVED_OR_SOLD: {
    en: 'A reserved or sold unit cannot be deleted.',
    ar: 'مينفعش تحذف وحدة محجوزة أو مباعة.',
  },
  CONTENT_NOT_PUBLIC: {
    en: 'Publish the project and show it to everyone first. Private projects cannot go into a WhatsApp message.',
    ar: 'انشر المشروع وخليه ظاهر للكل الأول. المشروعات الخاصة مش بتدخل في رسالة واتساب.',
  },
  SHEET_UNREADABLE: {
    en: 'We cannot read this file. Save it as XLSX or CSV and try again.',
    ar: 'مش عارفين نقرا الملف ده. احفظه XLSX أو CSV وحاول تاني.',
  },
  SHEET_TOO_LARGE: {
    en: 'The file is too large. It may hold up to 2,000 units and 5 MB.',
    ar: 'الملف كبير. الحد الأقصى 2,000 وحدة و5 ميجابايت.',
  },
  SHEET_EMPTY: {
    en: 'We found no units in this file.',
    ar: 'مالقيناش وحدات في الملف ده.',
  },
  IMPORT_CONFLICT: {
    en: 'The project changed after you uploaded the file. Nothing was saved. Upload the file again to see the current differences.',
    ar: 'المشروع اتغير بعد ما رفعت الملف، ومفيش حاجة اتحفظت. ارفع الملف تاني عشان تشوف الفرق دلوقتي.',
  },
  IMPORT_CLOSED: {
    en: 'This file was already saved or discarded.',
    ar: 'الملف ده اتحفظ أو اتلغى قبل كده.',
  },
  PLAN_REQUIRED: {
    en: 'The company has no running plan, so nothing new can be added. The account owner can pay from the Plan & Billing page.',
    ar: 'اشتراك الشركة مش شغال، فمينفعش تضيف جديد. صاحب الحساب يقدر يدفع من صفحة الاشتراك.',
  },
  PLAN_FEATURE_LOCKED: {
    en: 'Upgrade your plan. This feature is not included in the plan you have now.',
    ar: 'رقّي باقتك. الميزة دي مش موجودة في باقتك الحالية.',
  },
  SEAT_LIMIT_REACHED: {
    en: 'Your plan has no free seat for another employee. Upgrade the plan or add a seat.',
    ar: 'وصلت لأقصى عدد الموظفين في باقتك. رقِّ الباقة أو أضف موظفًا زيادة.',
  },
  PROJECT_LIMIT_REACHED: {
    en: 'Your plan has no room for more projects. Upgrade the plan to add more.',
    ar: 'وصلت لأقصى عدد المشروعات في باقتك. رقِّ الباقة لإضافة المزيد.',
  },
  SPONSORED_PUSH_DAILY_LIMIT_REACHED: {
    en: 'Anti-Spam daily limit reached for Sponsored Launch Boost pushes today.',
    ar: 'وصلت إشعارات الإعلانات إلى حدها اليومي. حاول غدًا.',
  },
  CAMPAIGN_NOT_ACTIVE: {
    en: 'This campaign must be active and within its schedule before sending a Launch Boost push.',
    ar: 'لازم الإعلان يكون شغال وفي ميعاده قبل ما تبعت الإشعار.',
  },
  NOTIFICATION_NOT_FOUND: {
    en: 'Notification was not found.',
    ar: 'مش لاقيين الإشعار ده.',
  },
  DATA_SCOPE_FORBIDDEN: {
    en: 'This employee is outside your authorized team data scope.',
    ar: 'معندكش صلاحية تشوف بيانات الموظف ده.',
  },
  TAKEOVER_REQUIRED: {
    en: 'Take over the conversation from the AI assistant before sending a human reply.',
    ar: 'استلم المحادثة من المساعد الذكي الأول عشان تقدر ترد.',
  },
  TAKEOVER_CONFLICT: {
    en: 'Another colleague just claimed this conversation. Reload to see the current owner.',
    ar: 'زميلك استلم المحادثة دي حالًا. حدّث الصفحة عشان تعرف مين استلمها.',
  },
  CONVERSATION_CLOSED: {
    en: 'This conversation is closed and cannot receive new messages.',
    ar: 'المحادثة دي مقفولة، ومينفعش تبعت فيها رسايل جديدة.',
  },
  UNSUPPORTED_FILE_TYPE: {
    en: 'This file type is not supported for chat attachments.',
    ar: 'نوع الملف ده مينفعش يتبعت في المحادثة.',
  },
  INVALID_FILE_SIGNATURE: {
    en: 'The uploaded file content does not match its file type and was rejected.',
    ar: 'اللي جوه الملف مش زي نوعه، فمقبلناهوش عشان الأمان.',
  },
  WEBHOOK_URL_REQUIRED: {
    en: 'Enter a valid HTTPS webhook URL or enable the built-in sandbox.',
    ar: 'أدخل رابطًا صحيحًا يبدأ بـ https، أو استخدم مساعد المنصة الجاهز.',
  },
  LEAD_CORE_LOCKED: {
    en: 'Core client fields are locked after the developer decision. You can still post follow-up notes.',
    ar: 'بيانات العميل الأساسية عليها قفل بعد قرار المطور. تقدر تضيف ملاحظات بس.',
  },
  INTERNAL_NOTES_DEVELOPER_ONLY: {
    en: 'Internal developer notes can only be created by the developer team.',
    ar: 'الملاحظات الداخلية متاحة لفريق المطور بس.',
  },
  UNIT_ALREADY_LOCKED: {
    en: 'This unit is already reserved or sold by another deal. Choose another available unit.',
    ar: 'الوحدة دي محجوزة أو مباعة في صفقة تانية. اختار وحدة متاحة.',
  },
  DEAL_ALREADY_OPEN: {
    en: 'This client already has an open deal.',
    ar: 'العميل ده عنده صفقة مفتوحة بالفعل.',
  },
  LEAD_ALREADY_CONVERTED: {
    en: 'This lead has already been converted to a deal.',
    ar: 'العميل ده اتحول لصفقة قبل كده.',
  },
  LEAD_NOT_CONVERTIBLE: {
    en: 'This client is closed, so there is no deal to make. Register them again first.',
    ar: 'العميل ده مقفول، فمينفعش تتعمل له صفقة. سجله تاني الأول.',
  },
  DEAL_CONCURRENCY_CONFLICT: {
    en: 'Another colleague just updated this deal. Refresh and try again.',
    ar: 'زميلك عدّل الصفقة دي حالًا. حدّث الصفحة وحاول تاني.',
  },
  LEAD_CONCURRENCY_CONFLICT: {
    en: 'Another colleague just updated this lead. Refresh and try again.',
    ar: 'زميلك عدّل بيانات العميل ده حالًا. حدّث الصفحة وحاول تاني.',
  },
  DEVELOPER_ONLY: {
    en: 'This action belongs exclusively to the developer company.',
    ar: 'شركة التطوير العقاري بس هي اللي تقدر تعمل ده.',
  },
  COMMISSION_ALREADY_EXISTS_FOR_DEAL: {
    en: 'An active commission record already exists for this deal.',
    ar: 'الصفقة دي ليها عمولة شغالة متسجلة.',
  },
  COMMISSION_NOT_PAYABLE: {
    en: 'Approve the commission before recording a payout.',
    ar: 'لازم الموافقة على العمولة الأول قبل ما تسجل أي دفعة.',
  },
  PAYMENT_EXCEEDS_REMAINING: {
    en: 'Payout amount cannot exceed the remaining commission balance.',
    ar: 'الدفعة أكبر من المبلغ المتبقي من العمولة.',
  },
  COMMISSION_HAS_PAYMENTS: {
    en: 'Cannot cancel a commission record that already has recorded payouts.',
    ar: 'مينفعش تلغي عمولة متسجل عليها دفعات.',
  },
  COMMISSION_CLOSED: {
    en: 'Paid or cancelled commissions cannot be modified.',
    ar: 'مينفعش تعدّل عمولة مدفوعة بالكامل أو ملغية.',
  },
  COMMISSION_BELOW_PAID: {
    en: 'Adjusted commission total cannot be lower than the amount already paid.',
    ar: 'مينفعش إجمالي العمولة يقل عن المبلغ اللي اتدفع.',
  },
  COMMISSION_CONCURRENCY_CONFLICT: {
    en: 'Another colleague just updated this commission. Refresh and try again.',
    ar: 'زميلك عدّل العمولة دي حالًا. حدّث الصفحة وحاول تاني.',
  },
  KNOWLEDGE_DOC_NOT_FOUND: {
    en: 'This knowledge document was not found or is not shared with your company.',
    ar: 'المستند ده مش موجود، أو مش متاح لشركتك.',
  },
  KNOWLEDGE_FILE_NOT_FOUND: {
    en: 'No verified file is attached to this knowledge item yet.',
    ar: 'لسه مفيش ملف مرفق هنا.',
  },
  DRAWINGS_NOT_FOUND: {
    en: 'These drawings are not there any more. A newer file took their place, or they were deleted.',
    ar: 'الرسومات دي مش موجودة. يا إما اترفع ملف أحدث أو اتمسحت.',
  },
  TOO_MANY_DRAWINGS: {
    en: 'A project holds at most 200 pages of drawings. Delete an old file first.',
    ar: 'المشروع بيشيل لحد 200 صفحة رسومات. امسح ملف قديم الأول.',
  },
  FILE_TOO_LARGE: {
    en: 'The selected file exceeds the maximum allowed size limit.',
    ar: 'حجم الملف يتجاوز الحد الأقصى المسموح به.',
  },
  KNOWLEDGE_DOC_CONFLICT: {
    en: 'Another colleague just edited this knowledge item. Refresh and try again.',
    ar: 'زميلك عدّل العنصر ده حالًا. حدّث الصفحة وحاول تاني.',
  },
};

const UNKNOWN: Record<Locale, string> = {
  en: 'Something went wrong on our side. Please try again.',
  ar: 'حصلت مشكلة عندنا. حاول تاني.',
};

const REFERENCE: Record<Locale, string> = { en: 'Reference', ar: 'الرقم المرجعي' };

/** A sentence to show the user. Unknown errors add the reference number that support can look up. */
export function errorMessage(error: unknown, locale: Locale) {
  const known = error instanceof ApiError ? MESSAGES[error.code] : undefined;
  if (known) return known[locale];
  const reference = error instanceof ApiError ? error.correlationId : undefined;
  return reference ? `${UNKNOWN[locale]} ${REFERENCE[locale]}: ${reference}` : UNKNOWN[locale];
}
