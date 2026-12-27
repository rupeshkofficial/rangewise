# Security

RangeWise never holds user funds or keys.

- **Wallet transactions** are built on the server with Orca's official `@orca-so/whirlpools` SDK and signed in the user's own wallet. The only keypairs the server signs with are throwaway ones the SDK creates for the new position NFT mint and a temporary wrapped-SOL account.
- **API keys** (CoinGecko, RPC) live only in server environment variables. Browser RPC traffic goes through `/api/rpc`, which allowlists read and send methods, so the RPC key is never exposed.
- **Reading positions** (`/positions`) uses only public on-chain data and needs no signature.

## Reporting a vulnerability

Please do not open a public issue. Send a private report through [GitHub's security advisory form](https://github.com/rupeshkofficial/rangewise/security/advisories/new) or a direct message on X to [@rupeshk_kr](https://x.com/rupeshk_kr). You will get a reply within 72 hours.
