import { isTauriDesktop, nativeSaveExportFile } from './tauriBridge';

export interface SaveFileResult {
  method: 'native' | 'browser';
  filename: string;
  path?: string;
}

function triggerBrowserDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();

  // Delay cleanup so browsers and embedded WebViews finish reading the blob URL
  window.setTimeout(() => {
    link.remove();
    URL.revokeObjectURL(url);
  }, 2000);
}

/**
 * Saves a binary/text Blob reliably in both Tauri 2 desktop (directly into
 * the OS Downloads folder via Rust IPC) and standard web browsers.
 */
export async function saveFile(blob: Blob, filename: string): Promise<SaveFileResult> {
  if (isTauriDesktop()) {
    const buffer = await blob.arrayBuffer();
    const savedPath = await nativeSaveExportFile(filename, new Uint8Array(buffer));
    return {
      method: 'native',
      filename,
      path: savedPath,
    };
  }

  triggerBrowserDownload(blob, filename);
  return {
    method: 'browser',
    filename,
  };
}
