# Shiftcraft

Open Play.html for an offline guest demo. For development use Node 24, npm ci and npm run dev. Run npm run build then node test.mjs for the guest test with Chrome installed.

## Connect accounts

1. Create a Supabase project. Run schema.sql once in the SQL editor. Enable email sign-in and configure the Auth Site URL for your Netlify site.
2. Copy .env.example to .env.local for development. Fill VITE_SUPABASE_PROJECT_ID with the project reference and VITE_SUPABASE_PUBLISHABLE_KEY with the sb_publishable_ key. Only public values belong here.
3. Set the same two variables in Netlify and redeploy. netlify.toml builds dist. Play.html is a separate snapshot of the guest build.
4. Verify with two accounts. Complete a station, reload, then confirm that the second account has separate progress.

Guest saves stay separate from account saves. XP is calculated from completed stations. This practice prototype accepts client-reported completion and is unsuitable for graded assessment.
