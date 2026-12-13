"use client";

import { usePathname } from "next/navigation";
import Link from "next/link";
import Form from "next/form";
import Image from "next/image";
import { useRef, useState, type ReactNode } from "react";
import { House, Compass, Search, Library, Bookmark, History, UserRound, Settings, Users, Mic2,
  Shield, Grid2X2, Bell, ChevronDown, Monitor, Moon, Sun, Check, type LucideIcon } from "lucide-react";

type Viewer = { name: string; image?: string | null; role: string } | null;
type Item = [string, string, LucideIcon];
const discover: Item[] = [["/", "Home", House], ["/explore", "Explore", Compass], ["/search", "Search", Search]];
const library: Item[] = [["/library", "Library", Library], ["/library/following", "Following", Users],
  ["/library/history", "Listening History", History], ["/library/saved", "Saved Episodes", Bookmark]];
const profile: Item = ["/profile", "Profile", UserRound];
const settings: Item = ["/settings", "Settings", Settings];

function Brand() {
  return <Link className="brand" href="/"><span aria-hidden="true" className="brand-mark"><i/><i/><i/><i/><i/></span>MonEcho</Link>;
}

function Links({ items, mobile = false }: { items: Item[]; mobile?: boolean }) {
  const path = usePathname();
  return items.map(([href, label, Icon]) => {
    const current = path === href || (mobile && href === "/library" && path.startsWith("/library/"));
    return <Link key={href} href={href} aria-current={current ? "page" : undefined}>
      <Icon size={21} aria-hidden="true"/>{label}
    </Link>;
  });
}

function accountLinks(role: string): Item[] {
  const items: Item[] = [];
  if (role === "user") items.push(["/become-creator", "Become a creator", Mic2]);
  if (role === "creator" || role === "admin") items.push(["/studio", "Creator Studio", Mic2]);
  if (role === "admin") items.push(["/admin", "Administration", Shield]);
  return [...items, profile, settings];
}

export function AppSidebar({ role }: { role?: string }) {
  return <aside className="sidebar">
    <Brand/>
    <p className="tagline">The Voice of Mon People</p>
    <nav aria-label="Sidebar">
      <Links items={[...discover, ["/categories", "Categories", Grid2X2]]}/>
      <hr/><Links items={library}/>
      {role && <><hr/><Links items={accountLinks(role)}/></>}
    </nav>
  </aside>;
}

export function MobileNavigation() {
  return <nav className="mobile-nav" aria-label="Mobile"><Links mobile items={[...discover, library[0], profile]}/></nav>;
}

function Dropdown({ label, trigger, children }: { label: string; trigger: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  function close() {
    if (ref.current) ref.current.open = false;
  }
  return <details ref={ref} className="dropdown" onBlur={e => {
    if (!e.currentTarget.contains(e.relatedTarget)) close();
  }} onKeyDown={e => {
    if (e.key === "Escape") { close(); ref.current?.querySelector("summary")?.focus(); }
  }}>
    <summary aria-label={label} title={label}>{trigger}</summary>
    <div className="popover" onClick={close}>{children}</div>
  </details>;
}

const themes = { light: Sun, dark: Moon, system: Monitor };
export type Theme = keyof typeof themes;

function ThemeSwitcher({ initial }: { initial: Theme }) {
  const [theme, setTheme] = useState(initial);
  const Icon = themes[theme];
  return <Dropdown label="Choose theme" trigger={<Icon size={20}/>}>
    {(Object.keys(themes) as Theme[]).map(key => {
      const Option = themes[key];
      return <button key={key} aria-pressed={key === theme} onClick={() => {
        setTheme(key);
        document.documentElement.dataset.theme = key;
        document.cookie = `monecho-theme=${key}; Path=/; Max-Age=31536000; SameSite=Lax`;
      }}><Option size={17}/>{key}{key === theme && <Check size={15}/>}</button>;
    })}
  </Dropdown>;
}

function UserMenu({ viewer }: { viewer: NonNullable<Viewer> }) {
  return <Dropdown label="Account menu" trigger={<>
    {viewer.image ? <Image src={viewer.image} width={34} height={34} referrerPolicy="no-referrer" unoptimized className="avatar" alt=""/>
      : <span className="avatar">{viewer.name.slice(0, 1).toUpperCase()}</span>}
    <ChevronDown size={16}/></>}>
    <Links items={accountLinks(viewer.role)}/>
  </Dropdown>;
}

export function AppHeader({ viewer, theme }: { viewer: Viewer; theme: Theme }) {
  const path = usePathname();
  return <header className="app-header">
    <Brand/>
    <Form key={path} action="/search" className="header-search" role="search">
      <Search size={19}/><input type="search" name="q" aria-label="Search catalog" placeholder="Search podcasts, episodes and creators…" maxLength={100}/>
    </Form>
    <div className="tools">
      <ThemeSwitcher initial={theme}/>
      {viewer ? <>
        <Dropdown label="Notifications" trigger={<Bell size={20}/>}><p>Notifications will be available with community features.</p></Dropdown>
        <UserMenu viewer={viewer}/>
      </> : <>
        {path !== "/login" && <Link href="/login" className="login-link">Log in</Link>}
        {path !== "/register" && <Link href="/register" className="pill primary">Sign up</Link>}
      </>}
    </div>
  </header>;
}
