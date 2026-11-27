const DB = "pokerlab-local-v1";
function open() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    let r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("data");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export async function get(key: string) {
  let d = await open();
  return new Promise<any>((resolve, reject) => {
    let t = d.transaction("data").objectStore("data").get(key);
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
  let d = await open();
  return new Promise<void>((resolve, reject) => {
    let t = d.transaction("data", "readwrite");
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
export async function reset() {
  let d = await open();
  return new Promise<void>((resolve, reject) => {
    let t = d.transaction("data", "readwrite");
    t.objectStore("data").clear();
    t.oncomplete = () => {
      d.close();
      resolve();
    };
    t.onerror = () => reject(t.error);
  });
}
