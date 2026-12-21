import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  crmApi,
  errorMessage,
  formatDate,
  marketplace,
  type CilReceipt,
  type RegisterLeadPayload,
} from '@yallabroker/core';
import { crmCopy } from '@yallabroker/core/copy';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import { useLocale } from '../../session/locale';
import { Button } from '../../ui/Button';
import { Card } from '../../ui/Card';
import { Field } from '../../ui/Field';
import { Pill } from '../../ui/Pill';
import { Screen } from '../../ui/Screen';
import { colors } from '../../ui/theme';
import { Txt } from '../../ui/Txt';

export default function RegisterLeadScreen() {
  const params = useLocalSearchParams<{ developerId?: string; projectId?: string; unitId?: string }>();
  const { locale } = useLocale();
  const t = crmCopy[locale];
  const queryClient = useQueryClient();

  const [developerId, setDeveloperId] = useState(params.developerId ?? '');
  const [projectId, setProjectId] = useState(params.projectId ?? '');
  const [customerFullName, setCustomerFullName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerBudget, setCustomerBudget] = useState('');
  const [initialNote, setInitialNote] = useState('');
  const [receipt, setReceipt] = useState<CilReceipt | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);

  const developers = useQuery({
    queryKey: ['mobile', 'crm', 'developers'],
    queryFn: () => marketplace.developers({ pageSize: 30 }),
  });

  const projects = useQuery({
    queryKey: ['mobile', 'crm', 'projects', developerId],
    queryFn: () => marketplace.projects({ developerId, pageSize: 30 }),
    enabled: developerId !== '',
  });

  const submit = useMutation({
    mutationFn: (payload: RegisterLeadPayload) => crmApi.registerLead(payload),
    onSuccess: (issued) => {
      setErrorText(null);
      setReceipt(issued);
      void queryClient.invalidateQueries({ queryKey: ['mobile', 'crm'] });
    },
    onError: (err) => setErrorText(errorMessage(err, locale)),
  });

  const handleSubmit = () => {
    if (!developerId || !projectId || !customerFullName.trim() || !customerPhone.trim()) {
      setErrorText(
        locale === 'ar'
          ? 'اختر المطور والمشروع وأدخل اسم ورقم العميل.'
          : 'Select developer and project, then enter customer name and phone.',
      );
      return;
    }
    const parsedBudget = customerBudget.trim() ? Number(customerBudget) : null;
    submit.mutate({
      developerTenantId: developerId,
      projectId,
      unitId: params.unitId ?? null,
      customerFullName: customerFullName.trim(),
      customerPhone: customerPhone.trim(),
      customerBudget: parsedBudget && Number.isFinite(parsedBudget) ? parsedBudget : null,
      currencyCode: 'EGP',
      leadSource: 'Mobile CIL',
      initialNote: initialNote.trim() || null,
    });
  };

  return (
    <Screen
      title={receipt ? t.receipt.title : t.registerForm.title}
      subtitle={receipt ? t.receipt.subtitle : t.registerForm.subtitle}
      action={
        <Button
          small
          variant="glass"
          label={locale === 'ar' ? 'رجوع' : 'Back'}
          onPress={() => router.back()}
        />
      }
    >
      {receipt ? (
        <Card hero style={{ gap: 12 }}>
          <Pill tone="success" label={t.receipt.badge} />
          <Txt look="title" bold color={colors.white}>
            {receipt.referenceCode}
          </Txt>
          <Txt look="small" color={colors.mintTint}>
            {t.receipt.timestamp}: {formatDate(receipt.submittedAtUtc, locale)}
          </Txt>
          <Txt color={colors.white}>
            {t.receipt.customer}: {receipt.customerFullName}
          </Txt>
          <Txt color={colors.white}>
            {t.receipt.developer}: {receipt.developerName} · {receipt.projectName}
          </Txt>
          <View style={{ gap: 8, marginTop: 8 }}>
            <Button
              variant="glass"
              label={locale === 'ar' ? 'مشاركة إيصال CIL' : 'Share CIL Receipt'}
              onPress={() =>
                void Share.share({
                  message: `YallaBroker CIL Receipt ${receipt.referenceCode}\nCustomer: ${receipt.customerFullName}\nProject: ${receipt.projectName} (${receipt.developerName})\nSubmitted: ${receipt.submittedAtUtc}`,
                })
              }
            />
            <Button
              label={t.receipt.done}
              onPress={() => router.replace('/(tabs)/pipeline' as never)}
            />
          </View>
        </Card>
      ) : (
        <View style={{ gap: 14 }}>
          {errorText && (
            <Card style={{ borderColor: colors.danger }}>
              <Txt bold color={colors.danger}>
                {errorText}
              </Txt>
            </Card>
          )}

          <Card style={{ gap: 10 }}>
            <Txt look="small" bold>
              {t.registerForm.developer} *
            </Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {(developers.data?.items ?? []).map((dev) => {
                const selected = developerId === dev.id;
                return (
                  <Pressable
                    key={dev.id}
                    onPress={() => {
                      setDeveloperId(dev.id);
                      setProjectId('');
                    }}
                    style={{
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                      borderRadius: 999,
                      borderWidth: 1,
                      borderColor: selected ? colors.emeraldDeep : colors.glassBorder,
                      backgroundColor: selected ? colors.emeraldDeep : colors.white,
                    }}
                  >
                    <Txt look="small" bold color={selected ? colors.white : colors.slate900}>
                      {dev.name}
                    </Txt>
                  </Pressable>
                );
              })}
            </View>
          </Card>

          {developerId !== '' && (
            <Card style={{ gap: 10 }}>
              <Txt look="small" bold>
                {t.registerForm.project} *
              </Txt>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {(projects.data?.items ?? []).map((proj) => {
                  const selected = projectId === proj.id;
                  return (
                    <Pressable
                      key={proj.id}
                      onPress={() => setProjectId(proj.id)}
                      style={{
                        paddingHorizontal: 12,
                        paddingVertical: 8,
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: selected ? colors.emeraldDeep : colors.glassBorder,
                        backgroundColor: selected ? colors.emeraldDeep : colors.white,
                      }}
                    >
                      <Txt look="small" bold color={selected ? colors.white : colors.slate900}>
                        {proj.name}
                      </Txt>
                    </Pressable>
                  );
                })}
              </View>
            </Card>
          )}

          <Card style={{ gap: 12 }}>
            <Field
              label={`${t.registerForm.customerName} *`}
              value={customerFullName}
              onChangeText={setCustomerFullName}
              placeholder={t.registerForm.customerNamePlaceholder}
            />
            <Field
              label={`${t.registerForm.customerPhone} *`}
              value={customerPhone}
              onChangeText={setCustomerPhone}
              placeholder={t.registerForm.customerPhonePlaceholder}
              keyboardType="phone-pad"
              code
            />
            <Field
              label={t.registerForm.customerBudget}
              value={customerBudget}
              onChangeText={setCustomerBudget}
              keyboardType="numeric"
              code
            />
            <Field
              label={t.registerForm.initialNote}
              value={initialNote}
              onChangeText={setInitialNote}
              placeholder={t.registerForm.initialNotePlaceholder}
              multiline
            />
          </Card>

          <Button
            label={submit.isPending ? t.registerForm.submitting : t.registerForm.submit}
            busy={submit.isPending}
            onPress={handleSubmit}
          />
        </View>
      )}
    </Screen>
  );
}
