# VYPR Gaming

**YOUR SKILL. YOUR RIVAL. YOUR ARENA.**

VYPR Gaming is a Next.js 15 esports-community application backed by Supabase. The current deployment is a development preview, not a production-ready competition or payments platform.

## Implemented in the current codebase

- Supabase email/password sign-up and sign-in
- Password-reset request and recovery flow (requires Supabase email-template and redirect configuration)
- Player profiles, public player directory, and public gaming-account details
- Game catalog with game-specific challenge modes
- Private free challenges
- Private Match Points challenges with server-side stake handling
- Challenge acceptance and decline
- Player result reports, opponent confirmation, and dispute status
- Live administrator dispute queue and challenge resolution with audited Match Points settlement
- Admin-only simulated challenge test lab
- Free solo tournament creation, player registration, and single-elimination bracket generation
- Team creation, public recruitment listings, join requests, captain approvals, and team membership management
- Admin-published VYPR announcements shown on the player dashboard
- Leaderboard based on completed, verified solo tournament wins
- Player Rewards Center with balance, transaction history, and tournament-entry credit display
- First-20 founding-member promotion awarded after a paid Premium subscription becomes active
- 50 Rewards Points automatically awarded to first place in a completed, verified free solo tournament
- Stripe Premium subscription Checkout, 7-day trial configuration, Billing Portal, and webhook-to-Supabase entitlement sync
- Defensive handling for incomplete public player profiles
- Responsive dashboard styling and VYPR branding

## Not yet production-ready

The following areas are still incomplete or require backend work and live testing:

- Team tournament registration and team roster workflows
- Double-elimination, round-robin, and Swiss tournament formats
- Tournament match dispute resolution and evidence-file uploads
- Expanded skill ratings, game-specific ranking calculations, and team leaderboard support
- Team-vs-team challenges and team tournament registration
- Full tournament moderation and end-to-end tournament settlement verification
- Evidence file uploads and moderation tools
- Announcement scheduling and richer publishing controls
- Help/support center and player invitation program
- Rewards redemption fulfillment (Premium discounts and major-tournament credits)
- Completed live subscription, renewal, cancellation, refund, and webhook end-to-end tests
- Real-money deposits, escrow, wagers, payouts, and withdrawals
- Production security review, abuse prevention, monitoring, backups, and full end-to-end tests

The Admin Test Lab is a browser-only simulation. It does not create database records or move Match Points.

Stripe Checkout currently opens successfully in live mode, but a completed paid subscription and successful live webhook delivery have not yet been verified. Do not treat the Premium billing path as fully tested until that is done.

## Environment variables

Configure these in Vercel for the production deployment:

- `NEXT_PUBLIC_SUPABASE_URL`
- Either `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (recommended for new projects) or `NEXT_PUBLIC_SUPABASE_ANON_KEY` (legacy key name)

Never place a Supabase service-role or secret key in a `NEXT_PUBLIC_*` variable or browser code.

## Supabase authentication setup

The application sends password recovery through:

`/auth/callback?next=/auth/reset-password`

In Supabase Authentication URL configuration:

1. Set the Site URL to `https://vypr-gaming.vercel.app`.
2. Add the production callback URL `https://vypr-gaming.vercel.app/auth/callback` to the allowed redirect URLs. Add any preview callback URLs only if preview deployments are intentionally used.
3. In the password-recovery email template, make the action link use Supabase's `{{ .ConfirmationURL }}` variable, for example:
   `<a href="{{ .ConfirmationURL }}">Reset your password</a>`
4. Keep the Supabase project URL and public client key in Vercel environment variables, then redeploy after changing them.

The email template and Supabase project settings are outside this Git repository and must be verified in the connected Supabase project.


## VYPR special reward codes

- `ODIN23` is the only code that activates 200 Match Points per day for up to 365 days. It can be entered during account creation or later in Rewards Center.
- Personal invite codes track referrals only; they do not award daily Match Points.
- The first 20 eligible new accounts receive a one-time `FIRST20` code for 150 VYPR Rewards Points. The founder's account and the existing test account are excluded.
- Eligible accounts receive `first20_code=FIRST20` in their Supabase user metadata. To include the code in signup confirmation emails, use the conditional template in `FIRST20_EMAIL_TEMPLATE.html` in Supabase Authentication → Email Templates → Confirm signup. The template change is a Supabase Dashboard setting and is not deployed by GitHub. Supabase's built-in mailer is restricted to team-authorized addresses; configure custom SMTP (or a Send Email Hook) and keep Confirm email enabled to deliver the code to ordinary players.

## Local development

Requires Node.js 20 or later.

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

A GitHub Actions build workflow is included at `.github/workflows/ci.yml`. Build execution still needs to be confirmed in the repository's Actions settings.

## Important security boundary

Match Points are an internal game-point balance, separate from VYPR Rewards Points. Real-money features must remain disabled until payment processing, server-side controls, security review, and all applicable legal and publisher requirements are independently verified. Never trust client-side balances or client-submitted match outcomes to move money.
