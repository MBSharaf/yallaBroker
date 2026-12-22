# YallaBroker | يلا بروكر

منصة بتجمع شركات التطوير العقاري وشركات التسويق في مكان واحد: المشروعات والوحدات والأسعار، والعملاء والصفقات والعمولات، والمحادثات. موقع وتطبيق موبايل، بالعربي والإنجليزي.

**الموقع:** https://mbsharaf.github.io/yallaBroker/

## المنصة بتعمل إيه؟

| مين | بيعمل إيه |
| :--- | :--- |
| **المطور** | ينزّل مشروعاته ووحداته، يحدّث الأسعار من Excel، يراجع العملاء والصفقات، ويسجل العمولات |
| **شركة التسويق** | تشوف المتاح وأسعاره، تسأل مساعد المطور، تسجل عميلها بوقت ثابت، وتتابع عمولتها |
| **إدارة المنصة** | تراجع أوراق الشركات، وتدير الإعلانات والدعم والاشتراكات |

المنصة مابتاخدش نسبة من أي بيعة.

## الكود

| المكان | فيه إيه |
| :--- | :--- |
| `backend/` | الخادم: .NET 10 وEF Core وSQL Server 2022، وكل شركة بياناتها معزولة على مستوى قاعدة البيانات |
| `clients/apps/web` | الموقع: React 19 وTailwind |
| `clients/apps/mobile` | التطبيق: Expo وReact Native |
| `clients/packages` | الكود المشترك: الاتصال بالخادم والنصوص والشكل |
| `infra/` | Docker (SQL Server وRedis وتخزين الملفات) وسكربتات التشغيل |
| `docs/` | [فهرس الوثائق](./docs/README.md) و[دليل التشغيل](./docs/13-environment-setup-guide.md) و[تقارير الاختبارات](./docs/16-test-reports.md) |

## التشغيل

```bash
docker compose -f infra/docker/docker-compose.yml up -d
dotnet run --project backend/src/Platform.Api
npm ci --prefix clients && npm run dev --prefix clients
```

GitHub Pages مفيهوش خادم، فالنسخة اللي عليه بتتبني بـ `VITE_SAMPLE_DATA=true` وبتشتغل ببيانات نموذجية جوه المتصفح (`clients/apps/web/src/sample`). أي بناء تاني مابيدخلش فيه الكود ده.
