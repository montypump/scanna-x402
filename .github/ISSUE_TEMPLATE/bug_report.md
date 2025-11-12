---
name: Bug Report
about: Report a bug or issue with Scanna x402
title: '[BUG] '
labels: bug
assignees: ''
---

## Bug Description

A clear and concise description of what the bug is.

## Steps to Reproduce

1. Go to '...'
2. Run command '...'
3. Send request to '...'
4. See error

## Expected Behavior

A clear and concise description of what you expected to happen.

## Actual Behavior

What actually happened. Include error messages, stack traces, or unexpected responses.

## Environment

**Operating System:** (e.g., macOS 14.0, Ubuntu 22.04)
**Node.js Version:** (run `node --version`)
**pnpm Version:** (run `pnpm --version`)
**Network:** (e.g., solana-devnet, solana-mainnet-beta)

## Configuration

**Facilitator running?** (yes/no)
**MCP Server built?** (yes/no, run `ls mcp-server/dist/index.js`)
**Claude Desktop version:** (if using MCP integration)

## Wallet Balances

```bash
# Run these commands and paste output (addresses only, no private keys!)
solana balance $(solana-keygen pubkey wallets/facilitator.json) --url <NETWORK>
spl-token balance 4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU --owner $(solana-keygen pubkey wallets/mcp-client.json) --url <NETWORK>
```

## Logs

<details>
<summary>Facilitator Logs (if applicable)</summary>

```
Paste relevant logs from your dev server terminal here
```

</details>

<details>
<summary>Claude Desktop Logs (if using MCP)</summary>

```
Open Claude Desktop → View → Developer → Toggle Developer Tools → Console tab
Paste relevant errors here
```

</details>

## Screenshots

If applicable, add screenshots to help explain your problem.

## Additional Context

Any other context about the problem. Have you:
- [ ] Checked [QUICKSTART.md](../../QUICKSTART.md) for setup issues?
- [ ] Verified wallet balances are sufficient?
- [ ] Tested API endpoints directly with curl?
- [ ] Checked Solana Explorer for transaction details?

## Related Issues

Link any related issues or discussions here.
