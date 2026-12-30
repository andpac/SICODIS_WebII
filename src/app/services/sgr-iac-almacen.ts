/** Guarda en IndexedDB el estado de las IAC mientras no exista el backend. */

const BD = 'sicodis-iac';
const ALMACEN = 'estado';
const CLAVE = 'actual';

export function almacenDisponible(): boolean {
  return typeof indexedDB !== 'undefined';
}

function operar<T>(modo: IDBTransactionMode, fn: (almacen: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const apertura = indexedDB.open(BD, 1);
    apertura.onupgradeneeded = () => apertura.result.createObjectStore(ALMACEN);
    apertura.onerror = () => reject(apertura.error);
    apertura.onsuccess = () => {
      const bd = apertura.result;
      const tx = bd.transaction(ALMACEN, modo);
      const solicitud = fn(tx.objectStore(ALMACEN));
      tx.oncomplete = () => { bd.close(); resolve(solicitud.result); };
      tx.onabort = tx.onerror = () => { bd.close(); reject(tx.error); };
    };
  });
}

export function leerEstado<T>(): Promise<T | undefined> {
  return operar<T | undefined>('readonly', s => s.get(CLAVE));
}

export async function guardarEstado<T>(estado: T): Promise<void> {
  await operar('readwrite', s => s.put(estado, CLAVE));
}
