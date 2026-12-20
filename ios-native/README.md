# LifeOS — standalone iPhone app

A native SwiftUI fitness journal in English and Arabic (RTL). No server, Laravel installation, paid subscription, database service, or network requests are needed. The existing web dashboard and online companion remain separate.

## Build and install on your own iPhone for free

1. Install the version of Xcode compatible with both your Mac's macOS and your iPhone's iOS version. Check [Apple's Xcode support matrix](https://developer.apple.com/support/xcode/). Xcode 26 requires macOS 15.6 or later; verify exact releases and device support for your Intel MacBook Pro 2019.
2. Install XcodeGen (`brew install xcodegen`), then:

   ```sh
   cd lifeos/ios-native
   xcodegen generate
   open LifeOS.xcodeproj
   ```

3. In Xcode Settings → Accounts, sign in with your free Apple Account. In the desired target's Signing & Capabilities select Automatically manage signing and your Personal Team. If the bundle identifier is already taken, choose a unique reverse-DNS identifier (keep it unchanged for renewals).
4. Choose **LifeOS** for foreground Apple Health access. HealthKit entitlement availability depends on the signing profile. If your free Personal Team cannot sign it, choose **LifeOSOffline** instead; it has no HealthKit entitlement and supports manual tracking and Apple Health XML imports. Both are native iOS apps with separate app containers and identifiers; migrate using a private JSON backup.
5. Connect and trust your iPhone, enable Developer Mode (Settings → Privacy & Security), choose your iPhone as the run destination, and press Run (⌘R). Follow Xcode/device trust prompts.
6. Apple's free Personal Team provisioning is time-limited (typically seven days). Re-run from Xcode before expiration, with the same account and bundle identifier. This avoids an Apple Developer Program subscription, but is not permanent App Store distribution. Keep your backups; do not delete the app when renewing. See [Apple membership comparison](https://developer.apple.com/support/compare-memberships/) and [Developer Mode](https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device).
7. Optional third-party refresh tools such as SideStore may be an alternative after initial setup; they have not been validated for this app or its HealthKit entitlement. No such tool is required.

## Data sources

- **Manual:** workouts, distance, time, energy and pulse; weight, waist, resting pulse, blood pressure, blood glucose, sleep and steps.
- **Apple Health:** in Settings tap Connect Apple Health and authorize read-only access. Refresh when opening the app or using the refresh button. Workouts, weight, and resting pulse: rolling 365 days; sleep and steps: rolling 30 days. No HealthKit background-delivery entitlement, server sync or write access. If permissions are restricted, the results may be partial; each successful nonempty refresh replaces the previous Health snapshot. Empty/failed refreshes preserve existing data. Apple Health does not reliably reveal read permission status.
- **Health export:** in Apple's Health app tap your profile and Export All Health Data; unzip the export in Files or on your Mac and save its export.xml privately on your iPhone. LifeOS Settings → Import Apple Health XML. Up to 100 MB; supported workouts, weight, resting pulse and sleep (not step totals). A successful import replaces the previous export snapshot. Manual data is retained. XML ZIP files are not directly accepted.
- Select exactly one source in the dashboard, activity, body and goals screens to avoid double counts. The app does not combine sources automatically.

## Privacy and reliability

LifeOS writes a validated, atomic JSON database in its own Application Support container with iOS complete file protection. The directory is excluded from automatic backup. Export a private JSON backup regularly; it is **not encrypted** by the app. Keep it off GitHub and out of shared cloud folders. Restoring a backup replaces local data after confirmation; corrupt backups are rejected. Deleting the app deletes its app container. No health data, signing profiles, credentials, or real records belong in this repository.

The dashboard shows rolling seven-day activity, goals, pace and readings. Calorie and health values are informational, not diagnostic. Missing values are shown as missing, rather than inferred. No medical predictions or health scores.

## Tests

```sh
xcodegen generate
xcodebuild -list -project LifeOS.xcodeproj
# Pick an installed iPhone simulator from: xcrun simctl list devices available
xcodebuild -project LifeOS.xcodeproj -scheme LifeOS -destination 'platform=iOS Simulator,name=iPhone 17 Pro' CODE_SIGNING_ALLOWED=NO -parallel-testing-enabled NO test
```

The native CI workflow builds both schemes, runs unit/UI tests, and exports actual simulator screenshots with fictional test records. CI does not prove that the app can be signed with your free Personal Team, read real HealthKit records, or run on your physical iPhone. Verify those steps on device.

Existing web installation instructions are in the repository root README.
