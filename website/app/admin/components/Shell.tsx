"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { clearAdminKey } from "../lib/api";

const links = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/people", label: "People" },
  { href: "/admin/events", label: "Events & matches" },
  { href: "/admin/bans", label: "Phone bans" },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  return (
    <div className="admin-shell">
      <aside className="admin-nav">
        <div className="admin-brand">
          11:11
          <span>Ops portal</span>
        </div>
        <nav className="admin-nav-links">
          {links.map((link) => {
            const active = link.href === "/admin"
              ? pathname === "/admin"
              : pathname.startsWith(link.href);
            return (
              <Link key={link.href} href={link.href} className={active ? "active" : undefined}>
                {link.label}
              </Link>
            );
          })}
        </nav>
        <div className="admin-nav-foot">
          <button
            type="button"
            className="admin-btn ghost"
            onClick={() => {
              clearAdminKey();
              router.replace("/admin");
              router.refresh();
            }}
          >
            Sign out
          </button>
        </div>
      </aside>
      <main className="admin-main">{children}</main>
    </div>
  );
}
