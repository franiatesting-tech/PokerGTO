#!/usr/bin/env bash
# ZIP de traspaso PRIVADO: fuentes + historial + auditorías + HTML autónomo +
# capturas de QA. Se genera fuera del repositorio (../handoff/, ignorado por git).
# Requiere haber ejecutado `npm run build` con el historial presente.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT="$(cd .. && pwd)"
DATE="${1:-$(date +%F)}"
OUT="$ROOT/handoff"
STAGE="$OUT/stage"
rm -rf "$STAGE" && mkdir -p "$STAGE"
mkdir -p "$STAGE/pokerlab" && tar --exclude=./node_modules --exclude=./engine/target --exclude=./.git -cf - . | tar -xf - -C "$STAGE/pokerlab"
cp PROMPT_PARA_CLAUDE.md "$STAGE/PROMPT_PARA_CLAUDE.md"
[ -f "$ROOT/PokerLab_GTO.html" ] && cp "$ROOT/PokerLab_GTO.html" "$STAGE/"
cat > "$STAGE/LEEME_CLAUDE.md" <<TXT
# Traspaso PokerLab — $DATE (revisión implementada por Claude)

**Empieza por \`pokerlab/docs/ESTADO_Y_TRASPASO.md\`** (qué se implementó, evidencia y límites), luego \`PROMPT_PARA_CLAUDE.md\` y \`pokerlab/docs/BIBLIOGRAFIA_Y_EVIDENCIA.md\`.

Este ZIP es **privado**: contiene el historial anonimizado (\`pokerlab/src/initial-data.*\`), auditorías con IDs de mano, la identidad del despliegue (\`pokerlab/.openai/\`), capturas de QA con manos reales (\`pokerlab/qa/private/\`) y \`PokerLab_GTO.html\` con los datos incrustados. El repositorio de GitHub es público y no contiene nada de eso.

\`\`\`bash
cd pokerlab && npm ci && npm test && npm run build
./scripts/build-engine.sh   # motor Rust/WASM (requiere rustup wasm32 + wasm-bindgen 0.2.130)
\`\`\`
TXT
{ cat "$STAGE/LEEME_CLAUDE.md"; echo; echo "---"; echo; cat docs/ESTADO_Y_TRASPASO.md; } > "$STAGE/Seguimiento_PokerLab_Claude.md"
node -e '
const fs=require("fs"),path=require("path"),crypto=require("crypto");
const base=process.argv[1];const files=[];
const walk=d=>{for(const n of fs.readdirSync(d)){const p=path.join(d,n);const s=fs.statSync(p);if(s.isDirectory())walk(p);else files.push({path:path.relative(base,p),bytes:s.size,sha256:crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex")});}};
walk(base);fs.writeFileSync(path.join(base,"MANIFIESTO_CLAUDE.json"),JSON.stringify({created:process.argv[2],files},null,2));
' "$STAGE" "$DATE"
ZIP="$OUT/PokerLab_GTO_Movil_Claude_${DATE}_implementado.zip"
rm -f "$ZIP"
(cd "$STAGE" && zip -qr "$ZIP" .)
rm -rf "$STAGE"
ls -la "$ZIP"
