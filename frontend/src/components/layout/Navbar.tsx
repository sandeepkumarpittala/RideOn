import { useEffect, useRef, useState } from 'react';

import {
  Link,
  NavLink,
  useNavigate,
} from 'react-router-dom';

import { Ticket,
  Bike,
  Menu,
  X,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  User,
} from 'lucide-react';

import { cn } from '../../utils/cn';
import { useAuth } from '../../hooks/useAuth';

const navigationLinks = [
  { label: 'Home', path: '/' },
  { label: 'Find a ride', path: '/rides/find' },
  { label: 'Offer a ride', path: '/rides/offer' },
];

export default function Navbar() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const [isAccountOpen, setIsAccountOpen] =
    useState(false);

  const accountRef = useRef<HTMLDivElement>(null);

  const navigate = useNavigate();

  const {
    user,
    isAuthenticated,
    isLoading,
    logout,
  } = useAuth();

  const firstName =
    user?.name.trim().split(/\s+/)[0] || 'Rider';

  const initials =
    user?.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((name) => name.charAt(0))
      .join('')
      .toUpperCase() || 'R';

  // Close navigation menus
  function closeMenu() {
    setIsMenuOpen(false);
    setIsAccountOpen(false);
  }

  // Handle user logout
  function handleLogout() {
    logout();
    closeMenu();

    navigate('/login', {
      replace: true,
    });
  }

  // Close account dropdown when clicking outside
  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        accountRef.current &&
        !accountRef.current.contains(
          event.target as Node,
        )
      ) {
        setIsAccountOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsAccountOpen(false);
        setIsMenuOpen(false);
      }
    }

    document.addEventListener(
      'mousedown',
      handleOutsideClick,
    );

    document.addEventListener(
      'keydown',
      handleEscape,
    );

    return () => {
      document.removeEventListener(
        'mousedown',
        handleOutsideClick,
      );

      document.removeEventListener(
        'keydown',
        handleEscape,
      );
    };
  }, []);

  return (
    <header className="sticky top-0 z-50 border-b border-slate-200 bg-white">

      <nav
        aria-label="Main navigation"
        className="mx-auto flex h-18 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8"
      >

        {/* Brand logo */}
        <Link
          to="/"
          onClick={closeMenu}
          className="flex items-center gap-2.5"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white">
            <Bike
              className="h-6 w-6"
              aria-hidden="true"
            />
          </span>

          <span className="text-2xl font-bold tracking-tight text-primary">
            Ride On
          </span>
        </Link>

        {/* Desktop navigation */}
        <div className="hidden items-center gap-8 md:flex">

          {navigationLinks.map((link) => (
            <NavLink
              key={link.path}
              to={link.path}
              end={link.path === '/'}
              onClick={closeMenu}
              className={({ isActive }) =>
                cn(
                  'text-sm font-medium transition-colors',
                  isActive
                    ? 'text-primary'
                    : 'text-slate-600 hover:text-primary',
                )
              }
            >
              {link.label}
            </NavLink>
          ))}

        </div>

        {/* Desktop authentication */}
        <div className="hidden items-center gap-4 md:flex">

          {isLoading ? (
            <div
              role="status"
              aria-label="Loading account"
              className="h-10 w-28 animate-pulse rounded-lg bg-slate-100"
            />
          ) : isAuthenticated && user ? (

            <div
              ref={accountRef}
              className="relative"
            >

              {/* Account dropdown button */}
              <button
                type="button"
                aria-label="Account options"
                aria-expanded={isAccountOpen}
                aria-controls="account-dropdown"
                onClick={() =>
                  setIsAccountOpen(
                    (previous) => !previous,
                  )
                }
                className="flex items-center gap-2.5 rounded-xl px-3 py-2 transition-colors hover:bg-slate-50"
              >

                {/* User avatar */}
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-light text-sm font-bold text-primary">
                  {initials}
                </span>

                {/* User first name */}
                <span className="max-w-28 truncate text-sm font-semibold text-heading">
                  {firstName}
                </span>

                <ChevronDown
                  className={cn(
                    'h-4 w-4 text-slate-500 transition-transform',
                    isAccountOpen && 'rotate-180',
                  )}
                />

              </button>

              {/* Account dropdown */}
              {isAccountOpen && (
                <div
                  id="account-dropdown"
                  className="absolute right-0 top-full mt-3 w-64 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
                >

                  {/* Account information */}
                  <div className="border-b border-slate-200 px-4 py-4">

                    <p className="text-xs font-medium text-muted">
                      Signed in as
                    </p>

                    <p className="mt-1 truncate text-sm font-semibold text-heading">
                      {user.name}
                    </p>

                    <p className="mt-1 truncate text-xs text-muted">
                      {user.email}
                    </p>

                  </div>

                  {/* Account navigation */}
                  <div className="p-2">

                    {user.role === 'admin' && (
                      <NavLink
                        to="/admin"
                        onClick={closeMenu}
                        className="flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-semibold text-primary hover:bg-primary-light"
                      >
                        <LayoutDashboard className="h-4 w-4" />
                        Admin Dashboard
                      </NavLink>
                    )}

                    {/* Dashboard */}
                    <NavLink
                      to="/dashboard"
                      onClick={closeMenu}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors',
                          isActive
                            ? 'bg-primary-light text-primary'
                            : 'text-slate-700 hover:bg-primary-light hover:text-primary',
                        )
                      }
                    >
                      <LayoutDashboard className="h-4 w-4" />
                      Dashboard
                    </NavLink>

                    {/* My Profile */}
                    <NavLink
                      to="/profile"
                      onClick={closeMenu}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors',
                          isActive
                            ? 'bg-primary-light text-primary'
                            : 'text-slate-700 hover:bg-primary-light hover:text-primary',
                        )
                      }
                    >
                      <User className="h-4 w-4" />
                      My Profile
                    </NavLink>
                    {/* My Vehicles */}
<NavLink
  to="/vehicles"
  onClick={closeMenu}
  className={({ isActive }) =>
    cn(
      'flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors',
      isActive
        ? 'bg-primary-light text-primary'
        : 'text-slate-700 hover:bg-primary-light hover:text-primary',
    )
  }
>
  <Bike className="h-4 w-4" />
  My Vehicles
</NavLink>

<NavLink
  to="/rides/my"
  onClick={closeMenu}
  className={({ isActive }) =>
    cn(
      'flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors',
      isActive
        ? 'bg-primary-light text-primary'
        : 'text-slate-700 hover:bg-primary-light hover:text-primary',
    )
  }
>
  <Bike className="h-4 w-4" />
  My Rides
</NavLink>

<NavLink
  to="/bookings/my"
  onClick={closeMenu}
  className={({ isActive }) =>
    cn(
      'flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors',
      isActive
        ? 'bg-primary-light text-primary'
        : 'text-slate-700 hover:bg-primary-light hover:text-primary',
    )
  }
>
  <Ticket className="h-4 w-4" />
  My Bookings
</NavLink>

<NavLink
  to="/bookings/driver"
  onClick={closeMenu}
  className={({ isActive }) =>
    cn(
      'flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-colors',
      isActive
        ? 'bg-primary-light text-primary'
        : 'text-slate-700 hover:bg-primary-light hover:text-primary',
    )
  }
>
  <Ticket className="h-4 w-4" />
  Driver Bookings
</NavLink>

                  </div>

                  {/* Logout */}
                  <div className="border-t border-slate-200 p-2">

                    <button
                      type="button"
                      onClick={handleLogout}
                      className="flex w-full items-center gap-3 rounded-lg px-3 py-3 text-left text-sm font-medium text-red-600 hover:bg-red-50"
                    >
                      <LogOut className="h-4 w-4" />
                      Log out
                    </button>

                  </div>

                </div>
              )}

            </div>

          ) : (

            /* Guest authentication buttons */
            <>

              <Link
                to="/login"
                onClick={closeMenu}
                className="text-sm font-medium text-slate-700 hover:text-primary"
              >
                Log in
              </Link>

              <Link
                to="/register"
                onClick={closeMenu}
                className="rounded-lg bg-primary px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-dark"
              >
                Sign up
              </Link>

            </>

          )}

        </div>

        {/* Mobile menu toggle */}
        <button
          type="button"
          aria-label={
            isMenuOpen ? 'Close menu' : 'Open menu'
          }
          aria-expanded={isMenuOpen}
          aria-controls="mobile-navigation"
          onClick={() =>
            setIsMenuOpen((previous) => !previous)
          }
          className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 md:hidden"
        >

          {isMenuOpen ? (
            <X className="h-6 w-6" />
          ) : (
            <Menu className="h-6 w-6" />
          )}

        </button>

      </nav>

      {/* Mobile navigation */}
      <div
        id="mobile-navigation"
        hidden={!isMenuOpen}
        className="border-t border-slate-200 bg-white px-4 py-4 md:hidden"
      >

        <div className="flex flex-col gap-2">

          {/* Main navigation links */}
          {navigationLinks.map((link) => (
            <NavLink
              key={link.path}
              to={link.path}
              end={link.path === '/'}
              onClick={closeMenu}
              className={({ isActive }) =>
                cn(
                  'rounded-lg px-4 py-3 text-sm font-medium',
                  isActive
                    ? 'bg-primary-light text-primary'
                    : 'text-slate-600 hover:bg-slate-50',
                )
              }
            >
              {link.label}
            </NavLink>
          ))}

          <div className="my-2 border-t border-slate-200" />

          {/* Mobile authentication */}
          {isLoading ? (

            <p
              role="status"
              className="px-4 py-3 text-sm text-muted"
            >
              Loading account...
            </p>

          ) : isAuthenticated && user ? (

            <>

              {/* Mobile account details */}
              <div className="mb-2 flex items-center gap-3 rounded-xl bg-primary-light p-4">

                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary font-bold text-white">
                  {initials}
                </span>

                <div className="min-w-0">

                  <p className="truncate text-sm font-semibold text-heading">
                    {user.name}
                  </p>

                  <p className="truncate text-xs text-muted">
                    {user.email}
                  </p>

                </div>

              </div>

              {user.role === 'admin' && (
                <NavLink
                  to="/admin"
                  onClick={closeMenu}
                  className="flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-semibold text-primary hover:bg-primary-light"
                >
                  <LayoutDashboard className="h-5 w-5" />
                  Admin Dashboard
                </NavLink>
              )}

              {/* Mobile dashboard */}
              <NavLink
                to="/dashboard"
                onClick={closeMenu}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium',
                    isActive
                      ? 'bg-primary-light text-primary'
                      : 'text-slate-700 hover:bg-slate-50',
                  )
                }
              >
                <LayoutDashboard className="h-5 w-5" />
                Dashboard
              </NavLink>

              {/* Mobile My Profile */}
              <NavLink
                to="/profile"
                onClick={closeMenu}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium',
                    isActive
                      ? 'bg-primary-light text-primary'
                      : 'text-slate-700 hover:bg-slate-50',
                  )
                }
              >
                <User className="h-5 w-5" />
                My Profile
              </NavLink>
              {/* Mobile My Vehicles */}
<NavLink
  to="/vehicles"
  onClick={closeMenu}
  className={({ isActive }) =>
    cn(
      'flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium',
      isActive
        ? 'bg-primary-light text-primary'
        : 'text-slate-700 hover:bg-slate-50',
    )
  }
>
  <Bike className="h-5 w-5" />
  My Vehicles
</NavLink>

<NavLink
  to="/rides/my"
  onClick={closeMenu}
  className={({ isActive }) =>
    cn(
      'flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium',
      isActive
        ? 'bg-primary-light text-primary'
        : 'text-slate-700 hover:bg-slate-50',
    )
  }
>
  <Bike className="h-5 w-5" />
  My Rides
</NavLink>

<NavLink
  to="/bookings/my"
  onClick={closeMenu}
  className={({ isActive }) =>
    cn(
      'flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium',
      isActive
        ? 'bg-primary-light text-primary'
        : 'text-slate-700 hover:bg-slate-50',
    )
  }
>
  <Ticket className="h-5 w-5" />
  My Bookings
</NavLink>

<NavLink
  to="/bookings/driver"
  onClick={closeMenu}
  className={({ isActive }) =>
    cn(
      'flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium',
      isActive
        ? 'bg-primary-light text-primary'
        : 'text-slate-700 hover:bg-slate-50',
    )
  }
>
  <Ticket className="h-5 w-5" />
  Driver Bookings
</NavLink>
              {/* Mobile logout */}
              <button
                type="button"
                onClick={handleLogout}
                className="flex items-center gap-3 rounded-lg px-4 py-3 text-left text-sm font-medium text-red-600 hover:bg-red-50"
              >
                <LogOut className="h-5 w-5" />
                Log out
              </button>

            </>

          ) : (

            <>

              {/* Mobile login */}
              <Link
                to="/login"
                onClick={closeMenu}
                className="flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <User className="h-5 w-5" />
                Log in
              </Link>

              {/* Mobile registration */}
              <Link
                to="/register"
                onClick={closeMenu}
                className="rounded-lg bg-primary px-4 py-3 text-center text-sm font-semibold text-white hover:bg-primary-dark"
              >
                Sign up
              </Link>

            </>

          )}

        </div>

      </div>

    </header>
  );
}