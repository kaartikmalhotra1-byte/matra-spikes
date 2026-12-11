# matra-spikes

Throwaway experiments for Matra, built before the Make it Count buildathon (Stripe x The Product Folks, 12 December 2026). Nothing here is product code; the product repo is created on the day.

| Folder | What it tests | How to run it |
| --- | --- | --- |
| `spikes/stripe` | Whether Stripe usage billing works the way Matra needs from an India-registered sandbox: meters, graduated tiers, setup-mode Checkout, billing thresholds, credit grants, test clocks | In a Claude Code cloud session: "Follow spikes/stripe/PROMPT.md" |
| `spikes/vision` | Whether a vision model catches rendering defects in Hindi, Tamil and Bengali screenshots, and what each check costs | After the screenshots are in `spikes/vision/screens/`: "Follow spikes/vision/PROMPT.md" |
| `data` | Pocketwise demo strings (with planted bugs) and the answer key | Read by the vision spike |

## Cloud environment settings

Set these on the claude.ai/code environment this repo runs in. Keys never go in files or commits.

- Network access: Limited, with "Allow package managers" checked
- Allowed domains: `api.stripe.com` (add `api.openai.com` only if using OpenAI)
- Environment variables:
  - `STRIPE_SECRET_KEY` = the sandbox test secret key (sk_test_...)
  - `MATRA_ANTHROPIC_KEY` = an Anthropic API key, for the vision spike
  - `MATRA_MODEL` = the vision model ID to test
