import { useEffect, useState } from 'react';
import {
  listWebsiteAssets,
  publicAssetUrl,
  registerWebsiteAsset,
  uploadWebsiteImage,
  type WebsiteAsset,
} from '../../lib/website-media';

const fieldClass = 'mt-1 min-h-11 w-full rounded-lg border border-gray-700 bg-[#0A0F1E] px-3';

export function WebsiteMediaPicker({
  organizationId,
  label = 'Image',
  value,
  onChange,
  kind = 'image',
}: {
  organizationId: string;
  label?: string;
  value?: string | null;
  onChange: (url: string) => void;
  kind?: 'logo' | 'image';
}) {
  const [assets, setAssets] = useState<WebsiteAsset[]>([]);
  const [urlDraft, setUrlDraft] = useState(value || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setUrlDraft(value || '');
  }, [value]);

  useEffect(() => {
    if (!open) return;
    let stopped = false;
    listWebsiteAssets(organizationId)
      .then(rows => { if (!stopped) setAssets(rows); })
      .catch(reason => {
        if (!stopped) setError(reason instanceof Error ? reason.message : 'Media library could not be loaded.');
      });
    return () => { stopped = true; };
  }, [organizationId, open]);

  async function refresh() {
    setAssets(await listWebsiteAssets(organizationId));
  }

  async function onUpload(file: File | null) {
    if (!file) return;
    setBusy(true);
    setError('');
    try {
      const asset = await uploadWebsiteImage(organizationId, file, { kind, altText: file.name });
      await refresh();
      onChange(publicAssetUrl(asset.storage_path));
      setUrlDraft(publicAssetUrl(asset.storage_path));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Upload failed.');
    } finally {
      setBusy(false);
    }
  }

  async function onRegisterUrl() {
    setBusy(true);
    setError('');
    try {
      const asset = await registerWebsiteAsset(organizationId, {
        storagePath: urlDraft,
        kind,
        altText: label,
      });
      await refresh();
      onChange(publicAssetUrl(asset.storage_path));
      setUrlDraft(publicAssetUrl(asset.storage_path));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'That image URL could not be saved.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 text-sm text-gray-300">
          {label}
          <input
            className={fieldClass}
            value={urlDraft}
            placeholder="https://… or choose from library"
            onChange={event => setUrlDraft(event.target.value)}
          />
        </label>
        <button
          type="button"
          className="min-h-11 rounded-lg border border-gray-700 px-3 text-sm"
          disabled={busy || !urlDraft.trim()}
          onClick={() => {
            try {
              onChange(publicAssetUrl(urlDraft));
            } catch (reason) {
              setError(reason instanceof Error ? reason.message : 'Invalid image URL.');
            }
          }}
        >
          Use URL
        </button>
        <button type="button" className="min-h-11 rounded-lg border border-gray-700 px-3 text-sm" onClick={() => setOpen(current => !current)}>
          {open ? 'Hide library' : 'Library'}
        </button>
      </div>
      {value && (
        <div className="overflow-hidden rounded-lg border border-gray-800 bg-black/20">
          <img src={value} alt="" className="aspect-video max-h-40 w-full object-cover object-center" />
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-200">{error}</p>}
      {open && (
        <div className="space-y-3 rounded-xl border border-gray-800 bg-[#0d1424] p-3">
          <label className="block text-sm text-gray-300">
            Upload image
            <input
              type="file"
              accept="image/*"
              className="mt-1 block w-full text-sm"
              disabled={busy}
              onChange={event => { void onUpload(event.target.files?.[0] ?? null); }}
            />
          </label>
          <button type="button" className="min-h-11 rounded-lg border border-gray-700 px-3 text-sm" disabled={busy || !urlDraft.trim()} onClick={() => { void onRegisterUrl(); }}>
            Save URL to library
          </button>
          <ul className="grid gap-2 sm:grid-cols-2">
            {assets.map(asset => {
              const path = publicAssetUrl(asset.storage_path);
              return (
                <li key={asset.id}>
                  <button
                    type="button"
                    className="flex min-h-11 w-full items-center gap-2 rounded-lg border border-gray-700 px-2 py-2 text-left text-sm hover:border-[#2283B8]"
                    onClick={() => {
                      onChange(path);
                      setUrlDraft(path);
                    }}
                  >
                    <span className="h-10 w-10 shrink-0 overflow-hidden rounded bg-black/30">
                      {/^(https:\/\/|\/)/i.test(path) ? <img src={path} alt="" className="h-full w-full object-cover" /> : null}
                    </span>
                    <span className="min-w-0 truncate">{asset.alt_text || asset.kind}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {assets.length === 0 && <p className="text-sm text-gray-400">No saved images yet. Upload a file or paste an https URL.</p>}
        </div>
      )}
    </div>
  );
}
