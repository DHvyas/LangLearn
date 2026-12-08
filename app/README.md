# Kem Cho for iPhone

A native shell around the website (https://dhvyas.github.io/LangLearn/). The site is still the whole UI,
so changes to the site show up in the app instantly, with no new build. The app adds:

- **Microphone permission that sticks.** iOS asks once, ever.
- **Push notifications** between the two of you: new phrase, filled-in translation, voice note, a try, a Shabash.
- **A daily 8pm reminder** when there's no phrase yet that day (skipped once there is).
- **Face ID unlock** instead of the PIN. The PIN-derived key lives in the iPhone Keychain behind Face ID.
- **A home-screen and lock-screen widget** showing today's phrase.

Notifications go phone-to-phone through Expo's free push service. Each phone's push address is stored
encrypted in the repo (`data/devices.enc`, on the `gh-pages` branch), next to your phrases.
Note that Expo and Apple see the text of each notification (e.g. *Sohini added "Did you sleep well?"*) in transit.

## One-time setup (Dhruv, ~30 minutes plus Apple's approval wait)

You need a computer (Mac or Windows) with [Node.js](https://nodejs.org) 20 or newer. No Xcode needed:
Expo builds the app in the cloud.

1. **Join the Apple Developer Program** ($99/year) at https://developer.apple.com/programs/enroll/.
   Approval can take a day or two.
2. **Create a free Expo account** at https://expo.dev/signup.
3. **Add your Apple Team ID.** Find it at https://developer.apple.com/account under Membership details,
   then put it in `app.json` under `expo.ios` as `"appleTeamId": "ABCDE12345"`.
4. **Build and upload to TestFlight:**

   ```sh
   git clone https://github.com/DHvyas/LangLearn
   cd LangLearn
   git checkout ios-app
   cd app
   npm install
   npx eas-cli@latest login
   npx eas-cli@latest init
   npx eas-cli@latest build -p ios --profile production --auto-submit
   ```

   - `init` links the project to your Expo account and adds a project ID to `app.json`.
     Commit and push that change.
   - `build` asks you to sign in to your Apple account. Say **yes** when it offers to create
     certificates, provisioning profiles and a **push notifications key**. It also registers the
     App Group the widget uses.
   - The build runs in Expo's cloud (roughly 15–30 minutes), then uploads itself to App Store Connect.
     Apple then takes another 10–30 minutes to process it.

5. **Add Sohini as a tester.** In https://appstoreconnect.apple.com → Users and Access, invite Sohini's
   Apple ID. Then in your app → TestFlight → Internal Testing, create a group and add both of you.
   TestFlight internal testing doesn't go through App Store review.
6. **Install.** Both of you install Apple's **TestFlight** app, accept the invite, and install Kem Cho.

## First launch on each phone

1. Enter the PIN once. Leave **Unlock with Face ID next time** ticked.
2. Allow notifications when asked.
3. Paste the GitHub token in Settings again. The app has its own storage, separate from Safari's.
4. Add the widget: long-press the home screen → **+** → Kem Cho.

## Keeping it running

- **TestFlight builds expire after 90 days.** Run the `build` command again before then; the app updates
  in place and nothing is lost.
- **Site changes need no rebuild.** Only changes in this `app/` folder do.

## How the pieces talk

`App.js` loads the site in a WebView and exchanges small JSON messages with `js/native.js` on the site:

| From site → app | What the app does |
| --- | --- |
| `ready` | asks for notification permission, hands the site this phone's push address |
| `save-key` / `forget-key` | stores / removes the vault key in the Keychain behind Face ID |
| `secure-set` | mirrors the GitHub token and "who's here" into the Keychain |
| `push` | sends a notification to the partner's phones |
| `today` | updates the widget and re-plans the 8pm reminders |
