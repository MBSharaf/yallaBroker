import { SupportTicketStatus, type SupportMessage, type SupportTicket, type SupportTicketStatusValue, type SupportTopic } from '@yallabroker/core';
import { SAMPLE_USERS, type SampleState } from './data';
import { json, pageOf, problem } from './respond';
import { ago } from './seed';

interface Thread {
  ticket: SupportTicket;
  messages: SupportMessage[];
}

type Line = [fromPlatform: boolean, author: string, text: string, hoursAgo: number];

function thread(number: number, subject: string, topic: SupportTopic, status: SupportTicketStatusValue, companyName: string, companyType: number, openedByName: string, lines: Line[]): Thread {
  const messages = lines.map(([isFromPlatform, authorName, body, hours], index) => ({ id: `t${number}-${index}`, isFromPlatform, authorName, body, createdAtUtc: ago(hours) }));
  return {
    ticket: { id: `ticket-${number}`, reference: `SUP-${number}`, subject, topic, status, companyName, companyType, openedByName, createdAtUtc: messages[0]?.createdAtUtc ?? ago(1), lastMessageAtUtc: messages.at(-1)?.createdAtUtc ?? ago(1) },
    messages,
  };
}

const initial = () => [
  thread(1042, 'ملف الأسعار مش بيتقرا', 'projects', SupportTicketStatus.Open, 'Palm Crest Developments', 1, 'كريم المصري', [[false, 'كريم المصري', 'رفعت ملف الأسعار، بس عمود السعر ظهر فاضي.', 6]]),
  thread(1041, 'عايز أضيف موظفين زيادة', 'team', SupportTicketStatus.Open, 'Nile Horizon Properties', 2, 'سلمى منصور', [[false, 'سلمى منصور', 'وصلنا للحد الأقصى للموظفين. أزود إزاي؟', 11]]),
  thread(1036, 'فاتورة الشهر اللي فات', 'billing', SupportTicketStatus.Answered, 'Palm Crest Developments', 1, 'كريم المصري', [[false, 'كريم المصري', 'محتاج فاتورة الشهر اللي فات باسم الشركة.', 50], [true, 'عمر فتحي', 'هتلاقيها في صفحة الاشتراك، تحت المدفوعات.', 46]]),
  thread(1029, 'رسالة العميل ماوصلتش', 'chats', SupportTicketStatus.Solved, 'Nile Horizon Properties', 2, 'سلمى منصور', [[false, 'سلمى منصور', 'المطور بيقول رسالتي ماظهرتش عنده.', 130], [true, 'عمر فتحي', 'المشكلة اتحلت، والرسالة وصلت.', 126]]),
];

const threads = initial();

export const openTickets = () => threads.filter(({ ticket }) => ticket.status === SupportTicketStatus.Open).length;

export function handleSampleSupport(method: string, path: string, url: URL, state: SampleState, body: Record<string, unknown>): Response | null {
  const forTeam = path.startsWith('/admin/');
  if (forTeam !== (state.persona === 'admin')) return problem(403, 'ACCESS_FORBIDDEN');
  const user = SAMPLE_USERS[state.persona];
  const mine = threads.filter(({ ticket }) => forTeam || ticket.companyName === user.companyName);
  const [, id, action] = /\/support\/tickets(?:\/([^/]+)(?:\/(messages|solve))?)?$/.exec(path) ?? [];
  // A customer does not see which employee of the platform answered.
  const view = (item: Thread) => (forTeam ? item : { ...item, messages: item.messages.map((message) => (message.isFromPlatform ? { ...message, authorName: null } : message)) });

  if (!id) {
    if (method === 'POST') {
      const created = thread(Date.now() % 100_000, String(body.subject), body.topic as SupportTopic, SupportTicketStatus.Open, user.companyName ?? '', user.companyType ?? 1, user.fullName, [[false, user.fullName, String(body.message), 0]]);
      threads.unshift(created);
      return json(view(created), 201);
    }
    if (!forTeam) return json(mine.map(({ ticket }) => ticket));
    const status = url.searchParams.get('status');
    return json({ tickets: pageOf(mine.map(({ ticket }) => ticket).filter((ticket) => !status || ticket.status === Number(status)), url, 100), openCount: openTickets() });
  }
  const found = mine.find(({ ticket }) => ticket.id === id);
  if (!found) return problem(404, 'SUPPORT_TICKET_NOT_FOUND');
  if (method === 'POST') {
    const now = new Date().toISOString();
    if (action === 'solve') found.ticket.status = SupportTicketStatus.Solved;
    else {
      found.messages.push({ id: `m-${Date.now()}`, isFromPlatform: forTeam, authorName: user.fullName, body: String(body.message), createdAtUtc: now });
      found.ticket.status = forTeam ? SupportTicketStatus.Answered : SupportTicketStatus.Open;
      found.ticket.lastMessageAtUtc = now;
    }
  }
  return json(view(found));
}
