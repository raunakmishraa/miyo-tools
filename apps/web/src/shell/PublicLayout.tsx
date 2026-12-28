import { Outlet } from 'react-router-dom';
import { Footer } from './Footer';
import { Header } from './Header';
export function PublicLayout() {
  return (
    <div className="min-h-svh flex flex-col bg-[var(--color-canvas)] text-[var(--color-text-primary)]">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>

      <Header />
      <main id="main-content" className="flex-1">
        <Outlet />
      </main>

      <Footer />
    </div>
  );
}
