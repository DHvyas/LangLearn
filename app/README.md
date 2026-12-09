# Mishti Vaat for iPhone

A real iPhone app for the two of you: native screens, sheets you swipe away, haptics,
your own voices playing even on silent, and it works offline.

- **Instant sync.** When one of you adds a phrase, a voice note or a Shabash, it shows up on the other
  phone within a second while the app is open, with a little heads-up at the top.
- **Works offline.** Everything is kept on the phone. Changes made offline are queued and sent when
  you're back online. If you both edit the same phrase at once, both changes are kept.
- **Sign in with Apple, then Face ID.** The PIN is typed once per phone.
- **Notifications with buttons.** Long-press "Sohini tried your Gujarati!" to get **Shabash 👏** and
  **Listen 🎧** buttons. Both open the app and do it.
- **Better voice notes.** A live waveform while you record, listen back before sending, and they play
  even with the ring switch on silent.
- **Widget and evening reminder**, as before.

## Where your data lives

On a small [Supabase](https://supabase.com) database (Postgres + file storage). Everything is still
encrypted on the phone with your PIN (AES-256) before it's uploaded, exactly like the website: the
server only ever stores scrambled bytes. Only two accounts can ever get in: the first two Apple IDs
that prove they know the PIN take the Dhruv and Sohini seats, and nobody else can read or write anything
(see `supabase/schema.sql`).

The website stays up as a read-only backup. The first time the app is set up, it copies every phrase,
voice note, try and photo over from the website, byte for byte. Phrases added on the website after
that can be brought over with **Settings → Import again** (nothing is duplicated).

## One-time setup (Dhruv)

You need a computer with [Node.js](https://nodejs.org) 20 or newer. No Xcode needed.

### 1. The database (about 10 minutes, free)

1. Create a free account at https://supabase.com and a **new project**. Any name, any region close to
   you, any database password (you won't need it again).
2. Open **SQL Editor**, paste in all of [`supabase/schema.sql`](supabase/schema.sql), and press **Run**.
   It should say "Success. No rows returned".
3. Open **Authentication → Sign In / Providers → Apple**, switch it on, and under **Client IDs** enter
   `com.dhvyas.kemcho`. Leave the secret fields empty (they're only for signing in on websites). Save.
4. Open **Project Settings → API** (or **Data API**). Copy the **Project URL** and the
   **anon / publishable key** into `app.json`:

   ```json
   "extra": {
     "supabaseUrl": "https://abcdefgh.supabase.co",
     "supabaseAnonKey": "eyJ..."
   }
   ```

   The anon key is meant to be public; the rules in `schema.sql` are what keep everyone else out.

Free Supabase projects go to sleep after a week with no activity. Using the app every day keeps it
awake. If it ever does sleep, press **Restore** on the project page (nothing is lost), or upgrade the
project to the paid plan ($25/month) to switch sleeping off.

### 2. The app (about 30 minutes, plus Apple's approval wait)

The app installs straight onto your two registered iPhones (Apple calls this "ad hoc" distribution).
No TestFlight and no App Review. Each build keeps working for about a year.

1. **Apple Developer Program** ($99/year): https://developer.apple.com/programs/enroll/
2. **Free Expo account:** https://expo.dev/signup
3. **Your Apple Team ID:** https://developer.apple.com/account → Membership details. Put it in
   `app.json` under `expo.ios` as `"appleTeamId": "ABCDE12345"`.
4. **Set up the project:**

   ```sh
   git clone https://github.com/DHvyas/LangLearn
   cd LangLearn
   git checkout native-app
   cd app
   npm install
   npx eas-cli@latest login
   npx eas-cli@latest init
   ```

   `init` links the project to your Expo account and adds a project ID to `app.json`.
   Commit and push that change.
5. **Register both iPhones:** `npx eas-cli@latest device:create`, choose the website option, and open
   the link **in Safari on each iPhone** to install the small profile it offers. That only tells Apple
   the phone's ID; you can delete the profile afterwards.
6. **Build:** `npx eas-cli@latest build -p ios --profile phones`

   Sign in to your Apple account when asked. Say **yes** to creating certificates, a provisioning profile
   and a **push notifications key**, and make sure both phones are selected. EAS also switches on
   Sign in with Apple for the app automatically. The build takes roughly 15–30 minutes in Expo's cloud.
7. **Install:** open the link it gives you in Safari on each iPhone and tap Install. If iOS asks for
   Developer Mode: Settings → Privacy & Security → Developer Mode (the phone restarts once).

## First launch

**The first one of you** (either):

1. Continue with Apple.
2. Pick who you are and type the PIN, the same one as the website.
3. The app brings everything over from the website. Allow notifications when asked.

**Then the other one:** Continue with Apple, pick who you are (only your name is left), type the PIN.

After that it's Face ID. To add the widget: long-press the home screen → **+** → Mishti Vaat.

## Keeping it running

- **Rebuild once a year**, when you renew the Apple membership: run step 6 again and install from the
  new link. The app updates in place and nothing is lost.
- **New iPhone?** Register it (step 5), rebuild (step 6), install, Continue with Apple, PIN. Same seat.
- **Forgot which phone is whose?** Settings shows it. "Forget phone" signs out and wipes the phone's copy;
  nothing is deleted for the two of you.

## For the curious: how it works

| Folder | What's in it |
| --- | --- |
| `src/app/` | The screens (Expo Router): tabs, the phrase sheet, add/edit, recorder, games, settings |
| `src/core/` | Plain JavaScript with no phone code, tested in Node: encryption, the sync engine, game logic, the importer |
| `src/lib/` | The phone side: sign-in, Keychain, files, audio, notifications, widget |
| `src/backend/` | The Supabase connection, plus an in-memory stand-in used by the tests and the web preview |
| `supabase/schema.sql` | Tables and access rules |
| `targets/widget/` | The home-screen widget (SwiftUI) |

- **Sync.** Every change is a small instruction ("add this try", "set the Bengali"). It's applied on the
  phone straight away and queued. The queue replays the instruction on top of the latest saved phrase,
  and if the other phone saved in between, it fetches theirs and re-applies, so nothing is overwritten.
  The queue and the phone's copy are encrypted too.
- **Old voice notes** were recorded by Safari as WebM, which iPhone's own audio player can't play, so the
  app plays those through a tiny hidden WebKit view. New ones are recorded as AAC.
- **First unlock** uses the phone's native crypto (also via that WebKit view) for the slow PIN step,
  so it takes about half a second instead of ~20.

Run the tests with `npm test` (add `KC_PIN=…` to also check the real encrypted files on the `gh-pages`
branch). Preview the screens in a browser with `npm run web`; it runs on made-up data with PIN 1234.
