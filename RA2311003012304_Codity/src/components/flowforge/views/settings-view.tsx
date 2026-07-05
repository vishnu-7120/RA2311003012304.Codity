'use client';

import { useAuthStore } from '@/lib/stores/auth-store';
import { Button } from '@/components/ui/button';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/stores/api-client';
import { toast } from 'sonner';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import {
  User, GearSix, Users, Shield, SignOut, ArrowsClockwise, Trash,
} from '@phosphor-icons/react';
import { Loader2 } from 'lucide-react';

type SettingsTab = 'account' | 'members' | 'security';

const tabs: { key: SettingsTab; label: string; icon: React.ComponentType<{ className?: string; weight?: 'thin' | 'light' | 'regular' | 'bold' | 'fill' | 'duotone' }> }[] = [
  { key: 'account', label: 'Account', icon: User },
  { key: 'members', label: 'Members', icon: Users },
  { key: 'security', label: 'Security', icon: Shield },
];

export function SettingsView() {
  const user = useAuthStore((s) => s.user);
  const clear = useAuthStore((s) => s.clear);
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<SettingsTab>('account');

  const { data: members, isLoading: membersLoading } = useQuery({
    queryKey: ['org-members'],
    queryFn: () => apiClient.get<any[]>(`/api/v1/organizations/${user?.organizationId}/members`),
    enabled: !!user?.organizationId,
  });

  async function changeRole(memberId: string, role: string) {
    try {
      await apiClient.patch(`/api/v1/organizations/${user?.organizationId}/members/${memberId}`, { role });
      toast.success(`Role changed to ${role}`);
      qc.invalidateQueries({ queryKey: ['org-members'] });
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  async function removeMember(memberId: string) {
    if (!confirm('Remove this member?')) return;
    try {
      await apiClient.delete(`/api/v1/organizations/${user?.organizationId}/members/${memberId}`);
      toast.success('Member removed');
      qc.invalidateQueries({ queryKey: ['org-members'] });
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  if (!user) return null;

  return (
    <div className="p-5 max-w-4xl space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-lg font-bold text-zinc-100 flex items-center gap-2">
          <GearSix className="w-5 h-5 text-zinc-400" />
          Settings
        </h1>
        <p className="text-xs text-zinc-500 mt-0.5">Manage your account and organization preferences</p>
      </div>

      {/* Tabs */}
      <div className="enterprise-card overflow-hidden">
        <div className="flex border-b border-white/[0.04]">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={cn(
                  'flex items-center gap-2 px-5 py-3.5 text-[13px] font-medium transition-all border-b-2 -mb-px',
                  active
                    ? 'border-blue-500 text-blue-400'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.02]',
                )}
              >
                <Icon className="w-4 h-4" weight={active ? 'fill' : 'regular'} />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="p-5">
          {activeTab === 'account' && (
            <div className="space-y-5">
              {/* Profile */}
              <div>
                <h3 className="section-label mb-3">Profile Information</h3>
                <div className="enterprise-card p-4 space-y-3">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-blue-500/20 to-emerald-500/20 flex items-center justify-center text-lg font-bold text-blue-300 border border-white/[0.08]">
                      {user.firstName?.[0]}{user.lastName?.[0]}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-zinc-200">{user.firstName} {user.lastName}</p>
                      <p className="text-xs text-zinc-500">{user.email}</p>
                      <span className="inline-flex items-center gap-1 mt-1 text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded-md bg-blue-500/10 text-blue-400">
                        {user.role}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Organization */}
              <div>
                <h3 className="section-label mb-3">Organization</h3>
                <div className="enterprise-card p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-zinc-200">{user.organizationName || 'Personal'}</p>
                      <p className="text-xs text-zinc-500">{user.organizationSlug || 'No organization'}</p>
                    </div>
                    <span className="text-[10px] text-zinc-500 font-mono">ID: {user.organizationId?.slice(0, 8) || '—'}</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'members' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="section-label">Organization Members</h3>
                <Button size="sm" variant="ghost" onClick={() => qc.invalidateQueries({ queryKey: ['org-members'] })} className="h-7 text-zinc-400 hover:text-zinc-200 gap-1">
                  <ArrowsClockwise className="w-3 h-3" /> Refresh
                </Button>
              </div>
              {membersLoading ? (
                <div className="flex justify-center py-8"><Loader2 className="w-4 h-4 animate-spin text-zinc-500" /></div>
              ) : !members || members.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-8 text-zinc-500">
                  <Users className="w-8 h-8 mb-2 opacity-20" />
                  <p className="text-sm font-medium">No members</p>
                </div>
              ) : (
                <div className="enterprise-card overflow-hidden">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-white/[0.04]">
                        <th className="text-left px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Email</th>
                        <th className="text-left px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Name</th>
                        <th className="text-left px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Role</th>
                        <th className="text-left px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Joined</th>
                        {(user.role === 'OWNER' || user.role === 'ADMIN') && <th className="text-right px-4 py-2.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-zinc-500">Actions</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {members.map((m: any) => (
                        <tr key={m.id} className="data-table-row">
                          <td className="px-4 py-2.5 text-zinc-300 text-[13px] font-medium">{m.user?.email}</td>
                          <td className="px-4 py-2.5 text-zinc-400 text-xs">{m.user?.firstName} {m.user?.lastName}</td>
                          <td className="px-4 py-2.5">
                            {(user.role === 'OWNER' || user.role === 'ADMIN') && m.role !== 'OWNER' ? (
                              <select className="bg-white/[0.03] border border-white/[0.06] rounded-md px-2 py-1 text-xs text-zinc-200 focus:border-blue-500/40 outline-none" value={m.role} onChange={(e) => changeRole(m.id, e.target.value)}>
                                <option value="ADMIN">ADMIN</option>
                                <option value="MEMBER">MEMBER</option>
                                <option value="VIEWER">VIEWER</option>
                              </select>
                            ) : (
                              <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400">{m.role}</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-zinc-500">{new Date(m.joinedAt).toLocaleDateString()}</td>
                          {(user.role === 'OWNER' || user.role === 'ADMIN') && (
                            <td className="px-4 py-2.5 text-right">
                              {m.role !== 'OWNER' && (
                                <Button size="sm" variant="ghost" className="h-7 px-2 text-red-400 hover:text-red-300 gap-1" onClick={() => removeMember(m.id)}>
                                  <Trash className="w-3 h-3" /> Remove
                                </Button>
                              )}
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'security' && (
            <div className="space-y-5">
              <div>
                <h3 className="section-label mb-3">Session</h3>
                <div className="enterprise-card p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-zinc-200">Sign Out</p>
                      <p className="text-xs text-zinc-500">End your current session</p>
                    </div>
                    <Button variant="ghost" className="text-red-400 hover:text-red-300 hover:bg-red-500/10 gap-1.5" onClick={() => { clear(); toast.success('Signed out'); }}>
                      <SignOut className="w-4 h-4" /> Sign Out
                    </Button>
                  </div>
                </div>
              </div>

              <div>
                <h3 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-red-400 mb-3">Danger Zone</h3>
                <div className="enterprise-card p-4 border-red-500/10">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-red-300">Delete Account</p>
                      <p className="text-xs text-zinc-500">Permanently delete your account and all associated data</p>
                    </div>
                    <Button variant="ghost" className="text-red-400 hover:text-red-300 hover:bg-red-500/10 border border-red-500/20 gap-1.5">
                      <Trash className="w-4 h-4" /> Delete
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
