// Chromium's part of the File System Access API, which TypeScript's DOM types leave out.
type Behorighet = { mode: 'readwrite' };
declare global {
  interface Window {
    showDirectoryPicker?: (val?: Behorighet & { id?: string }) => Promise<FileSystemDirectoryHandle>;
  }
  interface FileSystemDirectoryHandle {
    queryPermission?: (val: Behorighet) => Promise<PermissionState>;
    requestPermission?: (val: Behorighet) => Promise<PermissionState>;
  }
}

export const kanOppnaMapp = (): boolean => typeof window.showDirectoryPicker === 'function';

export function laddaNer(data: BlobPart, namn: string, typ: string): void {
  const adress = URL.createObjectURL(new Blob([data], { type: typ }));
  const lank = Object.assign(document.createElement('a'), { href: adress, download: namn });
  document.body.append(lank);
  lank.click();
  lank.remove();
  setTimeout(() => URL.revokeObjectURL(adress), 60_000);
}

/** Clipboards take images only as PNG. Throws when the browser cannot read or copy the image. */
export async function kopieraBild(namn: string, data: Uint8Array<ArrayBuffer>): Promise<void> {
  const png = async () => {
    const bild = await createImageBitmap(new Blob([data], { type: mimetyp(namn) }));
    const canvas = Object.assign(document.createElement('canvas'), { width: bild.width, height: bild.height });
    canvas.getContext('2d')!.drawImage(bild, 0, 0);
    return new Promise<Blob>((klar, fel) => canvas.toBlob((b) => (b ? klar(b) : fel(new Error('Ingen bild')))));
  };
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': png() })]);
}

const TYPER: Record<string, string> = {
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  gif: 'image/gif', heic: 'image/heic', heif: 'image/heif',
};
export const mimetyp = (namn: string): string =>
  TYPER[namn.split('.').at(-1)!.toLowerCase()] ?? 'application/octet-stream';
