import { useMutation } from '@tanstack/react-query';
import { billingApi, errorMessage, type CreatePaymobCheckoutRequest } from '@yallabroker/core';
import { useLocale } from '@yallabroker/ui';

/** Opens the payment page. Only the plan and the quantity are sent: the server decides the price. */
export function useCheckout() {
  const { locale } = useLocale();
  const { mutate, isPending, variables, error } = useMutation({
    mutationFn: (request: Omit<CreatePaymobCheckoutRequest, 'idempotencyKey'>) => billingApi.createPaymobCheckout(request),
    onSuccess: ({ checkoutUrl }) => window.location.assign(checkoutUrl),
  });
  return { pay: mutate, busy: isPending, busyPlan: isPending ? variables?.planCode : undefined, error: error ? errorMessage(error, locale) : undefined };
}
