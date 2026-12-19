# Optimizar - The Game

Play.html is a standalone guest snapshot. For accounts use Node 24, npm ci and npm run dev. For production run npm run build and serve dist over HTTPS.

## Game accounts

Optimizar_Game already has the schema. For a fresh Supabase project with pgcrypto in extensions, run schema.sql, gameplay.sql and questions.sql in order. Provision the intended owner game account before running branching.sql once in a single transaction. Then run timing.sql, clock.sql and missions.sql in order. The migration pins the existing owner account ID. A later signup cannot claim access. Keep game_private outside the exposed schemas. The client uses game_account and game_story RPCs. Supabase Auth is unused.

Copy .env.example to .env.local and set VITE_SUPABASE_PROJECT_ID and VITE_SUPABASE_PUBLISHABLE_KEY. Use only the sb_publishable_ key. Set both variables in Netlify before deploying. Never put private keys in Vite settings.

Choose Sign up and enter a username (1–30 characters), email and password. The username is a display name and can be shared by multiple players. Returning players log in with email and password. Continue as guest keeps progress on this device. Signup signs you in immediately. Email addresses are unverified and there is no password recovery. Use a unique password of at least 8 characters (maximum 72 UTF-8 bytes). Passwords use bcrypt cost 12. The tab stores a bearer token in sessionStorage. Sessions expire after 24 hours. Sign out to revoke the token. Keep scripts trusted and add gateway rate limiting before broad public use. Database throttling uses 10 attempts per address and 60 per IP in ten minutes, with a shared fallback when no IP is available.

## Story editor

Sign into the hosted game using the existing owner account. Open Story editor from the gate, game-over screen, or Account menu. The database checks the live session, pinned user ID and account email for every editor read and publish. Published dialogue and effects are readable by the guest client. Keep private information out of story content.

1. Select a module or choose New module. Use a unique code such as D1M2.
2. Select a card to change its speaker, dialogue and answers. Use Go to or Create linked node for each answer. Arrows show the connections. A dialogue node has one Continue button. A question has at least two choices. Start with either type.
3. Set score changes on each answer. Minimum scores hide unavailable choices. Leave at least one unconditional choice. A condition node chooses the first matching route automatically. Put the unconditional fallback last.
   Set **Delay before next dialogue (real seconds)** on each choice or route. Five real seconds equal one game minute. A 300-second delay waits 60 game minutes (five real minutes). Enter 0 for immediate delivery or up to 86400 seconds per link. Automatic condition routes add their delays to the selected answer. Delays apply to completion and dismissal dialogue too. The clock starts at Day 1, 8:00 AM. It advances while away, rolls over at midnight, and resets with a full restart. Preview includes a Skip wait button. Publish to store delays in dialogue_choices.delay_seconds. Signed-in players use a server deadline, guests use the device clock. Time away counts toward the wait.

4. End each path with Complete or Game over. For an optional follow-up, publish the destination module first and select it under Offer next module on a Complete node. Players may continue directly or use Behavior later. Location is a dialogue label. Publishing does not change map buildings.
5. Preview from zero and try each path. Publish saves the whole graph atomically and updates its revision. Draft edits live in memory until published. Reload the editor if someone else published first. No loops or unreachable nodes are allowed.

D1M1 starts at the factory gate. A serious violation leads directly to Game over. Otherwise a cumulative attribute below zero ends the run. Scores carry through linked modules. Behavior shows the outcome and offers a full restart. Restart keeps notes and signed-in decision history. Previously completed runs keep their outcomes. Restart to play the new version. If an active module changes revision, the player is prompted to restart.

The hosted game reads published stories from Supabase. gate.json is the bundled offline D1M1 fallback. Play.html runs offline with no account or editor access. Rebuild with npm run build and node standalone.mjs. Run node test.mjs for guest gameplay, node auth-test.mjs for mocked account UI, and node questions-test.mjs for branch logic and the mocked editor workflow.

## Building missions

Apply missions.sql once after clock.sql before deploying the new client. Back up published stories first. The migration keeps the gate dialogue, adds a required HR visit after each successful D1M1 ending and increments its revision. Existing follow-up links are retained. Empty links lead to D1M2. If D1M2 is missing, the migration creates an editable HR introduction. Active D1M1 players need to restart. Completed runs retain their outcomes.

In Story editor, select the card that leads to an ending. Under the desired answer choose **+ Insert exploration**. The editor keeps the previous destination under **On arrival**. Choose **Enter building**, edit the mission title and instructions, then preview and simulate entering the building. Check that all intended paths pass through the mission before publishing. For multiple destinations, chain exploration cards. Each card requires one entrance. A Complete card controls which module is offered afterward.

Players walk with WASD or arrows and press E or select the entrance prompt. Labels remain visible. Mission progress is saved with the current story node. Walking position is local to the browser and run. Signed-in players on another device resume from the last successful building checkpoint. The server checks the active mission, target and route, while the client detects physical proximity.

The offline Play.html uses gate.json and hr.json. Rebuild with node standalone.mjs after changing bundled content. Hosted editor changes only affect database stories.
For an isolated database regression test, run `npm install --prefix .mission-test --no-save --ignore-scripts @electric-sql/pglite@0.6.3` and `node .mission-test/test.mjs`. This runs the migrations in memory with a test session.
