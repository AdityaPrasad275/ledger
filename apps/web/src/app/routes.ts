import { useCallback, useEffect, useState } from "react";

export type TabId = "net" | "accounts" | "record" | "categories" | "register";

export type Tab = {
  id: TabId;
  label: string;
  path: string;
};

export const TABS: Tab[] = [
  { id: "net", label: "Net", path: "/" },
  { id: "accounts", label: "Accounts", path: "/accounts" },
  { id: "record", label: "Record", path: "/record" },
  { id: "categories", label: "Categories", path: "/categories" },
  { id: "register", label: "Register", path: "/register" },
];

export function tabFromPath(pathname: string): TabId {
  const path = pathname.replace(/\/+$/, "") || "/";
  return TABS.find((tab) => tab.path === path)?.id ?? "net";
}

export function pathForTab(id: TabId): string {
  return TABS.find((tab) => tab.id === id)?.path ?? "/";
}

/**
 * Tabs are routes, without a router. The server already falls back to
 * index.html, so refresh, Back, and deep links all work.
 */
export function useTabRoute(): { tab: TabId; navigate: (id: TabId) => void } {
  const [tab, setTab] = useState<TabId>(() => tabFromPath(window.location.pathname));

  useEffect(() => {
    const canonical = pathForTab(tabFromPath(window.location.pathname));
    if (window.location.pathname !== canonical) {
      window.history.replaceState(null, "", canonical);
    }

    const onPop = () => setTab(tabFromPath(window.location.pathname));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    document.title = tab === "net" ? "Ledger" : `${TABS.find((item) => item.id === tab)?.label} · Ledger`;
  }, [tab]);

  const navigate = useCallback((id: TabId) => {
    const path = pathForTab(id);
    if (window.location.pathname !== path) {
      window.history.pushState(null, "", path);
    }
    setTab(id);
    window.scrollTo(0, 0);
  }, []);

  return { tab, navigate };
}
