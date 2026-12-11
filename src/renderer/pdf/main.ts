import { getDocument, GlobalWorkerOptions } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

/** The one bridge this hidden window has (see pdfPreload.ts). */
interface PdfBridge {
  onJob(callback: (data: Uint8Array) => void): void;
  page(index: number, total: number, jpeg: Uint8Array): void;
  done(error: string | null): void;
}

const MAX_PAGES = 100;
const WIDTH = 1920;
const HEIGHT = 1080;

GlobalWorkerOptions.workerSrc = workerUrl;
const bridge = (window as unknown as { xpPdf: PdfBridge }).xpPdf;

/** Draws every page to fit 1920 x 1080 on black, and sends each back as a JPEG. */
async function render(data: Uint8Array): Promise<void> {
  // No scripts inside the PDF are run, and this page's security policy forbids eval.
  const pdf = await getDocument({ data, enableXfa: false }).promise;
  const count = Math.min(pdf.numPages, MAX_PAGES);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('This computer could not draw the PDF.');
  for (let n = 1; n <= count; n++) {
    const page = await pdf.getPage(n);
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(WIDTH / base.width, HEIGHT / base.height);
    const viewport = page.getViewport({ scale });
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9));
    if (!blob) throw new Error('A page could not be drawn.');
    bridge.page(n - 1, pdf.numPages, new Uint8Array(await blob.arrayBuffer()));
    page.cleanup();
  }
  await pdf.destroy();
}

bridge.onJob((data) => {
  render(data)
    .then(() => bridge.done(null))
    .catch((error: unknown) => {
      const name = error instanceof Error ? error.name : '';
      bridge.done(name === 'PasswordException' ? 'That PDF is protected by a password.' : name === 'InvalidPDFException' ? 'That is not a PDF file, or it is damaged.' : 'The PDF could not be read.');
    });
});
