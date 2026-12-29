import { Menu, X, LayoutDashboard, LogOut, Plus, User, Wand2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { useAuth } from "../context/AuthContext";
import Avatar from "./Avatar";
import Logo from "./Logo";

const navLink = ({ isActive }) =>
  `rounded-full px-3.5 py-2 text-sm font-medium transition ${
    isActive ? "bg-sand-100 text-ink" : "text-ink-muted hover:text-ink"
  }`;

export default function Navbar() {
  const { user, isCreator, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const onClick = (e) => menuRef.current && !menuRef.current.contains(e.target) && setMenu(false);
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  const handleLogout = async () => {
    await logout();
    toast.success("Signed out");
    navigate("/");
  };

  const links = (
    <>
      <NavLink to="/" className={navLink} end onClick={() => setOpen(false)}>
        Explore
      </NavLink>
      {user && (
        <NavLink to="/dashboard" className={navLink} onClick={() => setOpen(false)}>
          My bookings
        </NavLink>
      )}
      {isCreator && (
        <NavLink to="/creator" className={navLink} onClick={() => setOpen(false)}>
          Creator studio
        </NavLink>
      )}
    </>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-sand-200/80 bg-sand-50/85 backdrop-blur">
      <div className="container-page flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-6">
          <Logo />
          <nav className="hidden items-center gap-1 md:flex">{links}</nav>
        </div>

        <div className="flex items-center gap-2">
          {isCreator && (
            <Link to="/creator/sessions/new" className="btn-primary btn-sm hidden sm:inline-flex">
              <Plus className="h-4 w-4" /> Create session
            </Link>
          )}
          {user ? (
            <div className="relative" ref={menuRef}>
              <button
                onClick={() => setMenu((v) => !v)}
                className="flex items-center gap-2 rounded-full p-1 pr-3 transition hover:bg-sand-100"
                aria-haspopup="menu"
                aria-expanded={menu}
              >
                <Avatar src={user.avatar_url} name={user.display_name} size={34} />
                <span className="hidden max-w-[8rem] truncate text-sm font-medium sm:block">{user.display_name}</span>
              </button>
              {menu && (
                <div className="card absolute right-0 mt-2 w-60 animate-fadeUp overflow-hidden p-1.5" role="menu">
                  <div className="px-3 py-2">
                    <p className="truncate text-sm font-semibold">{user.display_name}</p>
                    <p className="truncate text-xs text-ink-muted">{user.email}</p>
                    <span className={`badge mt-2 ${isCreator ? "bg-saffron-50 text-saffron-600" : "bg-plum-100 text-plum-700"}`}>
                      {isCreator ? "Creator" : "User"}
                    </span>
                  </div>
                  <hr className="my-1.5 border-sand-200" />
                  <Link to="/dashboard" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-sand-100" onClick={() => setMenu(false)}>
                    <LayoutDashboard className="h-4 w-4 text-ink-muted" /> Dashboard
                  </Link>
                  <Link to="/dashboard?tab=profile" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-sand-100" onClick={() => setMenu(false)}>
                    <User className="h-4 w-4 text-ink-muted" /> Profile
                  </Link>
                  {isCreator && (
                    <Link to="/creator/sessions/new" className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm hover:bg-sand-100 sm:hidden" onClick={() => setMenu(false)}>
                      <Wand2 className="h-4 w-4 text-ink-muted" /> Create session
                    </Link>
                  )}
                  <button className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-red-600 hover:bg-red-50" onClick={handleLogout}>
                    <LogOut className="h-4 w-4" /> Sign out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link to="/login" className="btn-primary btn-sm sm:px-5 sm:py-2.5 sm:text-sm">
              Sign in
            </Link>
          )}
          <button className="grid h-10 w-10 place-items-center rounded-full hover:bg-sand-100 md:hidden" onClick={() => setOpen((v) => !v)} aria-label="Toggle menu">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {open && (
        <nav className="border-t border-sand-200 bg-sand-50 md:hidden">
          <div className="container-page flex flex-col gap-1 py-3">{links}</div>
        </nav>
      )}
    </header>
  );
}
