# 19 - Usage measurement: current state and proposal

Checked on 22 December 2026, in the web app, the mobile app and the server. **Nothing was installed.** The owner decides first.

## What is measured today

There is no usage tracking tool (no Google Analytics, PostHog, Segment, Mixpanel, Amplitude, Sentry or similar) in the web app, the mobile app or the server. No data about how people use the product leaves the system.

The product's own database already holds these business numbers:

| What | Where it is recorded | Who sees it |
| :--- | :--- | :--- |
| Views and clicks of Launch Boost adverts, per day | `Marketplace/Application/SponsoredSlotService.cs`, sent by the web page `marketplace/SponsoredSlotsStrip.tsx` | Platform admin (campaigns page, CSV) |
| WhatsApp messages made and shared links opened | `Knowledge/Application/WhatsAppAnalyticsRecorder.cs` | Developer reports |
| Companies, employees, projects, units, posts, campaigns, conversations, failed webhooks | `PlatformAdmin` overview | Platform admin |
| Leads, deals, commissions, conversion | `Reports` and `Crm` | Each company, its own data only |
| Payments and subscriptions | `Billing` | The company, its own data only |
| Every important change (audit log) | `ActivityLogs`, append-only | Security and audit, not a usage report |
| Requests, durations and errors | Serilog request log | The team that runs the server |

## What is not measured

1. Where a new company stops during the application form.
2. How long a company takes from approval to its first real result (first published project, first registered lead).
3. How many people open the prices, start a payment and leave before they pay.
4. Which features are used each week, and which companies stopped using the product.
5. Searches that find nothing.
6. Errors that happen in the user's browser or phone. Today only the server's own errors are logged.

## Proposed events (no personal data)

Names use `object_action`. Every event carries only: a random session number, company type (developer or brokerage), country of the company, language, device type and app version. **Never** a name, email, phone, lead details, message text, exact price of a deal, or a free-text search phrase.

| Event | When | Extra properties |
| :--- | :--- | :--- |
| `application_step_completed` | A step of the company application is saved | step number, company type |
| `application_submitted` | The application is sent | company type |
| `company_first_login` | The first sign-in after approval | days since approval |
| `project_published` | A project becomes visible | visibility type, is it the first one |
| `price_sheet_imported` | An Excel or CSV import is committed | row count range, error count range |
| `marketplace_search_used` | A search or filter is applied | names of the filters used, result count range |
| `lead_registered` | A broker registers a lead | is it the first one |
| `chat_started` | A conversation starts | source page, AI or person |
| `chat_handed_to_person` | The AI hands over to an employee | reason type |
| `pricing_viewed` | The prices are shown | region, audience tab |
| `checkout_started` | The user goes to Paymob | plan code, region |
| `checkout_completed` | The signed webhook confirms the payment (sent by the server) | plan code, region |
| `client_error_shown` | A page shows an error | page name, error code |

Three questions these answer first: where do applications stop, do approved companies reach a first lead, and where do payments stop.

## Decisions for the owner

1. **Do we want this now?** The product can launch without it.
2. **Where is the data kept?** The simplest choice is one more table in the product's own SQL Server: no new account, no cost and no data leaves the system. An outside tool gives ready-made charts, but needs an account, a privacy text and consent on the site.
3. **Browser and phone errors** are the most useful gap to close before launch.
