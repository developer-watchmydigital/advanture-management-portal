'use client';

import React, { createContext, useContext, useEffect } from 'react';
import { WorkspaceSettings } from '@/db/schema';

interface TenantThemeContextType {
  settings: WorkspaceSettings;
  workspaceName: string;
  subdomain: string;
}

const TenantThemeContext = createContext<TenantThemeContextType | undefined>(undefined);

export function TenantThemeProvider({
  children,
  settings,
  workspaceName,
  subdomain,
}: {
  children: React.ReactNode;
  settings: WorkspaceSettings;
  workspaceName: string;
  subdomain: string;
}) {
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const root = document.documentElement;
    const theme = settings?.theme;

    if (theme?.primaryColor) {
      root.style.setProperty('--primary-color', theme.primaryColor);
    }
    if (theme?.secondaryColor) {
      root.style.setProperty('--secondary-color', theme.secondaryColor);
    }
    if (theme?.accentColor) {
      root.style.setProperty('--accent-color', theme.accentColor);
    }
    if (theme?.backgroundColor) {
      root.style.setProperty('--bg-color', theme.backgroundColor);
    }
    if (theme?.textColor) {
      root.style.setProperty('--text-color', theme.textColor);
    }
  }, [settings]);

  return (
    <TenantThemeContext.Provider value={{ settings, workspaceName, subdomain }}>
      {children}
    </TenantThemeContext.Provider>
  );
}

export function useTenantTheme() {
  const ctx = useContext(TenantThemeContext);
  if (!ctx) {
    return {
      settings: {},
      workspaceName: 'Watch My Adventure',
      subdomain: 'adventure',
    };
  }
  return ctx;
}
