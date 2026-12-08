# Invite-only hosted tutor preview

This integration is disabled by default. Use it only for an approved private,
noncommercial Vercel Preview and adult invitees in confirmed jurisdictions.
Check the [Vercel Hobby terms](https://vercel.com/docs/plans/hobby),
[Workers AI data handling](https://developers.cloudflare.com/workers-ai/platform/data-usage/),
and applicable Cloudflare account/export terms before setting the country
allowlist. IP country and self-attestation are screening measures. The owner
must verify eligibility when issuing invites. Keep Vercel Authentication on.

## Deployment configuration

Deploy the SQLite Durable Object Worker in this directory to the existing
Workers Free account with its kill switch initially off. Use a separate
authorized Workers deployment session. The scoped Workers AI inference token
does not need deployment permissions. Set the Worker secret `QUOTA_SECRET` to
a random value of at least 32 characters. Its deployed `BETA_ENABLED` value
must be `1` to issue reservations and `0` to stop new dispatches. Do not put
either the beta secrets or credentials in Git.

Set these Vercel variables **only in the Preview environment for the pilot
branch**:

| Variable | Value |
| --- | --- |
| `PADHAI_BETA_HOST` | Exact protected preview hostname without scheme or path |
| `PADHAI_BETA_COUNTRIES` | Comma-separated, explicitly approved ISO country codes |
| `PADHAI_BETA_INVITES` | Comma-separated SHA-256 hex hashes of up to 20 random invite codes |
| `PADHAI_BETA_SESSION_KEY` | Independent random secret, at least 32 characters |
| `PADHAI_BETA_QUOTA_URL` | The deployed coordinator's HTTPS `workers.dev` origin |
| `PADHAI_BETA_QUOTA_SECRET` | Same value as the coordinator's `QUOTA_SECRET` |
| `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_WORKERS_AI_TOKEN` | Existing scoped inference configuration |
| `PADHAI_BETA_ENABLED` | Set to `1` after confirming the above and same-UTC-day free headroom |

Give each verified adult their own random URL-safe invite code privately. Never
put raw codes into Vercel variables, URL parameters, or repository files.
Rotate a code by removing its old hash and redeploying the protected preview.
Invite redemption requires explicit hosted-processing consent and issues an
eight-hour same-origin HttpOnly cookie. Vercel deployment access is separate.

The coordinator allows one active dispatch, six attempts per invite per hour
and a 2,500-neuron daily beta cap. It reserves 2,342 neurons ahead of dispatch.
Unknown usage retains that full reservation. The coordinator stores short
quota records and invite hashes, without conversation contents. Confirm
account headroom for all Workers AI activity before activation. The account
should stay on Workers Free with no Gateway or paid fallback. If a structural
usage bound is violated, the coordinator halts persistently.

Before inviting other users, verify a complete browser exchange, Get Solution,
reload and expiry, quota refusal, and both kill switches on an authenticated
preview. Check that production and unauthorized previews deny the beta API
and that no Worker bundle or model assets are requested by the hosted composer.
