// The sections on the Explore (home) page, in the order they appear. Used by the Explore dropdown.
// Each id must match an id on the page (components/home/HomeSections.tsx and app/home/HomeView.tsx).
export const HOME_SECTIONS: { id: string; label: string }[] = [
  { id: 'quiz', label: 'Take the quiz' },
  { id: 'routine-today', label: 'Your routine today' },
  { id: 'starter-routine', label: 'Start a simple routine' },
  { id: 'fill-routine', label: 'Fill your routine' },
  { id: 'recently-viewed', label: 'Recently viewed' },
  { id: 'top-matches', label: 'Top matches for you' },
  { id: 'trending', label: 'Trending on TikTok & YouTube' },
  { id: 'shop-by-category', label: 'Shop by category' },
  { id: 'spend-less', label: 'Spend less' },
  { id: 'under-15', label: 'Great under $15' },
  { id: 'award-winners', label: 'Award winners' },
  { id: 'worth-reading', label: 'Worth reading' },
];
