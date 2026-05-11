"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const navItems = [
  { href: "/create", label: "AI创作" },
  { href: "/player", label: "音乐播放器" },
];
let themeMemoryFallback: "light" | "dark" = "dark";

export function TopNav() {
  const pathname = usePathname();

  useEffect(() => {
    let theme: "light" | "dark" = "dark";
    try {
      theme = window.localStorage.getItem("ui-theme-v1") === "light" ? "light" : "dark";
    } catch {
      theme = themeMemoryFallback;
    }
    document.documentElement.setAttribute("data-theme", theme);
  }, []);

  const toggleTheme = () => {
    const current =
      document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
    const next = current === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try {
      window.localStorage.setItem("ui-theme-v1", next);
    } catch {
      // localStorage may be blocked by browser privacy settings
      themeMemoryFallback = next;
    }
  };

  return (
    <header className="glass-nav sticky top-0 z-30 mb-5 rounded-2xl px-4 py-3 md:px-5 md:py-3.5">
      <div className="flex items-center justify-between">
        <div className="min-w-0">
          <h1 className="truncate text-[1.06rem] font-semibold tracking-tight md:text-[1.12rem]">
            MiniMax Private Music
          </h1>
          <p className="theme-muted text-xs">你的私人音乐创作播放器</p>
        </div>
        <div className="flex items-center gap-2">
          {navItems.map((item) => {
            const active = pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`rounded-full px-4 py-2 text-sm transition ${
                  active
                    ? "nav-chip-active shadow-sm"
                    : "nav-chip hover:border-cyan-200"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
          <button
            onClick={toggleTheme}
            className="nav-chip rounded-full px-3 py-2 text-xs hover:border-cyan-200"
            aria-label="切换主题"
          >
            切换主题
          </button>
        </div>
      </div>
    </header>
  );
}
