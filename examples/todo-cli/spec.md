# Mini Project: Markdown Todo CLI

Goal:
Build a tiny CLI tool that manages a TODO list stored in a local markdown file.

Implementation constraints:
- Language: TypeScript
- Runtime: Node.js 20+
- Package manager: npm
- CLI entry: bin script in package.json
- Tests: optional, may use vitest or jest

Requirements:
- CLI commands:
  - add "<text>"
  - list
  - done <id>
- Storage file: todo.md in the working directory
- Format in todo.md:
  - [ ] <id> <text>
  - [x] <id> <text>
- IDs must be incremental starting from 1
- Offline only, no web access
- Output should be deterministic and repeatable
- Provide code changes as a unified diff, plus a short notes.md explaining what was done.

Definition of Done:
- The CLI can add tasks, list tasks, and mark a task as done.
- The markdown file format remains stable.
- Basic error handling for invalid IDs.