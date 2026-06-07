# claude-skills

A small collection of reusable [Claude Code](https://claude.com/claude-code)
skills — workflows, slash commands, and agents I've found worth keeping. Each
lives in its own folder with its own README and install notes.

## Skills

| Skill | What it does |
|-------|--------------|
| [**feature-audit**](feature-audit/) | A multi-agent, read-only investigation of any feature in your codebase (map → audit → research → prioritized RFC), with adversarial verification so findings are real. Full and lite modes. |

*(more to come)*

## Installing a skill

Each skill folder contains some mix of `workflows/`, `commands/`, and `agents/`
files. Install them by copying into your Claude Code config — globally (every
repo) or into a project's `.claude/`:

```bash
# global
mkdir -p ~/.claude/workflows ~/.claude/commands ~/.claude/agents
cp feature-audit/workflows/* ~/.claude/workflows/ 2>/dev/null || true
cp feature-audit/commands/*  ~/.claude/commands/  2>/dev/null || true
```

See each skill's own README for specifics and requirements.

## License

MIT — see [LICENSE](LICENSE). Use, fork, and adapt freely.
