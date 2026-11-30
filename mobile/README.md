# 11:11 · iOS-first app

Expo React Native app wired to the Spring API (Railway in production, local-dev on loopback).

## Run

```sh
# terminal 1 — local API (optional)
./scripts/local-dev.sh

# terminal 2
cd mobile
cp .env.example .env   # fill Firebase + API URL
npm install
npx expo start
```

Production API: set `EXPO_PUBLIC_API_BASE_URL` to the Railway HTTPS URL (see `.env.example`).

## Native / TestFlight (real SMS + push)

Expo Go cannot complete Firebase phone reCAPTCHA. Use an EAS build:

```sh
cd mobile
npx eas-cli login
npx eas build --platform ios --profile production
npx eas submit --platform ios --profile production
```

Development client (simulator):

```sh
npx eas build --platform ios --profile development
```

Device development builds need Apple credentials (paid membership) and a non-simulator profile.

## What works

- Firebase phone OTP (native builds), returning login hydrates profile + answers
- Profile + answers create/update; account delete; photo upload to Firebase Storage
- Push token registration (`PUT /me/push-token`); server outbox delivers `MATCH_CONFIRMED`
- Dinner events, join/leave interest, invitations; match state is **server-only** (no client fake match)

## Checks

```sh
npm test
npx tsc --noEmit
```
