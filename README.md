# Bias Garden

Bias Garden is a Fairground ride for practising recognition of common cognitive shortcuts. It uses the Fairground plugin contract for guest play, optional email-link sign-in, account-scoped progress snapshots, reset, deep routes, and curated cross-app links.

## Fairground

- Live ride: https://fg.prismism.com/x/bias-garden
- Source-owned ride adapter: `ride/src`
- Deep route example: `/x/bias-garden/flower/availability`

## Development

This repository is tested from a Fairground checkout after `pnpm rides sync`:

```sh
pnpm ride:typecheck
pnpm ride:test
```

The ride deliberately keeps its practice record private and non-competitive. It does not diagnose users or expose a score/leaderboard.
