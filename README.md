# LOVE QUEST — a two-player LDR mini-game

A static site for Netlify, with room-code multiplayer powered by Supabase Realtime.

## 1) Create the backend
1. Create a Supabase project at https://supabase.com (free tier is fine for a small demo).
2. In your project's SQL Editor, paste and run `schema.sql`.
3. Open Project Settings → API. Copy the Project URL and the **anon/public** key.
4. In `app.js`, replace `YOUR_SUPABASE_URL` and `YOUR_SUPABASE_ANON_KEY` with those values.

## 2) Deploy to Netlify
1. Put the files in a GitHub repository, or drag the project folder into Netlify's manual deploy area.
2. Netlify's publish directory is the project root (configured in `netlify.toml`).
3. Open the deployed URL on both phones. Create a room, share its six-character code, and join.

## Privacy / prototype warning
This is a fun prototype, not a secure production game. The database policy allows anonymous clients to read and update room rows, and answers are stored in the room state. The interface hides answers until both submit, but technically a curious player could inspect the network/database payload. Use nicknames and don't enter sensitive information. Room codes are random but not authentication. For a hardened version, use authenticated players and server-side RPC functions that only reveal answers after both players submit.
