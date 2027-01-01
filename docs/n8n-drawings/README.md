# YallaBroker: قراءة رسومات المشروع بالـ AI (لفريق n8n)

> 31 ديسمبر 2026. ده الجزء الجديد. الشات وعقده **زي ما هما، ماتغيروش فيهم حاجة**.

## 1. المطلوب في 4 سطور

- المطور بيرفع المشروع بملفين: **Excel** (كل الوحدات) و**PDF** (رسومات الشقق، الماستر بلان، صور الماكيت).
- المنصة بتحوّل كل صفحة في الـ PDF لصورة، وبتبعت لكم **طلب واحد لكل صفحة**.
- انتو بتعرفوا الصفحة فيها إيه، وبترجّعوا **بيانات** (أوض، مقاسات، أبواب، شبابيك).
- المنصة هي اللي بترسم الشكل التفاعلي وتربطه بالوحدات. **مش مطلوب منكم ترجّعوا صورة ولا تصميم.**

```
المطور يرفع الـ PDF
   → المنصة تبعت drawings.page.read لرابطكم (طلب لكل صفحة)
   → انتو تردوا 200 فورًا
   → تنزّلوا الصورة وتقروها بالـ AI
   → تبعتوا النتيجة على resultUrl
```

## 2. اللي محتاجينه منكم

| # | المطلوب |
| :-: | :--- |
| 1 | رابط Webhook بـ `https` (نسخة Production، مش Test) |
| 2 | ترجعوا `200` في أقل من 10 ثواني، وتكمّلوا الشغل في الخلفية |
| 3 | النتيجة خلال **10 دقايق** لكل صفحة |

السر (`AI_DRAWINGS_HMAC_SECRET`) هيوصلكم في رسالة خاصة، وهو **غير** سر الشات.

## 3. التوقيع

نفس طريقة الشات بالظبط. في كل طلب، في الاتجاهين:

| الهيدر | القيمة |
| :--- | :--- |
| `X-Platform-Agent-Key` | ثابت: `drawings` |
| `X-Platform-Timestamp` | الوقت Unix بالثواني، مسموح فرق 5 دقايق |
| `X-Platform-Signature` | `v1=` وبعدها HMAC-SHA256 بصيغة hex صغيرة |
| `X-Idempotency-Key` | المنصة بتبعته. ممكن نفس الصفحة توصلكم مرتين |
| `Content-Type` | `application/json` |

النص اللي بيتوقّع: `{timestamp}.{جسم الطلب بالحرف}`، والسر يُستخدم كنص زي ما هو.

```js
// Code node: قبل إرسال النتيجة
const crypto = require('crypto');
const body = JSON.stringify($json.result);           // ابعتوا نفس النص ده بالحرف
const ts = Math.floor(Date.now() / 1000);
const signature = 'v1=' + crypto.createHmac('sha256', SECRET).update(`${ts}.${body}`).digest('hex');
return [{ json: { body, ts, signature } }];
```

- في HTTP Request node ابعتوا `body` كـ **Raw** بنوع `application/json`. لو n8n أعاد ترتيب الـ JSON التوقيع هيفشل.
- في Webhook node فعّلوا **Raw Body**، واتأكدوا من توقيعنا على النص الخام.
- لو `crypto` مرفوض في الـ Code node، استخدموا Crypto node (HMAC، SHA256، Hex).

## 4. الطلب اللي هيوصلكم: `drawings.page.read`

المثال الكامل: [`request.example.json`](request.example.json)

| الحقل | المعنى |
| :--- | :--- |
| `jobId` و`pageId` | رجّعوهم زي ما هم في النتيجة |
| `image.url` | رابط مؤقت لصورة الصفحة. نزّلوها **أول ما يوصل الطلب** |
| `image.widthPx` و`heightPx` | مقاس الصورة |
| `page.text` | النص المكتوب في الـ PDF لو موجود، ممكن يبقى فاضي. بيساعد في قراءة الأسماء والمقاسات |
| `project.models` | أكواد النماذج من شيت الإكسيل، مع عدد الغرف والحمامات والمساحة (أقل وأكبر) |
| `project.buildings` | أسماء المباني من الشيت |
| `resultUrl` | تبعتوا النتيجة هنا |

مابنبعتش أسعار ولا بيانات عملاء.

## 5. النتيجة اللي تبعتوها: `POST {resultUrl}`

المثال الكامل، على الصورة `sample-page.png` (بتوصلكم في الملف المضغوط، مش منشورة هنا): [`result.example.json`](result.example.json)
قواعد الشكل: [`result.schema.json`](result.schema.json)

```json
{ "eventType": "drawings.page.result", "jobId": "…", "pageId": "…", "status": "ok", "items": [ … ] }
```

لو ماقدرتوش تقروا الصفحة: `"status": "failed"` و`"error": "السبب"`، من غير `items`.

### الإحداثيات (أهم حاجة)

كل الأماكن أرقام **من 0 لـ 1000** بالنسبة للصفحة كلها. `x` من الشمال لليمين و`y` من فوق لتحت.
`box` ترتيبه `[x1, y1, x2, y2]`، يعني الركن اللي فوق شمال وبعده اللي تحت يمين.

> **Gemini بيرجّع الترتيب معكوس** `[ymin, xmin, ymax, xmax]`. بدّلوه قبل الإرسال.

### `items`: كل حاجة في الصفحة

الصفحة ممكن يبقى فيها أكتر من رسمة، فكل رسمة عنصر لوحدها.

| `kind` | امتى | الحقول |
| :--- | :--- | :--- |
| `unit_plan` | رسمة شقة أو فيلا من فوق | تحت |
| `master_plan` | خريطة المشروع كله | `buildings`: `[{ "name": "B1", "at": [x, y] }]` |
| `maquette` | صورة ماكيت أو منظر خارجي أو داخلي | `box` بس |
| `other` | غلاف، كلام، لوجو، أسعار | ولا حاجة |

**فيلا أو دوبلكس:** كل دور عنصر `unit_plan` لوحده، بنفس `modelCode`. المنصة بتعرض الرسومات الأصلية في الحالة دي.

### `unit_plan`

| الحقل | إلزامي | الشرح |
| :--- | :-: | :--- |
| `modelCode` | لأ | كود من `project.models` لو مكتوب على الصفحة. مش مكتوب أو مش متأكدين؟ ابعتوا `null`، **ماتخمّنوش**. المنصة هتربط بعدد الغرف والمساحة |
| `title` | لأ | العنوان زي ما هو مكتوب |
| `confidence` | أيوه | من 0 لـ 1. أقل من 0.6 المنصة تعرض الرسمة الأصلية |
| `box` | أيوه | حدود الرسمة في الصفحة |
| `bedrooms` و`bathrooms` | أيوه | العدد من الرسمة |
| `areaSqm` | لأ | المساحة لو مكتوبة |
| `rooms` | أيوه | كل الأوض، من 2 لـ 40 |
| `doors` و`windows` | لأ | تحت |

**كل أوضة:**

| الحقل | إلزامي | الشرح |
| :--- | :-: | :--- |
| `id` | أيوه | `r1`، `r2`، … |
| `type` | أيوه | من القايمة تحت |
| `label` | لأ | الاسم المكتوب على الرسمة |
| `box` | أيوه | الأرضية من جوه الحيطان. **الحيطة نفسها مش جوه الـ box** |
| `points` | لأ | لو الأوضة مش مستطيلة (شكل L مثلًا): أركانها بالترتيب، وكل ضلع أفقي أو رأسي |
| `dimensionsM` | لأ | المقاس المكتوب بالمتر، بنفس ترتيب الكتابة: `3.85 x 3.60` يبقى `[3.85, 3.6]`. **مش مكتوب؟ ماتحسبوهوش وماتبعتوهوش** |

`type`: `reception`, `living`, `dining`, `bedroom`, `master_bedroom`, `kitchen`, `bathroom`, `toilet`, `corridor`, `entrance`, `dressing`, `terrace`, `balcony`, `laundry`, `storage`, `office`, `maid_room`, `stairs`, `garden`, `roof`, `other`.

**الأبواب:** `{ "kind": "door", "between": ["r5", "r7"], "at": [x, y] }`
- `kind`: ‏`door` أو `opening` (فتحة من غير باب) أو `sliding`.
- `between`: الأوضتين اللي الباب بينهم. باب الشقة: `["outside", "r1"]`.
- `at`: نص الباب تقريبًا. المنصة هتظبطه على الحيطة.

**الشبابيك:** `{ "room": "r7", "side": "top", "from": x1, "to": x2 }`
- `side`: ‏`top` أو `right` أو `bottom` أو `left`.
- `from` و`to`: البداية والنهاية على الحيطة دي. `x` لو فوق أو تحت، و`y` لو يمين أو شمال.

## 6. رد المنصة عليكم

`200` يعني النتيجة اتحفظت. الرد بيقولكم المراجعة طلعت إيه، وده مفيد جدًا وانتو بتظبطوا البرومبت:

```json
{ "accepted": true, "items": [ { "index": 0, "kind": "unit_plan", "interactive": false,
    "problems": ["ROOMS_OVERLAP: r9 r10"] } ] }
```

| المشكلة | المعنى |
| :--- | :--- |
| `LOW_CONFIDENCE` | الثقة أقل من 0.6 |
| `ROOMS_OVERLAP` | أوضتين داخلين في بعض. غالبًا محتاجين `points` |
| `DIMENSIONS_MISMATCH` | شكل الأوضة في الرسمة مش زي مقاسها المكتوب |
| `ROOM_COUNT_MISMATCH` | `bedrooms` مش زي عدد أوض النوم في `rooms` |
| `ROOMS_NOT_CONNECTED` | فيه أوضة بعيدة عن الباقي |
| `POINTS_MISMATCH` | `points` مش على حدود `box`، أو فيها ضلع مايل. غالبًا `x` و`y` معكوسين في واحد منهم |
| `BOX_MISMATCH` | `box` بتاع الرسمة مش حوالين الأوض. المنصة هتعرض الصفحة كلها |
| `MODEL_NOT_IN_SHEET` | الكود ده مش في شيت المطور، فالرسمة مش هتتربط بوحدات. لو مش متأكدين ابعتوا `null` |

لو `interactive` بـ `false` المنصة بتعرض الرسمة الأصلية، ومفيش حاجة بتقف. وتقدروا تبعتوا نفس الصفحة تاني، والأخيرة هي اللي بتتحسب.

| الكود | المعنى | تعملوا إيه |
| :-: | :--- | :--- |
| `400` | الشكل غلط، والسبب مكتوب في الرد | صلّحوا وابعتوا تاني |
| `401` | التوقيع أو الوقت غلط | راجعوا القسم 3 |
| `404` | الصفحة اتمسحت أو المطور رفع ملف جديد | ماتبعتوش تاني |
| `413` | أكبر من 256 كيلوبايت | |
| `5xx` | مشكلة عندنا | ابعتوا تاني بعد دقيقة |

**من ناحيتنا:** لو ماردتوش `2xx`، بنستنى دقيقتين ونعيد، ومفيش صفحة بتضيع لو السيرفر عندكم وقف. لو استلمتوا الصفحة والنتيجة ماوصلتش في 10 دقايق، بنبعتها تاني لحد 3 مرات. وأقصى حاجة 10 صفحات مفتوحة عندكم لنفس المشروع في نفس الوقت.

## 7. برومبت مقترح تبدأوا بيه

```
You read one page of a real estate developer's PDF. Return only JSON that follows the given schema.

1. Decide what is on the page: unit_plan, master_plan, maquette or other. Return one item for each drawing.
2. All positions are integers from 0 to 1000, relative to the whole page image: x from left to right, y from top to bottom.
3. For each unit_plan list every room. "box" is [x1, y1, x2, y2] of the floor inside the walls, without the walls.
   Rooms never overlap. If a room is not a rectangle, also give "points": its corners in order, horizontal and vertical sides only.
4. Copy the written dimensions in metres, in the written order. If no dimension is written, leave the field out. Never calculate or guess one.
5. "modelCode" must be one of these codes, and only when it is written on the page: {{codes}}. Otherwise null.
6. Give doors with the two rooms they join, and windows with their room and side.
7. Set "confidence" honestly. Use less than 0.6 when parts of the drawing are unclear.

Text found in the PDF page (may be empty): {{page.text}}
```

- استخدموا **Structured Output** بالـ schema المرفق.
- خلوا `temperature` صفر.
- جربوا على `sample-page.png` وقارنوا بـ `result.example.json`.

## 8. الجزء التاني: أعمدة الإكسيل

المنصة بتقرا الشيت لوحدها. بتسألكم بس لو لقت عمود ماعرفتوش، على رابط **تاني**، والرد لازم يرجع **في نفس الطلب** خلال 15 ثانية:

```json
{ "tenantId": "…", "headers": ["كود", "السعر النهائي بعد الزيادة"], "sampleRows": [["A-999", "9999999"]],
  "knownFields": ["code", "price", "areaSqm", "modelCode", "building", "…"] }
```

ردكم، بالحقول اللي متأكدين منها بس، واسم العمود بالحرف زي ما وصلكم:

```json
{ "mapping": { "price": "السعر النهائي بعد الزيادة" } }
```

التوقيع والسر هما نفس بتوع الرسومات (القسم 3). `sampleRows` شكل البيانات بس: كل رقم متبدّل بـ 9، لأن الأسعار مابتتبعتش. الوحدات مابتتضافش غير لما المطور يراجعها ويأكد.

## 9. خطوات الشغل

1. اعملوا الـ workflow، وجربوه عندكم بـ `request.example.json` و`sample-page.png`.
2. ابعتوا لينا رابط الـ Webhook (رابط للرسومات، ورابط لأعمدة الإكسيل لو هتعملوه).
3. نبعتلكم السر، ونشغّل الربط على السيرفر التجريبي.
4. نجرب سوا على PDF حقيقي ونراجع `problems`.
