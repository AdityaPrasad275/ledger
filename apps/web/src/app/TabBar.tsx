import type { ReactNode } from "react";
import { TABS, type TabId } from "./routes";

const ICONS: Record<TabId, ReactNode> = {
  net: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M10 2.75 17.25 10 10 17.25 2.75 10Z" strokeLinejoin="round" />
      <circle cx="10" cy="10" r="2.1" />
    </svg>
  ),
  accounts: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="2.75" y="5.25" width="14.5" height="10.5" rx="2" />
      <path d="M2.75 8.25h14.5" />
      <circle cx="14.1" cy="11.6" r=".9" fill="currentColor" stroke="none" />
    </svg>
  ),
  record: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7">
      <path d="M10 4.5v11M4.5 10h11" strokeLinecap="round" />
    </svg>
  ),
  categories: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path
        d="M2.75 6.4c0-.8.65-1.45 1.45-1.45h3l1.55 2h7.05c.8 0 1.45.65 1.45 1.45v6.2c0 .8-.65 1.45-1.45 1.45H4.2c-.8 0-1.45-.65-1.45-1.45Z"
        strokeLinejoin="round"
      />
    </svg>
  ),
  register: (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M5 5.25h11M5 10h11M5 14.75h7" strokeLinecap="round" />
      <circle cx="2.4" cy="5.25" r=".7" fill="currentColor" stroke="none" />
      <circle cx="2.4" cy="10" r=".7" fill="currentColor" stroke="none" />
      <circle cx="2.4" cy="14.75" r=".7" fill="currentColor" stroke="none" />
    </svg>
  ),
};

export function TabBar({
  tab,
  username,
  onNavigate,
  onSignOut,
}: {
  tab: TabId;
  username: string;
  onNavigate: (id: TabId) => void;
  onSignOut: () => void;
}) {
  return (
    <nav className="tab-bar" aria-label="Ledger sections">
      <div className="tab-brand">
        <p className="eyebrow">personal ledger</p>
        <span className="brand-name">Ledger</span>
      </div>

      {TABS.map((item) => (
        <button
          key={item.id}
          type="button"
          className={`tab-item tab-${item.id}`}
          aria-current={tab === item.id ? "page" : undefined}
          onClick={() => onNavigate(item.id)}
        >
          <span className="tab-icon" aria-hidden="true">
            {ICONS[item.id]}
          </span>
          <span className="tab-label">{item.label}</span>
        </button>
      ))}

      <div className="tab-signout">
        <p className="tab-user">signed in as {username}</p>
        <button type="button" className="ghost small" onClick={onSignOut}>
          sign out
        </button>
      </div>
    </nav>
  );
}
