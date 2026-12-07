"use client";

import { useTranslate } from "@/components/providers/language-provider";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  BookOpen,
  CalendarDays,
  GraduationCap,
  ClipboardList,
  Home,
  Archive,
  Megaphone,
  User,
  Settings,
  Search,
  PanelLeftClose,
  PanelLeft,
  History,
  Users,
} from "lucide-react";
import { MoreMenu } from "@/components/layout/more-menu";
import { Logo } from "@/components/brand/logo";
import { UserAvatar } from "@/components/ui/user-avatar";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { useStudentProfile } from "@/components/providers/student-profile-provider";
import { useNotifications } from "@/lib/notifications-store";
import { cn } from "@/lib/utils";
import { useState } from "react";

const mainNav = [
  { href: "/dashboard", label: "Home", icon: Home },
  { href: "/modules", label: "Modules", icon: BookOpen },
  { href: "/assignments", label: "Assignments", icon: ClipboardList },
  { href: "/timetable", label: "Timetable", icon: CalendarDays },
  { href: "/exams", label: "Exams", icon: GraduationCap },
  { href: "/past-papers", label: "Past Papers", icon: Archive },
  { href: "/announcements", label: "Announcements", icon: Megaphone },
  { href: "/missed", label: "What Did I Miss?", icon: History },
];

const bottomNav = [
  { href: "/profile", label: "Profile", icon: User },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppSidebar() {
  const translateUI = useTranslate();
  const pathname = usePathname();
  const { profile, avatarUrl, isMbunge } = useStudentProfile();
  const displayName = profile?.full_name?.trim() || "Student";
  const [collapsed, setCollapsed] = useState(false);

  const isActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-border bg-sidebar text-sidebar-foreground transition-all duration-300 lg:flex",
        collapsed ? "w-[76px]" : "w-[232px]",
      )}
    >
      <div
        className={cn(
          "flex border-b border-border",
          collapsed
            ? "h-auto flex-col items-center gap-2 px-2 py-3"
            : "h-14 items-center justify-between gap-1 px-3",
        )}
      >
        <Logo
          href="/dashboard"
          size="sm"
          markOnly={collapsed}
          className={cn(!collapsed && "min-w-0 pl-0.5")}
        />
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="focus-ring inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label={translateUI(collapsed ? "Expand sidebar" : "Collapse sidebar")}
        >
          {collapsed ? (
            <PanelLeft className="h-4 w-4" />
          ) : (
            <PanelLeftClose className="h-4 w-4" />
          )}
        </button>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5 py-1.5 scrollbar-thin">
        {[...mainNav, ...(isMbunge ? [{ href: "/mbunge", label: "Mbunge tools", icon: Users }] : [])].map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "focus-ring group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors",
                active
                  ? "btn-gradient shadow-sm shadow-primary/25"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
                collapsed && "justify-center px-0",
              )}
              title={translateUI(collapsed ? item.label : undefined)}
            >
              <Icon className="h-4 w-4 shrink-0" />
              {!collapsed ? <span>{translateUI(item.label)}</span> : null}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-border px-2.5 py-2.5">
        <div className="mb-1.5 space-y-0.5">
          {bottomNav.map((item) => {
            const Icon = item.icon;
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "focus-ring flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors",
                  active
                    ? "bg-muted text-foreground"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  collapsed && "justify-center px-0",
                )}
                title={translateUI(collapsed ? item.label : undefined)}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!collapsed ? <span>{translateUI(item.label)}</span> : null}
              </Link>
            );
          })}
        </div>

        {!collapsed ? (
          <div className="mt-1.5 flex items-center gap-2.5 rounded-xl bg-muted/60 px-2.5 py-2">
            <UserAvatar name={displayName} src={avatarUrl} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-[13px] font-semibold">
                {displayName}
              </p>
              <p className="truncate text-[11px] text-muted-foreground">
                {profile?.year_of_study ? `Year ${profile.year_of_study}` : translateUI("Student")} {profile?.semester ? ` / Sem ${profile.semester}` : ""}
              </p>
            </div>
          </div>
        ) : (
          <div className="flex justify-center pt-1.5">
            <UserAvatar name={displayName} src={avatarUrl} size="sm" />
          </div>
        )}
      </div>
    </aside>
  );
}

export function TopBar({
  onOpenNotifications,
  onOpenSearch,
}: {
  onOpenNotifications: () => void;
  onOpenSearch: () => void;
}) {
  const translateUI = useTranslate();
  const { isMbunge } = useStudentProfile();
  return (
    <header className="sticky top-0 z-30 flex min-h-14 flex-wrap items-center justify-between gap-2 border-b border-border bg-background/85 px-4 backdrop-blur-md sm:px-5">
      <div className="lg:hidden">
        <Logo href="/dashboard" size="sm" />
      </div>
      <button
        type="button"
        onClick={onOpenSearch}
        className="focus-ring hidden min-w-0 flex-1 items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-left text-[13px] text-muted-foreground transition hover:border-primary/30 md:flex md:max-w-md"
      >
        <span className="truncate">{translateUI("Search modules, notes, assignments...")}</span>
        <kbd className="ml-auto rounded-md border border-border bg-muted px-1.5 py-0.5 text-[11px] font-medium">
          {translateUI("Ctrl K")}</kbd>
      </button>
      <div className="ml-auto flex items-center gap-1.5 py-1 sm:gap-2">
        <ThemeToggle />
        <button
          type="button"
          onClick={onOpenSearch}
          className="focus-ring inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground transition hover:bg-muted hover:text-foreground md:hidden"
          aria-label={translateUI("Search")}
        >
          <Search className="h-[18px] w-[18px]" aria-hidden /></button>
        <NotificationBellButton onOpen={onOpenNotifications} />
        <MoreMenu settingsHref="/settings" helpdeskHref="/helpdesk" mbungeTools={isMbunge} />
      </div>
    </header>
  );
}

function NotificationBellButton({ onOpen }: { onOpen: () => void }) {
  const translateUI = useTranslate();
  const { unreadCount } = useNotifications();
  return (
    <button
      type="button"
      onClick={onOpen}
      className="focus-ring relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground transition hover:bg-muted hover:text-foreground"
      aria-label={
        translateUI(unreadCount > 0
          ? `Notifications, ${unreadCount} unread`
          : "Notifications")
      }
    >
      <Bell className="h-[18px] w-[18px]" />
      {unreadCount > 0 ? (
        <span className="absolute -right-1 -top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-semibold text-white">
          {translateUI(unreadCount > 9 ? "9+" : unreadCount)}
        </span>
      ) : null}
    </button>
  );
}
