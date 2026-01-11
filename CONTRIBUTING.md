# Contributing to llm-orchestrator

Thank you for your interest in contributing to llm-orchestrator! This document provides guidelines and information for contributors.

## Design Principles (Non-Negotiable)

llm-orchestrator is built around the following core principles:

- **Deterministic behavior** over probabilistic convenience
- **Explicit human approval** over autonomous execution
- **Diff-only code changes** (no raw file writes)
- **Offline-first operation** (no cloud dependencies by default)
- **Full auditability** of plans, executions, and artifacts

Contributions that violate these principles are unlikely to be accepted.

### What NOT to Introduce

Do not introduce changes that:

- Allow raw file outputs for code tasks
- Bypass approval gates
- Reduce auditability or determinism
- Add cloud/network dependencies without explicit opt-in
- Enable autonomous execution without human review

Experiments are welcome, but must remain **opt-in and isolated** from default workflows.

---

## License

By contributing to this project, you agree that your contributions will be licensed under the [Apache License 2.0](LICENSE.md).

## Developer Certificate of Origin (DCO)

All contributions must be signed off to indicate that you have the right to submit the code and agree to the [Developer Certificate of Origin](https://developercertificate.org/):

```
Developer Certificate of Origin
Version 1.1

Copyright (C) 2004, 2006 The Linux Foundation and its contributors.

Everyone is permitted to copy and distribute verbatim copies of this
license document, but changing it is not allowed.

Developer's Certificate of Origin 1.1

By making a contribution to this project, I certify that:

(a) The contribution was created in whole or in part by me and I
    have the right to submit it under the open source license
    indicated in the file; or

(b) The contribution is based upon previous work that, to the best
    of my knowledge, is covered under an appropriate open source
    license and I have the right under that license to submit that
    work with modifications, whether created in whole or in part
    by me, under the same open source license (unless I am
    permitted to submit under a different license), as indicated
    in the file; or

(c) The contribution was provided directly to me by some other
    person who certified (a), (b) or (c) and I have not modified
    it.

(d) I understand and agree that this project and the contribution
    are public and that a record of the contribution (including all
    personal information I submit with it, including my sign-off) is
    maintained indefinitely and may be redistributed consistent with
    this project or the open source license(s) involved.
```

To sign off your commits, use the `-s` flag:

```bash
git commit -s -m "Your commit message"
```

This adds a `Signed-off-by` line to your commit message.

---

## How to Contribute

### Reporting Issues

- Check existing issues before creating a new one
- Use clear, descriptive titles
- Include reproduction steps when reporting bugs
- Specify your environment (Node.js version, OS, Ollama version)

### Suggesting Features

- Open an issue with the `enhancement` label
- Describe the use case and expected behavior
- Explain why this would benefit the project
- Ensure the feature aligns with the design principles above

### Submitting Code

1. **Fork the repository**

2. **Clone your fork**
   ```bash
   git clone https://github.com/YOUR_USERNAME/local-orchestrator.git
   cd local-orchestrator
   ```

3. **Create a branch**
   ```bash
   git checkout -b feature/your-feature-name
   ```

4. **Install dependencies**
   ```bash
   npm install
   ```

5. **Make your changes**
   - Follow the existing code style
   - Respect the design principles
   - Add tests if applicable
   - Update documentation if needed

6. **Build and test**
   ```bash
   npm run build
   ```

7. **Commit with sign-off**
   ```bash
   git commit -s -m "feat: add your feature description"
   ```

8. **Push and create a Pull Request**
   ```bash
   git push origin feature/your-feature-name
   ```

---

## Code Style

- TypeScript with strict mode
- ESM modules (`.js` extensions in imports)
- Descriptive variable and function names
- JSDoc comments for public APIs
- No unused imports or variables

## Commit Message Format

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```
<type>: <description>

[optional body]

[optional footer]
Signed-off-by: Your Name <your.email@example.com>
```

Types:
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation changes
- `refactor`: Code refactoring
- `test`: Adding or updating tests
- `chore`: Maintenance tasks

## Pull Request Guidelines

- One feature or fix per PR
- Include a clear description of changes
- Reference related issues
- Ensure all commits are signed off
- Keep changes focused and minimal
- Verify alignment with design principles

---

## Development Setup

### Prerequisites

- Node.js 20+
- Ollama installed locally
- At least one model pulled (e.g., `qwen2.5:14b`)

### Building

```bash
npm install
npm run build
```

### Testing locally

```bash
node dist/cli/main.js init --spec ./examples/todo-cli/spec.md --planner-model qwen2.5:14b --executor-model qwen2.5:14b
```

---

## Project Structure

```
src/
├── cli/           # CLI commands
├── core/          # Core orchestration logic
└── providers/     # LLM provider implementations

packs/
└── core/          # Prompt templates

docs/
└── schemas/       # JSON schemas
```

---

## Questions?

Open an issue with the `question` label or start a discussion.

---

Thank you for contributing!
