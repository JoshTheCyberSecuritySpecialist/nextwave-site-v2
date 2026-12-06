import { supabase } from './supabase';

export type WebsiteAsset = {
  id: string;
  storage_path: string;
  alt_text: string | null;
  kind: 'logo' | 'image' | 'other';
  content_type: string | null;
};

const BUCKET = 'website-assets';
const MAX_BYTES = 4_000_000;

export function publicAssetUrl(path: string) {
  const trimmed = path.trim();
  if (!trimmed) return '';
  if (/^https:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/')) return trimmed;
  if (/^assets\//i.test(trimmed)) return `/${trimmed}`;
  return trimmed;
}

export async function listWebsiteAssets(organizationId: string) {
  const { data, error } = await supabase
    .from('website_assets')
    .select('id, storage_path, alt_text, kind, content_type')
    .eq('organization_id', organizationId)
    .in('kind', ['logo', 'image'])
    .order('created_at', { ascending: false })
    .limit(40);
  if (error) throw error;
  return (data ?? []).filter((row): row is WebsiteAsset => Boolean(row?.id && row?.storage_path));
}

export async function registerWebsiteAsset(
  organizationId: string,
  input: { storagePath: string; altText?: string; kind?: 'logo' | 'image'; contentType?: string; byteSize?: number },
) {
  const storagePath = publicAssetUrl(input.storagePath);
  if (!storagePath || !/^(https:\/\/|\/)/i.test(storagePath)) {
    throw Error('Use an https image URL or a public asset path.');
  }
  const { data, error } = await supabase
    .from('website_assets')
    .insert({
      organization_id: organizationId,
      kind: input.kind === 'logo' ? 'logo' : 'image',
      storage_path: storagePath.slice(0, 500),
      alt_text: input.altText?.trim().slice(0, 300) || null,
      content_type: input.contentType?.slice(0, 120) || null,
      byte_size: input.byteSize ?? null,
    })
    .select('id, storage_path, alt_text, kind, content_type')
    .single();
  if (error) throw error;
  return data as WebsiteAsset;
}

export async function uploadWebsiteImage(organizationId: string, file: File, { kind = 'image', altText = '' }: { kind?: 'logo' | 'image'; altText?: string } = {}) {
  if (!file.type.startsWith('image/')) throw Error('Choose an image file.');
  if (file.size > MAX_BYTES) throw Error('Images must be 4 MB or smaller.');
  const extension = (file.name.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
  const objectPath = `${organizationId}/${kind}-${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await supabase.storage.from(BUCKET).upload(objectPath, file, {
    cacheControl: '3600',
    contentType: file.type,
    upsert: false,
  });
  if (uploadError) {
    const message = uploadError.message || 'Upload failed.';
    if (/bucket|not found|row-level security|policy/i.test(message)) {
      throw Error('Image upload is not configured for this workspace yet. Paste an https image URL instead.');
    }
    throw Error(message);
  }
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(objectPath);
  const publicUrl = data?.publicUrl;
  if (!publicUrl) throw Error('Uploaded image is missing a public URL.');
  return registerWebsiteAsset(organizationId, {
    storagePath: publicUrl,
    altText: altText || file.name,
    kind,
    contentType: file.type,
    byteSize: file.size,
  });
}
