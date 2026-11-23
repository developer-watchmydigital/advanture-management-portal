import { headers } from 'next/headers';
import { WorkspaceSettings } from '@/db/schema';

export interface WorkspaceContext {
  id: string;
  subdomain: string;
  name: string;
  status: 'active' | 'suspended' | 'trial';
  plan: string;
  settings: WorkspaceSettings;
}

export const DEFAULT_WORKSPACE: WorkspaceContext = {
  id: 'ws_default_adventure',
  subdomain: 'adventure',
  name: 'Watch My Adventure Goa',
  status: 'active',
  plan: 'enterprise',
  settings: {
    theme: {
      primaryColor: '#f59e0b',
      secondaryColor: '#10b981',
      accentColor: '#6366f1',
      backgroundColor: '#09090b',
      textColor: '#f4f4f5',
      fontSans: 'Outfit, sans-serif',
      fontHeading: 'Playfair Display, serif',
      logoUrl: '/logo.png',
    },
    contact: {
      email: 'bookings@watchmyadventure.com',
      phone: '+91 9876543210',
      whatsapp: '+91 9876543210',
      address: 'Calangute, North Goa, 403516',
    },
    features: {
      tours: true,
      casino: true,
      reviews: true,
      gallery: true,
      cinematicShowcase: true,
      onlineBooking: true,
    },
  },
};

/**
 * Server-side helper to read the tenant workspace resolved by proxy/middleware.
 * Call this in Server Components, API Route Handlers, or Server Actions.
 */
export async function getWorkspaceContext(): Promise<WorkspaceContext> {
  try {
    const headerList = await headers();
    const id = headerList.get('x-workspace-id');

    if (!id || id === 'master') {
      return DEFAULT_WORKSPACE;
    }

    return {
      id,
      subdomain: headerList.get('x-workspace-subdomain') || 'adventure',
      name: decodeURIComponent(headerList.get('x-workspace-name') || DEFAULT_WORKSPACE.name),
      status: (headerList.get('x-workspace-status') as any) || 'active',
      plan: headerList.get('x-workspace-plan') || 'starter',
      settings: headerList.get('x-workspace-settings')
        ? JSON.parse(headerList.get('x-workspace-settings')!)
        : DEFAULT_WORKSPACE.settings,
    };
  } catch {
    return DEFAULT_WORKSPACE;
  }
}
