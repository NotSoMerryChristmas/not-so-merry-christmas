# Instructions for AI Coding Agents

## Project stage and source of truth

- This project is in the planning stage. Do only the work explicitly requested; do not begin implementation as a side effect of documentation work.
- Read [docs/GDD.md](docs/GDD.md) before gameplay-related work. It is the primary reference for gameplay design.
- Respect the distinction between confirmed mechanics, provisional balancing values, and unresolved decisions.
- Do not invent gameplay mechanics, roles, or requirements, or silently change established design decisions.
- Mark unresolved decisions as TBD. Ask for clarification when an unresolved decision blocks authorized work rather than choosing gameplay behavior implicitly.
- If instructions conflict with the GDD, surface the conflict and obtain clarification before changing established behavior.

## Scope and engineering

- Keep changes focused on the authorized task and preserve unrelated work.
- Do not select technologies, architecture, or dependencies without an established technical decision. No technical stack has been selected at this stage.
- When implementation is authorized, keep it modular, simple, and maintainable. Avoid unnecessary complexity and speculative abstractions.
- Use English for repository documentation and code identifiers.
- Keep documentation consistent with approved design decisions and actual project behavior.

## Security and verification

- Never commit credentials, tokens, secrets, or other sensitive authentication material.
- Review the diff for scope, accidental files, and secrets before committing.
- Perform checks appropriate to the change and report their actual results and limitations.
- Never claim that unperformed tests or checks passed. Distinguish documentation checks from application tests; there is no application implementation yet.
