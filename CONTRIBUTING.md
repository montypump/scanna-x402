# Contributing to Scanna x402

Thanks for your interest in improving Scanna x402! This project aims to be the reference implementation for autonomous agent payments on Solana using the x402 protocol.

---

## Ways to Contribute

### 🐛 Report Bugs
Found an issue? [Open a bug report](https://github.com/montypump/scanna-x402/issues/new) with:
- Clear description of the problem
- Steps to reproduce
- Expected vs actual behavior
- Environment details (OS, Node version, network)
- Relevant logs or screenshots

### 💡 Suggest Features
Have an idea? [Start a discussion](https://github.com/montypump/scanna-x402/discussions) before opening a PR. We'll discuss feasibility and design together.

### 📖 Improve Documentation
Documentation improvements are always welcome:
- Fix typos or unclear explanations
- Add examples or troubleshooting tips
- Improve setup instructions
- Translate docs (coming soon)

### 🔌 Add Ecosystem Integrations
See [SPONSORS.md](./SPONSORS.md) for integration guidelines and requirements.

**Integration PR Checklist:**
- [ ] Implementation in relevant files (`lib/`, `app/api/`)
- [ ] Documentation in SPONSORS.md with code examples
- [ ] Configuration examples in `.env.example`
- [ ] CLI support (if applicable)
- [ ] Tests for integration
- [ ] Update integration matrix in `docs/integrations/README.md`

---

## Pull Request Guidelines

### Before You Start
1. **Check existing issues/PRs** - Someone may already be working on it
2. **Open a discussion** - For significant changes, discuss first
3. **Fork and branch** - Create a feature branch from `main`

### PR Requirements
- **Clear description** - What does it change and why?
- **Testing** - Verify your changes work on devnet
- **Documentation** - Update relevant docs
- **No breaking changes** - Unless absolutely necessary (discuss first)
- **Clean commits** - Squash WIP commits, write clear messages

### Code Style
- Follow existing patterns in the codebase
- Use TypeScript for type safety
- Format with Prettier (run `pnpm format` if available)
- Add comments for complex logic

---

## Development Setup

```bash
# Clone your fork
git clone https://github.com/YOUR_USERNAME/scanna-x402.git
cd scanna-x402

# Install dependencies
pnpm install

# Setup wallets
pnpm wallet:setup

# Configure environment
cp .env.example .env.local
# Edit .env.local with your settings

# Build and run
pnpm --dir mcp-server build
pnpm dev
```

See [QUICKSTART.md](./QUICKSTART.md) for detailed setup instructions.

---

## Testing Your Changes

### Manual Testing
```bash
# Test API endpoints
curl http://localhost:3001/api/health
curl http://localhost:3001/api/analytics

# Test MCP integration
# Configure Claude Desktop and test with real agent interactions
```

### Integration Testing
- Test on devnet before requesting mainnet review
- Verify wallet balances before and after
- Check transaction signatures on Solana Explorer
- Test error handling (insufficient funds, rate limits, etc.)

---

## Community Guidelines

All contributors must follow our [Code of Conduct](./CODE_OF_CONDUCT.md). By participating in this project, you agree to abide by its terms.

### Be Respectful
- Assume good intentions
- Be patient with newcomers
- Give constructive feedback
- No harassment or discrimination

### Be Collaborative
- Help others in discussions
- Review PRs constructively
- Share knowledge and examples
- Credit contributors

### Be Honest
- Report integration status accurately (see SPONSORS.md)
- Don't overpromise features
- Document limitations clearly
- Admit when you don't know something

---

## Questions?

- **Setup Issues**: Check [QUICKSTART.md](./QUICKSTART.md) or [open an issue](https://github.com/montypump/scanna-x402/issues)
- **Architecture Questions**: See [ARCHITECTURE.md](./ARCHITECTURE.md) or [start a discussion](https://github.com/montypump/scanna-x402/discussions)
- **Integration Help**: Review [SPONSORS.md](./SPONSORS.md) for integration guidelines
- **General Questions**: [Discussions tab](https://github.com/montypump/scanna-x402/discussions)

---

## License

By contributing, you agree that your contributions will be licensed under the [MIT License](./LICENSE).

---

**Thanks for helping build the autonomous agent economy!** 🚀
