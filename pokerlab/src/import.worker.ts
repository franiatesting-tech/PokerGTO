import { unzipSync, strFromU8 } from "fflate";
import { parseHistory, anonymize } from "./parser.js";
self.onmessage = async (e) => {
  try {
    let hands = [],
      files = e.data.files,
      total = 0;
    for (const f of files) {
      if (f.bytes.byteLength > 15e6)
        throw Error("Máximo 15 MB por archivo comprimido.");
      let entries: any = {};
      if (f.name.toLowerCase().endsWith(".zip")) {
        let declared = 0;
        entries = unzipSync(new Uint8Array(f.bytes), {
          filter(file) {
            if (
              file.name.includes("..") ||
              file.name.startsWith("/") ||
              file.name.includes("\\")
            )
              throw Error("Ruta ZIP insegura");
            declared += file.originalSize;
            if (
              declared > 60e6 ||
              file.originalSize > 15e6 ||
              file.originalSize / Math.max(file.size, 1) > 300
            )
              throw Error("ZIP excede los límites de seguridad");
            return /\.txt$/i.test(file.name);
          },
        });
      } else if (/\.txt$/i.test(f.name))
        entries[f.name] = new Uint8Array(f.bytes);
      else throw Error("Solo se admiten TXT y ZIP de TXT Winamax.");
      for (const [name, bytes] of Object.entries(entries) as any) {
        total += bytes.length;
        if (total > 60e6)
          throw Error("Importación limitada a 60 MB descomprimidos");
        let text;
        try {
          text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        } catch {
          text = new TextDecoder("windows-1252").decode(bytes);
        }
        hands.push(...parseHistory(text, name, e.data.hero));
      }
    }
    if (!hands.length) throw Error("No se encontraron manos compatibles.");
    hands = hands.filter((h) => h.heroPresent);
    if (!hands.length)
      throw Error("El jugador indicado no aparece en las manos.");
    await anonymize(hands, e.data.salt);
    self.postMessage({ type: "result", hands });
  } catch (err) {
    self.postMessage({ type: "error", message: String(err.message || err) });
  }
};
