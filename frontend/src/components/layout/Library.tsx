import { useRef, useState } from 'react';
import { ArrowUp, ChevronRight, Ellipsis, FileText, FolderClosed, FolderPlus, Search, Upload, X } from 'lucide-react';
import { useDocumentStore } from '../../stores/useDocumentStore';
import { folderPath, placeDocument, useLibrary } from '../../stores/useLibrary';
import type { Folder, View } from '../../stores/useLibrary';
import type { DocumentItem } from '../../types';

type Entry = Folder & { doc?: DocumentItem };
const views: Record<View, string> = {
  small: 'Small icons', names: 'Name only', large: 'Large icons', details: 'Details',
};
const root = { id: '', name: 'My files', parent: '' };

export function Library() {
  const { documents, currentDocument, loading, error, uploadFile, uploading, uploadProgress, selectDocument, deleteDocument } = useDocumentStore();
  const { folders, locations, names, current, view } = useLibrary();
  const [query, setQuery] = useState('');
  const [dragging, setDragging] = useState(false);
  const [editing, setEditing] = useState<Entry | null>(null);
  const [warning, setWarning] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const path = [root, ...folderPath(current, folders)];
  const files: Entry[] = documents.map(doc => ({
    id: doc.id, parent: locations[doc.id] || '', name: names[doc.id] || doc.title || doc.file_name, doc,
  }));
  const entries: Entry[] = [...folders, ...files];
  const counts = new Map<string, number>();
  for (const entry of entries) counts.set(entry.parent, (counts.get(entry.parent) || 0) + 1);
  const term = query.trim().toLowerCase();
  const visible = entries.filter(item => term
    ? [item.name, item.doc?.file_name].some(name => name?.toLowerCase().includes(term))
    : item.parent === current
  ).sort((a, b) => Number(!!a.doc) - Number(!!b.doc) || a.name.localeCompare(b.name, undefined, { numeric: true }));
  const fullPath = (id: string) => [root, ...folderPath(id, folders)].map(f => f.name).join(' / ');
  const open = (id: string) => {
    useLibrary.setState({ current: id });
    setQuery('');
  };
  const upload = async (list: FileList | null) => {
    if (!list || uploading) return;
    for (const file of Array.from(list)) {
      try {
        const doc = await uploadFile(file);
        placeDocument(doc.id, current);
        setQuery('');
      } catch { break; } // The document store displays the upload error.
    }
    if (input.current) input.current.value = '';
  };
  const edit = (item: Entry) => {
    setWarning('');
    setEditing(item);
    dialog.current?.showModal();
  };
  const save = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editing) return;
    const data = new FormData(e.currentTarget);
    const name = String(data.get('name')).trim();
    const parent = String(data.get('parent'));
    if (!name) return setWarning('Enter a name.');
    if (editing.doc) {
      placeDocument(editing.id, parent, name);
    } else {
      if (folders.some(f => f.id !== editing.id && f.parent === parent && f.name.toLowerCase() === name.toLowerCase()))
        return setWarning('A folder with this name already exists here.');
      const folder = { id: editing.id || crypto.randomUUID(), name, parent };
      useLibrary.setState({ folders: [...folders.filter(f => f.id !== editing.id), folder] });
    }
    setQuery('');
    dialog.current?.close();
  };
  const remove = (item: Entry) => {
    if (!item.doc && entries.some(e => e.parent === item.id)) return setWarning('Move the contents out before deleting this folder.');
    if (!confirm('Delete “' + item.name + '”?')) return;
    if (item.doc) void deleteDocument(item.id);
    else useLibrary.setState({ folders: folders.filter(f => f.id !== item.id), current: path.includes(item) ? item.parent : current });
    dialog.current?.close();
  };

  return (
    <section className={'file-browser' + (dragging ? ' dropping' : '')}
      onDragOver={e => { e.preventDefault(); setDragging(true); }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false); }}
      onDrop={e => { e.preventDefault(); setDragging(false); void upload(e.dataTransfer.files); }}>
      <div className="file-actions">
        <input ref={input} type="file" accept=".pdf,application/pdf" multiple hidden onChange={e => void upload(e.target.files)} />
        <button className="add-pdf" disabled={uploading} title="Upload PDFs or drop them here" onClick={() => input.current?.click()}>
          <Upload size={15} /> {uploading ? uploadProgress + '%' : 'Upload'}
        </button>
        <button title="New folder" aria-label="New folder" onClick={() => edit({ id: '', name: '', parent: current })}><FolderPlus size={17} /></button>
        <select aria-label="Library view" value={view} onChange={e => useLibrary.setState({ view: e.target.value as View })}>
          {Object.entries(views).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </div>
      <label className="file-search"><Search size={14} /><input type="search" placeholder="Search all files and folders" value={query} onChange={e => setQuery(e.target.value)} /></label>
      <nav aria-label="Folder path" className="folder-path">
        {term ? <button onClick={() => setQuery('')}><X size={13} /> Results ({visible.length})</button> : <>
          {current && <button title="Up one folder" onClick={() => open(path[path.length - 1].parent)}><ArrowUp size={14} /></button>}
          {path.map(f => <button key={f.id} onClick={() => open(f.id)}>{f.id && <ChevronRight size={12} />}<span>{f.name}</span></button>)}
          <small>{visible.length}</small>
        </>}
      </nav>
      {error && <p role="alert">{error}</p>}
      {loading ? <p role="status">Loading library…</p> : !visible.length ?
        <p>{term ? 'No matching files or folders.' : 'Drop PDFs here or use Upload to add files.'}</p> :
        <ul className={'file-list view-' + view}>
          {visible.map(item => {
            const { id, name, doc } = item;
            const Icon = doc ? FileText : FolderClosed;
            const count = doc ? doc.page_count : counts.get(id) || 0;
            return <li key={id} aria-current={doc?.id === currentDocument?.id && !!doc}>
              <button className="file-open" title={name} onClick={() => doc ? selectDocument(doc) : open(id)}>
                {view !== 'names' && <Icon className={doc ? 'pdf-icon' : 'folder-icon'} size={view === 'large' ? 38 : 17} strokeWidth={1.6} />}
                <span>{name}{!doc && view === 'names' && '/'}
                  {term ? <small>{fullPath(item.parent)}</small> : view === 'details' &&
                    <small>{count} {doc ? 'page' : 'item'}{count === 1 ? '' : 's'}{doc && ' · ' + Math.ceil(doc.file_size / 1024) + ' KB'}</small>}
                </span>
              </button>
              <button className="file-more" title={'Manage ' + name} onClick={() => edit(item)}><Ellipsis size={15} /></button>
            </li>;
          })}
        </ul>}
      <dialog ref={dialog} className="file-dialog" onClose={() => setEditing(null)} aria-label="Organize library">
        {editing && <form onSubmit={save}>
          <h3>{!editing.id ? 'New folder' : editing.doc ? 'Manage PDF' : 'Manage folder'}</h3>
          <label>{editing.doc ? 'Display name' : 'Folder name'}<input autoFocus required name="name" defaultValue={editing.name} /></label>
          <label>Location<select aria-label="Location" name="parent" defaultValue={editing.parent}>
            {[root, ...folders].filter(f => !editing.id || !folderPath(f.id, folders).some(part => part.id === editing.id))
              .map(f => <option key={f.id} value={f.id}>{fullPath(f.id)}</option>)}
          </select></label>
          {warning && <p role="alert">{warning}</p>}
          <div className="file-actions">
            {editing.id && <button type="button" className="delete-entry" onClick={() => remove(editing)}>Delete</button>}
            <button type="button" onClick={() => dialog.current?.close()}>Cancel</button>
            <button className="add-pdf">{editing.id ? 'Save' : 'Create'}</button>
          </div>
        </form>}
      </dialog>
    </section>
  );
}
