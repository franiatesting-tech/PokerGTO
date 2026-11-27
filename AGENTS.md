# Instrucciones para agentes (Codex, Claude…)

- El encargo actual está en `CODEX_PROMPT.md`. El estado verificado del proyecto está en `pokerlab/docs/ESTADO_Y_TRASPASO.md`; las reglas de continuidad, en `pokerlab/AGENTS.md`.
- La app vive en `pokerlab/` (React/TypeScript + motor Rust/WASM AGPL en `pokerlab/engine` y `pokerlab/vendor/postflop-solver`).
- **El repositorio de GitHub es público.** Nunca añadas a git: `pokerlab/src/initial-data.*`, `pokerlab/docs/import-audit.json`, `pokerlab/docs/rake-audit.json`, `pokerlab/.openai/`, `PokerLab_GTO.html`, `pokerlab/qa/private/`, `datos-privados/` ni ningún `.zip`/`.gz` con datos del usuario. Revisa `git status` antes de cada commit.
- Interfaz y textos en español; vocabulario de acciones: No ir, Pasar, Igualar, Apostar, Subir, All-in.
- Antes de entregar: `cd pokerlab && npm test && npm run build`; si tocas el motor, `./scripts/build-engine.sh`; QA con `npx vite preview --port 4173` + `node qa/flow.mjs` y `node qa/practice.mjs`.
