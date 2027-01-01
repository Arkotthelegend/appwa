# Firebase setup for Reed

Use the existing `reed-774b9` project. The Firebase CLI lists Hosting mappings from `.firebaserc`. It uses the existing sites `reed-774b9` for `admin` and `reed-774b9-payment` for `payment`. Keep the project explicit in CLI commands.

## Authentication and Hosting

In Authentication, verify Email/Password, Google (used by both Android and Admin Web **Continue with Google**), and the authorized domains for both Hosting sites and any explicitly approved preview/mirror domains (including `reed-774b9.web.app` and `reed-admin-syuu.onrender.com`). The Admin Web SDK defaults `authDomain` to `<projectId>.firebaseapp.com` unless `VITE_FIREBASE_AUTH_DOMAIN` is set. The Phase 8 project-config check returned the admin domain and omitted `reed-774b9-payment.web.app`. Add the payment domain in Firebase Authentication settings after verifying its ownership and intended use, then test the portal sign-in and any email or redirect flows it uses. The API CORS allowlist already accepts both live origins.

In Project settings, use the existing Web app settings in each portal’s private `.env.firebase.local`. Use the public `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_APP_ID`, and `VITE_API_URL` values. The API origin must be HTTPS. Server credentials never belong in `VITE_*`.

~~~sh
npm --prefix admin-web ci
npm --prefix payment-web ci
npm --prefix admin-web run build -- --mode firebase
npm --prefix payment-web run build -- --mode firebase
node scripts/verify-hosting.mjs admin
node scripts/verify-hosting.mjs payment
~~~

After the rollout is approved, run these from the root:

~~~sh
firebase deploy --only hosting:admin --project reed-774b9
firebase deploy --only hosting:payment --project reed-774b9
~~~

For each site, open its HTTPS root, reload a direct child URL, and check that the entry JavaScript loads with the correct media type. Verify that HTML revalidates and the hashed Vite assets are cached, then check sign-in and test an authorized API action. The React apps use a SPA shell, so a child URL receiving the shell does not by itself prove the client has a route for that URL. Roll back to a known-good release from the Hosting dashboard and repeat the checks. [Hosting configuration](https://firebase.google.com/docs/hosting/full-config)

## Android and diagnostics

Android Auth uses the Firebase REST API independently of SDK telemetry registration. To test diagnostics and App Distribution, register the beta Android package `org.myanmarpractice.app.beta` in the existing project, download its `google-services.json` into `android-app/app/src/beta/`, and follow [Android builds](ANDROID_BUILD.md). Use the configuration matching each variant.

Opt in to **Share beta diagnostics** under Help on the designated test device. Use Analytics DebugView and verify a feature event. Verify a sanitized nonfatal with the Crashlytics test procedure on a controlled instrumented build and then verify that opting out stops collection. Leave database IDs, auth credentials, support content and financial information out of event parameters and logs. [Android Firebase setup](https://firebase.google.com/docs/android/setup) · [Crashlytics](https://firebase.google.com/docs/crashlytics/get-started?platform=android)

## Android Google sign-in

1. In **Authentication → Sign-in method**, enable Google with the Reed public project name and the approved support email.
2. In **Project settings → General → Your apps**, register the exact Android package for the intended build and add the SHA-1 and SHA-256 certificate fingerprints of the key that signs the installed APK. A different debug key or a signed beta needs its own matching certificate registration.
3. Set `PRACTICE_GOOGLE_WEB_CLIENT_ID` to the Web client ID in the Google provider settings or the `client_type: 3` OAuth client ID in the refreshed Android Firebase config. Pass the public client ID to Gradle with the project ID and Firebase API key. Keep the Web client secret out of the APK.
4. Deploy the API version that accepts Firebase Google tokens and test the configured APK on a device with Google Play services. [Rollout](DEPLOYMENT.md#android-google-sign-in-rollout) · [Firebase Android Google sign-in](https://firebase.google.com/docs/auth/android/google-signin)
