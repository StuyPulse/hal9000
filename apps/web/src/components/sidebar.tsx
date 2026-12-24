"use client";

import Link from "next/link";
import {
  BarChart3,
  PanelLeftClose,
  PanelLeftOpen,
  CalendarDays,
  Camera,
  ClipboardCheck,
  ClipboardList,
  CloudUpload,
  FileText,
  Globe2,
  Home,
  LayoutGrid,
  ListOrdered,
  Map,
  MoreHorizontal,
  QrCode,
  Settings,
  ShieldCheck,
  Trophy,
  UserCog,
  UsersRound,
  X,
  type LucideIcon,
} from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { SignOutButton } from "./sign-out-button";
import { ThemeToggle } from "./theme-toggle";

type Props = {
  active: string;
  canManage: boolean;
  canManageEmailAccess: boolean;
  eventHref: string | null;
  eventName: string | null;
  eventLink: string | null;
};
type NavItem = [string, string, LucideIcon];
type NavSection = [string | null, NavItem[]];

const COLLAPSE_KEY = "hal9000:sidebar-collapsed";
const collapseListeners = new Set<() => void>();
const subscribeCollapse = (listener: () => void) => {
  collapseListeners.add(listener);
  return () => {
    collapseListeners.delete(listener);
  };
};
function readCollapsed() {
  try {
    return window.localStorage.getItem(COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
}

function NavLink({
  item,
  current,
  onNavigate,
}: {
  item: NavItem;
  current: boolean;
  onNavigate?: () => void;
}) {
  const [name, href, Icon] = item;
  return (
    <Link
      aria-current={current ? "page" : undefined}
      className={`nav-item ${current ? "active" : ""}`}
      href={href}
      onClick={onNavigate}
      title={name}
    >
      <Icon size={18} />
      <span>{name}</span>
    </Link>
  );
}

export function Sidebar({ active, canManage, canManageEmailAccess, eventHref, eventName, eventLink }: Props) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  // Desktop only: shrink the sidebar to icons. Remembered on this device.
  const collapsed = useSyncExternalStore(subscribeCollapse, readCollapsed, () => false);
  const toggleCollapsed = () => {
    try {
      window.localStorage.setItem(COLLAPSE_KEY, collapsed ? "0" : "1");
    } catch {}
    if (collapsed) delete document.documentElement.dataset.sidebar;
    else document.documentElement.dataset.sidebar = "collapsed";
    collapseListeners.forEach((listener) => listener());
  };
  const desktopNavRef = useRef<HTMLElement>(null);
  const rememberDesktopScroll = () => {
    if (desktopNavRef.current)
      window.sessionStorage.setItem("hal9000:desktop-nav-scroll", String(desktopNavRef.current.scrollTop));
  };

  const moreTriggerRef = useRef<HTMLButtonElement>(null);
  const moreSheetRef = useRef<HTMLDivElement>(null);
  // The More sheet behaves like a dialog: focus moves in, Escape closes it, Tab stays inside, focus returns after.
  useEffect(() => {
    if (!moreOpen) return;
    const sheet = moreSheetRef.current;
    const trigger = moreTriggerRef.current;
    sheet?.querySelector<HTMLElement>("a, button")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMoreOpen(false);
        return;
      }
      if (event.key !== "Tab" || !sheet) return;
      const items = [...sheet.querySelectorAll<HTMLElement>("a, button")];
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      trigger?.focus();
    };
  }, [moreOpen]);

  useEffect(() => {
    const nav = desktopNavRef.current;
    if (!nav) return;
    const savedScroll = Number(window.sessionStorage.getItem("hal9000:desktop-nav-scroll"));
    if (Number.isFinite(savedScroll)) nav.scrollTop = savedScroll;
    nav.addEventListener("scroll", rememberDesktopScroll, { passive: true });
    return () => nav.removeEventListener("scroll", rememberDesktopScroll);
  }, []);
  const eventPage = (page: string) => (eventHref ? `${eventHref}/${page}` : "/events");
  const home: NavItem = ["Home", "/dashboard", Home];
  const matches: NavItem = ["Matches", eventPage("matches"), CalendarDays];
  const teams: NavItem = ["Teams", eventPage("teams"), UsersRound];
  const picklist: NavItem = ["Picklist", eventPage("picklist"), ListOrdered];
  const data: NavItem = ["Data", eventPage("summary"), BarChart3];
  const plan: NavItem = ["Match plan", eventPage("strategy"), Map];
  const scout: NavItem = ["Scout", "/scout/match", ClipboardList];
  const scouting: NavItem[] = [
    scout,
    ["Pit scouting", "/scout/pit", Camera],
    ["Pre-scouting", "/scout/pre-scout", ClipboardCheck],
    ["Global notes", "/scout/global", Globe2],
    ["Reports", "/submissions", FileText],
    ["Saved on device", "/scout/offline", CloudUpload],
    ["QR handoff", "/scout/qr", QrCode],
    ["Leaderboard", "/leaderboard", Trophy],
  ];
  const admin: NavItem[] = canManage
    ? [
        ["Events", "/events", LayoutGrid],
        ["Assignments", "/admin/assignments", UserCog],
        ["Users and roles", "/admin/users", ShieldCheck],
        ["Form questions", "/admin/forms", Settings],
      ]
    : [];
  if (canManageEmailAccess) admin.push(["Email access", "/admin/email-access", ShieldCheck]);
  const navigation: NavSection[] = [
    [null, [home, matches, teams, picklist, data, plan]],
    ["Scouting", scouting],
  ];
  if (admin.length) navigation.push(["Admin", admin]);
  // The address decides which item is current, so two items can never light up at once.
  const allItems = navigation.flatMap(([, items]) => items);
  // Any event's page lights the same item as the active event's: team pages under Teams, compare under Data.
  const eventPageItem = (
    { matches, teams, picklist, summary: data, compare: data, strategy: plan } as Record<string, NavItem>
  )[pathname.match(/^\/events\/[^/]+\/([^/]+)/)?.[1] ?? ""];
  const byPath =
    eventPageItem ??
    allItems
      .filter(([, href]) => pathname === href || pathname.startsWith(`${href}/`))
      .sort((a, b) => b[1].length - a[1].length || Number(b[0] === active) - Number(a[0] === active))[0];
  const isCurrent = (item: NavItem) =>
    byPath ? item[1] === byPath[1] && item[0] === byPath[0] : item[0] === active;
  // Four big targets on phones; everything else sits in More.
  const mobilePrimary = [home, scout, matches, teams];
  const mobileMore = allItems.filter((item) => !mobilePrimary.includes(item));
  const eventBox = (
    <>
      <span className="event-switch-icon" aria-hidden="true" />
      <span className="event-switch-copy">
        <strong>{eventName ?? "No active event"}</strong>
        <span>
          {eventName ? (
            <>
              <span className="online" />
              Active event
            </>
          ) : (
            "Choose an event"
          )}
        </span>
      </span>
    </>
  );
  return (
    <aside className={`sidebar${collapsed ? " collapsed" : ""}`}>
      <div className="sidebar-top">
        <Link href="/dashboard" className="brand" aria-label="HAL9000 home">
          <span className="brand-mark" aria-hidden="true">
            694
          </span>
          <span className="brand-copy">
            HAL9000<small>StuyPulse scouting</small>
          </span>
        </Link>
        <button
          type="button"
          className="sidebar-toggle"
          onClick={toggleCollapsed}
          aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}
          title={collapsed ? "Expand navigation" : "Collapse navigation"}
        >
          {collapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
        </button>
      </div>
      {eventLink ? (
        <Link
          className="event-switch"
          href={eventLink}
          aria-label={`Active event: ${eventName ?? "none"}. Change event`}
        >
          {eventBox}
        </Link>
      ) : (
        <div className="event-switch">{eventBox}</div>
      )}
      <nav ref={desktopNavRef} className="nav-links desktop-nav" aria-label="Primary navigation">
        {navigation.map(([label, items]) => (
          <div className="nav-section" key={label ?? "main"}>
            {label && <div className="nav-label">{label}</div>}
            {items.map((item) => (
              <NavLink
                item={item}
                current={isCurrent(item)}
                onNavigate={rememberDesktopScroll}
                key={item[0]}
              />
            ))}
          </div>
        ))}
      </nav>
      <div className="sidebar-foot">
        <ThemeToggle />
        <SignOutButton />
      </div>
      <nav className="mobile-nav" aria-label="Mobile navigation">
        {mobilePrimary.map((item) => (
          <NavLink
            item={item}
            current={isCurrent(item)}
            onNavigate={() => setMoreOpen(false)}
            key={item[0]}
          />
        ))}
        <button
          ref={moreTriggerRef}
          className={`nav-item mobile-more-trigger ${mobileMore.some(isCurrent) ? "active" : ""}`}
          type="button"
          aria-expanded={moreOpen}
          aria-label={moreOpen ? "Close more navigation" : "Open more navigation"}
          onClick={() => setMoreOpen((current) => !current)}
        >
          {moreOpen ? <X size={20} /> : <MoreHorizontal size={20} />}
          <span>More</span>
        </button>
      </nav>
      {moreOpen && (
        <>
          <button
            type="button"
            className="mobile-more-scrim"
            aria-label="Close more navigation"
            onClick={() => setMoreOpen(false)}
          />
          <div
            ref={moreSheetRef}
            className="mobile-more"
            role="dialog"
            aria-modal="true"
            aria-label="More navigation"
          >
            <div className="mobile-more-head">
              <span>More</span>
              <button type="button" onClick={() => setMoreOpen(false)} aria-label="Close more navigation">
                <X size={18} />
              </button>
            </div>
            {eventLink ? (
              <Link className="event-switch" href={eventLink} onClick={() => setMoreOpen(false)}>
                {eventBox}
              </Link>
            ) : (
              <div className="event-switch">{eventBox}</div>
            )}
            <div className="mobile-more-grid">
              {mobileMore.map((item) => (
                <NavLink
                  item={item}
                  current={isCurrent(item)}
                  onNavigate={() => setMoreOpen(false)}
                  key={item[0]}
                />
              ))}
            </div>
            <div className="mobile-more-foot">
              <ThemeToggle />
              <SignOutButton />
            </div>
          </div>
        </>
      )}
    </aside>
  );
}
