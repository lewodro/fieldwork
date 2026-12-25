import { createRoot } from 'react-dom/client';
import ThemeSlider from './ThemeSlider.jsx';
import CommandPalette from './CommandPalette.jsx';
import GalleryApp from './GalleryApp.jsx';

for (const slot of document.querySelectorAll('[data-fw-theme]')) {
  createRoot(slot).render(<ThemeSlider />);
}

const paletteRoot = document.getElementById('fw-cmd-root');
if (paletteRoot) createRoot(paletteRoot).render(<CommandPalette />);

const galleryRoot = document.getElementById('gallery-app');
if (galleryRoot) createRoot(galleryRoot).render(<GalleryApp />);
