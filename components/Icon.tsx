// Line icons for menus, tiles and calendar entries. Drawn here so no icon library is needed.
const PATHS: Record<string, string> = {
  Home: 'M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z',
  Calendar: 'M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zM4 10h16M8 3v4M16 3v4',
  Studio: 'M12 3l2 5.5L19.5 10 14 12l-2 5.5L10 12l-5.5-2L10 8.500zM18.500 16v5M16 18.500h5',
  Chat: 'M4 5h16v11H10l-5 4v-4H4z',
  'Brand DNA': 'M12 3a9 9 0 1 0 0 18c2 0 1-2 2-3s7 1 7-6c0-5-4-9-9-9zM8 11h.01M11 7.500h.01M15.500 8.500h.01',
  Accounts: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM3 20a6 6 0 0 1 12 0M16 4.500a3.500 3.500 0 0 1 0 6.500M17 14.500a6 6 0 0 1 4 5.500',
  'Business & keywords': 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  'Campaign packs': 'M12 3 4 7v10l8 4 8-4V7zM4 7l8 4 8-4M12 11v10',
  Settings: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  'Plan & credits': 'M3 7h18v11H3zM3 11h18M7 15h4',
  linkedin: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8 10v6M8 7.500h.01M12 16v-6M12 13c0-4 5-4 5 0v3',
  instagram: 'M8 4h8a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4zM12 15.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM16.500 7.500h.01',
  facebook: 'M7 11v9H4v-9zM7 11l4-7c2 0 2.500 1.500 2 3.500L12.500 10H19a1.500 1.500 0 0 1 1.500 2l-2 7a1.500 1.500 0 0 1-1.500 1H7',
  festival: 'M12 3c3 4 3 5.500 0 8-3-2.500-3-4 0-8zM3 13h18c-1 5-5 7-9 7s-8-2-9-7z',
  reel: 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM10 9l5 3-5 3z',
  whatsapp: 'M12 4a8 8 0 0 0-7 12l-1 4 4-1a8 8 0 1 0 4-15zM9 12h.01M12 12h.01M15 12h.01',
  email: 'M4 6h16v12H4zM4 7l8 6 8-6',
  ad: 'M4 10v4h3l8 4V6l-8 4zM18.500 9a4 4 0 0 1 0 6',
  plan: 'M5 5h14v15H5zM5 10h14M9 14h2M13 14h2M9 17h2',
  blog: 'M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7',
};

export default function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden focusable="false">
      <path d={PATHS[name] ?? PATHS.blog} />
    </svg>
  );
}
