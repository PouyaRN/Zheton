<div dir="rtl" style="text-align: right; direction: rtl; font-family: Tahoma, 'IRANYekanX', 'Vazirmatn', sans-serif;">

# نقشهٔ جامع مهاجرت وب، سازگاری کامل با `Safari iOS` و معماری `Local-First PWA` برای پروژهٔ ژتون (`Zheton`)

> [!IMPORTANT]
> این سند صرفاً یک تحلیل معماری و نقشهٔ راه فنی است و طبق دستور، در این مرحله **هیچ تغییری در کدهای مخزن** اعمال نشده است. تمامی یافته‌ها مستقیماً از بررسی ساختار فعلی ماژول‌های `app/`، `pwa/`، `rates-pipeline/`، `sync/`، `worker/` و `gradle/libs.versions.toml` استخراج شده‌اند.

---

## ۱. تحلیل جامع ساختار فعلی ریپازیتوری `Zheton` (`Monorepo Topology`)

مخزن ژتون یک مونورپوی پنج‌ماژوله با معماری **اول-محلی (`Local-First`)** است که قلب محاسباتی و حسگرهای بومی آن در اپلیکیشن اندروید قرار دارد و نسخهٔ وب فعلی صرفاً بخشی از قابلیت‌ها را پوشش می‌دهد:

```mermaid
flowchart TD
    R["مخزن Zheton / Andis"] --> A["app/ — اپلیکیشن نیتیو اندروید (Kotlin + Compose + Room 2.7.0)"]
    R --> P["pwa/ — وب‌اپلیکیشن همراه و ماشین‌حساب‌ها (React 18 + Vite 7.3)"]
    R --> RP["rates-pipeline/ — خط‌لولهٔ نرخ‌های زنده و امضای ECDSA P-256"]
    R --> S["sync/ — سرور همگام‌سازی رمزنگاری‌شده E2EE و Vault (Cloudflare Durable Objects)"]
    R --> W["worker/ — پروکسی لبهٔ نرخ طلا، ارز و بورس تهران (Cloudflare Worker)"]

    P --> P1["ورودی ۱: main.tsx -> App.tsx (رابط کاربری Lithe با ذخیره در localStorage)"]
    P --> P2["ورودی ۲: main.ts -> db.ts + crypto.ts + sync.ts + tools/* (موتور IndexedDB + ماشین‌حساب‌ها)"]
```

### شکاف معماری بحرانی کشف‌شده درون ماژول `pwa/`
در بررسی کدهای `pwa/src/` یک **گسست ساختاری دوپارچه** مشاهده شد که پیش از هر توسعهٔ جدید برای `iOS` باید یکپارچه شود:
1. **مسیر `pwa/src/main.tsx` ← `App.tsx` (رابط کاربری اصلی `Lithe`):**
   - دارای رابط کاربری مدرن نئوبانک، حالت تاریک (`themeMode`)، موتور خرج امن (`SafeSpendEngine`)، چرخهٔ جلالی (`cycleWindow.ts`)، تایید امضای نرخ‌ها (`marketService.ts`) و پشتیبان `.zheton` (`backupService.ts`) است.
   - **نقطهٔ ضعف کلیدی:** تمام وضعیت (`accounts`، `holdings`، `transactions`، `commitments`، `budgetCaps`) را به‌صورت هم‌زمان درون `localStorage` با کلید `zheton_state_v2` در `storageService.ts` ذخیره می‌کند؛ هیچ اتصالی به `IndexedDB`، همگام‌سازی خانوادگی، پله‌های خرید (`HoldingPnl`)، هشدار قیمت و خروجی `PDF`/`XLSX` ندارد و فایل `sw.js` را نیز ثبت (`register`) نمی‌کند.
2. **مسیر `pwa/src/main.ts` ← `db.ts` + `crypto.ts` + `sync.ts` + `paste.ts` + `tools/*`:**
   - شامل پیاده‌سازی دقیق `IndexedDB` (`muchtoman` با سه مخزن `record`، `outbox`، `meta`)، رمزنگاری `AES-256-GCM` سمت کلاینت (`crypto.ts`)، منطق همگام‌سازی خانوادگی (`sync.ts`) و ۷ ماشین‌حساب مجزا (`pwa/tools/*`) است؛ اما این زیرساخت ارزشمند به رابط کاربری `React` (`App.tsx`) متصل نیست.

---

## ۲. ماتریس کامل پکیج‌های `Gradle` و کتابخانه‌های اندروید در برابر جایگزین‌های وب و `Safari iOS`

تمام کتابخانه‌های تعریف‌شده در `gradle/libs.versions.toml` و `app/build.gradle.kts` در جدول زیر نگاشت و از نظر پشتیبانی `Safari iOS` بررسی شده‌اند:

| دسته / مختصات پکیج اندروید | کاربرد فعلی در `app/` | رفتار در مرورگرها و `Safari iOS` | جایگزین پیشنهادی استاندارد وب و `Safari iOS` |
|---|---|---|---|
| `androidx.compose.*` (`ui`, `material3`, `activity-compose`) + `VectorDrawable` XML | رندر کل رابط کاربری دکلراتیو، ۵۸ لوگوی بانک، ۱۴ آیکن دارایی و ۱۲ آیکن ناوبری | کدهای `Kotlin/Compose` روی مرورگر اجرا نمی‌شوند | `React 18` + `Tailwind CSS` + نقشهٔ آیکن‌های `SVG` آفلاین (`iconMap.ts`، `Icon.tsx`) + پورت `UiBankLogos.kt` به کامپوننت‌های `SVG` + واحدهای `100dvh` و `env(safe-area-inset-*)` |
| `androidx.room:room-runtime` / `room-ktx` + `ksp` (`DurableDb` + `DerivedDb`) | دو دیتابیس مجزای `SQLite` برای داده‌های ماندگار و داده‌های مشتق‌شده همراه با `Flow` واکنشی | `Room` و `SQLite` نیتیو اندروید در مرورگر وجود ندارند | یکپارچه‌سازی `IndexedDB` (توسعهٔ `pwa/src/db.ts` با رابط واکنشی یا `idb`) + پشتیبان‌گیری اتمیک در **`Origin Private File System` (`OPFS` — `navigator.storage.getDirectory()` در `Safari iOS 15.2+`)** + درخواست `navigator.storage.persist()`؛ در صورت نیاز به کوئری رابطه‌ای کامل می‌توان از `wa-sqlite` + `OPFS` استفاده کرد |
| `androidx.biometric:biometric` (`Lock.kt`) | قفل اثر انگشت / چهره (`BIOMETRIC_STRONG` / `DEVICE_CREDENTIAL`) | در وب دسترسی مستقیم به `BiometricPrompt` وجود ندارد | **`WebAuthn` / `Passkeys`** (`navigator.credentials.create/get` با `authenticatorAttachment: 'platform'` برای `Face ID` / `Touch ID` در `Safari iOS 16+`) + افزونهٔ `WebAuthn PRF` (`Safari iOS 18+`) برای قفل رمزنگاری کلید محلی، همراه با رمز عددی `PIN` (`PBKDF2-HMAC-SHA256`) به‌عنوان پشتیبان برای `iOS 16–17` |
| `androidx.work:work-runtime-ktx` (`PriceAlertWorker`، `ReminderWorker`) | اجرای دوره‌ای پس‌زمینه (هر ۳۰ دقیقه بررسی نرخ، هر روز برنامه‌ریزی سررسید چک/قسط) | **محدودیت سخت `Safari iOS`:** `Background Sync API` و `Periodic Background Sync API` اصلاً در `Safari iOS` پشتیبانی **نمی‌شوند** | استراتژی سه‌لایه: (۱) بررسی بلادرنگ هنگام بازشدن اپ / رویداد `visibilitychange`، (۲) تولید فایل **`.ics` (`iCalendar` همراه با `VALARM`)** برای ثبت هشدارهای چک/قسط در تقویم بومی `iOS Calendar` به‌صورت ۱۰۰٪ آفلاین، (۳) دریافت اختیاری `Web Push` (`VAPID` از طریق `Cloudflare Worker Cron Trigger`) برای اپلیکیشن نصب‌شده روی صفحهٔ خانگی (`iOS 16.4+`) |
| `androidx.glance:glance-appwidget` + `AppWidgetProvider` (۸ گیرندهٔ ویجت) | ویجت‌های صفحهٔ اصلی اندروید (`SafeSpend`، `MarketTicker`، `QuickCards`، `LiquidGold`، `QuickAdd`) | وب‌اپلیکیشن‌ها (`PWA`) امکان ساخت ویجت `WidgetKit` روی صفحهٔ اصلی `iOS` ندارند | ارائهٔ خروجی `JSON` امن برای **`Apple Scriptable` / `iOS Shortcuts` Widgets** + نوار خلاصهٔ سنجاق‌شده (`Pinned Glance Header`) درون `PWA` + پیوندهای عمقی `?action=quick_add` برای دکمهٔ اکشن و مرکز کنترل `iOS` |
| `com.google.zxing:core` (`Sync.kt`) | تولید کد `QR` همگام‌سازی خانواده و خوانش `QR` دوربین | `BarcodeDetector API` در `Safari iOS` به‌صورت پیش‌فرض **غیرفعال/پشتیبانی‌نشده** است | تولید: تولیدگر خالص سمت کلاینت به‌صورت **`SVG`** (کاملاً سازگار با `CSP` سخت‌گیرانه، نظیر `uqr`)؛ اسکن دوربین: استفاده از `navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })` + رندر فریم روی `<canvas>` مخفی و رمزگشایی توسط `jsQR` + پشتیبان آپلود تصویر (`<input type="file" accept="image/*" capture="environment">`) و جایگذاری دستی لینک جفت‌سازی |
| `io.coil-kt.coil3:coil-compose` + `coil-network-okhttp` + `HttpURLConnection` | دریافت تصاویر و برقراری درخواست‌های شبکه | نیاز به موتور شبکهٔ مرورگر | `fetch()` بومی همراه با `AbortSignal.timeout()` (`Safari iOS 16+`)، کش هوشمند در `Service Worker` (`Cache API`) و استفادهٔ ۱۰۰٪ از آیکن‌های `SVG` داخلی بدون وابستگی به `CDN` تصویر خارجی |
| `org.jetbrains.kotlinx:kotlinx-serialization-json` | سریال‌سازی و اعتبارسنجی مدل‌های داده و پشتیبان‌ها | اجرا روی `JVM` | `JSON.parse` / `JSON.stringify` همراه با لایهٔ اعتبارسنجی سخت‌گیرانهٔ زمان اجرا (`Runtime Schema Guard` منطبق با سقف‌های امنیتی `BackupCodec.kt`) |
| `androidx.core:core-ktx` + `androidx.lifecycle:*` | چرخهٔ حیات اندروید و دسترسی‌های سیستمی | مخصوص اندروید | هوک‌های `React 18` (`useEffect`، `useSyncExternalStore`) و رویدادهای استاندارد `DOM` (`visibilitychange`، `pagehide`، `online`/`offline`) |

---

## ۳. سرویس‌ها، دسترسی‌ها و کامپوننت‌های سطح سیستم‌عامل اندروید که در `Safari iOS` خطا می‌دهند

در ادامه تمامی سرویس‌ها، دسترسی‌های مانیفست (`AndroidManifest.xml`) و کامپوننت‌های سخت‌افزاری/سیستمی اندروید که روی `Safari iOS` وجود ندارند یا با خطا مواجه می‌شوند، به همراه راه‌حل دقیق وب آورده شده است:

### ۳.۱. خوانش خودکار پیامک‌های بانکی (`READ_SMS` و `Telephony.Sms.Inbox` در `SmsInbox.kt` و `SmsPickerActivity.kt`)
- **چرا در `Safari iOS` خطا می‌دهد؟** مرورگر `Safari iOS` (و حتی اپلیکیشن‌های بومی اپ‌استور در `iOS`) به دلایل امنیتی اپل **هیچ‌گونه دسترسی به صندوق پیامک‌ها (`SMS Inbox`)** ندارد. `Web SMS API` و `SMS Receiver API` نیز در `WebKit` وجود ندارند.
- **راه‌حل‌های عملی ۴گانه بدون نیاز به سرور واسط (`Zero-Server`):**

```mermaid
flowchart TD
    SMS["دریافت پیامک بانکی روی iPhone"] --> A["مسیر ۱: اتوماسیون یک‌بارتنظیم Apple Shortcuts"]
    SMS --> B["مسیر ۲: دکمهٔ پیست هوشمند کلیپ‌بورد در داشبورد"]
    SMS --> C["مسیر ۳: شورتکات اشتراک‌گذاری متن از Share Sheet"]
    SMS --> D["مسیر ۴: استخراج از تصویر رسید بانکی با Live Text"]

    A -->|"هدایت به URL آفلاین ?sms=base64url یا کپی خودکار"| PARSER["موتور smsParser.ts روی دستگاه"]
    B -->|"فراخوانی مستقیم navigator.clipboard.readText()"| PARSER
    C -->|"دریافت متن یا پارامتر URL در PWA"| PARSER
    D -->|"کپی متن رسید توسط کاربر از عکس با iOS Live Text"| PARSER

    PARSER --> DB[("IndexedDB: ثبت در دفتر کل و بروزرسانی موجودی")]
```

1. **اتوماسیون یک‌بارتنظیم `Apple Shortcuts` (`Personal Automation`):** راهنمای گام‌به‌گام درون‌برنامه‌ای برای ساخت یک اتوماسیون ساده روی `iPhone` با شرط دریافت پیامک حاوی واژگان کلیدی بانکی (`مبلغ`، `مانده`، `موجودی`، `برداشت`، `واریز`)؛ شورتکات بلافاصله متن را در نشانی `https://pouyarn.github.io/Zheton/?sms=<base64url>` یا کلیپ‌بورد قرار داده و اعلان بازشدن مستقیم مودال تایید تراکنش را نمایش می‌دهد.
2. **پیست هوشمند تک‌لمسی (`Clipboard Smart Paste`):** افزودن دکمهٔ سریع در داشبورد که **دقیقاً داخل هندلر `onClick`** دستور `navigator.clipboard.readText()` را صدا بزند (`Safari iOS 16+` در این حالت یک دکمهٔ بومی «Paste» ایمن نمایش می‌دهد) و هم‌زمان چندین پیامک را از طریق `parsePasted` / `parseBankSms` پردازش کند.
3. **`Web Share Target` و `iOS Share Shortcut`:** تعریف `share_target` در `manifest.webmanifest` (برای اندروید و کروم) و ارائهٔ یک فایل/لینک شورتکات اشتراک‌گذاری مخصوص `iOS Share Sheet` برای ارسال پیامک یا متن رسید مستقیماً از برنامهٔ `Messages`.
4. **پشتیبانی از رسیدهای تصویری با تکیه بر `iOS Live Text`:** استفاده از `<input type="file" accept="image/*">` در کنار الگوریتم پارس متن کپی‌شده از رسیدهای بانکی (`بلو`، `آپ`، `همراه‌بانک‌ها`).

### ۳.۲. کاشی تنظیمات سریع (`QuickAddTileService`) و اکتیویتی شفاف (`QuickAddActivity`)
- **خطا در `Safari iOS`:** سیستم کاشی‌های `Quick Settings Tile` (`BIND_QUICK_SETTINGS_TILE`) و پنجره‌های شناور `Translucent Activity` مختص اندروید هستند.
- **جایگزین `iOS`:** تعریف مسیرهای عمیق مبتنی بر کوئری (`/?action=quick_add&kind=expense`) و راهنمای اتصال آن به دکمهٔ اکشن (`Action Button` در آیفون‌های جدید) یا ویجت **`Control Center`** و **`Lock Screen`** از طریق برنامهٔ بومی `Apple Shortcuts` (`iOS 18+`).

### ۳.۳. نوتیفیکیشن‌های محلی و دکمهٔ «رسیدگی شد» (`POST_NOTIFICATIONS`، `ReminderNotifications` و `ReminderActionReceiver`)
- **خطا در `Safari iOS`:**
  - در تب معمولی مرورگر `Safari iOS`، شیء سراسری `window.Notification` اصلاً تعریف نشده است (`typeof Notification === 'undefined'`) و فراخوانی مستقیم آن باعث کرش `ReferenceError` و صفحهٔ سفید می‌شود.
  - `Web Push` و اعلان‌ها در `iOS` **فقط از نسخهٔ `16.4+` و منحصراً زمانی که کاربر وب‌اپ را با گزینهٔ `Add to Home Screen` نصب کرده باشد (`standalone`)** در دسترس هستند.
- **جایگزین وب و `iOS`:**
  - پوشاندن تمام دسترسی‌ها پشت گارد `'Notification' in window && navigator.serviceWorker`.
  - **تولیدگر فایل تقویم `.ics` (`iCalendar` با `VALARM`) برای ۱۰۰٪ کاربران `iOS`:** چه کاربر `PWA` را نصب کرده باشد و چه نکرده باشد، با یک کلیک چک صیادی یا سررسید قسط به‌عنوان رویداد تکراری همراه با هشدار ۳ روز قبل به تقویم بومی `Apple Calendar` اضافه می‌شود و بدون نیاز به اینترنت در زمان دقیق زنگ می‌خورد.
  - پشتیبانی از `Web Push` (`VAPID`) به‌صورت اختیاری در حالت `standalone` به همراه هندلر `notificationclick` در `sw.js` برای بازکردن مستقیم پنجرهٔ تسویهٔ تعهد (`/?settleCommitment=<id>`).

### ۳.۴. بازخورد لمسی پیشرفته (`AndroidFintechHaptics` با `VibratorManager` و `VibrationEffect`)
- **خطا در `Safari iOS`:** رابط استاندارد وب **`navigator.vibrate()` در هیچ‌یک از نسخه‌های `Safari iOS` و روی آیفون پشتیبانی نمی‌شود** (`undefined`). فراخوانی مستقیم آن منجر به `TypeError: navigator.vibrate is not a function` می‌گردد.
- **جایگزین وب و `iOS`:** ساخت آداپتور `WebFintechHaptics`:
  - برای کلیدهای سوییچ (`Toggle` مثلاً قلک خودکار یا حالت محرمانه) استفاده از کنترل بومی **`<input type="checkbox" switch>` (`Safari iOS 17.4+`)** که **تنها عنصر وب در `Safari iOS` است که موتور لرزش `Taptic Engine` آیفون را به‌صورت واقعی فعال می‌کند**.
  - اعمال انیمیشن‌های فنری سریع (`CSS transform: scale(0.97)` سازگار با نمایشگر `120Hz ProMotion`) و پالس صوتی بسیار ملایم و اختیاری با `Web Audio API` (در صورت فعال‌بودن تنظیمات).

### ۳.۵. خروجی `PDF` فارسی و فایل اکسل (`PdfReportRenderer.kt`، `XlsxWriter.kt` و `FileProvider`)
- **خطا در `Safari iOS`:** کلاس‌های `android.graphics.pdf.PdfDocument`، `StaticLayout`، مسیرهای `FileProvider` و اینتنت اشتراک‌گذاری اندروید در وب وجود ندارند؛ علاوه بر این، رندر مستقیم `PDF` فارسی سمت کلاینت با کتابخانه‌های معمولی جاوااسکریپت (`jsPDF`) حروف فارسی را جدا و معکوس (`RTL Broken Shaping`) چاپ می‌کند.
- **جایگزین وب و `iOS`:**
  - **`PDF` فارسی بدون نقص اتصال حروف و با حجم اضافهٔ صفر:** استفاده از یک قالب چاپ اختصاصی `@media print` با استایل `@page { size: A4; margin: 14mm; }` و فونت باندل‌شدهٔ `modam.woff2` و فراخوانی `window.print()`. مرورگر `Safari iOS` در منوی اشتراک‌گذاری چاپی به‌صورت بومی دکمهٔ **تولید `PDF` برداری، قابل جست‌وجو و با شکل‌دهی دقیق حروف فارسی (`Save to Files`)** را دارد.
  - **اکسل `.xlsx` و `.csv`:** پورت مستقیم `XlsxWriter.kt` به `TypeScript` با استفاده از **`CompressionStream('deflate-raw')`** (پشتیبانی بومی در `Safari iOS 16.4+`) بدون نیاز به پکیج حجیم `SheetJS`، و ارسال فایل نهایی به کاربر از طریق **`Web Share API Level 2` (`navigator.share({ files: [file] })`)** که روی آیفون بسیار پایدارتر از `<a download>` عمل می‌کند.

### ۳.۶. جلوگیری از اسکرین‌شات در پیش‌نمایش اپ (`WindowManager.LayoutParams.FLAG_SECURE` در `BackupActivity.kt`)
- **خطا در `Safari iOS`:** هیچ مرورگری اجازه ندارد مانع اسکرین‌شات گرفتن کاربر توسط سیستم‌عامل شود.
- **جایگزین وب و `iOS`:** پیاده‌سازی کامپوننت `<PrivacyCurtain />` متصل به رویدادهای `visibilitychange`، `pagehide` و `window.onblur`؛ به‌محض اینکه کاربر برنامه را به پس‌زمینه می‌برد یا `App Switcher` را باز می‌کند، یک پردهٔ مات روی مبالغ و کلیدهای بازیابی کشیده می‌شود تا در تصویر پیش‌نمایش `iOS` ذخیره نشوند و پس از بازگشت، در صورت فعال‌بودن قفل، تایید `Face ID` / `PIN` درخواست می‌گردد.

### ۳.۷. دیپ‌لینک‌های اختصاصی (`zheton://join`، `zheton://pair`، `zheton://quick_add` و `smsto:`)
- **خطا در `Safari iOS`:** وقتی اپلیکیشن نیتیو نصب نباشد، بازکردن نشانی با اسکیمای `zheton://` در سافاری با خطای *"Safari cannot open the page because the address is invalid"* متوقف می‌شود.
- **جایگزین وب و `iOS`:** تبدیل همهٔ لینک‌های همگام‌سازی و دعوت خانواده به نشانی استاندارد `HTTPS` با **هش فرگمنت (`#`)** به شکل `https://pouyarn.github.io/Zheton/#join=<payload>`؛ با این روش، کلید رمزنگاری `E2EE` درون `#fragment` هرگز در درخواست `HTTP` یا لاگ‌های سرور ارسال نمی‌شود و بین اندروید و `Safari iOS` کاملاً مشترک است.

### ۳.۸. ناهمگونی فرمت باینری پشتیبان بین اندروید (`.mtbackup`) و وب (`.zheton`)
- **مشکل شناسایی‌شده در کد:** فایل `BackupFile.kt` اندروید از امضای باینری `MTBK` و `schemaVersion: 2` (با پسوند `.mtbackup`) استفاده می‌کند، در حالی که `backupService.ts` در `PWA` از امضای `ZHTN` و `schemaVersion: 1` (با پسوند `.zheton`) بهره می‌برد — با اینکه الگوریتم هر دو دقیقاً یکسان است (`PBKDF2-HMAC-SHA256` با `600,000` تکرار، هدر ۲۶ بایتی `AAD`، `AES-256-GCM` و `SHA-256` انتهایی)!
- **راه‌حل:** پشتیبانی از خواندن و نوشتن **هر دو قالب `MTBK` و `ZHTN`** در یک ماژول مشترک `UnifiedBackupCodec` درون `PWA` تا کاربر بتواند پشتیبان رمزنگاری‌شدهٔ گوشی اندرویدی را بدون تبدیل دستی، مستقیماً روی `Safari iOS` بازیابی کند و برعکس.

---

## ۴. تله‌ها و باگ‌های اختصاصی `Safari iOS` در کد فعلی `pwa/`

در بررسی دقیق فایل‌های فعلی `pwa/` (از جمله `index.html`، `index.css`، `App.tsx`، `storageService.ts`، `sw.js` و `marketService.ts`)، چهار تلهٔ بحرانی مخصوص `Safari iOS` شناسایی شد:

1. **خطر پاک‌شدن کامل داده‌های مالی کاربر بعد از ۷ روز در `Safari iOS` (`ITP 7-Day Storage Cap`):**
   - کد فعلی `storageService.ts` کل داده‌های کاربر را در `localStorage` ذخیره می‌کند. طبق سیاست `WebKit ITP`، اگر کاربر وب‌سایت را در تب عادی `Safari` باز کرده باشد و ۷ روز به آن سر نزند، **کل `localStorage` و `IndexedDB` به طور خودکار پاک می‌شود**.
   - **راهکار:** نمایش راهنمای تعاملی نصب **`Share -> Add to Home Screen`** (در حالت `standalone` محدودیت ۷ روزه برداشته می‌شود)، درخواست `navigator.storage.persist()`، نگهداری نسخهٔ پشتیبان در `OPFS` و یادآوری پشتیبان‌گیری دوره‌ای / همگام‌سازی `Cloud Vault`.
2. **ثبت‌نشدن `Service Worker` و نبود آیکن و متاتگ‌های نصب `iOS`:**
   - فایل `pwa/src/main.tsx` در حال حاضر کد `navigator.serviceWorker.register('./sw.js')` را ندارد؛ به همین دلیل `PWA` فعلی پس از بسته‌شدن تب به‌صورت آفلاین باز نمی‌شود.
   - فایل `pwa/index.html` فاقد `<link rel="apple-touch-icon" sizes="180x180" href="./icon-192.png" />` است و در نتیجه آیکن صفحهٔ خانگی آیفون به جای لوگوی ژتون، تصویر بندانگشتی صفحه را نشان می‌دهد.
   - درون `sw.js` رویداد `push` با عنوان قدیمی `'اندیس'` نوشته شده و برای حالت پشتیبانی‌نشدهٔ `Safari` تب گارد ندارد.
3. **زوم ناخواسته هنگام تایپ (`Auto-Zoom on Input Focus`) و به‌هم‌ریختگی ارتفاع صفحه (`100vh` و کیبورد مجازی):**
   - `Safari iOS` صفت `maximum-scale=1.0, user-scalable=no` در `pwa/index.html` را نادیده می‌گیرد و روی هر `<input>`، `<select>` یا `<textarea>` که اندازهٔ فونت آن کمتر از `16px` باشد، هنگام کلیک زوم می‌کند و صفحه را به‌هم می‌ریزد. (باید حداقل اندازهٔ فونت همهٔ فیلدهای ورودی `16px` / `text-base` تنظیم شود).
   - استفاده از `min-h-screen` (`100vh`) در `pwa/index.html` و مودال‌های پایین‌صفحه (`QuickAddModal`، `BackupModal`، `MarketDrawer`) زیر نوار آدرس سافاری می‌رود یا هنگام بازشدن کیبورد مجازی روی فیلد ورودی می‌افتد. باید به `min-h-[100dvh]` به همراه هوک `useVisualViewport()` تغییر یابد.
4. **محدودیت `navigator.clipboard` پس از `await` و دانلود فایل در حالت `standalone`:**
   - در `Safari iOS` اگر پیش از فراخوانی `navigator.clipboard.writeText(...)` یک عملیات ناهمزمان (`await`) انجام شود، مجوز کپی سلب و خطای `NotAllowedError` صادر می‌شود؛ همچنین در حالت `standalone` برخی لینک‌های `<a download>` فایل را در همان صفحه باز کرده و مسیر برگشت را می‌بندند. استفاده از `ClipboardItem` با `Promise` هم‌زمان و `navigator.share({ files })` برای خروجی فایل‌ها در `iOS` الزامی است.

---

## ۵. طراحی معماری هدف `PWA` ژتون (`Target Local-First PWA Architecture`)

معماری هدف به‌گونه‌ای طراحی شده است که تمام منطق تجاری اندروید و زیرساخت رمزنگاری `IndexedDB` را درون یک اپلیکیشن یکپارچه، بدون سرور اجباری (`Zero-Server by Default`) و کاملاً پایدار روی `Safari iOS` و اندروید ترکیب کند:

```mermaid
flowchart TD
    UI["لایه ۵: رابط کاربری واکنش‌گرا React 18 + Tailwind CSS (100dvh + visualViewport + Dark/Light + PrivacyCurtain)"]
    ADAPT["لایه ۴: آداپتورهای پلتفرم وب و Safari iOS (SMS Shortcuts / Clipboard / WebAuthn / Print-PDF / Deflate-XLSX / .ics / Taptic Switch)"]
    SEC["لایه ۳: موتور امنیت، رمزنگاری و همگام‌سازی E2EE (WebCrypto AES-GCM + ECDSA P-256 + Unified MTBK/ZHTN Codec)"]
    STORE["لایه ۲: مخزن دوگانه محلی (DurableStore روی IndexedDB + OPFS Mirror -> بازتولید DerivedStore)"]
    DOMAIN["لایه ۱: هسته دامنه خالص TypeScript (SafeSpendEngine, Jalali/CycleWindow, SmsParser, ShetabKit, HoldingPnl, Calculators)"]

    UI --> DOMAIN
    UI --> ADAPT
    UI --> STORE
    ADAPT --> SEC
    DOMAIN --> STORE
    STORE <-->|"E2EE Sync (AES-256-GCM Ciphertext Only)"| SYNC[("sync/ Cloudflare Worker + Durable Objects (اختیاری)")]
    RATES["rates.json + rates.json.sig (GitHub Pages CDN)"] -->|"تایید امضای ECDSA P-256"| DOMAIN
```

### مزایای کلیدی این معماری برای کاربران `iPhone` و کاربران چنددستگاهی
- **پل هوشمند اندروید به آیفون (`Hybrid Household Sensor`):** با اتصال ماژول `pwa/src/sync.ts` و `crypto.ts` به رابط کاربری `React`، اگر یکی از اعضای خانواده یا گوشی دوم کاربر اندرویدی باشد، پیامک‌های بانکی روی اندروید خوانده و رمزنگاری (`E2EE`) می‌شوند و لحظه‌ای روی `PWA` آیفون کاربر نمایش داده می‌شوند؛ و برای کاربران تک‌گوشی آیفون، اتوماسیون `Apple Shortcuts` و `Smart Paste` همان جریان را تغذیه می‌کند.
- **مخزن دوگانهٔ `DurableStore` + `DerivedStore` روی `IndexedDB` + `OPFS`:** دقیقاً همانند `CONTEXT.md` در اندروید، داده‌های خام (پیامک‌های پارس‌شده، تراکنش‌های دستی، پله‌های خرید دارایی، تعهدات، اهداف، تنظیمات چرخه) در مخزن `Durable` نگه‌داری می‌شوند و اگر پارسر پیامک یا موتور خرج امن ارتقا یابد، کل وضعیت مشتق‌شده (`Derived`) بدون دست‌زدن به داده‌های کاربر به‌صورت دترمینیستیک بازتولید می‌شود.

### ساختار پوشه‌بندی پیشنهادی برای `pwa/src/`
```text
pwa/src/
├── domain/                   # لایه ۱: توابع خالص TypeScript با تست واحد ۱۰۰٪
│   ├── cycleWindow.ts        # تقویم جلالی و چرخه حقوق (موجود + تکمیل)
│   ├── safeSpendEngine.ts    # موتور خرج امن و ضریب آخر هفته (هم‌تراز SafeSpendEngine.kt)
│   ├── smsParser.ts          # پارسر کامل پیامک + الگوهای شاپرک/پل/پایا/ساتنا و کارت‌به‌کارت
│   ├── shetabKit.ts          # اعتبارسنجی شتاب (Luhn) و شبا (ISO-7064) و تشخیص بانک
│   ├── holdingPnl.ts         # حسابداری پله‌های خرید، بهای تمام‌شده و سود/زیان دارایی
│   ├── reminderPlanner.ts    # برنامه‌ریز سررسید اقساط و چک صیادی
│   └── calculators.ts        # ۷ ماشین‌حساب اقتصاد ایران
├── storage/                  # لایه ۲: تجمیع storageService.ts و db.ts
│   ├── idbStore.ts           # دیتابیس یکپارچه zheton_v3 (durable, derived, outbox, meta)
│   ├── opfsMirror.ts         # آینهٔ اتمیک روی OPFS برای ایمنی در برابر باگ‌های IndexedDB در Safari
│   ├── legacyMigration.ts    # مهاجرت خودکار یک‌باره از localStorage (zheton_state_v2) به IndexedDB
│   └── persistenceGuard.ts   # بررسی display-mode: standalone و navigator.storage.persist()
├── security/                 # لایه ۳: امنیت، قفل و پشتیبان بین‌پلتفرمی
│   ├── webAuthnLock.ts       # Face ID / Touch ID + PRF + پشتیبان PIN
│   ├── backupCodec.ts        # پشتیبانی دوگانه از ZHTN (.zheton) و MTBK (.mtbackup اندروید)
│   ├── crypto.ts             # WebCrypto AES-256-GCM و PBKDF2-HMAC-SHA256
│   ├── ratesVerifier.ts      # تایید ECDSA P-256 روی rates.json (برگرفته از marketService.ts)
│   └── syncClient.ts         # همگام‌سازی E2EE خانوادگی و بازیابی Vault متصل به React
├── platform/                 # لایه ۴: آداپتورهای اختصاصی وب و Safari iOS
│   ├── smsBridge.ts          # دریافت URL شورتکات ?sms=...، کلیپ‌بورد هوشمند و Share Target
│   ├── exportService.ts      # چاپ RTL برای Save as PDF + Deflate XLSX + BOM CSV + Web Share
│   ├── calendarIcs.ts        # ساخت فایل .ics همراه با VALARM برای Apple Calendar
│   ├── haptics.ts            # پشتیبانی تپ‌تیک iOS 17.4 switch + fallback ایمن بدون navigator.vibrate
│   └── qrScanner.ts          # اسکنر getUserMedia + jsQR و تولیدگر SVG QR
├── features/                 # لایه ۵: صفحات ماژولار React (تفکیک‌شده از App.tsx فعلی)
│   ├── dashboard/
│   ├── analytics/
│   ├── commitments/
│   ├── goals/
│   ├── familySync/           # صفحهٔ جدید جفت‌سازی QR و همگام‌سازی با اندروید
│   ├── settings/             # قفل بیومتریک، راهنمای شورتکات SMS آیفون و خروجی گزارش‌ها
│   └── shared/               # PrivacyCurtain, IosInstallBanner, BankLogosSvg, MarketDrawer
└── main.tsx                  # نقطهٔ ورود واحد + ثبت ./sw.js و کنترل نسخهٔ به‌روزرسانی
```

---

## ۶. نقشهٔ راه اجرایی مهاجرت در ۵ فاز گام‌به‌گام (`Incremental Migration Roadmap`)

| فاز | عنوان و هدف اصلی | اقلام قابل تحویل (`Deliverables`) و معیار قبولی |
|---|---|---|
| **فاز ۱** | **زیرساخت `Safari iOS` و تجمیع حافظه** | افزودن `apple-touch-icon` و ثبت `./sw.js` (`zheton-shell-v3`) در `main.tsx`؛ تعویض `localStorage` با `IndexedDB` + `OPFS Mirror` همراه با مهاجرت بی‌خطر `zheton_state_v2`؛ رفع کامل زوم خودکار ورودی‌ها (`16px`)، `100dvh` و هوک `visualViewport`؛ افزودن بنر راهنمای `Add to Home Screen` در `iOS`. |
| **فاز ۲** | **هم‌ترازی دامنهٔ مالی و پشتیبان بین‌پلتفرمی** | یکپارچه‌سازی `HoldingPnl`، `ReminderPlanner` و رده‌های تراکنش در لایهٔ `domain/`؛ ارتقای `backupService.ts` به `UnifiedBackupCodec` برای **خواندن مستقیم فایل `.mtbackup` اندروید روی `iOS`** و برعکس با تست‌های واحد کامل. |
| **فاز ۳** | **ورود پیامک در `iOS` و همگام‌سازی `E2EE` خانواده** | اتصال `sync.ts` و `vault.ts` به تب تنظیمات و صفحهٔ جفت‌سازی `QR` (`SVG QR` + اسکنر `getUserMedia` + لینک `#join=...`)؛ پیاده‌سازی دریافت خودکار پیامک از URL `?sms=` همراه با راهنما و قالب آمادهٔ **`Apple Shortcuts Automation`** و دکمهٔ پیست هوشمند کلیپ‌بورد. |
| **فاز ۴** | **امنیت `Face ID`، خروجی `PDF`/`XLSX` و تقویم `.ics`** | پیاده‌سازی قفل `WebAuthn` (`Face ID`/`Touch ID` + `PIN` پشتیبان) و `<PrivacyCurtain />`؛ افزودن قالب چاپ `RTL` برای `PDF` فارسی و سازندهٔ `.xlsx` با `CompressionStream` + اشتراک‌گذاری `Web Share Level 2`؛ ساخت فایل‌های هشدار `.ics` برای چک‌ها و اقساط. |
| **فاز ۵** | **ماژولارسازی `App.tsx` و ماتریس تست `WebKit`** | شکستن کامل `App.tsx` (بیش از ۳۲۰۰ خط) به زیرماژول‌های `features/*`؛ افزودن تست‌های موتور `WebKit` (`Playwright WebKit`) در کنار `Cypress` برای شبیه‌سازی دقیق ویوپورت، کلیپ‌بورد، و ذخیرهٔ `Safari iOS` پیش از انتشار نسخهٔ جدید. |

</div>
