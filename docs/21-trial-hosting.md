# 21 - رفع نسخة التجربة على سيرفر مجاني

نسخة للتجربة الداخلية: مطور واحد، شركة تسويق واحدة، أدمن واحد. **بيانات وهمية بس.**

| الجزء | المكان |
| :--- | :--- |
| الموقع والسيرفر (نسخة واحدة ولينك واحد) | Azure Container Apps |
| الداتابيز | Azure SQL Database، العرض المجاني |
| الملفات المرفوعة | Cloudflare R2 |
| الإيميلات | حساب Gmail للتجربة |

> **الباسوردات والمفاتيح:** اكتبها بنفسك في شاشة Azure بس. ماتبعتهاش في شات ولا إيميل، وماتحطهاش في المشروع.

## الاستضافة الحالية: MonsterASP (من غير كارت)

الموقع https://yallabroker.doasp.net على الباقة المجانية (للتجربة بس، ببيانات وهمية). للرفع أو التحديث شغّل ده من فولدر المشروع، واكتب الباسوردات بنفسك لما يطلبها:

```powershell
powershell -ExecutionPolicy Bypass -File infra\monsterasp\deploy.ps1
```

- الملفات المرفوعة بتتحفظ على نفس السيرفر في `App_Data`. ماتمسحش الفولدر ده.
- الإيميلات: السكربت بيسألك عن إيميل الإرسال (Gmail و App password، أو `smtp.hostinger.com`). لو سبته فاضي، كل إيميل بيتحفظ كملف في `wwwroot/App_Data/emails`. لتغييره بعدين شغّل السكربت بـ `-Email`.
- باقي الملف تحت خاص بـ Azure، لو رجعنا له.

## 1. افتح الحسابات

**أ. Azure** (السيرفر والداتابيز): سجّل من https://azure.microsoft.com/free. غالبًا هيطلب كارت للتأكد من الهوية.

**ب. Cloudflare** (الملفات):
1. سجّل من https://dash.cloudflare.com وافتح **R2** وفعّله. ممكن يطلب كارت.
2. اعمل Bucket باسم `yallabroker-trial`، وسيبه مقفول (Private).
3. من **Manage API Tokens** اعمل مفتاح بصلاحية **Object Read & Write** على الـBucket ده بس.
4. سيب الصفحة مفتوحة. هتحتاج منها: عنوان الـS3 API، وAccess Key ID، وSecret Access Key.

**ج. Gmail** (الإيميلات): اعمل حساب جديد للتجربة، فعّل التحقق بخطوتين، واعمل **App password** من https://myaccount.google.com/apppasswords.

## 2. شغّل الرفع

1. افتح https://shell.azure.com واختار **Bash**. لو سأل عن التخزين اختار **No storage account required**.
2. الصق السطرين دول:

```bash
curl -fsSLO https://raw.githubusercontent.com/MBSharaf/yallaBroker/main/infra/azure/deploy.sh
bash deploy.sh
```

3. هيسألك عن: إيميل الأدمن وباسورد تختاره، وبيانات Gmail، وبيانات R2. الباسوردات مش بتظهر وإنت بتكتبها.
4. بعد حوالي ربع ساعة هيطلعلك **لينك الموقع**، وسطر أخير تلصقه في Cloudflare عشان رفع الملفات يشتغل.

## 3. أول دخول

1. ادخل بحساب الأدمن. الموقع هيطلب تفعيل التحقق بخطوتين، وده إجباري للأدمن.
2. المطور وشركة التسويق يسجّلوا من الموقع عادي، والأدمن يوافق عليهم.
3. الدفع هنا تجريبي: الباقة بتتفعّل من غير فلوس.

## 4. ربط الشات بوت

الفريق محتاج منك 3 حاجات: لينك الموقع، و`AgentKeyId`، والسر. الاتنين الأخرانيين من حساب المطور: `/portal/chat/agent-settings` ثم **تدوير المفتاح**. السر بيظهر مرة واحدة.

| الرابط اللي الفريق يبعته | يتحط فين |
| :--- | :--- |
| رابط رسايل الشات | حساب المطور: `/portal/chat/agent-settings`، مع قفل المساعد التجريبي |
| رابط شيت الأسعار (اختياري) | في Azure Cloud Shell: `bash deploy.sh ai-sheet` |

لازم الرابط يبدأ بـ`https://`.

## 5. حدود المجاني

- **الداتابيز:** 100,000 ثانية معالج في الشهر، تقريبًا 55 ساعة استخدام. لما تخلص بتقف لأول الشهر، ومن غير فلوس.
- **أي صفحة سايبها مفتوحة بتستهلك من الوقت ده.** اقفلوا الموقع لما تخلصوا.
- **السيرفر** بينام لوحده، فأول فتحة ممكن تاخد دقيقة أو اتنين.
- السيرفر مالوش قفل زي الداتابيز. اعمل تنبيه مصاريف: Azure Portal ثم **Cost Management** ثم **Budgets**، بمبلغ دولار واحد.

## 6. نسخة أحدث، أو مسح كل حاجة

- نسخة أحدث بنفس الإعدادات: `bash deploy.sh upgrade`
- مسح التجربة كلها **ومعاها الداتابيز نهائيًا**: Azure Portal ثم Resource groups ثم `yallabroker-trial` ثم Delete.

## 7. تطبيق الموبايل

**أندرويد:** ملف APK بيتبني لوحده على GitHub (`.github/workflows/android-apk.yml`) مع كل تعديل في التطبيق على `main`. بيتسطّب ويتفتح على موبايل وهمي الأول، ولو نجح بينزل هنا:
https://github.com/MBSharaf/yallaBroker/releases/download/android-latest/yallabroker.apk

المطور وشركة التسويق بينزّلوه من **تنزيل التطبيق** في القائمة الجانبية للموقع.

- اللينك عام: أي حد معاه يقدر ينزّل الملف، لكنه مايقدرش يدخل من غير حساب.
- النسخة دي للتجربة وموقّعة بمفتاح Android التجريبي المعروف للكل. قبل الإطلاق الحقيقي لازم مفتاح خاص.

**آيفون:** مفيش ملف يتسطّب مباشرة. محتاج حساب Apple Developer (99 دولار في السنة) والتوزيع بـ TestFlight. المجاني: افتح الموقع من Safari ثم **مشاركة** ثم **إضافة إلى الشاشة الرئيسية**، ومن غير إشعارات.

### إشعارات أندرويد (لسه ماتعملتش)

كله مجاني ومن غير كارت. الباسوردات والمفاتيح تكتبها بنفسك.

1. اعمل حساب على https://expo.dev.
2. من فولدر `clients/apps/mobile`:

```powershell
npx eas-cli login
```

```powershell
npx eas-cli init
```

3. في https://console.firebase.google.com اعمل مشروع (من غير Google Analytics)، ثم **Add app** ثم Android، بالاسم `com.yallabroker.app`. نزّل ملف `google-services.json` وحطه في `clients/apps/mobile`.
4. من **Project settings** ثم **Service accounts** ثم **Generate new private key**. الملف ده سري: **ماتحطهوش في فولدر المشروع** ولا تبعته في شات.
5. ارفعه لـ Expo:

```powershell
npx eas-cli credentials
```

اختار Android ثم `production` ثم **Google Service Account** ثم **FCM V1**، واختار ملف المفتاح.

6. بلّغ Claude: يضيف `android.googleServicesFile` في `app.json`، ويبني APK جديد، ويرفع السيرفر (`Push__ExpoEnabled` متظبط في `deploy.ps1`).

## للمبرمجين

- `infra/docker/Dockerfile`: صورة واحدة فيها الـAPI والموقع.
- `.github/workflows/publish-image.yml`: بيبني الصورة، ويجرّبها بـ`infra/azure/smoke_test.py`، وبعدها ينشرها على `ghcr.io`.
- `infra/azure/deploy.sh` و`containerapps.py`: بيعملوا كل حاجة على Azure. تعديل الداتابيز بيتم في Job لوحده بحساب المالك (`--migrate-only`)، والموقع شغال بحساب بيقرا ويكتب بيانات بس.
- `clients/apps/mobile/eas.json`: إعداد نسخة أندرويد للتجربة (`trial`).
- البيئة `Staging`: كل حماية الإنتاج شغالة، ومسموح فيها بمحاكي الدفع.
