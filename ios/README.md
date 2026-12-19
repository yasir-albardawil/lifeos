# LifeOS Health — Apple Health integration

The app is free to use and build. No subscription, Herd, ServBay, external health-data service, or paid LifeOS account is required. **Apple controls iPhone signing and HealthKit entitlements**, so native installation with a free Personal Team is not guaranteed. The web import below requires no Apple developer membership.

## Free option — no Xcode or developer membership

1. Update this repository, keep your current `.env`, run `laravel migrate`, then start LifeOS as usual (see the root README).
2. On iPhone, open Health, tap your profile picture, then **Export All Health Data**.
3. Transfer the archive privately to your Mac and unzip it locally. Do not upload it to GitHub, email it publicly, or put it in the repository.
4. Sign into the local LifeOS website, open **Apple Health**, select **Import export.xml**, and confirm. Only supported records are sent to your LifeOS server, not the entire XML file. Web Crypto needs HTTPS or localhost (the usual `http://127.0.0.1:8000` works).
5. Choose **Health export** to see the imported workouts, weight, heart rate and resting heart rate. The same file can be reimported without duplicating identical records. The importer currently accepts XML files up to 50 MB; exceptionally large exports need a future streaming importer.

XML imports are manual snapshots, not live synchronization. Deleted Health entries cannot be inferred from an export; delete imported data in LifeOS if needed. Export IDs are content-derived because Apple XML lacks HealthKit sample UUIDs. Native and export data remain separate from each other and from manual entries.

## Native SwiftUI companion — direct HealthKit

### Mac compatibility

- Minimum iOS deployment target: iOS 17. Xcode 26 is suitable for iOS 26 development and runs on macOS Sequoia 15.6 or later.
- Apple officially supports macOS Tahoe 26 on the 16-inch Intel MacBook Pro (2019); 13-inch and 15-inch 2019 models officially stop at Sequoia. Check your Mac model with `system_profiler SPHardwareDataType`.
- Choose the Xcode version whose supported device OS includes the iOS installed on your iPhone (check Apple's [Xcode support matrix](https://developer.apple.com/support/xcode/)). Do not assume the newest Xcode runs on every 2019 model or supports the newest iOS. No Apple Silicon dependency is introduced.
- Xcode and XcodeGen are free. A free Apple Account Personal Team has 7-day provisioning limits and restricted capabilities. Try your Personal Team first; if Xcode refuses HealthKit or background delivery, those entitlements must be supported by your signing team. Do not bypass signing. The paid Apple Developer Program is normally USD 99/year; the XML route above is the guaranteed no-membership alternative.

### Server setup

1. From the project root run `git pull`, `npm ci`, `laravel migrate`, and `npm run build`. Keep your existing APP_KEY and verified owner configuration.
2. Generate a random 256-bit token locally with `openssl rand -hex 32`. In your private `.env`, set `LIFEOS_HEALTH_TOKEN` to that exact string. Never include it in a commit, screenshot, shell command URL, or log. Restart LifeOS after setting it. Leave the setting empty to disable native sync.
3. The iPhone must reach your private LifeOS server via trusted **HTTPS**. Configure a TLS reverse proxy with a trusted certificate, secure session cookies, APP_DEBUG=false, restricted access (e.g. your private network/VPN), and body/rate limits. Do not open the development server to the public internet. Do not log Authorization headers, request bodies, SQL bindings or health data. No specific public hosting provider is required. The native app rejects HTTP and redirects; it does not disable certificate validation.
4. Keep the database outside web-accessible directories and Git. Protect the Mac with FileVault and back up the database privately. SQLite is not itself encrypted by LifeOS.

### Build and install on iPhone

On the Intel Mac with compatible Xcode installed:

```sh
brew install xcodegen
cd ios
xcodegen generate
open LifeOSHealth.xcodeproj
```

1. Xcode → Settings → Accounts: sign in using your Apple Account.
2. Select the LifeOSHealth target → Signing & Capabilities. Choose your team, change the bundle identifier to a unique one if necessary and enable automatic signing. Confirm HealthKit and Background Delivery are included.
3. Connect/unlock your iPhone, trust the Mac, enable Developer Mode if prompted, select the iPhone as the destination, then Run. If background delivery is not allowed but HealthKit is allowed, remove only the background-delivery entitlement and use foreground "Sync now". If HealthKit is unavailable for your team, use free XML import.
4. Enter your private HTTPS server's origin (e.g. `https://lifeos.example.com`) and your sync token. Tap **Connect Apple Health**, select the data types you consent to share, and tap **Sync now**. Large histories may need repeated syncs.
5. Open the existing web dashboard → Apple Health → Native sync → Refresh.

### Synchronization and scope

- Read-only: workouts (walking/running/cycling/other; duration, available distance, energy and workout average heart rate), body mass (kg), individual heart-rate and resting-heart-rate samples (bpm). No GPS routes, medical records, medications, step totals, sleep, or unrelated HealthKit permissions are requested.
- HealthKit observer queries request hourly background delivery; iOS schedules it opportunistically. The app also syncs when reopened and manually. Locked devices, offline mode, force-quit, signing restrictions or disabled permissions can delay delivery. Permission denial is not detectable as a definitive read denial through HealthKit; empty results do not establish permission or zero values.
- Anchored queries resume from a securely archived cursor saved in device-only Keychain after a successful server acknowledgement. A batch contains up to 500 operations; retry is safe. A unique index scopes sample UUID to owner and source; deletion tombstones prevent stale retries resurrecting deleted samples. A failed batch does not advance the cursor. This MVP does not reconcile independent UUIDs representing the same workout or deletion events missed after reinstall.
- The sync token is scoped to the configured verified LifeOS owner and only authorizes uploads, not dashboard read access. Token comparison is constant-time for a valid-length token. A session and owner policy protect reads, imports and purge.
- The Apple Health dashboard shows the latest 100 rows per kind and source, not a complete dataset. Manual overview totals remain unchanged to prevent accidental overlap. Raw heart samples are displayed individually; do not sum them or treat them as diagnoses.
- To stop sync: Disconnect in the app, revoke/clear the token on the server, restart it, and optionally revoke the app's permissions in Health. Then use Delete imported data in LifeOS. This does not delete HealthKit data. If you later want to re-import, reconnect (fresh anchors). Disconnect does not erase server-side records.

## API contract

`POST /api/health/sync` with `Authorization: Bearer <64-hex-token>`, JSON `{"samples":[],"deleted":[]}` and Accept application/json. Each sample has lower-case UUID `sample_id`, `kind`, UTC RFC3339 second-precision `started_at` and `ended_at`. Workout fields: `activity`, `duration_s`, optional `distance_m`, `calories`, `avg_bpm`. Quantities have `value`. Deleted is a list of UUIDs. A 200 acknowledgement commits the entire batch; 401 is unauthorized; 422 rejects invalid input. An empty batch checks credentials without adding records.

## Verification

From repository root: `cargo test --locked --test health`, `npm run types:check`, `npm run test:frontend`, `npm run build`. On the Mac, generate the project, choose a simulator and run the LifeOSHealth scheme tests (Cmd+U). Unit tests check URL/token validation and encoding. To validate on an actual phone, connect to a disposable LifeOS database, allow only data you intend to share, sync twice, check no duplicate UUIDs, then delete a synthetic Health record and sync again. Test offline, locked, and background delivery separately. Never use real personal health data in automated CI.

The implementation was developed in a Linux environment without Xcode or a real iPhone, so it is not signed or device-tested. Rust was unavailable in the current environment; backend feature tests must run on a machine with the locked toolchain. The frontend build and existing frontend tests ran successfully. Apple explicitly requires device testing for HealthKit background queries.

Official references:
- [Configuring HealthKit access](https://developer.apple.com/documentation/xcode/configuring-healthkit-access)
- [HKAnchoredObjectQuery](https://developer.apple.com/documentation/healthkit/hkanchoredobjectquery)
- [HKObserverQuery](https://developer.apple.com/documentation/healthkit/hkobserverquery)
- [Background delivery entitlement](https://developer.apple.com/documentation/bundleresources/entitlements/com.apple.developer.healthkit.background-delivery)
- [Apple account / Personal Team](https://developer.apple.com/help/account/basics/about-your-developer-account)
- [Apple Health export](https://support.apple.com/guide/iphone/share-your-data-in-health-iph5ede58c3d/ios)
- [MacBook Pro compatibility](https://support.apple.com/108052)
- [Laravel Rust database documentation](https://laravel.com/rust/docs/main/database)

## بالعربية — تشغيل مجاني

- افتح تطبيق الصحة في الآيفون > صورة الحساب > تصدير كل البيانات الصحية
- انقل الملف إلى جهازك الخاص وفك الضغط؛ لا ترفعه إلى GitHub
- شغّل LifeOS، ثم افتح تبويب صحة Apple واستورد export.xml
- لربط مباشر، ثبّت Xcode وXcodeGen واتبع خطوات توقيع تطبيق SwiftUI أعلاه، ثم أدخل عنوان خادم HTTPS ورمز المزامنة الخاص بك
- الحساب المجاني يخضع لقيود Apple، وقد يتطلب إعادة توقيع التطبيق كل 7 أيام؛ المزامنة الخلفية تحتاج صلاحية HealthKit المناسبة
- يمكن استخدام استيراد ملف الصحة مجانًا حتى إن تعذر توقيع التطبيق الأصلي
- لوقف الاتصال، افصل التطبيق وألغِ رمز الخادم ثم احذف السجلات المستوردة إن رغبت
