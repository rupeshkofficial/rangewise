# Contributing

Thanks for helping make RangeWise better. Issues and pull requests are welcome.

## Setup

```bash
npm ci
cp .env.example .env.local   # add a CoinGecko key (free Demo works) and an RPC URL
npm run dev
```

## Before you open a pull request

```bash
npx eslint src tests scripts
npm run typecheck
npm test
npm run build
```

CI runs the same four steps on every push.

## Ground rules

- **Numbers must be checkable.** Any change to the replay or range math needs a unit test in `tests/` and, if it changes results, a note in `docs/methodology.md` and on the Methodology page.
- **Keep keys server-side.** Never read a secret in a client component.
- **Credit the data.** Wherever CoinGecko data is shown, keep the attribution next to it.
