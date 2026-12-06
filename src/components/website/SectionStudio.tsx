import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { saveWebsiteDraft, websiteError } from '../../lib/crm-website';
import {
  FONT_OPTIONS,
  LIBRARY,
  LOOKS,
  applyLook,
  assertDraftReady,
  blankItem,
  insertSection,
  itemFields,
  libraryLabel,
  moveItem,
  moveSection,
  moveSectionBy,
  patchSection,
  patchTheme,
  removeSection,
  syncPlaceholders,
  type WebsiteDocument,
  type WebsiteSection,
} from '../../lib/website-sections.mjs';
import { WebsiteMediaPicker } from './WebsiteMediaPicker';
import { WebsiteRenderer, type WebsiteContent } from './WebsiteRenderer';

type DragPayload = { kind: 'library'; type: string } | { kind: 'section'; id: string };
type SaveState = 'idle' | 'saving' | 'saved' | 'failed';
type StudioPane = 'outline' | 'preview' | 'edit';

const controlClass = 'rounded-lg border border-white/15 px-2 py-1 text-xs text-slate-100 disabled:opacity-40';
const fieldClass = 'mt-1 min-h-11 w-full rounded-lg border border-gray-700 bg-[#0A0F1E] px-3';
const tabClass = (active: boolean) => `min-h-11 flex-1 rounded-lg px-3 text-sm font-semibold ${active ? 'bg-[#2283B8] text-white' : 'border border-gray-700 text-gray-200'}`;

function sectionLabel(section: WebsiteSection) {
  return section.title?.trim() || libraryLabel(section.type);
}

export function SectionStudio({
  accessToken,
  organizationId,
  baseRevisionId,
  initialContent,
  viewport,
  onViewport,
  onDirtyChange,
  onSaved,
  bookingPath = null,
}: {
  accessToken: string;
  organizationId: string;
  baseRevisionId: string;
  initialContent: WebsiteContent;
  viewport: 'desktop' | 'mobile';
  onViewport: (viewport: 'desktop' | 'mobile') => void;
  onDirtyChange?: (dirty: boolean) => void;
  onSaved: (result: { revisionId: string; content: unknown }) => Promise<void>;
  bookingPath?: string | null;
}) {
  const dragRef = useRef<DragPayload | null>(null);
  const previewRef = useRef<HTMLDivElement | null>(null);
  const [revisionId, setRevisionId] = useState(baseRevisionId);
  const [content, setContent] = useState<WebsiteContent>(initialContent);
  const [activeSlug, setActiveSlug] = useState('home');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const [addMenuIndex, setAddMenuIndex] = useState<number | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [error, setError] = useState('');
  const [pane, setPane] = useState<StudioPane>('preview');
  const [brandingOpen, setBrandingOpen] = useState(false);

  useEffect(() => {
    if (dirty) return;
    setRevisionId(baseRevisionId);
    setContent(initialContent);
  }, [baseRevisionId, initialContent, dirty]);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    if (!selectedId || pane === 'edit') return;
    const node = previewRef.current?.querySelector(`[data-section-id="${selectedId}"]`);
    node?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }, [selectedId, pane, activeSlug, viewport]);

  const draft = content as WebsiteDocument;
  const page = useMemo(
    () => draft.pages?.find(item => item.slug === activeSlug) ?? draft.pages?.[0] ?? null,
    [draft.pages, activeSlug],
  );
  const selected = page?.sections.find(section => section.id === selectedId) ?? null;
  const fields = selected ? itemFields(selected.type) : null;

  function commit(next: WebsiteDocument, selectId?: string) {
    setContent(next as WebsiteContent);
    if (selectId) setSelectedId(selectId);
    setDirty(true);
    setSaveState('idle');
    setError('');
  }

  function fail(reason: unknown, fallback: string) {
    setError(websiteError(reason, fallback));
  }

  function selectSection(sectionId: string) {
    setSelectedId(sectionId);
    setPane(current => (current === 'outline' ? 'edit' : current));
  }

  function dropAt(index: number) {
    const drag = dragRef.current;
    dragRef.current = null;
    setDropIndex(null);
    if (!drag || !page) return;
    try {
      if (drag.kind === 'library') {
        const result = insertSection(draft, page.slug, index, drag.type);
        commit(result.content, result.sectionId);
        setPane('edit');
      } else {
        commit(moveSection(draft, page.slug, drag.id, index), drag.id);
      }
      setAddMenuIndex(null);
    } catch (reason) {
      fail(reason, 'That section could not be placed.');
    }
  }

  function addHere(index: number, type: string) {
    if (!page) return;
    try {
      const result = insertSection(draft, page.slug, index, type);
      commit(result.content, result.sectionId);
      setAddMenuIndex(null);
      setPane('edit');
    } catch (reason) {
      fail(reason, 'That section could not be added.');
    }
  }

  function moveBy(sectionId: string, direction: number) {
    if (!page) return;
    try {
      commit(moveSectionBy(draft, page.slug, sectionId, direction), sectionId);
    } catch (reason) {
      fail(reason, 'That section could not be moved.');
    }
  }

  function onRemove(sectionId: string) {
    if (!page) return;
    try {
      const next = removeSection(draft, page.slug, sectionId);
      setContent(next as WebsiteContent);
      setSelectedId(current => (current === sectionId ? null : current));
      setDirty(true);
      setSaveState('idle');
      setError('');
    } catch (reason) {
      fail(reason, 'That section could not be removed.');
    }
  }

  function patch(sectionId: string, change: Partial<WebsiteSection>) {
    if (!page) return;
    try {
      commit(patchSection(draft, page.slug, sectionId, change), sectionId);
    } catch (reason) {
      fail(reason, 'That edit could not be applied.');
    }
  }

  function onApplyLook(lookId: string) {
    const replaceSections = window.confirm('This look updates the site colors. OK also replaces the home page sections with its starter stack. Cancel updates colors only.');
    try {
      const next = applyLook(draft, lookId, { replaceSections });
      commit(next);
      if (replaceSections) {
        setActiveSlug('home');
        setSelectedId(next.pages.find(item => item.slug === 'home')?.sections[0]?.id ?? null);
      }
    } catch (reason) {
      fail(reason, 'That look could not be applied.');
    }
  }

  async function onSave() {
    if (!page) return;
    const prepared = syncPlaceholders(structuredClone(draft));
    try {
      assertDraftReady(prepared);
    } catch (reason) {
      fail(reason, 'This draft could not be saved.');
      setSaveState('failed');
      return;
    }
    setSaveState('saving');
    setError('');
    try {
      const saved = await saveWebsiteDraft(accessToken, organizationId, {
        baseRevisionId: revisionId,
        content: prepared,
        clearUnfinished: (prepared.unfinished?.length ?? 0) === 0,
      });
      setContent((saved.content as WebsiteContent) ?? prepared);
      setRevisionId(saved.revisionId);
      setDirty(false);
      setSaveState('saved');
      try {
        await onSaved({ revisionId: saved.revisionId, content: saved.content ?? prepared });
      } catch {
        setError('Draft saved, but status could not be refreshed. Reload the page before publishing.');
      }
    } catch (reason) {
      setSaveState('failed');
      fail(reason, 'Draft could not be saved.');
    }
  }

  if (!page) return <p className="text-gray-300">Generate a draft before arranging sections.</p>;

  const outline = (
    <aside className="min-w-0 space-y-4 rounded-xl border border-gray-800 bg-[#0d1424] p-4">
      <div>
        <h3 className="text-sm font-semibold text-white">Pages</h3>
        <label className="mt-2 block text-sm text-gray-300">
          Editing page
          <select className="mt-1 min-h-11 w-full rounded-lg border border-gray-700 bg-[#0A0F1E] px-3" value={page.slug} onChange={event => { setActiveSlug(event.target.value); setSelectedId(null); setAddMenuIndex(null); }}>
            {draft.pages.map(item => <option key={item.slug} value={item.slug}>{item.title}</option>)}
          </select>
        </label>
      </div>
      <div>
        <h3 className="text-sm font-semibold text-white">Section outline</h3>
        <ol className="mt-2 space-y-2">
          {page.sections.map((section, index) => (
            <li key={section.id}>
              <button
                type="button"
                className={`flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border px-3 text-left text-sm ${section.id === selectedId ? 'border-[#7dd3f5] bg-[#2283B8]/20' : 'border-gray-700 bg-[#0A0F1E]'}`}
                onClick={() => selectSection(section.id)}
              >
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-white">{sectionLabel(section)}</span>
                  <span className="block text-xs text-gray-400">{libraryLabel(section.type)}{section.hidden ? ' · hidden' : ''}</span>
                </span>
                <span className="shrink-0 text-xs text-gray-500">{index + 1}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>
      <div>
        <h3 className="text-sm font-semibold text-white">Add section</h3>
        <p className="mt-1 text-xs text-gray-400">Pick a type to insert at the end, or use Add between sections in the preview.</p>
        <ul className="mt-3 space-y-2">
          {LIBRARY.map(entry => (
            <li key={entry.type}>
              <button
                type="button"
                draggable
                className="w-full cursor-grab rounded-lg border border-gray-700 bg-[#0A0F1E] px-3 py-3 text-left"
                onDragStart={event => {
                  dragRef.current = { kind: 'library', type: entry.type };
                  event.dataTransfer.setData('text/plain', entry.type);
                  event.dataTransfer.effectAllowed = 'copy';
                }}
                onDragEnd={() => { dragRef.current = null; setDropIndex(null); }}
                onClick={() => addHere(page.sections.length, entry.type)}
              >
                <span className="block text-sm font-semibold text-white">{entry.label}</span>
                <span className="mt-1 block text-xs text-gray-400">{entry.blurb}</span>
                <span className="mt-2 block rounded border border-dashed border-white/10 bg-black/20 px-2 py-2 text-[11px] leading-4 text-slate-400">
                  {entry.type === 'gallery' && 'Photo grid with captions'}
                  {entry.type === 'hero' && 'Large headline + button'}
                  {entry.type === 'services_list' && 'Two-column service cards'}
                  {entry.type === 'faq' && 'Expandable questions'}
                  {entry.type === 'steps' && 'Numbered steps'}
                  {entry.type === 'hours' && 'Day / hours rows'}
                  {entry.type === 'about' && 'Story block with optional photo'}
                  {entry.type === 'text' && 'Simple text block'}
                  {entry.type === 'contact_cta' && 'Closing prompt + button'}
                  {entry.type === 'contact_form' && 'Name, email, message form'}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </aside>
  );

  const editPanel = (
    <div className="min-w-0 space-y-4 rounded-xl border border-gray-800 bg-[#0d1424] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-white">Edit section</h3>
        <button type="button" className={controlClass} onClick={() => setBrandingOpen(current => !current)}>
          {brandingOpen ? 'Hide branding' : 'Site branding'}
        </button>
      </div>

      {brandingOpen && (
        <fieldset className="space-y-3 rounded-lg border border-gray-800 p-3">
          <legend className="px-1 text-sm font-semibold text-white">Site-wide branding</legend>
          <p className="text-xs text-gray-400">These colors, logo, and font apply across every section.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm text-gray-300">
              Accent color
              <input type="color" className="mt-1 h-11 w-full rounded-lg border border-gray-700 bg-[#0A0F1E] p-1" value={draft.theme?.primary || '#2283B8'} onChange={event => {
                try { commit(patchTheme(draft, { primary: event.target.value })); } catch (reason) { fail(reason, 'Brand color could not be updated.'); }
              }} />
            </label>
            <label className="block text-sm text-gray-300">
              Background color
              <input type="color" className="mt-1 h-11 w-full rounded-lg border border-gray-700 bg-[#0A0F1E] p-1" value={draft.theme?.secondary || '#0A0F1E'} onChange={event => {
                try { commit(patchTheme(draft, { secondary: event.target.value })); } catch (reason) { fail(reason, 'Brand color could not be updated.'); }
              }} />
            </label>
          </div>
          <label className="block text-sm text-gray-300">
            Typography
            <select className={fieldClass} value={draft.theme?.font || 'Source Sans 3'} onChange={event => {
              try { commit(patchTheme(draft, { font: event.target.value })); } catch (reason) { fail(reason, 'Font could not be updated.'); }
            }}>
              {FONT_OPTIONS.map(font => <option key={font.id} value={font.id}>{font.label}</option>)}
            </select>
          </label>
          <WebsiteMediaPicker
            organizationId={organizationId}
            label="Logo"
            kind="logo"
            value={draft.theme?.logoUrl || ''}
            onChange={url => {
              try { commit(patchTheme(draft, { logoUrl: url })); } catch (reason) { fail(reason, 'Logo could not be updated.'); }
            }}
          />
          <div className="flex flex-wrap gap-2" aria-label="Starter looks">
            {LOOKS.map(look => (
              <button key={look.id} type="button" className={controlClass} onClick={() => onApplyLook(look.id)}>
                {look.label} look
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {!selected && (
        <p className="rounded-lg border border-dashed border-gray-700 p-4 text-sm text-gray-300">
          Select a section from the outline or preview to edit its headline, image, and button.
        </p>
      )}

      {selected && (
        <fieldset className="space-y-3">
          <legend className="text-sm font-semibold text-white">{sectionLabel(selected)}</legend>
          <label className="flex items-center gap-2 text-sm text-gray-300">
            <input type="checkbox" checked={selected.hidden === true} onChange={event => patch(selected.id, { hidden: event.target.checked })} />
            Hide section on the published site
          </label>
          <label className="block text-sm text-gray-300">
            Headline
            <input className={fieldClass} value={selected.title || ''} placeholder="Add a clear headline" onChange={event => patch(selected.id, { title: event.target.value })} />
          </label>
          {(selected.type === 'hero' || selected.type === 'about') && (
            <WebsiteMediaPicker
              organizationId={organizationId}
              label={selected.type === 'hero' ? 'Hero image' : 'About image'}
              value={selected.imageUrl || ''}
              onChange={url => patch(selected.id, { imageUrl: url })}
            />
          )}
          <label className="block text-sm text-gray-300">
            Supporting text
            <textarea className={`${fieldClass} min-h-28 py-3`} value={selected.body || ''} placeholder="Tell visitors what matters" onChange={event => patch(selected.id, { body: event.target.value })} />
          </label>
          {selected.type !== 'contact_form' && selected.type !== 'gallery' && selected.type !== 'services_list' && selected.type !== 'faq' && selected.type !== 'steps' && selected.type !== 'hours' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm text-gray-300">
                Button label
                <input className={fieldClass} value={selected.ctaLabel || ''} placeholder="Book a consult" onChange={event => patch(selected.id, { ctaLabel: event.target.value })} />
              </label>
              <label className="block text-sm text-gray-300">
                Button link
                <input
                  className={fieldClass}
                  value={selected.ctaHref || ''}
                  placeholder={bookingPath || '/contact'}
                  onChange={event => patch(selected.id, { ctaHref: event.target.value })}
                />
              </label>
            </div>
          )}
          {(selected.type === 'hero' || selected.type === 'contact_cta') && (
            <div className="rounded-lg border border-gray-800 bg-black/20 p-3 text-sm text-gray-300">
              {bookingPath ? (
                <p>
                  Booking is on. Use <code className="text-[#7dd3f5]">{bookingPath}</code> for Book Now, or choose Contact.
                  <button type="button" className={`${controlClass} ml-2`} onClick={() => patch(selected.id, { ctaHref: bookingPath, ctaLabel: selected.ctaLabel || 'Book a consult' })}>
                    Use booking URL
                  </button>
                </p>
              ) : (
                <p>
                  Booking page is off, so Book buttons go to Contact until you publish booking.
                  {' '}<Link className="text-[#7dd3f5] underline" to="/crm/booking">Open booking setup</Link>
                </p>
              )}
            </div>
          )}
          {fields && (
            <div className="space-y-3">
              <p className="text-sm font-semibold text-white">{selected.type === 'gallery' ? 'Portfolio photos' : 'Items'}</p>
              {(selected.items ?? []).length === 0 && (
                <p className="text-sm text-gray-400">Nothing here yet. Add the first {fields.name.toLowerCase()}.</p>
              )}
              {(selected.items ?? []).map((item, itemIndex) => (
                <div key={item.key || `${selected.id}-${itemIndex}`} className="rounded-lg border border-gray-800 p-3">
                  <label className="block text-sm text-gray-300">
                    {fields.name}
                    <input className={fieldClass} value={item.name} onChange={event => {
                      const items = (selected.items ?? []).map((entry, index) => index === itemIndex ? { ...entry, name: event.target.value } : entry);
                      patch(selected.id, { items });
                    }} />
                  </label>
                  {selected.type === 'gallery' && (
                    <div className="mt-3">
                      <WebsiteMediaPicker
                        organizationId={organizationId}
                        label="Photo"
                        value={item.imageUrl || ''}
                        onChange={url => {
                          const items = (selected.items ?? []).map((entry, index) => index === itemIndex ? { ...entry, imageUrl: url } : entry);
                          patch(selected.id, { items });
                        }}
                      />
                    </div>
                  )}
                  <label className="mt-3 block text-sm text-gray-300">
                    {fields.description}
                    <textarea className={`${fieldClass} min-h-20 py-3`} value={item.description || ''} onChange={event => {
                      const items = (selected.items ?? []).map((entry, index) => index === itemIndex ? { ...entry, description: event.target.value } : entry);
                      patch(selected.id, { items });
                    }} />
                  </label>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" className={controlClass} disabled={itemIndex === 0} onClick={() => {
                      try { commit(moveItem(draft, page.slug, selected.id, itemIndex, itemIndex - 1), selected.id); } catch (reason) { fail(reason, 'Could not reorder.'); }
                    }}>Move up</button>
                    <button type="button" className={controlClass} disabled={itemIndex >= (selected.items?.length ?? 0) - 1} onClick={() => {
                      try { commit(moveItem(draft, page.slug, selected.id, itemIndex, itemIndex + 1), selected.id); } catch (reason) { fail(reason, 'Could not reorder.'); }
                    }}>Move down</button>
                    <button type="button" className={controlClass} onClick={() => {
                      const items = (selected.items ?? []).filter((_, index) => index !== itemIndex);
                      patch(selected.id, { items });
                    }}>
                      Remove
                    </button>
                  </div>
                </div>
              ))}
              <button type="button" className={controlClass} disabled={(selected.items?.length ?? 0) >= 12} onClick={() => {
                const items = [...(selected.items ?? []), blankItem(selected.type, (selected.items?.length ?? 0) + 1)];
                patch(selected.id, { items });
              }}>
                {fields.add}
              </button>
            </div>
          )}
        </fieldset>
      )}
    </div>
  );

  const preview = (
    <div ref={previewRef} className="min-w-0 space-y-4">
      <WebsiteRenderer
        content={content}
        activeSlug={page.slug}
        onNavigate={setActiveSlug}
        bookingPath={bookingPath}
        viewport={viewport}
        betweenSections={index => (
          <div
            className="relative px-4 py-2"
            onDragOver={event => {
              event.preventDefault();
              event.dataTransfer.dropEffect = dragRef.current?.kind === 'section' ? 'move' : 'copy';
              setDropIndex(index);
            }}
            onDrop={event => {
              event.preventDefault();
              dropAt(index);
            }}
          >
            <div className={`mx-2 h-1 rounded ${dropIndex === index ? 'bg-[#7dd3f5]' : 'bg-transparent'}`} />
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button type="button" className={controlClass} onClick={() => setAddMenuIndex(addMenuIndex === index ? null : index)}>
                Add section here
              </button>
              {addMenuIndex === index && LIBRARY.map(entry => (
                <button key={entry.type} type="button" className={controlClass} onClick={() => addHere(index, entry.type)}>
                  {entry.label}
                </button>
              ))}
            </div>
          </div>
        )}
        frameSection={(section, index, node) => (
          <div
            data-section-id={section.id}
            className={section.id === selectedId ? 'ring-2 ring-inset ring-[#7dd3f5]' : undefined}
            onClick={() => selectSection(section.id)}
          >
            <div className="flex flex-wrap items-center gap-2 px-3 py-2">
              <button
                type="button"
                draggable
                className={`${controlClass} cursor-grab`}
                aria-label={`Drag ${sectionLabel(section)}`}
                onDragStart={event => {
                  dragRef.current = { kind: 'section', id: section.id };
                  event.dataTransfer.setData('text/plain', section.id);
                  event.dataTransfer.effectAllowed = 'move';
                }}
                onDragEnd={() => { dragRef.current = null; setDropIndex(null); }}
              >
                Drag
              </button>
              <button type="button" className={controlClass} aria-label={`Move ${sectionLabel(section)} up`} disabled={index === 0} onClick={event => { event.stopPropagation(); moveBy(section.id, -1); }}>
                Move up
              </button>
              <button type="button" className={controlClass} aria-label={`Move ${sectionLabel(section)} down`} disabled={index === page.sections.length - 1} onClick={event => { event.stopPropagation(); moveBy(section.id, 1); }}>
                Move down
              </button>
              <button type="button" className={controlClass} onClick={event => { event.stopPropagation(); onRemove(section.id); }}>
                Remove
              </button>
            </div>
            {section.hidden ? <p className="px-6 py-4 text-sm text-slate-400">Hidden on the site.</p> : node}
          </div>
        )}
      />
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">Arrange sections</h2>
          <p className="mt-1 max-w-2xl text-sm text-gray-300">Select a section to edit it. Drag to reorder on desktop, or use Move up / Move down anywhere.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={`rounded-lg px-3 py-2 text-sm ${viewport === 'desktop' ? 'bg-[#2283B8]' : 'border border-gray-700'}`} onClick={() => onViewport('desktop')}>Desktop</button>
          <button type="button" className={`rounded-lg px-3 py-2 text-sm ${viewport === 'mobile' ? 'bg-[#2283B8]' : 'border border-gray-700'}`} onClick={() => onViewport('mobile')}>Mobile</button>
        </div>
      </div>

      <p className="text-sm text-gray-400" role="status">
        {saveState === 'saving' && 'Saving…'}
        {saveState === 'saved' && 'Saved. Draft persists after refresh.'}
        {saveState === 'failed' && 'Save failed. Your edits are still here — fix the issue and retry.'}
        {saveState === 'idle' && (dirty ? 'Unsaved changes' : 'No unsaved changes')}
      </p>
      {error && <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">{error}</p>}

      <div className="flex gap-2 lg:hidden" role="tablist" aria-label="Website editor views">
        <button type="button" className={tabClass(pane === 'outline')} onClick={() => setPane('outline')}>Outline</button>
        <button type="button" className={tabClass(pane === 'preview')} onClick={() => setPane('preview')}>Preview</button>
        <button type="button" className={tabClass(pane === 'edit')} onClick={() => setPane('edit')}>Edit</button>
      </div>

      <div className="lg:hidden">
        {pane === 'outline' && outline}
        {pane === 'preview' && preview}
        {pane === 'edit' && editPanel}
      </div>

      <div className="hidden min-w-0 gap-6 lg:grid lg:grid-cols-[16rem_minmax(0,1fr)_20rem]">
        {outline}
        {preview}
        {editPanel}
      </div>

      <button type="button" disabled={saveState === 'saving' || !dirty} className="min-h-11 rounded-lg bg-[#2283B8] px-4 font-semibold disabled:opacity-50" onClick={() => { void onSave(); }}>
        {saveState === 'saving' ? 'Saving…' : saveState === 'failed' ? 'Retry save' : 'Save draft'}
      </button>
    </div>
  );
}
