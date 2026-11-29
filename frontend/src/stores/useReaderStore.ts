import { create } from 'zustand';

export type LeftTab = 'library' | 'thumbnails' | 'outline' | 'bookmarks';
export type RightTab = 'chat' | 'explain' | 'summary' | 'questions' | 'notes';
export type FitMode = 'custom' | 'width' | 'page';

interface ReaderState {
  currentPage: number;
  totalPages: number;
  scale: number;
  rotation: number;
  fitMode: FitMode;

  leftSidebarOpen: boolean;
  leftSidebarTab: LeftTab;

  rightSidebarOpen: boolean;
  rightSidebarTab: RightTab;

  searchOpen: boolean;
  searchQuery: string;
  totalSearchMatches: number;
  currentSearchMatch: number;

  darkMode: boolean;
  selectedText: string;
  selectionCoords: { x: number; y: number } | null;

  setPage: (page: number) => void;
  nextPage: () => void;
  prevPage: () => void;
  setTotalPages: (total: number) => void;
  setScale: (scale: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  resetZoom: () => void;
  setRotation: (rotation: number) => void;
  rotateClockwise: () => void;
  setFitMode: (mode: FitMode) => void;

  toggleLeftSidebar: () => void;
  setLeftSidebarTab: (tab: LeftTab) => void;

  toggleRightSidebar: () => void;
  setRightSidebarTab: (tab: RightTab) => void;

  setSearchOpen: (open: boolean) => void;
  setSearchQuery: (query: string) => void;
  setSearchMatchInfo: (current: number, total: number) => void;

  toggleDarkMode: () => void;
  setSelectedText: (text: string, coords?: { x: number; y: number } | null) => void;
}

export const useReaderStore = create<ReaderState>((set, get) => ({
  currentPage: 1,
  totalPages: 1,
  scale: 1.0,
  rotation: 0,
  fitMode: 'custom',

  leftSidebarOpen: true,
  leftSidebarTab: 'library',

  rightSidebarOpen: true,
  rightSidebarTab: 'chat',

  searchOpen: false,
  searchQuery: '',
  totalSearchMatches: 0,
  currentSearchMatch: 0,

  darkMode: false,
  selectedText: '',
  selectionCoords: null,

  setPage: (page) => {
    const total = get().totalPages;
    const clamped = Math.max(1, Math.min(page, total || 1));
    set({ currentPage: clamped });
  },

  nextPage: () => {
    const { currentPage, totalPages } = get();
    if (currentPage < totalPages) {
      set({ currentPage: currentPage + 1 });
    }
  },

  prevPage: () => {
    const { currentPage } = get();
    if (currentPage > 1) {
      set({ currentPage: currentPage - 1 });
    }
  },

  setTotalPages: (total) => set({ totalPages: total }),

  setScale: (scale) => set({ scale: Math.max(0.4, Math.min(scale, 3.5)), fitMode: 'custom' }),

  zoomIn: () => {
    const current = get().scale;
    set({ scale: Math.min(3.5, Math.round((current + 0.15) * 100) / 100), fitMode: 'custom' });
  },

  zoomOut: () => {
    const current = get().scale;
    set({ scale: Math.max(0.4, Math.round((current - 0.15) * 100) / 100), fitMode: 'custom' });
  },

  resetZoom: () => set({ scale: 1.0, fitMode: 'custom' }),

  setRotation: (rotation) => set({ rotation: (rotation % 360 + 360) % 360 }),

  rotateClockwise: () => set((state) => ({ rotation: (state.rotation + 90) % 360 })),

  setFitMode: (mode) => set({ fitMode: mode }),

  toggleLeftSidebar: () => set((state) => ({ leftSidebarOpen: !state.leftSidebarOpen })),
  setLeftSidebarTab: (tab) => set({ leftSidebarTab: tab, leftSidebarOpen: true }),

  toggleRightSidebar: () => set((state) => ({ rightSidebarOpen: !state.rightSidebarOpen })),
  setRightSidebarTab: (tab) => set({ rightSidebarTab: tab, rightSidebarOpen: true }),

  setSearchOpen: (open) => set({ searchOpen: open, searchQuery: open ? get().searchQuery : '' }),
  setSearchQuery: (query) => set({ searchQuery: query }),
  setSearchMatchInfo: (current, total) => set({ currentSearchMatch: current, totalSearchMatches: total }),

  toggleDarkMode: () => {
    const next = !get().darkMode;
    set({ darkMode: next });
    if (next) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  },

  setSelectedText: (text, coords = null) => set({ selectedText: text, selectionCoords: coords }),
}));
