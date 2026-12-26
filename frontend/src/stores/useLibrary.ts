import { create } from 'zustand';
import { privateFetch } from '../services/session';

export interface Folder { id: string; name: string; parent: string }
export type View = 'small' | 'names' | 'large' | 'details';
export type SortKey = 'name' | 'date' | 'size' | 'pages';
export interface LibraryState {
  sort: SortKey;
  descending: boolean;
  folders: Folder[];
  locations: Record<string, string>;
  names: Record<string, string>;
  current: string;
  view: View;
}

export const useLibrary = create<LibraryState>()(() => ({
  folders: [], locations: {}, names: {}, current: '', view: 'small', sort: 'name', descending: false,
}));

let pending = Promise.resolve();
export function syncLibrary(initial: Partial<LibraryState>) {
  useLibrary.setState({ ...useLibrary.getInitialState(), ...initial }, true);
  return useLibrary.subscribe(state => {
    pending = pending.then(async () => {
      const response = await privateFetch('/api/auth/library', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(state),
      });
      if (!response.ok) throw new Error();
    }).catch(() => { window.dispatchEvent(new Event('library-save-error')); });
  });
}

export function finishLibraryWrites() {
  return pending;
}

export function folderPath(id: string, folders: Folder[]) {
  const path: Folder[] = [];
  let folder = folders.find(f => f.id === id);
  while (folder && !path.includes(folder)) {
    path.unshift(folder);
    const parent = folder.parent;
    folder = folders.find(f => f.id === parent);
  }
  return path;
}

export function placeDocument(id: string, parent: string, name?: string) {
  useLibrary.setState(state => ({
    locations: { ...state.locations, [id]: parent },
    names: name ? { ...state.names, [id]: name } : state.names,
  }));
}
