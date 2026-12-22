"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  Activity,
  Archive,
  Check,
  ClipboardList,
  LayoutGrid,
  LogOut,
  Shield,
} from "lucide-react";
import { logoutAction } from "@/app/actions";
import { clearProgressDrafts, hasProgressDrafts } from "@/lib/progress-draft";
import { clearUnderlyingDrafts, hasUnderlyingDrafts } from "@/lib/underlying-draft";
import { PendingSubmitButton } from "@/components/form-feedback";
import { WardFlowLogo } from "@/components/wardflow-logo";
import { cn, labelForRole } from "@/lib/utils";
import type { UserProfile } from "@/lib/types";

const navItems = [
  { href: "/wards", label: "Wards", mobileLabel: "Wards", icon: LayoutGrid },
  { href: "/discharged", label: "Discharged", mobileLabel: "Discharged", icon: Archive },
  { href: "/handover", label: "Handover", mobileLabel: "Handover", icon: ClipboardList },
  { href: "/my-tasks", label: "Ward work", mobileLabel: "Ward work", icon: Activity },
];

export function AppShell({
  profile,
  children,
}: {
  profile: UserProfile;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const activeDockIndex = navItems.findIndex((item) => pathname.startsWith(item.href));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuRegionRef = useRef<HTMLDivElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const accountInitials = profile.name.trim().split(/\s+/).slice(0, 2)
    .map((part) => Array.from(part)[0] ?? "").join("").toUpperCase();

  useEffect(() => {
    if (!mobileMenuOpen) return;

    function handleOutsidePress(event: PointerEvent) {
      if (event.target instanceof Node && !menuRegionRef.current?.contains(event.target)) {
        setMobileMenuOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
        menuTriggerRef.current?.focus();
      }
    }

    const desktop = window.matchMedia("(min-width: 1024px)");
    function handleDesktopChange(event: MediaQueryListEvent) {
      if (event.matches) setMobileMenuOpen(false);
    }

    document.addEventListener("pointerdown", handleOutsidePress);
    document.addEventListener("keydown", handleEscape);
    desktop.addEventListener("change", handleDesktopChange);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePress);
      document.removeEventListener("keydown", handleEscape);
      desktop.removeEventListener("change", handleDesktopChange);
    };
  }, [mobileMenuOpen]);

  function prepareLogout(event: React.FormEvent<HTMLFormElement>) {
    if ((hasProgressDrafts() || hasUnderlyingDrafts()) && !window.confirm("มีข้อความที่ยังไม่บันทึก การออกจากระบบจะลบ draft ในแท็บนี้ ต้องการออกจากระบบหรือไม่?")) {
      event.preventDefault();
      return;
    }
    clearProgressDrafts();
    clearUnderlyingDrafts();
  }

  return (
    <div className="page-shell app-canvas md:pb-8">
      <div className="app-shell-frame flex min-h-[calc(100vh-1.5rem)] flex-col gap-3 md:min-h-[calc(100vh-2.5rem)] md:gap-4">
        <header className="app-panel relative z-40 px-3 py-3 md:px-5 md:py-4 lg:z-auto">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <WardFlowLogo className="h-12 w-12 shrink-0 rounded-[18px]" sizes="48px" />
              <div className="min-w-0">
                <p className="font-display text-[1.2rem] font-semibold text-foreground">WardFlow</p>
              </div>
            </div>

            <div className="hidden items-center gap-3 lg:flex">
              <div className="status-strip rounded-full px-3 py-1.5 text-sm">
                <span className="font-semibold text-foreground">{profile.name}</span>
                <span className="text-[color:var(--color-ink-2)]"> · {labelForRole(profile.role)}</span>
              </div>
              <form action={logoutAction} onSubmit={prepareLogout}>
                <PendingSubmitButton
                  pendingLabel="Signing out..."
                  className="button-danger min-w-[124px] shadow-none"
                >
                  <LogOut className="h-4 w-4" />
                  Log out
                </PendingSubmitButton>
              </form>
            </div>

            <div ref={menuRegionRef} className="mobile-menu-anchor relative shrink-0 lg:hidden" data-open={mobileMenuOpen}>
              <button
                ref={menuTriggerRef}
                type="button"
                onClick={() => setMobileMenuOpen((open) => !open)}
                aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-account-menu"
                className="mobile-menu-trigger button-secondary icon-control relative z-10"
              >
                <span className="mobile-menu-icon" aria-hidden="true"><span /><span /><span /></span>
              </button>

              <div id="mobile-account-menu" className="mobile-menu-panel" inert={!mobileMenuOpen}>
                <div className="mobile-menu-content">
                  <div className="flex min-w-0 items-center gap-2.5 px-2 py-2.5">
                    <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent">
                      {accountInitials}
                    </span>
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold text-foreground">{profile.name}</p>
                      <p className="text-xs text-muted">{labelForRole(profile.role)}</p>
                    </div>
                  </div>

                  <nav aria-label="Mobile navigation" className="grid gap-1 border-y border-surface-border py-1.5">
                    {navItems.map((item) => {
                      const Icon = item.icon;
                      const active = pathname.startsWith(item.href);
                      return (
                        <Link
                          key={item.href}
                          href={item.href}
                          aria-current={active ? "page" : undefined}
                          onClick={() => setMobileMenuOpen(false)}
                          className={cn(
                            "nav-chip flex min-h-11 items-center justify-between gap-2 rounded-[14px] px-2.5 text-sm font-semibold",
                            active && "nav-chip-active",
                          )}
                        >
                          <span className="flex items-center gap-3">
                            <Icon className="h-4 w-4" />
                            {item.label}
                          </span>
                          {active && <Check className="h-4 w-4" aria-hidden="true" />}
                        </Link>
                      );
                    })}

                    {profile.role === "admin" ? (
                      <Link
                        href="/admin/wards"
                        aria-current={pathname.startsWith("/admin") ? "page" : undefined}
                        onClick={() => setMobileMenuOpen(false)}
                        className={cn(
                          "nav-chip flex min-h-11 items-center justify-between gap-2 rounded-[14px] px-2.5 text-sm font-semibold",
                          pathname.startsWith("/admin") && "nav-chip-active",
                        )}
                      >
                        <span className="flex items-center gap-3">
                          <Shield className="h-4 w-4" />
                          Admin
                        </span>
                        {pathname.startsWith("/admin") && <Check className="h-4 w-4" aria-hidden="true" />}
                      </Link>
                    ) : null}
                  </nav>

                  <form action={logoutAction} onSubmit={prepareLogout} className="mt-1.5">
                    <PendingSubmitButton
                      pendingLabel="Signing out..."
                      className="button-danger flex min-h-11 w-full items-center justify-start gap-3 rounded-[14px] px-2.5 text-sm font-semibold shadow-none"
                    >
                      <LogOut className="h-4 w-4" />
                      Log out
                    </PendingSubmitButton>
                  </form>
                </div>
              </div>
            </div>
          </div>
        </header>

        <div className="grid flex-1 gap-3 lg:grid-cols-[208px_minmax(0,1fr)] lg:gap-4">
          <aside className="hidden lg:block">
            <div className="app-panel sticky top-4 p-3">
              <nav aria-label="Main navigation" className="space-y-1.5">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = pathname.startsWith(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                    aria-current={active ? "page" : undefined}
                      className={cn(
                        "nav-chip flex items-center justify-between rounded-[16px] px-3 py-2.5 text-sm font-semibold",
                        active && "nav-chip-active",
                      )}
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </span>
                    </Link>
                  );
                })}

                {profile.role === "admin" ? (
                  <Link
                    href="/admin/wards"
                    className={cn(
                      "nav-chip mt-2 flex items-center gap-3 rounded-[16px] px-3 py-2.5 text-sm font-semibold",
                      pathname.startsWith("/admin") && "nav-chip-active",
                    )}
                  >
                    <Shield className="h-4 w-4" />
                    Admin
                  </Link>
                ) : null}
              </nav>
            </div>
          </aside>

          <main className="min-w-0 pb-[calc(var(--mobile-bottom-nav-height)+env(safe-area-inset-bottom)+1rem)] lg:pb-0">
            {children}
          </main>
        </div>

        <div className="mobile-bottom-dock sticky bottom-0 z-30 mt-2 px-1 pb-[calc(0.35rem+env(safe-area-inset-bottom))] pt-1.5 lg:hidden">
          <nav aria-label="Bottom navigation" className="mobile-dock-panel mx-auto w-full max-w-[760px]">
            <div
              className="mobile-dock-tracks"
              data-has-active={activeDockIndex >= 0}
              style={{ "--dock-active-index": Math.max(activeDockIndex, 0) } as React.CSSProperties}
            >
              <span className="mobile-dock-indicator" aria-hidden="true" />
              {navItems.map((item, index) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={index === activeDockIndex ? "page" : undefined}
                    onClick={() => setMobileMenuOpen(false)}
                    className="mobile-dock-item"
                  >
                    <Icon aria-hidden="true" />
                    <span>{item.mobileLabel}</span>
                  </Link>
                );
              })}
            </div>
          </nav>
        </div>
      </div>
    </div>
  );
}
