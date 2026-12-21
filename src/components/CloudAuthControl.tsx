import React, { useEffect, useRef, useState } from 'react';
import {
  CloudAuthSnapshot,
  CloudSyncStatus,
  getCloudAuthSnapshot,
  signInWithGoogle,
  signOutCloud,
  subscribeCloudAuth,
  syncNowWithCloud,
} from '../lib/cloudSync';

export interface CloudAuthControlProps {
  onNotify?: (message: string, variant?: 'default' | 'error') => void;
}

function getStatusLabel(status: CloudSyncStatus): string {
  switch (status) {
    case 'syncing':
      return 'Syncing...';
    case 'synced':
      return 'Synced';
    case 'offline':
      return 'Offline';
    case 'error':
      return 'Sync paused';
    default:
      return 'Ready';
  }
}

function getShortName(displayName: string | null | undefined, email: string | null | undefined): string {
  const cleanName = String(displayName || '').trim();
  if (cleanName) {
    const first = cleanName.split(/\s+/)[0];
    return first.length > 14 ? `${first.slice(0, 12)}…` : first;
  }
  const cleanEmail = String(email || '').trim();
  if (cleanEmail) {
    const local = cleanEmail.split('@')[0] || 'Account';
    return local.length > 14 ? `${local.slice(0, 12)}…` : local;
  }
  return 'Account';
}

function getInitials(displayName: string | null | undefined, email: string | null | undefined): string {
  const cleanName = String(displayName || '').trim();
  if (cleanName) {
    const parts = cleanName.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return parts[0].slice(0, 2).toUpperCase();
  }
  const cleanEmail = String(email || '').trim();
  return cleanEmail ? cleanEmail[0].toUpperCase() : 'U';
}

export const CloudAuthControl: React.FC<CloudAuthControlProps> = ({ onNotify }) => {
  const [snap, setSnap] = useState<CloudAuthSnapshot>(() => getCloudAuthSnapshot());
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => subscribeCloudAuth(setSnap), []);

  useEffect(() => {
    setAvatarFailed(false);
  }, [snap.user?.photoURL]);

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  if (!snap.enabled) {
    return null;
  }

  const handleSignIn = async () => {
    if (signingIn) return;
    setSigningIn(true);
    try {
      const res = await signInWithGoogle();
      if (!res.ok && res.error) {
        onNotify?.(res.error, 'error');
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSyncNow = async () => {
    setMenuOpen(false);
    const ok = await syncNowWithCloud();
    if (ok) {
      onNotify?.('Cloud records synced');
    } else if (getCloudAuthSnapshot().status === 'offline') {
      onNotify?.('Offline — local data stays saved');
    } else {
      onNotify?.('Could not sync right now — local data is safe', 'error');
    }
  };

  const handleSignOut = async () => {
    setMenuOpen(false);
    await signOutCloud();
    onNotify?.('Signed out — local records remain saved');
  };

  if (!snap.user) {
    return (
      <div className="cloud-auth-wrap" ref={wrapRef}>
        <button
          type="button"
          className="btn cloud-signin-btn"
          onClick={handleSignIn}
          disabled={signingIn || !snap.ready}
          title="Optional: Sign in with Google to sync your records across devices"
          aria-label="Sign in with Google for optional cloud sync"
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
          </svg>
          <span className="cloud-signin-label">{signingIn ? 'Signing in…' : 'Sign In'}</span>
        </button>
      </div>
    );
  }

  const shortName = getShortName(snap.user.displayName, snap.user.email);
  const initials = getInitials(snap.user.displayName, snap.user.email);
  const statusLabel = getStatusLabel(snap.status);
  const statusTone =
    snap.status === 'syncing'
      ? 'is-syncing'
      : snap.status === 'synced'
        ? 'is-synced'
        : snap.status === 'offline'
          ? 'is-offline'
          : snap.status === 'error'
            ? 'is-error'
            : 'is-idle';

  return (
    <div className="cloud-auth-wrap" ref={wrapRef}>
      <button
        type="button"
        className="btn cloud-user-btn"
        onClick={() => setMenuOpen((prev) => !prev)}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        title={`${snap.user.email || 'Signed in'} · ${statusLabel}`}
      >
        <span className="cloud-avatar-wrap" aria-hidden="true">
          {snap.user.photoURL && !avatarFailed ? (
            <img
              src={snap.user.photoURL}
              alt=""
              className="cloud-avatar-img"
              referrerPolicy="no-referrer"
              decoding="async"
              onError={() => setAvatarFailed(true)}
            />
          ) : (
            <span className="cloud-avatar-fallback">{initials}</span>
          )}
          <span className={`cloud-status-dot ${statusTone}`} />
        </span>
        <span className="cloud-user-name">{shortName}</span>
      </button>

      {menuOpen && (
        <div className="cloud-dropdown" role="menu" aria-label="Cloud sync account menu">
          <div className="cloud-dropdown-head">
            <div className="cloud-dropdown-email" title={snap.user.email || ''}>
              {snap.user.email || 'Google Account'}
            </div>
            <div className="cloud-dropdown-status">
              <span className={`cloud-status-dot is-inline ${statusTone}`} aria-hidden="true" />
              <span>{snap.lastMessage || statusLabel}</span>
            </div>
          </div>

          <button
            type="button"
            className="cloud-dropdown-item"
            role="menuitem"
            onClick={handleSyncNow}
            disabled={snap.status === 'syncing'}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
              <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
              <path d="M16 16h5v5" />
            </svg>
            <span>{snap.status === 'syncing' ? 'Syncing...' : 'Sync Now'}</span>
          </button>

          <button
            type="button"
            className="cloud-dropdown-item is-danger"
            role="menuitem"
            onClick={handleSignOut}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" x2="9" y1="12" y2="12" />
            </svg>
            <span>Sign Out</span>
          </button>
        </div>
      )}
    </div>
  );
};
