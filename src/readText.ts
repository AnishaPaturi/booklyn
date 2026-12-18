import { localFile } from './media';
import type { BookRecord } from './types';

export async function readText(account: string, book: BookRecord) {
  const file = await localFile(account, book.id);
  if (!file || file.type.startsWith('audio/')) {
    if (book.backCoverText) return book.backCoverText;
    throw Error('Import a text edition on this device to use narration.');
  }
  if (book.format === 'TXT') return file.text();
  if (book.format === 'PDF') {
    const pdf = await import('pdfjs-dist');
    pdf.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
    const task = pdf.getDocument({ data: await file.arrayBuffer() });
    try {
      const doc = await task.promise;
      const pages = [];
      for (let i = Math.max(1, Math.min(book.currentPage, doc.numPages)); i <= doc.numPages; i++) {
        const page = await doc.getPage(i);
        const content = await page.getTextContent();
        pages.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '));
        page.cleanup();
      }
      return pages.join('\n');
    } finally {
      await task.destroy();
    }
  }
  const { unzipSync, strFromU8 } = await import('fflate');
  let remaining = 32 * 1024 * 1024;
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter(entry) {
      if (!/\.(opf|x?html?|xml)$/i.test(entry.name)) return false;
      remaining -= entry.originalSize;
      if (remaining < 0) throw Error('Text archive is too large.');
      return true;
    },
  });
  const xml = (name: string) => new DOMParser().parseFromString(strFromU8(files[name]), 'application/xml');
  if (files['word/document.xml']) {
    return Array.from(xml('word/document.xml').getElementsByTagNameNS('*', 'p'), (p) => p.textContent).join(
      '\n',
    );
  }
  const opf = xml('META-INF/container.xml').querySelector('rootfile')!.getAttribute('full-path')!;
  const pkg = xml(opf);
  const manifest = new Map(
    Array.from(pkg.querySelectorAll('manifest item'), (el) => [el.id, el.getAttribute('href')]),
  );
  return Array.from(pkg.querySelectorAll('spine itemref'), (ref) => {
    const href = manifest.get(ref.getAttribute('idref')!);
    if (!href) return '';
    const path = decodeURIComponent(new URL(href, 'https://local.invalid/' + opf).pathname.slice(1));
    if (!files[path]) return '';
    const doc = xml(path);
    doc.querySelectorAll('style,script').forEach((el) => el.remove());
    doc.querySelectorAll('p,br,h1,h2,li').forEach((el) => el.after('\n'));
    return doc.querySelector('body')?.textContent || '';
  }).join('\n');
}

export function phrases(text: string) {
  return text.split(/(“[^”]*”|"[^"]*")|\n+/).flatMap((part) => {
    let rest = part?.trim() || '';
    const chunks = [];
    while (rest) {
      const space = rest.lastIndexOf(' ', 200);
      const size = rest.length <= 200 ? rest.length : space > 0 ? space : 200;
      chunks.push(rest.slice(0, size));
      rest = rest.slice(size).trimStart();
    }
    return chunks;
  });
}
