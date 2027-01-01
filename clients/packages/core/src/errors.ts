import { ApiError } from './client';

export type Locale = 'ar' | 'en';

const MESSAGES: Record<string, Record<Locale, string>> = {
  NETWORK: {
    en: 'No connection. Check your internet and try again.',
    ar: 'لا يوجد اتصال. تحقق من الإنترنت وحاول مرة أخرى.',
  },
  RATE_LIMITED: {
    en: 'Too many attempts. Wait a minute, then try again.',
    ar: 'محاولات كثيرة. انتظر دقيقة ثم حاول مرة أخرى.',
  },
  ACCESS_FORBIDDEN: {
    en: 'You do not have permission to do this.',
    ar: 'ليست لديك صلاحية لهذا الإجراء.',
  },
  UNAUTHENTICATED: {
    en: 'Your session ended. Sign in again.',
    ar: 'انتهت جلستك. سجّل الدخول مرة أخرى.',
  },
  VALIDATION_FAILED: {
    en: 'Some values are not accepted. Check them and try again.',
    ar: 'بعض القيم غير مقبولة. راجعها وحاول مرة أخرى.',
  },
  CONCURRENCY_CONFLICT: {
    en: 'Someone else just changed this. Reload and try again.',
    ar: 'عدّل شخص آخر هذه البيانات للتو. حدّث الصفحة وحاول مرة أخرى.',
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
    ar: 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
  },
  ACCOUNT_LOCKED: {
    en: 'This account is locked after several failed attempts. Try again in 15 minutes.',
    ar: 'تم قفل الحساب بعد عدة محاولات فاشلة. حاول مرة أخرى بعد 15 دقيقة.',
  },
  ACCOUNT_DISABLED: {
    en: 'This account is deactivated. Contact your company administrator.',
    ar: 'هذا الحساب معطّل. تواصل مع مدير شركتك.',
  },
  COMPANY_SUSPENDED: {
    en: 'Your company account is suspended.',
    ar: 'حساب شركتك موقوف حاليًا.',
  },
  MFA_INVALID_CODE: {
    en: 'This code is not correct. Use the newest code in your authenticator app.',
    ar: 'الكود غير صحيح. استخدم أحدث كود في تطبيق المصادقة.',
  },
  MFA_CHALLENGE_INVALID: {
    en: 'This sign-in attempt expired. Start again.',
    ar: 'انتهت محاولة الدخول. ابدأ من جديد.',
  },
  EMAIL_TOKEN_INVALID: {
    en: 'This link is not valid or has expired.',
    ar: 'هذا الرابط غير صالح أو انتهت صلاحيته.',
  },
  RESET_TOKEN_INVALID: {
    en: 'This link is not valid or has expired. Ask for a new one.',
    ar: 'هذا الرابط غير صالح أو انتهت صلاحيته. اطلب رابطًا جديدًا.',
  },
  INVITATION_INVALID: {
    en: 'This invitation link is not valid.',
    ar: 'رابط الدعوة غير صالح.',
  },
  INVITATION_CANCELLED: {
    en: 'Your company cancelled this invitation.',
    ar: 'ألغت شركتك هذه الدعوة.',
  },
  INVITATION_ALREADY_ACCEPTED: {
    en: 'This invitation was already used. Sign in instead.',
    ar: 'تم استخدام هذه الدعوة من قبل. سجّل الدخول.',
  },
  INVITATION_EXPIRED: {
    en: 'This invitation expired. Ask your company to send it again.',
    ar: 'انتهت صلاحية الدعوة. اطلب من شركتك إرسالها مرة أخرى.',
  },
  PENDING_INVITATION_EXISTS: {
    en: 'This person already has a pending invitation.',
    ar: 'لدى هذا الشخص دعوة معلقة بالفعل.',
  },
  USER_EMAIL_ALREADY_REGISTERED: {
    en: 'This email already has an account on the platform.',
    ar: 'هذا البريد لديه حساب على المنصة بالفعل.',
  },
  DUPLICATE_EMAIL: {
    en: 'An account with this email already exists.',
    ar: 'يوجد حساب بهذا البريد بالفعل.',
  },
  DUPLICATE_COMMERCIAL_REGISTER: {
    en: 'This commercial register number is already registered.',
    ar: 'رقم السجل التجاري مسجل بالفعل.',
  },
  MISSING_REQUIRED_DOCUMENTS: {
    en: 'This company cannot be approved until it sends every required document.',
    ar: 'لا يمكن قبول الشركة قبل إرسال كل المستندات المطلوبة.',
  },
  INVALID_STATUS_TRANSITION: {
    en: 'The company status changed. Reload to see it.',
    ar: 'تغيرت حالة الشركة. حدّث الصفحة لعرضها.',
  },
  FILE_CONTENT_MISMATCH: {
    en: 'This file is damaged or is not the type its name says.',
    ar: 'الملف تالف أو نوعه لا يطابق اسمه.',
  },
  PRIVILEGE_ESCALATION_BLOCKED: {
    en: 'You cannot give access that you do not have yourself.',
    ar: 'لا يمكنك منح صلاحية لا تملكها.',
  },
  ROLE_ABOVE_YOUR_PERMISSIONS: {
    en: 'This role has permissions you do not have, so you cannot change it.',
    ar: 'هذا الدور به صلاحيات لا تملكها، فلا يمكنك تعديله.',
  },
  CANNOT_MODIFY_COMPANY_OWNER: {
    en: 'Only a company owner can change another owner.',
    ar: 'مالك الشركة فقط يمكنه تعديل مالك آخر.',
  },
  LAST_COMPANY_OWNER_PROTECTED: {
    en: 'The company must keep at least one active owner.',
    ar: 'يجب أن يبقى للشركة مالك نشط واحد على الأقل.',
  },
  OWNER_ROLE_CORE_PERMISSIONS_REQUIRED: {
    en: 'The owner role must keep its team and role permissions.',
    ar: 'يجب أن يحتفظ دور المالك بصلاحيات الفريق والأدوار.',
  },
  ROLE_IN_USE: {
    en: 'Move the people who have this role to another one first.',
    ar: 'انقل الموظفين الذين لديهم هذا الدور إلى دور آخر أولًا.',
  },
  DUPLICATE_ROLE_NAME: {
    en: 'A role with this name already exists.',
    ar: 'يوجد دور بهذا الاسم بالفعل.',
  },
  DUPLICATE_TEAM_NAME: {
    en: 'A team with this name already exists.',
    ar: 'يوجد فريق بهذا الاسم بالفعل.',
  },
  PROJECT_NAME_TAKEN: {
    en: 'You already have a project with this name.',
    ar: 'لديك مشروع بهذا الاسم بالفعل.',
  },
  UNIT_CODE_TAKEN: {
    en: 'This project already has a unit with this code.',
    ar: 'يوجد في المشروع وحدة بهذا الكود بالفعل.',
  },
  UNIT_ROWVERSION_CONFLICT: {
    en: 'A colleague changed this unit a moment ago. Close this window to see the new values.',
    ar: 'عدّل زميل هذه الوحدة للتو. أغلق هذه النافذة لترى القيم الجديدة.',
  },
  PROJECT_ROWVERSION_CONFLICT: {
    en: 'A colleague changed this project a moment ago. Close this window to see the new values.',
    ar: 'عدّل زميل هذا المشروع للتو. أغلق هذه النافذة لترى القيم الجديدة.',
  },
  PROJECT_HAS_RESERVED_OR_SOLD_UNITS: {
    en: 'This project has reserved or sold units. Archive it instead.',
    ar: 'في هذا المشروع وحدات محجوزة أو مباعة. يمكنك أرشفته بدلًا من حذفه.',
  },
  UNIT_RESERVED_OR_SOLD: {
    en: 'A reserved or sold unit cannot be deleted.',
    ar: 'لا يمكن حذف وحدة محجوزة أو مباعة.',
  },
  CONTENT_NOT_PUBLIC: {
    en: 'Publish the project and show it to everyone first. Private projects cannot go into a WhatsApp message.',
    ar: 'انشر المشروع واجعله ظاهرًا للجميع أولًا. المشروعات الخاصة لا تدخل في رسالة واتساب.',
  },
  SHEET_UNREADABLE: {
    en: 'We cannot read this file. Save it as XLSX or CSV and try again.',
    ar: 'لا يمكننا قراءة هذا الملف. احفظه بصيغة XLSX أو CSV وحاول مرة أخرى.',
  },
  SHEET_TOO_LARGE: {
    en: 'The file is too large. It may hold up to 2,000 units and 5 MB.',
    ar: 'الملف كبير. الحد الأقصى 2,000 وحدة و5 ميجابايت.',
  },
  SHEET_EMPTY: {
    en: 'We found no units in this file.',
    ar: 'لم نجد أي وحدات في هذا الملف.',
  },
  IMPORT_CONFLICT: {
    en: 'The project changed after you uploaded the file. Nothing was saved. Upload the file again to see the current differences.',
    ar: 'تغيّر المشروع بعد رفع الملف. لم يُحفظ أي شيء. ارفع الملف مرة أخرى لترى الفروق الحالية.',
  },
  IMPORT_CLOSED: {
    en: 'This file was already saved or discarded.',
    ar: 'تم حفظ هذا الملف أو تجاهله من قبل.',
  },
  PLAN_REQUIRED: {
    en: 'The company has no running plan, so nothing new can be added. The account owner can pay from the Plan & Billing page.',
    ar: 'اشتراك الشركة غير مفعّل، لذلك لا يمكن إضافة جديد. يستطيع صاحب الحساب الدفع من صفحة الاشتراك.',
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
    ar: 'يجب أن يكون الإعلان شغالًا وفي موعده قبل إرسال الإشعار.',
  },
  NOTIFICATION_NOT_FOUND: {
    en: 'Notification was not found.',
    ar: 'الإشعار غير موجود.',
  },
  DATA_SCOPE_FORBIDDEN: {
    en: 'This employee is outside your authorized team data scope.',
    ar: 'ليست لديك صلاحية لرؤية بيانات هذا الموظف.',
  },
  TAKEOVER_REQUIRED: {
    en: 'Take over the conversation from the AI assistant before sending a human reply.',
    ar: 'استلم المحادثة من المساعد الذكي أولًا حتى تستطيع الرد.',
  },
  TAKEOVER_CONFLICT: {
    en: 'Another colleague just claimed this conversation. Reload to see the current owner.',
    ar: 'استلم زميل آخر هذه المحادثة للتو. حدّث الصفحة لتعرف من استلمها.',
  },
  CONVERSATION_CLOSED: {
    en: 'This conversation is closed and cannot receive new messages.',
    ar: 'هذه المحادثة مغلقة ولا يمكن إرسال رسائل جديدة فيها.',
  },
  UNSUPPORTED_FILE_TYPE: {
    en: 'This file type is not supported for chat attachments.',
    ar: 'نوع هذا الملف غير مدعوم في مرفقات المحادثة.',
  },
  INVALID_FILE_SIGNATURE: {
    en: 'The uploaded file content does not match its file type and was rejected.',
    ar: 'محتوى الملف لا يطابق نوعه، فلم نقبله حفاظًا على الأمان.',
  },
  WEBHOOK_URL_REQUIRED: {
    en: 'Enter a valid HTTPS webhook URL or enable the built-in sandbox.',
    ar: 'أدخل رابطًا صحيحًا يبدأ بـ https، أو استخدم مساعد المنصة الجاهز.',
  },
  LEAD_CORE_LOCKED: {
    en: 'Core client fields are locked after the developer decision. You can still post follow-up notes.',
    ar: 'تم قفل بيانات العميل الأساسية بعد قرار المطور. يمكنك إضافة ملاحظات فقط.',
  },
  INTERNAL_NOTES_DEVELOPER_ONLY: {
    en: 'Internal developer notes can only be created by the developer team.',
    ar: 'الملاحظات الداخلية متاحة لفريق المطور فقط.',
  },
  UNIT_ALREADY_LOCKED: {
    en: 'This unit is already reserved or sold by another deal. Choose another available unit.',
    ar: 'هذه الوحدة محجوزة أو مباعة بالفعل في صفقة أخرى. اختر وحدة متاحة أخرى.',
  },
  DEAL_ALREADY_OPEN: {
    en: 'This client already has an open deal.',
    ar: 'العميل ده عنده صفقة مفتوحة بالفعل.',
  },
  LEAD_ALREADY_CONVERTED: {
    en: 'This lead has already been converted to a deal.',
    ar: 'تم تحويل هذا العميل إلى صفقة بالفعل.',
  },
  LEAD_NOT_CONVERTIBLE: {
    en: 'This client is closed, so there is no deal to make. Register them again first.',
    ar: 'العميل ده مقفول، فمينفعش تتعمل له صفقة. سجله تاني الأول.',
  },
  DEAL_CONCURRENCY_CONFLICT: {
    en: 'Another colleague just updated this deal. Refresh and try again.',
    ar: 'حدّث زميل آخر هذه الصفقة للتو. حدّث الصفحة وحاول مرة أخرى.',
  },
  LEAD_CONCURRENCY_CONFLICT: {
    en: 'Another colleague just updated this lead. Refresh and try again.',
    ar: 'حدّث زميل آخر بيانات هذا العميل للتو. حدّث الصفحة وحاول مرة أخرى.',
  },
  DEVELOPER_ONLY: {
    en: 'This action belongs exclusively to the developer company.',
    ar: 'هذا الإجراء متاح لشركة التطوير العقاري فقط.',
  },
  COMMISSION_ALREADY_EXISTS_FOR_DEAL: {
    en: 'An active commission record already exists for this deal.',
    ar: 'يوجد سجل عمولة نشط لهذه الصفقة بالفعل.',
  },
  COMMISSION_NOT_PAYABLE: {
    en: 'Approve the commission before recording a payout.',
    ar: 'يجب الموافقة على العمولة أولًا قبل تسجيل أي دفعة.',
  },
  PAYMENT_EXCEEDS_REMAINING: {
    en: 'Payout amount cannot exceed the remaining commission balance.',
    ar: 'الدفعة أكبر من المبلغ المتبقي من العمولة.',
  },
  COMMISSION_HAS_PAYMENTS: {
    en: 'Cannot cancel a commission record that already has recorded payouts.',
    ar: 'لا يمكن إلغاء عمولة عليها دفعات مسجلة.',
  },
  COMMISSION_CLOSED: {
    en: 'Paid or cancelled commissions cannot be modified.',
    ar: 'لا يمكن تعديل عمولة مدفوعة بالكامل أو ملغاة.',
  },
  COMMISSION_BELOW_PAID: {
    en: 'Adjusted commission total cannot be lower than the amount already paid.',
    ar: 'لا يمكن تقليل إجمالي العمولة عن المبلغ المدفوع بالفعل.',
  },
  COMMISSION_CONCURRENCY_CONFLICT: {
    en: 'Another colleague just updated this commission. Refresh and try again.',
    ar: 'حدّث زميل آخر هذه العمولة للتو. حدّث الصفحة وحاول مرة أخرى.',
  },
  KNOWLEDGE_DOC_NOT_FOUND: {
    en: 'This knowledge document was not found or is not shared with your company.',
    ar: 'هذا المستند غير موجود أو غير متاح لشركتك.',
  },
  KNOWLEDGE_FILE_NOT_FOUND: {
    en: 'No verified file is attached to this knowledge item yet.',
    ar: 'لا يوجد ملف مرفق هنا بعد.',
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
    ar: 'عدّل زميل آخر هذا العنصر للتو. حدّث الصفحة وحاول مرة أخرى.',
  },
};

const UNKNOWN: Record<Locale, string> = {
  en: 'Something went wrong on our side. Please try again.',
  ar: 'حدث خطأ لدينا. حاول مرة أخرى.',
};

const REFERENCE: Record<Locale, string> = { en: 'Reference', ar: 'الرقم المرجعي' };

/** A sentence to show the user. Unknown errors add the reference number that support can look up. */
export function errorMessage(error: unknown, locale: Locale) {
  const known = error instanceof ApiError ? MESSAGES[error.code] : undefined;
  if (known) return known[locale];
  const reference = error instanceof ApiError ? error.correlationId : undefined;
  return reference ? `${UNKNOWN[locale]} ${REFERENCE[locale]}: ${reference}` : UNKNOWN[locale];
}
