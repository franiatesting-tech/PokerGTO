import { gunzipSync, strFromU8 } from "fflate";
// El historial inicial es privado y opcional. En un clon público el archivo
// no existe y la app arranca vacía, lista para importar TXT/ZIP propios.
const modules = import.meta.glob("./initial-data.ts") as Record<
  string,
  () => Promise<{ default: string }>
>;
export const hasInitialData = Object.keys(modules).length > 0;
export async function loadInitialData(): Promise<any[]> {
  const load = modules["./initial-data.ts"];
  if (!load) return [];
  const b64 = (await load()).default;
  return JSON.parse(
    strFromU8(gunzipSync(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)))),
  );
}
