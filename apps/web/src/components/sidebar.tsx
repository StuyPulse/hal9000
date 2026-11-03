"use client";

import Link from "next/link";
import { BarChart3, CalendarDays, Camera, ChevronLeft, ChevronRight, ClipboardCheck, ClipboardList, Globe2, LayoutDashboard, ListOrdered, Map, MoreHorizontal, QrCode, Radio, Settings, ShieldCheck, TableProperties, UsersRound, X, type LucideIcon } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BrandLogo } from "./brand-logo";
import { SignOutButton } from "./sign-out-button";

type Props = { active: string; canManage: boolean; canManageEmailAccess: boolean; eventHref: string | null };
type NavItem = [string, string, LucideIcon];
type NavSection = [string, NavItem[]];

function NavLink({ item, current, compact = false, onNavigate }: { item: NavItem; current: boolean; compact?: boolean; onNavigate?: () => void }) {
  const [name, href, Icon] = item;
  return <Link title={compact ? name : undefined} aria-label={name} className={`nav-item ${current ? "active" : ""}`} href={href} onClick={onNavigate}><Icon size={17}/><span>{name}</span></Link>;
}

export function Sidebar({ active, canManage, canManageEmailAccess, eventHref }: Props) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const desktopNavRef = useRef<HTMLElement>(null);
  const rememberDesktopScroll = () => {
    if (desktopNavRef.current) window.sessionStorage.setItem("hal9000:desktop-nav-scroll", String(desktopNavRef.current.scrollTop));
  };

  useEffect(() => {
    const nav = desktopNavRef.current;
    if (!nav) return;
    const savedScroll = Number(window.sessionStorage.getItem("hal9000:desktop-nav-scroll"));
    if (Number.isFinite(savedScroll)) nav.scrollTop = savedScroll;
    nav.addEventListener("scroll", rememberDesktopScroll, { passive: true });
    return () => nav.removeEventListener("scroll", rememberDesktopScroll);
  }, []);
  const eventPage = (page: string) => eventHref ? `${eventHref}/${page}` : "/events";
  const workspace: NavItem[] = [["Assignments", "/dashboard", LayoutDashboard], ["Summary", eventPage("summary"), BarChart3], ["Teams", eventPage("teams"), UsersRound], ["Match schedule", eventPage("matches"), TableProperties]];
  const scoutingForms: NavItem[] = [["Match scouting", "/scout/match", ClipboardList], ["Pit scouting", "/scout/pit", Camera], ["Global scouting", "/scout/global", Globe2], ["Pre scouting", "/scout/pre-scout", ClipboardCheck], ["QR handoff", "/scout/qr", QrCode]];
  const scoutRecords: NavItem[] = [["Submissions", "/submissions", BarChart3]];
  const strategy: NavItem[] = [["Match strategy", eventPage("strategy"), Map], ["Picklist", eventPage("picklist"), ListOrdered]];
  const admin: NavItem[] = [["Events", "/events", CalendarDays], ["Scout assignments", "/admin/assignments", Radio], ["Users & roles", "/admin/users", ShieldCheck], ["Form builder", "/admin/forms", Settings]];
  const emailAccess: NavItem[] = canManageEmailAccess ? [["Email access", "/admin/email-access", ShieldCheck]] : [];
  const visibleAdmin = [...(canManage ? admin : []), ...emailAccess];
  const navigation: NavSection[] = [["Workspace", workspace], ["Scouting forms", scoutingForms], ["Scout records", scoutRecords], ["Strategy", strategy]];
  if (visibleAdmin.length) navigation.push(["Admin", visibleAdmin]);
  // The address decides which item is current, so two items can never light up at once.
  const allItems = navigation.flatMap(([, items]) => items);
  const byPath = allItems.filter(([, href]) => pathname === href || pathname.startsWith(`${href}/`)).sort((a, b) => b[1].length - a[1].length || Number(b[0] === active) - Number(a[0] === active))[0];
  const isCurrent = (item: NavItem) => byPath ? item[1] === byPath[1] && item[0] === byPath[0] : item[0] === active;
  // Keep the bottom bar to five comfortably tappable destinations. The rest are
  // available in More instead of making every item too small to use on a phone.
  const mobilePrimary = [workspace[0], workspace[3], scoutingForms[0]];
  const mobileMore = [workspace[1], workspace[2], ...scoutingForms.slice(1), ...scoutRecords, ...strategy, ...visibleAdmin];
  return <aside className={`sidebar ${collapsed ? "collapsed" : ""}`}>
    <div className="sidebar-top"><Link href="/scout/match" className="brand"><BrandLogo/><span className="brand-copy">HAL9000<small>STUYPULSE · 694</small></span></Link><button className="sidebar-toggle" type="button" onClick={() => setCollapsed((current) => !current)} aria-label={collapsed ? "Expand navigation" : "Collapse navigation"}>{collapsed ? <ChevronRight size={17}/> : <ChevronLeft size={17}/>}</button></div>
    <nav ref={desktopNavRef} className="nav-links desktop-nav" aria-label="Primary navigation">{navigation.map(([label, items]) => <div className="nav-section" key={label}><div className="nav-label">{label}</div>{items.map((item) => <NavLink item={item} current={isCurrent(item)} compact={collapsed} onNavigate={rememberDesktopScroll} key={item[0]}/>)}</div>)}</nav>
    <div className="desktop-signout"><SignOutButton /></div>
    <nav className="mobile-nav" aria-label="Mobile navigation">{mobilePrimary.map((item) => <NavLink item={item} current={isCurrent(item)} onNavigate={() => setMoreOpen(false)} key={item[0]}/>) }<button className={`nav-item mobile-more-trigger ${mobileMore.some(isCurrent) ? "active" : ""}`} type="button" aria-expanded={moreOpen} aria-label={moreOpen ? "Close more navigation" : "Open more navigation"} onClick={() => setMoreOpen((current) => !current)}>{moreOpen ? <X size={18}/> : <MoreHorizontal size={18}/>}<span>More</span></button></nav>
    {moreOpen && <div className="mobile-more" role="dialog" aria-label="More navigation"><div className="mobile-more-head"><span>More</span><button type="button" onClick={() => setMoreOpen(false)} aria-label="Close more navigation"><X size={18}/></button></div>{mobileMore.map((item) => <NavLink item={item} current={isCurrent(item)} onNavigate={() => setMoreOpen(false)} key={item[0]}/>)}<SignOutButton /></div>}
  </aside>;
}
