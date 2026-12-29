import { Link, Outlet } from "react-router-dom";
import Logo from "./Logo";
import Navbar from "./Navbar";

export function Footer() {
  return (
    <footer className="mt-24 border-t border-sand-200 bg-sand-100/60">
      <div className="container-page flex flex-col items-start justify-between gap-6 py-10 sm:flex-row sm:items-center">
        <div>
          <Logo />
          <p className="mt-2 max-w-sm text-sm text-ink-muted">
            A marketplace for meditation, breathwork, sound healing and other practices that help you come home to yourself.
          </p>
        </div>
        <div className="flex gap-8 text-sm text-ink-muted">
          <Link to="/" className="hover:text-ink">Explore</Link>
          <Link to="/dashboard" className="hover:text-ink">My bookings</Link>
          <a href="/api/docs/" target="_blank" rel="noreferrer" className="hover:text-ink">API docs</a>
        </div>
      </div>
      <p className="container-page pb-8 text-xs text-ink-muted/80">© {new Date().getFullYear()} Ahoum · Built for the Ahoum SpiritualTech intern assignment.</p>
    </footer>
  );
}

export default function Layout() {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}
