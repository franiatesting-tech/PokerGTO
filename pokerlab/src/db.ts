// Almacenamiento local (IndexedDB) con compresión gzip para los datos grandes
// (historial, soluciones, práctica). Todo queda en el dispositivo.
import { gunzipSync, gzip, strFromU8, strToU8 } from "fflate";

const DB = "pokerlab-local-v1";
function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("data");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export async function get(key: string) {
  const d = await open();
  return new Promise<any>((resolve, reject) => {
    const t = d.transaction("data").objectStore("data").get(key);
    t.onsuccess = () => {
      resolve(t.result);
      d.close();
    };
    t.onerror = () => {
      reject(t.error);
      d.close();
    };
  });
}
export async function put(key: string, value: any) {
  const d = await open();
  return new Promise<void>((resolve, reject) => {
    const t = d.transaction("data", "readwrite");
    t.objectStore("data").put(value, key);
    t.oncomplete = () => {
      d.close();
      resolve();
    };
    t.onerror = () => {
      d.close();
      reject(t.error);
    };
  });
}
export async function del(key: string) {
  const d = await open();
  return new Promise<void>((resolve, reject) => {
    const t = d.transaction("data", "readwrite");
    t.objectStore("data").delete(key);
    t.oncomplete = () => {
      d.close();
      resolve();
    };
    t.onerror = () => reject(t.error);
  });
}
export async function reset() {
  const d = await open();
  return new Promise<void>((resolve, reject) => {
    const t = d.transaction("data", "readwrite");
    t.objectStore("data").clear();
    t.oncomplete = () => {
      d.close();
      resolve();
    };
    t.onerror = () => reject(t.error);
  });
}
export async function keys(): Promise<string[]> {
  const d = await open();
  return new Promise((resolve, reject) => {
    const t = d.transaction("data").objectStore("data").getAllKeys();
    t.onsuccess = () => {
      resolve(t.result as string[]);
      d.close();
    };
    t.onerror = () => reject(t.error);
  });
}

// ---------------------------------------------------------------------------
// Valores comprimidos: se guardan como Uint8Array gzip en «clave:gz».
// Migración transparente desde la versión sin comprimir.
// ---------------------------------------------------------------------------
const gzipAsync = (u8: Uint8Array) =>
  new Promise<Uint8Array>((resolve, reject) => gzip(u8, { level: 6 }, (err, out) => (err ? reject(err) : resolve(out))));
export async function putZ(key: string, value: any) {
  const packed = await gzipAsync(strToU8(JSON.stringify(value)));
  await put(key + ":gz", packed);
}
export async function getZ(key: string) {
  const packed = await get(key + ":gz");
  if (packed) return JSON.parse(strFromU8(gunzipSync(packed instanceof Uint8Array ? packed : new Uint8Array(packed))));
  const legacy = await get(key);
  if (legacy !== undefined && legacy !== null) {
    // Migra la copia antigua (sin comprimir) y libera su espacio.
    await putZ(key, legacy).catch(() => {});
    await del(key).catch(() => {});
  }
  return legacy;
}
export async function delZ(key: string) {
  await del(key + ":gz").catch(() => {});
  await del(key).catch(() => {});
}

/** Tamaño aproximado por clave (bytes guardados) y estimación del navegador. */
export async function usage() {
  const d = await open();
  const rows: { key: string; bytes: number }[] = await new Promise((resolve, reject) => {
    const out: { key: string; bytes: number }[] = [];
    const req = d.transaction("data").objectStore("data").openCursor();
    req.onsuccess = () => {
      const c = req.result;
      if (!c) {
        resolve(out);
        return;
      }
      const v = c.value;
      const bytes = v instanceof Uint8Array ? v.byteLength : v instanceof ArrayBuffer ? v.byteLength : new Blob([JSON.stringify(v ?? null)]).size;
      out.push({ key: String(c.key).replace(/:gz$/, ""), bytes });
      c.continue();
    };
    req.onerror = () => reject(req.error);
  });
  d.close();
  let quota: number | null = null,
    used: number | null = null;
  try {
    const e = await navigator.storage?.estimate?.();
    quota = e?.quota ?? null;
    used = e?.usage ?? null;
  } catch {}
  return { rows, total: rows.reduce((a, r) => a + r.bytes, 0), used, quota };
}
