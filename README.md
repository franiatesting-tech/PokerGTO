# PokerGTO · PokerLab

PWA de estudio de poker cash **fuera de la mesa** (React/TypeScript + motor postflop Rust/WebAssembly AGPL). El código está en [`pokerlab/`](pokerlab/).

- Empieza por [`pokerlab/README.md`](pokerlab/README.md) y [`pokerlab/docs/ESTADO_Y_TRASPASO.md`](pokerlab/docs/ESTADO_Y_TRASPASO.md).
- Encargo original: [`pokerlab/PROMPT_PARA_CLAUDE.md`](pokerlab/PROMPT_PARA_CLAUDE.md).
- Licencia: AGPL-3.0-or-later (motor derivado de [b-inary/postflop-solver](https://github.com/b-inary/postflop-solver), ver `pokerlab/vendor/postflop-solver/LICENSE`). Tablas preflop: ZerosPoker, uso con atribución según la propia hoja.

**Privacidad:** este repositorio es público y **no contiene** el historial de manos del usuario ni el HTML autónomo con datos. Sin historial, la app arranca vacía y permite importar TXT/ZIP de Winamax localmente.

```bash
cd pokerlab
npm ci && npm test && npm run build
```
