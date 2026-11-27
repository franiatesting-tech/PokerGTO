// Empaqueta el historial PRIVADO (src/initial-data.json, ignorado por git) en
// src/initial-data.ts como cadena base64 gzip. El módulo solo exporta la cadena:
// la descompresión vive en src/initial-data-loader.ts, de modo que el bundle
// funciona igual cuando el archivo no existe (clon público del repositorio).
import fs from "node:fs";
import { gzipSync, strToU8 } from "fflate";
const raw = fs.readFileSync("src/initial-data.json", "utf8");
const data = Buffer.from(gzipSync(strToU8(raw))).toString("base64");
fs.writeFileSync(
  "src/initial-data.ts",
  `// PRIVADO: generado por scripts/compress-data.mjs; no subir a repositorios.\nexport default ${JSON.stringify(data)};\n`,
);
console.log("Compressed", data.length);
