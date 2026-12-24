import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { chatApi, type AiAgentConfig } from '@yallabroker/core';
import { LocaleProvider } from '@yallabroker/ui';
import { expect, test, vi } from 'vitest';
import { AiAgentSettingsPage } from './AiAgentSettingsPage';

const config = (rowVersion: string, agentKeyId: string) =>
  ({
    assistantDisplayNameEn: 'Helper',
    assistantDisplayNameAr: 'مساعد',
    isEnabled: true,
    useBuiltInSandbox: true,
    timeoutSeconds: 10,
    maxRetryAttempts: 5,
    escalationKeywordsCsv: '',
    agentKeyId,
    rowVersion,
  }) as AiAgentConfig;

test('the new key stays on screen after the settings reload', async () => {
  vi.spyOn(chatApi, 'getAgentConfig').mockResolvedValueOnce(config('1', 'old-id')).mockResolvedValue(config('2', 'new-id'));
  vi.spyOn(chatApi, 'listWebhookDeliveries').mockResolvedValue({ items: [] } as never);
  vi.spyOn(chatApi, 'rotateAgentCredentials').mockResolvedValue({ agentKeyId: 'new-id', webhookHmacSecretOnce: 'the-secret' } as never);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <LocaleProvider>
        <AiAgentSettingsPage />
      </LocaleProvider>
    </QueryClientProvider>,
  );

  await userEvent.click(await screen.findByRole('button', { name: 'Make a new key' }));

  await vi.waitFor(() => expect(chatApi.getAgentConfig).toHaveBeenCalledTimes(2));
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(screen.getByText('the-secret')).toBeInTheDocument();
});
