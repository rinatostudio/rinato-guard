# rinato-guard

Trust-boundary security review for AI-built apps. By [Rinato Studio](https://rinato.studio).

An agent skill for reviewing web apps and APIs for the bugs automated scanners miss, and for the mistakes that apps built quickly with AI assistants make most: logic flaws and trust-boundary errors where every request looks valid and the problem is *who* was allowed to send it, or which part of the system believed what.

It gives a coding agent a review method, forty-seven bug classes with root-cause fixes and regression tests, and a fixed report format. It is written for defence: finding and fixing these in your own code.

## The idea

Every bug here has the same shape: two parties that should agree, don't. The skill turns that into ten questions and loads only the reference material the code in front of it needs.

**Any web app or API**

| Question | Bug classes |
|----------|-------------|
| Whose is it, and may this caller do this? | IDOR / BOLA · broken function-level authorization · mass assignment and over-exposed fields · edge-only authorization and spoofed internal headers · server functions treated as private · realtime channels and rooms joined by name · share links and invitations |
| Do the layers in front of the app read this request the way the app does? | Web cache poisoning · web cache deception · private responses served from a shared cache · Host-header and password-reset poisoning · HTTP request smuggling |
| What if it is sent twice, out of order, or with different numbers? | Race conditions · client-controlled prices and skipped steps · payment confirmed without checking the amount · OTP, 2FA and reset-code flows · no limits on expensive or abusable actions · access that outlives the payment (refunds, cancellations, disputes) |
| Who vouches for this identity? | JWT verification gaps · OAuth redirect and state · account linking without proof of control · Unicode identifier collisions · CORS origin reflection · cross-site request forgery on cookie sessions |
| Who is really on the other end? | SSRF · unsigned or replayable webhooks · scheduled jobs, queues and internal endpoints left public |
| Is this text handled as data, or as a path or a program? | Path traversal · server-side template injection · request data that changes the shape of a query · uploads and user HTML served from your own origin |

**Apps built quickly on hosted services, often with an AI assistant**

| Question | Bug classes |
|----------|-------------|
| What can the browser reach without going through your server? | Row-level security missing or always true · policies that trust user-editable fields · views, privileged functions and storage buckets that skip the row rules · Firebase rules left open · notes for PocketBase, Appwrite and Clerk |
| What shipped that should have stayed on the server? | Secrets in the client bundle · secrets and defaults in the repository · login or paywall logic that runs only in the browser · internal tools, previews and staging left public · tokens and personal data in logs, error trackers and analytics |
| What can text make the model do? | Prompt injection with tools or data attached · unbounded model spend · prompts written by the client (open model proxy) |
| What did the coding agent bring in, or get access to? | Hallucinated and unvetted dependencies · agents holding production credentials · instructions hidden in what the agent reads · CI pipelines that hand secrets to untrusted code |

Each entry follows one template: the **mismatch** in a sentence or two, what to **look for** in code and configuration, the **fix** at the boundary, the **regression tests** that keep it fixed, and **sources**.

## Why these

Published studies of AI-built apps point the same way. Coding agents mostly avoid the textbook bugs (SQL injection, cross-site scripting) and mostly miss the ones that need judgement about the application: authorization, business rules, abuse limits. Around them sit configuration failures that no code review of a single file catches: database row rules switched off, secret keys compiled into the frontend, placeholder secrets that went live, internal tools deployed with no login. The second table exists for those. Each reference file links the studies and vendor documentation it draws on.

## Install

The skill follows the [Agent Skills](https://agentskills.io) format, so it works with any agent that reads `SKILL.md` folders.

**Claude Code, as a plugin** (run inside Claude Code):

```
/plugin marketplace add rinatostudio/rinato-guard
/plugin install rinato-guard@rinato-studio
```

**Any agent that supports Agent Skills**, with the `skills` command-line tool:

```bash
npx skills add rinatostudio/rinato-guard
```

**By hand.** The skill is the folder `skills/rinato-guard`. Clone this repository and copy the folder into your skills directory:

```bash
# available in all your projects
cp -r skills/rinato-guard ~/.claude/skills/
```

```bash
# or for one project only (run from that project's root)
cp -r /path/to/this/repo/skills/rinato-guard .claude/skills/
```

If the `skills` directory did not exist before, restart Claude Code so it is picked up. See the [Claude Code skills documentation](https://code.claude.com/docs/en/skills) for details.

## Use

Ask in your own words. The skill is meant to load whenever a change touches one of the questions:

- "We're about to launch. Do a security pass on this app first."
- "Review the invoice endpoints for access-control problems."
- "Check our Supabase policies. Can one shop see another shop's customers?"
- "Is anything in our frontend bundle a secret?"
- "Here is our coupon redemption handler. Can it be redeemed twice?"
- "Check the payment webhook handler before we go live."
- "All our auth checks are in middleware. Is that enough?"
- "The chatbot can look up orders. What stops it showing someone else's?"
- "We added a nightly cron route and live order updates. Anything exposed?"
- "Someone cancelled and got a refund. Do they still have Pro?"

Findings come back in one format: where, the mismatch, impact, evidence, fix, regression test, and how confident the reviewer is.

## Scope and safety

- For systems you own or are authorized to assess. The skill tells the agent to explain and stop for anything else.
- Verification is by reading code and writing failing tests in a local or test environment. It avoids anything that touches shared production state. Reports describe each hole in words and quote the code; they do not include requests or commands that would work against a live app.
- A clean result means nothing was found in what was read. It is not a penetration test and does not replace one.
- Bug classes, platform defaults and defences move. Each entry links its sources; check them when a detail matters.

## Layout

```
.claude-plugin/                     # plugin and marketplace manifests for Claude Code
.github/workflows/checks.yml        # link check and skill format check
evals/                              # test cases and a deliberately insecure test app (see evals/README.md)
scripts/check_skill.py              # format check used by CI
skills/rinato-guard/
├── SKILL.md                        # method, the ten questions, report format
└── references/
    ├── authorization.md            # question 1
    ├── caches-and-proxies.md       # question 2
    ├── state-and-logic.md          # question 3
    ├── identity.md                 # question 4
    ├── integrations.md             # question 5
    ├── input-handling.md           # question 6
    ├── backend-services.md         # question 7
    ├── shipped-to-the-client.md    # question 8
    ├── ai-features.md              # question 9
    └── build-process.md            # question 10
```

## Contributing

New bug classes are welcome if they fit the theme (a logic or trust-boundary mismatch, the kind signature-based scanning tends to miss) and follow the entry template described at the end of `SKILL.md`. Please cite sources, primary where possible: standards, vendor documentation or original research.

## Credits

The entries draw on public material from OWASP, PortSwigger, the IETF, MDN, Microsoft, Supabase, Firebase, Next.js, Stripe, GitHub and the security research linked in each reference file. This project is not affiliated with any of them.

## Built by

[Rinato Studio](https://rinato.studio), a digital studio in Padova building brands, websites and custom tools for small businesses.

## Licence

MIT. Copyright (c) 2026 Rinato Studio. See [LICENSE](LICENSE).
