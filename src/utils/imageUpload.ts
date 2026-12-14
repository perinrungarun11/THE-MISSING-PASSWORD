export interface CoverPreset {
  id: string;
  labelTh: string;
  labelEn: string;
  url: string;
}

export const COVER_PRESETS: CoverPreset[] = [
  {
    id: 'lighthouse',
    labelTh: 'ประภาคารลึกลับ',
    labelEn: 'Mysterious Lighthouse',
    url: '/src/assets/images/hero_lighthouse_1794625531498.jpg',
  },
  {
    id: 'casefile',
    labelTh: 'แฟ้มคดีนักสืบ',
    labelEn: 'Detective Case File',
    url: '/src/assets/images/briefing_case_file_1794625532900.jpg',
  },
  {
    id: 'vault',
    labelTh: 'ตู้เซฟรหัสลับ',
    labelEn: 'Cipher Vault',
    url: '/src/assets/images/vault_trophy_1794625532259.jpg',
  },
];

const MAX_INPUT_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_WIDTH = 1280;
const MAX_HEIGHT = 720;

export function isPresetCover(url?: string): boolean {
  if (!url) return false;
  return COVER_PRESETS.some((p) => p.url === url);
}

/**
 * Validates, resizes, and compresses a teacher-uploaded cover image into a crisp
 * data URL ready to store in activity.coverImage without bloating the database.
 */
export async function processCoverImageFile(file: File, th = true): Promise<string> {
  const isImageMime = file.type.startsWith('image/');
  const isImageExt = /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(file.name);
  if (!isImageMime && !isImageExt) {
    throw new Error(
      th
        ? 'กรุณาเลือกไฟล์รูปภาพ (.jpg, .png, .webp หรือ .gif)'
        : 'Please select a valid image file (.jpg, .png, .webp, or .gif).'
    );
  }

  if (file.size > MAX_INPUT_BYTES) {
    throw new Error(
      th
        ? 'ไฟล์รูปภาพมีขนาดใหญ่เกิน 10 MB กรุณาเลือกรูปที่มีขนาดเล็กลง'
        : 'Image file exceeds the 10 MB limit. Please choose a smaller image.'
    );
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () =>
      reject(new Error(th ? 'ไม่สามารถอ่านไฟล์รูปภาพได้' : 'Could not read image file.'));
    reader.readAsDataURL(file);
  });

  // Load into an Image element so we can resize & compress cleanly
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () =>
      reject(
        new Error(
          th
            ? 'ไฟล์นี้ไม่ใช่รูปภาพที่รองรับ กรุณาลองเลือกไฟล์ JPG หรือ PNG'
            : 'Unsupported image format. Please try a JPG or PNG file.'
        )
      );
    el.src = rawDataUrl;
  });

  const srcWidth = img.naturalWidth || img.width;
  const srcHeight = img.naturalHeight || img.height;
  if (!srcWidth || !srcHeight) {
    throw new Error(th ? 'ไม่สามารถอ่านขนาดของรูปภาพได้' : 'Invalid image dimensions.');
  }

  const scale = Math.min(1, MAX_WIDTH / srcWidth, MAX_HEIGHT / srcHeight);
  const targetWidth = Math.max(1, Math.round(srcWidth * scale));
  const targetHeight = Math.max(1, Math.round(srcHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return rawDataUrl;
  }

  ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

  // Prefer WebP for compact crisp quality, fall back to JPEG
  let output = canvas.toDataURL('image/webp', 0.85);
  if (!output.startsWith('data:image/webp')) {
    output = canvas.toDataURL('image/jpeg', 0.86);
  }

  return output;
}
