'use client';

import React, { useState, useEffect } from 'react';
import {
  Building2,
  Plus,
  ShieldAlert,
  ShieldCheck,
  ExternalLink,
  RefreshCw,
  Trash2,
  UserCheck,
  CheckCircle2,
  XCircle,
  Clock,
  Layers,
  Sparkles,
  Globe,
  Sliders
} from 'lucide-react';
import { Workspace } from '@/db/schema';

export default function MasterAdminHub({
  currentWorkspaceId,
  onWorkspaceSwitched,
}: {
  currentWorkspaceId?: string;
  onWorkspaceSwitched?: (ws: Workspace) => void;
}) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // New Workspace Modal
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [subdomain, setSubdomain] = useState('');
  const [name, setName] = useState('');
  const [customDomain, setCustomDomain] = useState('');
  const [plan, setPlan] = useState('starter');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fetchWorkspaces = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/workspaces');
      const data = await res.json();
      if (data.success) {
        setWorkspaces(data.workspaces || []);
        setAuditLogs(data.auditLogs || []);
      } else {
        setError(data.error || 'Failed to fetch workspaces');
      }
    } catch (err: any) {
      setError(err.message || 'Network error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchWorkspaces();
  }, []);

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);
    setSuccessMessage(null);

    // Client-side regex check: ^[a-z0-9-]{3,30}$
    const sub = subdomain.trim().toLowerCase();
    if (!/^[a-z0-9-]{3,30}$/.test(sub)) {
      setError('Subdomain must be 3-30 lowercase alphanumeric characters or hyphens only.');
      setIsSubmitting(false);
      return;
    }

    try {
      const res = await fetch('/api/admin/workspaces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subdomain: sub,
          name: name.trim(),
          customDomain: customDomain.trim() || undefined,
          plan,
          ownerEmail: ownerEmail.trim(),
          ownerPassword,
          ownerName: ownerName.trim() || name.trim(),
        }),
      });

      const data = await res.json();
      if (data.success) {
        setSuccessMessage(`Workspace "${data.workspace.name}" created with cloned default templates!`);
        setIsCreateModalOpen(false);
        // Reset form
        setSubdomain('');
        setName('');
        setCustomDomain('');
        setOwnerEmail('');
        setOwnerPassword('');
        setOwnerName('');
        fetchWorkspaces();
      } else {
        setError(data.error || 'Creation failed');
      }
    } catch (err: any) {
      setError(err.message || 'Creation error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleStatus = async (wsId: string, currentStatus: string) => {
    const newStatus = currentStatus === 'active' ? 'suspended' : 'active';
    try {
      const res = await fetch('/api/admin/workspaces', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ workspaceId: wsId, status: newStatus }),
      });
      const data = await res.json();
      if (data.success) {
        setSuccessMessage(`Workspace ${wsId} is now ${newStatus}.`);
        fetchWorkspaces();
      } else {
        setError(data.error);
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleImpersonate = async (targetWsId: string) => {
    setError(null);
    try {
      const res = await fetch('/api/admin/impersonate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetWorkspaceId: targetWsId }),
      });
      const data = await res.json();
      if (data.success) {
        setSuccessMessage(`Switched context to ${data.targetWorkspace.name}`);
        if (onWorkspaceSwitched) {
          onWorkspaceSwitched(data.targetWorkspace);
        } else {
          window.location.reload();
        }
      } else {
        setError(data.error);
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleDelete = async (wsId: string) => {
    if (!confirm(`Are you sure you want to delete workspace "${wsId}"? This will delete all its content.`)) {
      return;
    }
    try {
      const res = await fetch(`/api/admin/workspaces?workspaceId=${encodeURIComponent(wsId)}`, {
        method: 'DELETE',
      });
      const data = await res.json();
      if (data.success) {
        setSuccessMessage(`Workspace deleted.`);
        fetchWorkspaces();
      } else {
        setError(data.error);
      }
    } catch (err: any) {
      setError(err.message);
    }
  };

  const activeCount = workspaces.filter(w => w.status === 'active').length;
  const suspendedCount = workspaces.filter(w => w.status === 'suspended').length;

  return (
    <div className="space-y-8">
      {/* Top Banner / Summary */}
      <div className="bg-gradient-to-r from-amber-500/10 via-zinc-900 to-amber-500/5 border border-amber-500/30 rounded-2xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center space-x-2 text-amber-400 text-xs font-bold uppercase tracking-wider mb-1">
              <Sparkles className="w-4 h-4" />
              <span>Multi-Tenant Master Control Center</span>
            </div>
            <h1 className="text-2xl font-black text-white">SaaS Workspaces Hub</h1>
            <p className="text-xs text-zinc-400 mt-1">
              Manage all company tenants, provision new websites in one atomic transaction, or impersonate workspace owners.
            </p>
          </div>

          <div className="flex items-center space-x-3">
            <button
              onClick={fetchWorkspaces}
              className="px-3.5 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl text-xs font-bold flex items-center space-x-2 transition"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Refresh</span>
            </button>

            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="px-4 py-2.5 bg-amber-500 hover:bg-amber-400 text-zinc-950 rounded-xl text-xs font-black flex items-center space-x-2 shadow-lg shadow-amber-500/20 transition"
            >
              <Plus className="w-4 h-4" />
              <span>Create Workspace</span>
            </button>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-6 pt-6 border-t border-zinc-800">
          <div className="bg-zinc-950/60 p-3.5 rounded-xl border border-zinc-800">
            <div className="text-[10px] text-zinc-400 font-bold uppercase">Total Workspaces</div>
            <div className="text-xl font-black text-white mt-0.5">{workspaces.length}</div>
          </div>
          <div className="bg-zinc-950/60 p-3.5 rounded-xl border border-zinc-800">
            <div className="text-[10px] text-emerald-400 font-bold uppercase">Active Tenants</div>
            <div className="text-xl font-black text-emerald-400 mt-0.5">{activeCount}</div>
          </div>
          <div className="bg-zinc-950/60 p-3.5 rounded-xl border border-zinc-800">
            <div className="text-[10px] text-rose-400 font-bold uppercase">Suspended</div>
            <div className="text-xl font-black text-rose-400 mt-0.5">{suspendedCount}</div>
          </div>
          <div className="bg-zinc-950/60 p-3.5 rounded-xl border border-zinc-800">
            <div className="text-[10px] text-amber-400 font-bold uppercase">Isolation Level</div>
            <div className="text-xs font-black text-zinc-200 mt-1">Shared DB + Scoped ORM</div>
          </div>
        </div>
      </div>

      {/* Alerts */}
      {error && (
        <div className="p-4 bg-rose-500/10 border border-rose-500/30 text-rose-400 rounded-xl text-xs flex items-center space-x-2">
          <XCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
      {successMessage && (
        <div className="p-4 bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 rounded-xl text-xs flex items-center space-x-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* Workspaces List Table */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl overflow-hidden">
        <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Building2 className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-bold text-white">Registered Tenants</h3>
          </div>
          <span className="text-[11px] text-zinc-400 font-medium">
            Host routing: <code className="text-amber-400">*.watchmydigital.com</code> or custom domains
          </span>
        </div>

        {isLoading ? (
          <div className="p-8 text-center text-zinc-400 text-xs">Loading workspaces...</div>
        ) : workspaces.length === 0 ? (
          <div className="p-8 text-center text-zinc-400 text-xs">No workspaces found.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-zinc-950 text-zinc-400 font-bold border-b border-zinc-800">
                <tr>
                  <th className="py-3 px-4">Workspace Name</th>
                  <th className="py-3 px-4">Subdomain / Domain</th>
                  <th className="py-3 px-4">Plan</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-800/60 font-medium text-zinc-200">
                {workspaces.map((ws) => (
                  <tr key={ws.id} className="hover:bg-zinc-800/40 transition">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-white flex items-center space-x-2">
                        <span>{ws.name}</span>
                        {ws.id === currentWorkspaceId && (
                          <span className="px-1.5 py-0.5 bg-amber-500/20 text-amber-400 text-[10px] rounded font-bold">
                            Current View
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-zinc-500 font-mono">ID: {ws.id}</div>
                    </td>

                    <td className="py-3.5 px-4 font-mono text-[11px]">
                      <div className="text-amber-400 font-bold">{ws.subdomain}.watchmydigital.com</div>
                      {ws.customDomain && (
                        <div className="text-zinc-400 text-[10px] flex items-center space-x-1 mt-0.5">
                          <Globe className="w-2.5 h-2.5" />
                          <span>{ws.customDomain}</span>
                        </div>
                      )}
                    </td>

                    <td className="py-3.5 px-4 capitalize font-semibold text-zinc-300">
                      {ws.plan}
                    </td>

                    <td className="py-3.5 px-4">
                      {ws.status === 'active' ? (
                        <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 rounded-full text-[10px] font-bold">
                          <ShieldCheck className="w-3 h-3" />
                          <span>Active</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center space-x-1.5 px-2.5 py-1 bg-rose-500/10 text-rose-400 border border-rose-500/20 rounded-full text-[10px] font-bold">
                          <ShieldAlert className="w-3 h-3" />
                          <span>Suspended</span>
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end space-x-2">
                        {/* Impersonate */}
                        <button
                          onClick={() => handleImpersonate(ws.id)}
                          title="Enter and manage this workspace"
                          className="px-2.5 py-1.5 bg-zinc-800 hover:bg-amber-500 hover:text-zinc-950 text-zinc-300 rounded-lg text-[11px] font-bold transition flex items-center space-x-1"
                        >
                          <UserCheck className="w-3.5 h-3.5" />
                          <span>Impersonate</span>
                        </button>

                        {/* Suspend / Activate */}
                        <button
                          onClick={() => handleToggleStatus(ws.id, ws.status)}
                          className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition ${
                            ws.status === 'active'
                              ? 'bg-rose-500/10 hover:bg-rose-500 text-rose-400 hover:text-white'
                              : 'bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-white'
                          }`}
                        >
                          {ws.status === 'active' ? 'Suspend' : 'Activate'}
                        </button>

                        {/* Delete */}
                        {ws.id !== 'ws_default_adventure' && (
                          <button
                            onClick={() => handleDelete(ws.id)}
                            title="Delete workspace"
                            className="p-1.5 text-zinc-500 hover:text-rose-400 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Impersonation Audit Logs */}
      {auditLogs.length > 0 && (
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5">
          <div className="flex items-center space-x-2 mb-4">
            <Clock className="w-4 h-4 text-amber-400" />
            <h3 className="text-sm font-bold text-white">Impersonation & Security Audit Log</h3>
          </div>
          <div className="divide-y divide-zinc-800 text-xs">
            {auditLogs.map((log: any) => (
              <div key={log.id} className="py-2.5 flex items-center justify-between text-zinc-300">
                <div className="flex items-center space-x-2">
                  <span className="font-bold text-amber-400">Master Admin</span>
                  <span>{log.action} on</span>
                  <span className="font-mono text-white bg-zinc-800 px-1.5 py-0.5 rounded">
                    {log.targetWorkspaceId}
                  </span>
                </div>
                <div className="text-[11px] text-zinc-500">
                  {new Date(log.createdAt).toLocaleString()} • IP: {log.ipAddress || '127.0.0.1'}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create Workspace Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-lg w-full p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-4">
              <div>
                <h3 className="text-lg font-bold text-white">Provision New Tenant Workspace</h3>
                <p className="text-xs text-zinc-400">Runs in an atomic transaction & clones default templates</p>
              </div>
              <button
                onClick={() => setIsCreateModalOpen(false)}
                className="text-zinc-400 hover:text-white text-sm"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateWorkspace} className="space-y-4 text-xs">
              <div>
                <label className="block text-zinc-300 font-bold mb-1">
                  Subdomain <span className="text-amber-400 font-mono">(*.watchmydigital.com)</span>
                </label>
                <div className="flex items-center">
                  <input
                    type="text"
                    required
                    placeholder="e.g. maldives-tours"
                    value={subdomain}
                    onChange={(e) => setSubdomain(e.target.value.toLowerCase())}
                    className="flex-1 bg-zinc-950 border border-zinc-800 rounded-l-xl px-3 py-2 text-white font-mono focus:border-amber-500 outline-none"
                  />
                  <span className="bg-zinc-800 text-zinc-400 px-3 py-2 rounded-r-xl border border-l-0 border-zinc-800 font-mono">
                    .watchmydigital.com
                  </span>
                </div>
                <p className="text-[10px] text-zinc-500 mt-1">3-30 lowercase characters (a-z, 0-9, hyphens)</p>
              </div>

              <div>
                <label className="block text-zinc-300 font-bold mb-1">Workspace / Brand Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Watch My Trip Maldives"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-white focus:border-amber-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-zinc-300 font-bold mb-1">
                  Custom Domain <span className="text-zinc-500 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. maldivesadventures.com"
                  value={customDomain}
                  onChange={(e) => setCustomDomain(e.target.value.toLowerCase())}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-white focus:border-amber-500 outline-none font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-300 font-bold mb-1">Plan</label>
                  <select
                    value={plan}
                    onChange={(e) => setPlan(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-white outline-none"
                  >
                    <option value="starter">Starter</option>
                    <option value="pro">Pro</option>
                    <option value="enterprise">Enterprise</option>
                  </select>
                </div>
                <div>
                  <label className="block text-zinc-300 font-bold mb-1">Owner Name</label>
                  <input
                    type="text"
                    placeholder="Owner Name"
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-white outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-zinc-300 font-bold mb-1">Owner Email</label>
                  <input
                    type="email"
                    required
                    placeholder="owner@tenant.com"
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-white outline-none"
                  />
                </div>
                <div>
                  <label className="block text-zinc-300 font-bold mb-1">Owner Password</label>
                  <input
                    type="password"
                    required
                    placeholder="••••••••"
                    value={ownerPassword}
                    onChange={(e) => setOwnerPassword(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 rounded-xl px-3 py-2 text-white outline-none font-mono"
                  />
                </div>
              </div>

              <div className="p-3 bg-zinc-950 rounded-xl border border-zinc-800 text-[11px] text-zinc-400 space-y-1">
                <div className="text-amber-400 font-bold">Auto-provisioned default content:</div>
                <div>✓ 12 Tours & Activities cloned</div>
                <div>✓ Deltin Royale & Jaqk Casino Venues + Packages cloned</div>
                <div>✓ Hero Slides & 4K Showcase video configured</div>
                <div>✓ Scoped uploads folder & cache key initialized</div>
              </div>

              <div className="flex items-center justify-end space-x-3 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-xl font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-zinc-950 rounded-xl font-black shadow-lg shadow-amber-500/20"
                >
                  {isSubmitting ? 'Provisioning...' : 'Provision Workspace'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
