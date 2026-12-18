import type { BookFormat } from './types';

export function formatOf(name: string): BookFormat | undefined {
  const ext = name.match(/\.([^.]+)$/)?.[1].toUpperCase();
  if (ext === 'DOC' || ext === 'DOCX') return 'WORD';
  if (ext && /^(MP3|M4A|M4B|TXT|PDF|EPUB)$/.test(ext)) return ext as BookFormat;
}

let connection: Promise<IDBDatabase> | undefined;
export async function localFile(account: string, id: string, value?: Blob | null) {
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('booklyn-files', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('files');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  const db = await connection;
  return new Promise<Blob | undefined>((resolve, reject) => {
    const tx = db.transaction('files', value === undefined ? 'readonly' : 'readwrite');
    const store = tx.objectStore('files');
    const key = [account, id];
    const request = value === undefined ? store.get(key) : value ? store.put(value, key) : store.delete(key);
    tx.oncomplete = () => resolve(value === undefined ? request.result : undefined);
    tx.onabort = () => reject(tx.error);
  });
}

export async function artwork(file: File) {
  const { parseBlob, selectCover } = await import('music-metadata');
  const { common } = await parseBlob(file, { skipPostHeaders: true });
  const pic = selectCover(common.picture);
  if (!pic || pic.data.length > 16000000) return;
  const bitmap = await createImageBitmap(new Blob([new Uint8Array(pic.data)], { type: pic.format }));
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
  canvas.width = bitmap.width * scale;
  canvas.height = bitmap.height * scale;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL('image/jpeg', 0.78);
}
