/** Texts that the website and the phone app share. */
const en = {
  yours: 'Your tickets', none: 'No tickets yet. Write to us and we will answer here.', open: 'Open a new ticket', subject: 'The problem in a few words', topic: 'Section', message: 'What happened?', send: 'Send', opening: 'Send the ticket', sent: 'Your ticket is sent. The answer comes here and as a notification.', write: 'Write your message', team: 'Support team', you: 'You',
  statuses: { 1: 'We are on it', 2: 'We answered you', 3: 'Solved' } as Record<number, string>, adminStatuses: { 1: 'Needs an answer', 2: 'Answered', 3: 'Solved' } as Record<number, string>,
  topics: { projects: 'Projects and prices', clients: 'Clients and deals', chats: 'Chats and the assistant', billing: 'Plan and payments', team: 'Team and sign-in', other: 'Something else' },
  back: 'All tickets', queue: 'Tickets', openCount: 'waiting for an answer', all: 'All', about: 'About this ticket', company: 'Company', by: 'Opened by', since: 'Opened', solve: 'It is solved', solved: 'The ticket is solved.', emptyQueue: 'No tickets here.', choose: 'Choose a ticket.', quick: ['We are checking the problem and will answer you soon.', 'It is fixed. Please try again.'], developer: 'Developer', brokerage: 'Brokerage',
};

const ar: typeof en = {
  yours: 'تذاكرك', none: 'مفيش تذاكر لسه. ابعتلنا وهنرد عليك هنا.', open: 'افتح تذكرة جديدة', subject: 'المشكلة في كلمتين', topic: 'القسم', message: 'إيه اللي حصل؟', send: 'ابعت', opening: 'ابعت التذكرة', sent: 'تذكرتك وصلت. الرد هيجيلك هنا وفي الإشعارات.', write: 'اكتب رسالتك', team: 'فريق الدعم', you: 'انت',
  statuses: { 1: 'بنشتغل عليها', 2: 'رديّنا عليك', 3: 'اتحلت' }, adminStatuses: { 1: 'محتاجة رد', 2: 'اترد عليها', 3: 'اتحلت' },
  topics: { projects: 'المشروعات والأسعار', clients: 'العملاء والصفقات', chats: 'المحادثات والمساعد', billing: 'الاشتراك والدفع', team: 'الفريق والدخول', other: 'حاجة تانية' },
  back: 'كل التذاكر', queue: 'التذاكر', openCount: 'مستنية رد', all: 'الكل', about: 'عن التذكرة', company: 'الشركة', by: 'فتحها', since: 'من إمتى', solve: 'المشكلة اتحلت', solved: 'التذكرة اتقفلت.', emptyQueue: 'مفيش تذاكر هنا.', choose: 'اختار تذكرة.', quick: ['بنراجع المشكلة وهنرد عليك قريب.', 'اتحلت، جرب تاني من فضلك.'], developer: 'مطور', brokerage: 'شركة تسويق',
};

export const supportCopy = { en, ar };
