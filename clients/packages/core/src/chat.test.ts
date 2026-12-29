import { expect, it } from 'vitest';
import { assistantWait, ChatSenderType } from './chat';

const sent = '2026-12-29T10:00:00Z';
const after = (seconds: number) => Date.parse(sent) + seconds * 1000;

it('waits for the assistant only while the broker has the last word, and not for long', () => {
  const question = { senderType: ChatSenderType.Broker, createdAtUtc: sent };
  expect(assistantWait(question, after(5))).toBe(40_000);
  expect(assistantWait(question, after(60))).toBe(0);
  // A phone clock that is behind the server must not make it wait longer.
  expect(assistantWait(question, after(-90))).toBe(45_000);
  expect(assistantWait({ ...question, senderType: ChatSenderType.AiAssistant }, after(5))).toBe(0);
  expect(assistantWait(undefined)).toBe(0);
});
