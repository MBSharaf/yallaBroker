# عقود تكامل فريق الذكاء الاصطناعي والـWebhooks (Phase 3 — AI Automation Integration & Webhook Contracts)
# وثيقة تعاقدية ملزمة بين فريق البرمجة (Platform Engineering) وفريق الذكاء الاصطناعي (AI Automation)

> **معرّف الوثيقة:** `DOC-10` | **المرحلة:** `Phase 3 — System Architecture & Database Design`  
> **الإصدار:** `1.0` | **التاريخ:** `2026-12-19`  
> **الغرض:** تمكين فريق **AI Automation** من بناء الـWorkflows وربط الـAI Agents وخدمة تحليل ملفات الأسعار بدقة 100% **دون أي تخمين**، مع ضمان عزل كامل بين الشركات (`BR-14`, `BR-19`).

---

## 1. حدود المسؤوليات بين الفريقين (`BR-19`)

| مسؤولية فريق البرمجة (فريقنا) | مسؤولية فريق `AI Automation` |
| :--- | :--- |
| • واجهات الشات (Web 3-Pane + Mobile Native + Voice/PDF/Images).<br>• تخزين المحادثات والمرفقات (`SQL Server` + `Presigned URLs`).<br>• إرسال/استقبال الـWebhooks بـ`HMAC-SHA256`، `Idempotency`، `Retries`، و`DLQ`.<br>• إدارة `Human Takeover` وإيقاف نشر ردود الـAI أثناء `Human Active`.<br>• توفير **`Authorized AI Read & Live Inventory APIs`** المعزولة بالـTenant و`Dual VIP`.<br>• توفير **Mock AI Sandbox Server** لاختبار المنصة قبل الربط الإنتاجي. | • إنشاء وتشغيل **AI Agent مستقل** لكل شركة تطوير عقاري.<br>• بناء وإدارة الـ`Knowledge Base` والـ`Prompts` و`Workflows` والـ`LLM Routing`.<br>• استدعاء `Authorized AI Gateway APIs` للتحقق من الأسعار والتوفر اللحظي.<br>• احترام حدث `chat.takeover.started` وإيقاف الردود فوراً حتى وصول `chat.takeover.ended`.<br>• توفير خدمة مطابقة الأعمدة للـ**`Smart AI Price Sheet Import`**. |

---

## 2. المصادقة والتوقيع الرقمي وعزل الـTenant (`Zero-Trust Webhook Security`)

1. **مفاتيح مستقلة لكل شركة تطوير:** لكل مطور سجل في `cht.AiAgentConfigurations` يحتوي على:
   * `AgentKeyId` (معرّف عام فريد للمطور، مثل `agt_dev_0194...`).
   * `InboundApiKeyHash` (لتوثيق طلبات فريق AI القادمة للمنصة).
   * `WebhookHmacSecretEncrypted` (سر 256-bit مشفّر بـData Protection / Key Vault لتوقيع الـWebhooks الصادرة والواردة).
   * `OutboundWebhookUrl` (رابط Workflow الخاص بهذا المطور فقط).
2. **قاعدة عدم الثقة بالـ`TenantId` المرسل (`BR-14`):** عند وصول أي طلب من AI Automation، يستنتج الـBackend هوية المطور (`DeveloperTenantId`) **حصراً من `AgentKeyId` + التحقق من التوقيع**. إذا تضمّن الـPayload معرّف شركة أو محادثة لا تنتمي لهذا الـ`DeveloperTenantId`، يُرفض الطلب فوراً بـ**`403 Forbidden`** ويُسجّل إنذار أمني في `AuditLogs`!
3. **الترويسات الإلزامية في كل Webhook (صادر ووارد):**
   * `X-Platform-Agent-Key`: معرّف Agent الشركة (`AgentKeyId`).
   * `X-Platform-Timestamp`: التوقيع الزمني بالثواني (`Unix Epoch UTC`) — تُرفض أي رسالة خارج نافذة **±300 ثانية (5 دقائق)** لمنع Replay Attacks.
   * `X-Platform-Signature`: `v1=<hex(HMAC_SHA256(secret, "{timestamp}.{rawJsonBody}"))>` (يُقارن بـ`CryptographicOperations.FixedTimeEquals` لمنع Timing Attacks).
   * `X-Event-Id`: `GUID v7` فريد للحدث.
   * `X-Idempotency-Key`: مفتاح فريد لمنع التنفيذ المكرر (`Duplicate Event Protection`).
   * `X-Correlation-Id`: لتتبع الطلب بين المنصتين.

---

## 3. عقد Webhooks المحادثات (صادر من المنصة -> AI Automation)

### 3.1 حدث استلام رسالة جديدة (`chat.message.received`)
يُرسل فقط عندما تكون حالة المحادثة **`AI_Active`** (لا يُرسل لطلب رد عندما تكون `Human_Active`!).

```json
{
  "eventId": "01948d80-1111-7000-8000-000000000001",
  "eventType": "chat.message.received",
  "occurredAtUtc": "2026-12-19T05:10:00.123Z",
  "correlationId": "01948d80-corr-7000-8000-000000000099",
  "developerTenantId": "01948d00-devA-7000-8000-000000000001",
  "conversation": {
    "conversationId": "01948d75-conv-7000-8000-000000000010",
    "state": "AI_Active",
    "contextProjectId": "01948d10-proj-7000-8000-000000000055",
    "contextUnitId": null
  },
  "sender": {
    "userId": "01948d20-user-7000-8000-000000000022",
    "brokerageTenantId": "01948d05-brok-7000-8000-000000000009",
    "brokerageName": "Ofok Real Estate",
    "displayName": "Ahmed Hassan",
    "verifiedVisibilityContext": {
      "isPlatformVip": true,
      "isDeveloperPrivateVipPartner": false
    }
  },
  "message": {
    "messageId": "01948d80-msg-7000-8000-000000000033",
    "messageType": "Audio",
    "textContent": null,
    "attachments": [
      {
        "attachmentId": "01948d80-att-7000-8000-000000000044",
        "fileName": "voice_note.m4a",
        "mimeType": "audio/mp4",
        "sizeBytes": 148200,
        "durationSeconds": 11,
        "presignedDownloadUrl": "https://r2.platform.local/tenants/...?sig=...&exp=600",
        "urlExpiresAtUtc": "2026-12-19T05:20:00Z"
      }
    ],
    "sentAtUtc": "2026-12-19T05:09:59.900Z"
  }
}
```

### 3.2 أحداث التدخل البشري وإغلاق المحادثة (`chat.takeover.started` / `ended` / `closed`)
```json
{
  "eventId": "01948d81-2222-7000-8000-000000000002",
  "eventType": "chat.takeover.started",
  "occurredAtUtc": "2026-12-19T05:12:00.000Z",
  "developerTenantId": "01948d00-devA-7000-8000-000000000001",
  "conversationId": "01948d75-conv-7000-8000-000000000010",
  "newState": "Human_Active",
  "assignedEmployee": {
    "userId": "01948d30-emp-7000-8000-000000000077",
    "displayName": "Karim Mansour"
  }
}
```
> **قاعدة ملزمة لفريق AI Automation:** فور وصول `chat.takeover.started` يجب إيقاف أي ردود جارية أو مجدولة لهذه المحادثة. وحتى لو تأخر رد في الشبكة ووصل بعد التحول، يقوم الـBackend بحجبه تلقائياً (`Suppressed — Human Active`).

---

## 4. عقد Webhooks الواردة (AI Automation -> المنصة)

### `POST /api/v1/webhooks/ai/messages` (إرسال رد الـAgent أو طلب تصعيد لبشري)
يتطلب ترويسات `X-Platform-Agent-Key`, `X-Platform-Timestamp`, `X-Platform-Signature`, `X-Idempotency-Key`.

```json
{
  "eventType": "ai.message.reply",
  "conversationId": "01948d75-conv-7000-8000-000000000010",
  "inReplyToMessageId": "01948d80-msg-7000-8000-000000000033",
  "messageType": "Text",
  "textContent": "أهلاً بك! لدينا شقق 3 غرف متاحة في مشروع النيل بأسعار تبدأ من 7,200,000 جنيه ومقدم 10% على 8 سنوات.",
  "referencedUnitIds": ["01948d11-unit-7000-8000-000000000101"],
  "attachments": [],
  "requestHumanEscalation": false,
  "escalationReason": null
}
```
* **ضمانات الـBackend عند الاستلام:**
  1. التحقق من التوقيع ونافذة الوقت وملكية `conversationId` لـ`DeveloperTenantId` المستنتج من المفتاح.
  2. التحقق من `X-Idempotency-Key` في `cht.WebhookEvents` (إن وُجد مسبقاً -> إعادة `200 OK` بدون إنشاء رسالة ثانية!).
  3. إذا كانت المحادثة في حالة `Human_Active` -> إعادة `202 Accepted { "status": "suppressed_human_active" }` دون إرسالها للوسيط!
  4. التحقق من أن أي `referencedUnitIds` مسموح فعلياً للـ`BrokerageTenantId` برؤيتها وفق `Dual VIP` و`Summary Only` قبل إرفاق بطاقاتها للوسيط!
  5. إذا كان `requestHumanEscalation: true` -> تحويل الحالة إلى `Waiting_For_Human` وإطلاق إشعار فوري لموظفي دعم المطور عبر محرك `Phase 10`!

### `POST /api/v1/webhooks/ai/typing`
إرسال مؤشر `isTyping: true/false` يُبث عبر `SignalR` للوسيط بمدة صلاحية قصوى 10 ثوانٍ.

---

## 5. عقد التحديث الذكي لملفات الأسعار (`Smart AI Price Sheet Parsing Contract` — `Phase 8`)

### `POST <DeveloperOrGlobalAiParserUrl>/parse-price-sheet` (صادر من المنصة -> خدمة AI Parsing)
```json
{
  "batchId": "01948d90-btch-7000-8000-000000000501",
  "developerTenantId": "01948d00-devA-7000-8000-000000000001",
  "projectId": "01948d10-proj-7000-8000-000000000055",
  "fileFormat": "xlsx",
  "sanitizedHeaders": ["كود الوحدة", "النوع", "المساحة م2", "السعر الإجمالي", "المقدم", "حالة الوحدة"],
  "sampleRows": [
    ["A-204", "شقة 3 غرف", "165", "7,450,000", "10%", "متاح"]
  ],
  "sanitizedCsvDownloadUrl": "https://r2.platform.local/tenants/.../sanitized.csv?sig=...&exp=600",
  "previousConfirmedMapping": null
}
```
* **الاستجابة المتوقعة (`200 OK` أو Callback عبر `POST /api/v1/webhooks/ai/price-sheet-parsed`):**
  ```json
  {
    "batchId": "01948d90-btch-7000-8000-000000000501",
    "columnMapping": {
      "unitCode": "كود الوحدة",
      "unitType": "النوع",
      "areaSqm": "المساحة م2",
      "price": "السعر الإجمالي",
      "downPayment": "المقدم",
      "availabilityStatus": "حالة الوحدة"
    },
    "confidenceScore": 0.96,
    "parsedRows": [
      {
        "rowNumber": 2,
        "unitCode": "A-204",
        "unitType": "Apartment",
        "areaSqm": 165.0,
        "price": 7450000.00,
        "currencyCode": "EGP",
        "availabilityStatus": "Available",
        "warnings": []
      }
    ]
  }
  ```
* **أمان إلزامي:** المنصة تنقّي جميع صيغ Excel الخطيرة قبل الإرسال، ولا تطبق أي نتيجة على جدول `Units` حتى يضغط المطور **`Confirm`** في شاشة `Preview & Diff`.

---

## 6. نقاط قراءة المعرفة والمخزون الحي لفريق AI (`Authorized AI Gateway APIs` — `Phase 12 & 15`)

بدلاً من الاعتماد على PDFs قديمة تؤدي لهلوسة الأسعار، توفّر المنصة نقاط قراءة محمية بمفتاح Agent المطور:

| Method | Endpoint | الضمان الأمني الإلزامي |
| :--- | :--- | :--- |
| `GET` | `/api/v1/ai-gateway/live-inventory/search?conversationId={id}&bedrooms=3&maxPrice=8000000` | يقرأ الـBackend `DeveloperTenantId` من مفتاح Agent، ويقرأ `BrokerageTenantId` + `IsPlatformVip` **حصراً من `conversationId` الموثّق** -> ثم يشغّل **`SQL Server RLS` (`Dual VIP`)** وحجب أعداد/أكواد **`Summary Only`** قبل إرجاع البيانات للـAI! |
| `GET` | `/api/v1/ai-gateway/knowledge-documents?conversationId={id}` | يعيد فقط مستندات `Knowledge Center` المصرح بها للـAI والمسموح بعرضها لهوية الـBrokerage الحالية بـ`Presigned URLs` قصيرة العمر. |

---

## 7. سياسة الموثوقية وإعادة المحاولة والـDLQ (`Reliability & Retry Policy`)

| المعامل | القيمة المعتمدة |
| :--- | :--- |
| **مهلة الطلب (`HTTP Timeout`)** | `10 ثوانٍ` لـWebhooks المحادثات؛ `45 ثانية` لخدمة AI Parsing (أو Async Callback للملفات الكبيرة). |
| **جدول إعادة المحاولة (`Exponential Backoff` via `Hangfire`)** | 5 محاولات تلقائية: `5s` -> `30s` -> `2m` -> `10m` -> `30m` مع Jitter عشوائي. |
| **أكواد تُعاد محاولتها vs تُرفض نهائياً** | تُعاد المحاولة عند `408, 429, 5xx` أو Network Timeout؛ لا تُعاد عند `400, 401, 403` (تسجل فوراً كخطأ إعداد/أمان). |
| **قائمة الرسائل الميتة (`Dead Letter Queue — DLQ`)** | بعد فشل المحاولة الـ5: يُنقل الحدث إلى `WebhookDeliveries (Status = DeadLetter)`، ويظهر في **لوحة مراقبة Platform Admin (`Phase 16`)** مع زر **`Replay`** وتنبيه فوري للدعم الفني. |
| **سجل التسليم (`Webhook Delivery History`)** | حفظ كل محاولة (Request/Response Status, LatencyMs, ErrorMessage, CorrelationId — دون تخزين الأسرار أو التوقيعات الخام) لمدة 90 يوماً. |
