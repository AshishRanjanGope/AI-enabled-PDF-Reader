import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export interface Folder { id: string; name: string; parent: string }
export type View = 'small' | 'names' | 'large' | 'details';
interface LibraryState {
  folders: Folder[];
  locations: Record<string, string>;
  names: Record<string, string>;
  current: string;
  view: View;
}

export const useLibrary = create<LibraryState>()(persist<LibraryState>(() => ({
  folders: [], locations: {}, names: {}, current: '', view: 'small',
}), { name: 'smartpdf-library-v1' }));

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
