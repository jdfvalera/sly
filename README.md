# 🦊 Sly

A party game of secret missions. Everyone joins on their phone with a game code, gets a hand of
sneaky missions ("Get someone to sing a line of a song"), and taps **Got 'em!** when they pull one
off. Harder missions score more; first to the target score wins.

Static site on GitHub Pages, with Firebase (anonymous auth + Firestore) for shared game state.

## Play modes

- **Online** (Firebase configured): players on different phones share a game.
- **Local** (no Firebase config): each browser tab is a player, data stays in that browser. Handy for trying it out and for development.

## Firebase setup (one time, ~5 minutes)

1. Go to <https://console.firebase.google.com>, **Create a project** (Analytics not needed).
2. **Build → Authentication → Get started → Sign-in method → Anonymous → Enable.**
3. **Build → Firestore Database → Create database** (production mode, any region).
4. In Firestore **Rules**, paste the contents of [`firestore.rules`](firestore.rules) and **Publish**.
5. **Project settings → General → Your apps → Web (`</>`)**, register an app, and copy the config values.
6. In **Authentication → Settings → Authorized domains**, add `<your-github-user>.github.io`.
7. In the GitHub repo: **Settings → Secrets and variables → Actions → Variables**, add
   `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`.
8. Re-run the **Deploy to GitHub Pages** workflow.

The Firebase web config is not a secret; access is controlled by `firestore.rules`.

## Develop

```sh
npm install
npm run dev          # local mode
cp .env.example .env.local   # fill in to develop against Firebase
```

Missions live in [`src/missions.ts`](src/missions.ts). `{target}` is replaced with a random other player's name.
