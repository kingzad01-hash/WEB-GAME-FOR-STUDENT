import React, { useMemo } from 'react';
import { Flame, ShieldCheck, Trophy, UserRound, WifiOff } from 'lucide-react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useAdmin } from '../hooks/useAdmin';
import { getTravelerRank } from '../lib/progression';
import { TravelerAvatarSvg } from './TravelerAvatarSvg';

const BASE_NAV_ITEMS = [
  { to: '/', label: 'Api Unggun', shortLabel: 'Api Unggun', icon: Flame },
  {
    to: '/daftar-pengelana',
    label: 'Daftar Pengelana',
    shortLabel: 'Pengelana',
    icon: Trophy,
  },
  { to: '/profil', label: 'Profil', shortLabel: 'Profil', icon: UserRound },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { userProfile, isOffline } = useAuth();
  const { isAdmin } = useAdmin();
  const navigate = useNavigate();
  const location = useLocation();
  const rank = getTravelerRank(userProfile?.level ?? 1);
  const travelerName = userProfile?.username || 'Pengelana';
  const isAdminRoute = location.pathname.startsWith('/admin');

  const navItems = useMemo(() => {
    if (!isAdmin) return BASE_NAV_ITEMS;
    return [
      ...BASE_NAV_ITEMS,
      {
        to: '/admin',
        label: 'Admin',
        shortLabel: 'Admin',
        icon: ShieldCheck,
      },
    ];
  }, [isAdmin]);

  return (
    <div className="relative z-10 min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 h-13 md:h-16 bg-[#F6EFE0]/90 backdrop-blur-md border-b border-[#2E3A40]/10">
        <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-6">
          <NavLink
            to="/"
            className="font-display text-lg sm:text-xl font-semibold text-[#2E3A40] whitespace-nowrap shrink-0"
          >
            Yura no Mitsuba
          </NavLink>

          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#5A6A72]"
          >
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'text-[#2E3A40] border-[#43684B] font-semibold'
                      : 'border-transparent hover:text-[#2E3A40]'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {userProfile && (
            <button
              type="button"
              onClick={() => navigate(isAdminRoute ? '/' : '/profil')}
              className="min-h-[44px] px-2.5 py-1 rounded-xl hover:bg-[#2E3A40]/5 flex items-center gap-2 transition-colors shrink-0 cursor-pointer"
              aria-label={
                isAdminRoute
                  ? 'Kembali ke Api Unggun'
                  : `Buka profil ${travelerName}`
              }
            >
              <TravelerAvatarSvg
                avatarId={userProfile.avatarId}
                className="w-8 h-8 shrink-0"
              />
              <span className="text-xs font-medium text-[#2E3A40] max-w-[160px] truncate whitespace-nowrap">
                {isAdminRoute ? 'Ke Api Unggun' : `${travelerName} · ${rank.title}`}
              </span>
            </button>
          )}
        </div>
      </header>

      {isOffline && (
        <div
          role="status"
          className="bg-[#E8C872]/35 border-b border-[#B88C28]/25 px-4 py-2 text-xs text-[#2E3A40] flex items-center justify-center gap-2"
        >
          <WifiOff className="w-3.5 h-3.5 text-[#B88C28] shrink-0" />
          <span>Mode luring: beberapa perubahan menunggu koneksi internet.</span>
        </div>
      )}

      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:py-8">
        {children}
      </main>

      {!isAdminRoute && (
        <nav
          aria-label="Navigasi bawah"
          className={`md:hidden fixed bottom-0 left-0 right-0 z-30 h-[60px] bg-[#FBF7EE]/95 backdrop-blur-md border-t border-[#2E3A40]/12 grid ${
            navItems.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
          } items-center px-3`}
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors whitespace-nowrap ${
                    isActive
                      ? 'text-[#43684B] font-semibold'
                      : 'text-[#5A6A72] hover:text-[#2E3A40]'
                  }`
                }
              >
                <Icon className="w-5 h-5" />
                <span className="text-[11px] leading-none">
                  {item.shortLabel}
                </span>
              </NavLink>
            );
          })}
        </nav>
      )}
    </div>
  );
}
