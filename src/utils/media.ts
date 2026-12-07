import * as ImagePicker from 'expo-image-picker';
import { getBackendUrl } from '../store/authStore';

const MIME_BY_EXTENSION: Record<string, { mime: string; ext: string }> = {
  jpg: { mime: 'image/jpeg', ext: 'jpg' },
  jpeg: { mime: 'image/jpeg', ext: 'jpg' },
  jpe: { mime: 'image/jpeg', ext: 'jpg' },
  pjpeg: { mime: 'image/jpeg', ext: 'jpg' },
  png: { mime: 'image/png', ext: 'png' },
  webp: { mime: 'image/webp', ext: 'webp' },
  heic: { mime: 'image/heic', ext: 'heic' },
  heif: { mime: 'image/heif', ext: 'heif' },
};

const CANONICAL_MIME: Record<string, string> = {
  'image/jpg': 'image/jpeg',
  'image/pjpeg': 'image/jpeg',
  'image/jpeg': 'image/jpeg',
  'image/png': 'image/png',
  'image/webp': 'image/webp',
  'image/heic': 'image/heic',
  'image/heif': 'image/heif',
};

const EXT_BY_MIME: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
};

/**
 * Resolve backend media URLs safely without double-prefixing full http(s) URLs.
 */
export function resolveMediaUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed;
  }
  const base = getBackendUrl().replace(/\/api\/?$/, '');
  return `${base}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
}

/**
 * Normalize picked/captured image metadata into a React Native FormData file object
 * with a canonical MIME type and filename extension accepted by the backend.
 */
export function prepareImageFormDataFile(
  asset: ImagePicker.ImagePickerAsset | string,
  fallbackPrefix = 'image'
): { uri: string; name: string; type: string } {
  const uri = typeof asset === 'string' ? asset : asset.uri;
  const assetMime = typeof asset === 'string' ? undefined : asset.mimeType;
  const assetName = typeof asset === 'string' ? undefined : asset.fileName;

  const cleanPath = (assetName || uri).split('?')[0].split('#')[0];
  const rawName = cleanPath.split('/').pop() || '';
  const extMatch = /\.([a-zA-Z0-9]+)$/.exec(rawName);
  const extLower = extMatch ? extMatch[1].toLowerCase() : '';
  const extInfo = MIME_BY_EXTENSION[extLower];

  const normalizedMimeRaw = assetMime
    ? assetMime.split(';')[0].trim().toLowerCase()
    : '';
  const canonicalAssetMime = normalizedMimeRaw
    ? CANONICAL_MIME[normalizedMimeRaw] || normalizedMimeRaw
    : '';

  const finalMime =
    canonicalAssetMime && canonicalAssetMime !== 'image' && canonicalAssetMime !== 'application/octet-stream'
      ? canonicalAssetMime
      : extInfo?.mime || 'image/jpeg';

  const defaultExt = extInfo?.ext || EXT_BY_MIME[finalMime] || 'jpg';
  const finalName = rawName && extMatch ? rawName : `${fallbackPrefix}.${defaultExt}`;

  return {
    uri,
    name: finalName,
    type: finalMime,
  };
}
