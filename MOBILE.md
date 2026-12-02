# Mobile app builds

AssetGoal uses Capacitor as a hybrid native shell: the installed iOS and
Android apps share this one UI codebase, but the screens are still rendered
from the bundled web assets. A fully native Swift/Kotlin rewrite would be a
different project and would require maintaining two app implementations.

The app's HTML entry point is `index.html`; its stylesheet and main script are
in `styles.css` and `app.js`. `npm run build:web` assembles these assets in the
generated `www/` directory for Capacitor to package in the iOS and Android
apps.

## Requirements

- Node.js 22 or newer and npm
- Android Studio and the Android SDK for Android builds
- macOS and Xcode for iOS builds and App Store submission

## Add a native platform

Install dependencies, then run one command for the platform you want:

```sh
npm install
npm run cap:add:android
npm run cap:open:android
```

On macOS, use `npm run cap:add:ios` and `npm run cap:open:ios` instead. After
editing the web app, run `npm run cap:sync` to copy the changes into the
generated native projects.

Before release, change the example application ID in `capacitor.config.json` to
an ID owned by the publisher, configure signing and store listings in the native
IDE, and provide production app icons and launch screens. The current CSS and layout support safe areas, touch input, and small screens.
The web build includes an installable manifest, a cached app shell, and a simple
SVG app icon. Its service worker checks for updates on launch and when the app
returns to the foreground, revalidates same-origin requests, and falls back to
cached content offline. Tailwind, Chart.js, and the font are still loaded from
public CDNs, so fully offline charts require bundling those assets locally
before release. Add an offline smoke test for the native shell.

The recurring planning flow includes fixed bills, variable spending, debt
minimums and balances, cash and retirement balances, employer match, and
goal-specific target dates and ownership costs. These are planning estimates,
not financial advice; projections assume the entered income, expenses, rates,
and contributions remain steady. While the emergency fund is below its target,
other savings goals and retirement contributions are paused; once a target is
reached, available contributions roll to the next active goal and then to the
HYSA. Emergency-fund balances continue earning the estimated HYSA rate after
reaching their target. The home page shows a simple safe-to-spend estimate,
goal completion guidance, and a next-step recommendation. Profile includes a
three-question monthly check-in. Goals show progress bars, and the home page
includes a simple spending breakdown,
recommendation, and monthly check-in. Profile also provides a JSON data backup.
Native builds use Capacitor Haptics when the haptics dependency is installed and
synced; web browsers use vibration only when the browser supports it. Profile
supports JSON backup restore, and shows when data was last saved on the device.
Native builds use Capacitor Preferences for the main app state, with browser
storage as a fallback for the web preview. This keeps the installed app's data
in native app storage without requiring separate iOS and Android data code.
Deleting all data removes AssetGoal's saved keys from browser and native
storage before the app reloads; it does not clear unrelated app/plugin storage.
The fresh-start defaults are not saved again until a new profile is created.
Previously exported JSON backups are files outside app storage and must be
deleted separately.
The browser backup and restore flow remains available for moving data between
devices. SQLite is only needed later if the app grows into a much larger
dataset.

## Optional account sync

AssetGoal keeps working locally without an account. Email/password and Google
accounts can sync the existing app state across the browser, iOS, and Android.
During first-time setup, users can choose to create an account or skip it and
create one later from Profile.
If both the device and account already have different data, the app offers two
clearly labeled choices: replace the account data with this device’s data, or
replace this device’s data with the account copy. Pending local changes are
settled before checking the account, and a pending upload is flushed when the
app is backgrounded.

1. Create a Supabase project and open its SQL editor.
2. Run this SQL to create a private per-user data table:

   ```sql
   create table public.assetgoal_data (
     user_id uuid primary key references auth.users(id) on delete cascade,
     data jsonb not null
   );

   alter table public.assetgoal_data enable row level security;
   revoke all on public.assetgoal_data from anon, authenticated;
   grant select, insert, update, delete on public.assetgoal_data to authenticated;

   create policy "Users manage their own AssetGoal data"
     on public.assetgoal_data
     for all
     to authenticated
     using ((select auth.uid()) = user_id)
     with check ((select auth.uid()) = user_id);

   create or replace function public.delete_current_user()
   returns void
   language plpgsql
   security definer
   set search_path = ''
   as $$
   declare
     current_user_id uuid := auth.uid();
   begin
     if current_user_id is null then
       raise exception 'Authentication required';
     end if;

     delete from auth.users where id = current_user_id;
     if not found then
       raise exception 'Account not found';
     end if;
   end;
   $$;

   revoke all on function public.delete_current_user() from public, anon;
   grant execute on function public.delete_current_user() to authenticated;
   ```

3. Copy the project URL and its public publishable/anon key into `url` and
   `anonKey` in `sync-config.js`. Never put a `service_role` or secret key in
   this app.
4. In Google Cloud Console, configure the OAuth consent screen and create a
   Google OAuth client ID for a web application. Add the callback URL shown in
   Supabase Auth > Providers > Google as an authorized redirect URI in Google
   Cloud. Enter the Google client ID and client secret in the Supabase Google
   provider settings; never put the client secret in this app.
5. In Supabase Auth, enable email/password and Google sign-in. Set the Site URL
   to `https://willcrafty.github.io/AssetGoal/` and add these Redirect URLs:
   `https://willcrafty.github.io/AssetGoal/` and
   `com.assetgoal.app://auth/callback`. Keep email confirmation enabled.
6. Run `npm run build:web` and rebuild/sync the Capacitor apps with
   `npm run cap:sync`. Reinstall the native apps so the new deep-link callback
   registration is included.

The app stores one JSON state per signed-in user and syncs changes after a short
delay. When both the device and account already contain different data, it asks
which copy to keep. Account data is protected by the table's row-level security
policy; the app never needs an admin/service key. Deleting all app data always
deletes the signed-in user's Supabase Auth account and synced state (the data
table's foreign key cascades). The `delete_current_user` function above must be
installed for account deletion; if it is missing, deletion stops without clearing
local data and asks the app administrator to configure it. Google is used only
for sign-in: the app does not store user app data in Google Cloud, and deleting
an app account does not delete the user's Google account or the app's shared
Google Cloud OAuth configuration.
Supabase Free projects can pause after a week without activity, so syncing may
be temporarily unavailable until the project is resumed.
