import { ChevronsLeft, ChevronsRight, FolderOpen, Home, LogOut, Menu, Moon, Plus, Search, Sun, UserCog, X } from 'lucide-react';
import { createContext, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { profiles, settings as settingsApi, type Profile, type Settings } from '@/lib/db';
import { supabase } from '@/lib/supabase';
import { applyTheme, storedTheme, type Theme } from '@/lib/theme';
import { NAV } from './nav';
import { Persona } from './Persona';

interface AppCtx { profile: Profile | null; settings: Settings | null; refresh: () => Promise<void>; theme: Theme; setTheme: (t: Theme) => void }
const Ctx = createContext<AppCtx>({ profile: null, settings: null, refresh: async () => {}, theme: 'light', setTheme: () => {} });
export const useApp = () => useContext(Ctx);

function SidebarContent({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  return (
    <>
      <div className={`flex flex-col items-center gap-2 px-3 pb-4 pt-5 ${collapsed ? '' : ''}`}>
        <Persona size={collapsed ? 40 : 76} />
        {!collapsed && (
          <div className="text-center leading-tight">
            <p className="font-display text-lg font-semibold text-white">Mrs Sarra</p>
            <p className="font-display text-sm text-plum-200">Teacher Studio</p>
          </div>
        )}
      </div>
      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2 pb-4" aria-label="Main">
        {NAV.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.to === '/'}
            onClick={onNavigate}
            title={collapsed ? n.label : undefined}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition ${
                isActive ? 'bg-white/15 font-bold text-white' : 'text-plum-100 hover:bg-white/10'
              } ${collapsed ? 'justify-center px-0' : ''}`
            }
          >
            <n.icon className="h-[18px] w-[18px] shrink-0" />
            {!collapsed && <span className="flex-1 truncate">{n.label}</span>}
            {!collapsed && !n.ready && <span className="rounded-full bg-white/10 px-1.5 text-[10px] font-bold uppercase tracking-wide text-plum-200">Soon</span>}
          </NavLink>
        ))}
      </nav>
    </>
  );
}

export function AppShell() {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('ts.sidebar') === '1');
  const [drawer, setDrawer] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [theme, setThemeState] = useState<Theme>(storedTheme());
  const [q, setQ] = useState('');
  const nav = useNavigate();
  const loc = useLocation();

  const refresh = async () => {
    try {
      const [p, s] = await Promise.all([profiles.get(), settingsApi.get()]);
      setProfile(p);
      setSettings(s);
      if (s?.theme && s.theme !== storedTheme()) { setThemeState(s.theme); applyTheme(s.theme); }
    } catch { /* offline: keep cached UI */ }
  };
  useEffect(() => { refresh(); }, []);
  useEffect(() => { setDrawer(false); }, [loc.pathname]);

  const setTheme = (t: Theme) => {
    setThemeState(t);
    applyTheme(t);
    settingsApi.update({ theme: t }).catch(() => {});
  };
  const toggleCollapse = () => {
    setCollapsed((c) => { localStorage.setItem('ts.sidebar', c ? '0' : '1'); return !c; });
  };
  const search = (e: FormEvent) => {
    e.preventDefault();
    nav(`/documents?q=${encodeURIComponent(q)}`);
  };
  const name = profile?.display_name || 'Mrs Sarra';

  return (
    <Ctx.Provider value={{ profile, settings, refresh, theme, setTheme }}>
      <div className="flex min-h-[100dvh]">
        {/* Desktop / tablet sidebar */}
        <aside className={`sticky top-0 hidden h-[100dvh] shrink-0 flex-col bg-gradient-to-b from-plum-800 to-plum-950 transition-all md:flex ${collapsed ? 'w-[72px]' : 'w-64'}`}>
          <SidebarContent collapsed={collapsed} />
          <button onClick={toggleCollapse} className="m-2 flex items-center justify-center gap-2 rounded-xl py-2 text-xs text-plum-200 hover:bg-white/10" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            {collapsed ? <ChevronsRight className="h-4 w-4" /> : <><ChevronsLeft className="h-4 w-4" /> Collapse</>}
          </button>
          {!collapsed && <p className="pb-2 text-center text-[10px] text-plum-300/70">Version {__APP_VERSION__}</p>}
        </aside>

        {/* Mobile drawer */}
        {drawer && (
          <div className="fixed inset-0 z-40 md:hidden" onClick={() => setDrawer(false)}>
            <div className="absolute inset-0 bg-plum-950/50" />
            <aside className="fade-in absolute inset-y-0 left-0 flex w-72 flex-col bg-gradient-to-b from-plum-800 to-plum-950" onClick={(e) => e.stopPropagation()}>
              <button onClick={() => setDrawer(false)} className="absolute right-2 top-2 rounded-lg p-2 text-plum-100" aria-label="Close menu"><X className="h-5 w-5" /></button>
              <SidebarContent collapsed={false} onNavigate={() => setDrawer(false)} />
            </aside>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-plum-100 bg-white/85 px-3 py-2.5 backdrop-blur dark:border-plum-800 dark:bg-plum-950/85 sm:px-6">
            <button className="rounded-lg p-2 text-plum-700 md:hidden dark:text-plum-100" onClick={() => setDrawer(true)} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
            <div className="flex items-center gap-2 md:hidden">
              <Persona size={32} ring={false} />
              <span className="font-display text-sm font-semibold leading-tight text-plum-900 dark:text-plum-50">Mrs Sarra<br /><span className="text-xs font-normal text-plum-500">Teacher Studio</span></span>
            </div>
            <form onSubmit={search} className="relative hidden max-w-md flex-1 sm:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-plum-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search lessons and documents…" className="input rounded-full pl-9" aria-label="Search documents" />
            </form>
            <div className="ml-auto flex items-center gap-1">
              <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} className="rounded-full p-2 text-plum-700 hover:bg-plum-50 dark:text-plum-100 dark:hover:bg-plum-800" aria-label="Toggle dark mode">
                {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
              </button>
              <NavLink to="/settings" className="flex items-center gap-2 rounded-full p-1 pr-3 hover:bg-plum-50 dark:hover:bg-plum-800" aria-label="Profile">
                <Persona size={32} ring={false} />
                <span className="hidden text-sm font-bold text-plum-800 dark:text-plum-100 lg:inline">{name}</span>
              </NavLink>
              <button onClick={() => supabase.auth.signOut()} className="hidden rounded-full p-2 text-plum-700 hover:bg-plum-50 dark:text-plum-100 dark:hover:bg-plum-800 sm:block" aria-label="Sign out" title="Sign out">
                <LogOut className="h-5 w-5" />
              </button>
            </div>
          </header>

          <main className="mx-auto w-full max-w-7xl flex-1 px-3 pb-28 pt-6 sm:px-6 md:pb-10">
            <Outlet />
          </main>
        </div>

        {/* Mobile bottom navigation */}
        <nav className="fixed inset-x-0 bottom-0 z-30 flex items-end justify-around border-t border-plum-100 bg-white/95 px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-1.5 backdrop-blur dark:border-plum-800 dark:bg-plum-950/95 md:hidden" aria-label="Mobile">
          <MobileLink to="/" icon={<Home className="h-5 w-5" />} label="Home" />
          <MobileLink to="/lesson-planner" icon={<CalendarIcon />} label="Create" />
          <NavLink to="/lesson-planner" className="-mt-5 grid h-12 w-12 place-items-center rounded-full bg-plum-700 text-white shadow-lg" aria-label="New lesson plan"><Plus className="h-6 w-6" /></NavLink>
          <MobileLink to="/documents" icon={<FolderOpen className="h-5 w-5" />} label="Library" />
          <MobileLink to="/settings" icon={<UserCog className="h-5 w-5" />} label="Profile" />
        </nav>
      </div>
    </Ctx.Provider>
  );
}

function CalendarIcon() {
  const I = NAV[1].icon;
  return <I className="h-5 w-5" />;
}

function MobileLink({ to, icon, label }: { to: string; icon: ReactNode; label: string }) {
  return (
    <NavLink to={to} end={to === '/'} className={({ isActive }) => `flex w-16 flex-col items-center gap-0.5 rounded-lg py-1 text-[11px] ${isActive ? 'font-bold text-plum-700 dark:text-plum-100' : 'text-plum-400'}`}>
      {icon}
      {label}
    </NavLink>
  );
}
