# Security Policy

## Supported Versions

Currently supporting the latest version on `main` branch. Security updates will be applied to the most recent release.

| Version | Supported          |
| ------- | ------------------ |
| main    | :white_check_mark: |
| < 1.0   | :x:                |

## Reporting a Vulnerability

If you discover a security vulnerability in Scanna x402, please report it responsibly.

**DO NOT** open a public GitHub issue for security vulnerabilities.

### Reporting Process

**Option 1: GitHub Security Advisories (Recommended)**
1. Go to the [Security tab](https://github.com/montypump/scanna-x402/security)
2. Click "Report a vulnerability"
3. Provide detailed information about the vulnerability

**Option 2: GitHub Issues (Non-Critical)**
For non-critical security concerns, you may [open a private discussion](https://github.com/montypump/scanna-x402/discussions) first.

### What to Include

When reporting a vulnerability, please include:
- Description of the vulnerability
- Steps to reproduce the issue
- Potential impact and severity
- Suggested fix (if available)
- Your contact information (if you'd like credit)

### Response Timeline

- **Initial Response:** Within 48 hours of report
- **Status Update:** Within 7 days with assessment and timeline
- **Fix Timeline:** Depends on severity (critical issues prioritized immediately)

### Disclosure Policy

- We follow coordinated disclosure
- We will work with you to understand and address the issue
- We will credit you in the fix announcement (unless you prefer anonymity)
- We ask that you do not publicly disclose the vulnerability until we've released a fix

---

## Security Considerations

### Wallet Security

**Critical:**
- ✅ Never commit wallet JSON files to git (`.gitignore` configured)
- ✅ Keep `.env.local` private - contains sensitive paths and addresses
- ✅ Rotate facilitator wallet keys regularly
- ✅ Use minimal SOL in facilitator wallet (only what's needed for gas fees)

**Best Practices:**
- Store production wallets in secure key management systems
- Use hardware wallets for high-value receiver wallets
- Implement multi-sig for production receiver wallets
- Monitor wallet balances for unexpected changes

### Configuration Security

**Environment Variables:**
- Never expose `.env.local` publicly
- Use different wallets for devnet vs mainnet
- Rotate API keys and secrets regularly
- Use GitHub Secrets for CI/CD deployments

**RPC Security:**
- Use authenticated RPC endpoints in production
- Implement rate limiting
- Monitor RPC usage for anomalies
- Use private RPC providers for production (Triton, Helius, etc.)

### Production Deployments

**Recommended Security Measures:**

1. **Wallet Management**
   - Separate wallets per environment (dev/staging/prod)
   - Implement balance alerts (<0.1 SOL = warning)
   - Use read-only monitoring wallets

2. **API Security**
   - Enable CORS restrictions
   - Implement rate limiting (per IP/wallet)
   - Add request signing for MCP clients
   - Monitor for unusual payment patterns

3. **Infrastructure**
   - Use HTTPS everywhere (TLS 1.3+)
   - Deploy behind CloudFlare or similar CDN
   - Enable DDoS protection
   - Implement request logging and alerting

4. **Monitoring**
   - Set up Sentry or similar error tracking
   - Monitor Solana RPC health
   - Track payment success/failure rates
   - Alert on failed settlements

### Known Security Limitations

**Current Implementation:**
- MCP client wallet private key stored in Claude Desktop config (acceptable for development, consider hardware wallet integration for production)
- Facilitator wallet signs transactions server-side (required for x402, but ensure minimal balance)
- No multi-sig support (planned for future releases)
- Payment verification relies on transaction simulation (standard Solana practice)

### Responsible Use

**This software is intended for:**
- Development and testing of autonomous agent payments
- Educational purposes
- Production use with proper security measures implemented

**NOT intended for:**
- High-value financial applications without additional security audits
- Custodial wallet services without proper licensing
- Unattended production deployments without monitoring

---

## Security Audits

This project has not undergone a formal security audit. Use in production at your own risk.

**Audit Status:**
- ❌ No formal audit completed
- ✅ Code follows Solana/x402 best practices
- ✅ Uses well-tested dependencies (@solana/web3.js, x402 packages)
- ⏳ Community security review ongoing

We welcome security researchers to review the codebase and report findings.

---

## Security Updates

Security updates will be announced via:
- GitHub Security Advisories
- README.md updates
- GitHub Releases

Subscribe to repository notifications to stay informed.

---

## Questions?

For general security questions or best practices, please open a [Discussion](https://github.com/montypump/scanna-x402/discussions).

For vulnerability reports, follow the reporting process above.

---

**Thank you for helping keep Scanna x402 and the autonomous agent payment ecosystem secure!** 🔒
