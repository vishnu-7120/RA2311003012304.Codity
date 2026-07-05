'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '@/lib/stores/api-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { Plus, Archive, Folder } from '@phosphor-icons/react';
import { toast } from 'sonner';
import type { Project } from '@/types/flowforge';
import { Loader2 } from 'lucide-react';

export function ProjectsView() {
  const qc = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ name: '', slug: '', description: '' });

  const { data, isLoading } = useQuery({
    queryKey: ['projects'],
    queryFn: () => apiClient.get<Project[]>('/api/v1/projects?pageSize=100'),
  });

  async function create() {
    try {
      await apiClient.post('/api/v1/projects', form);
      toast.success('Project created');
      setCreateOpen(false);
      setForm({ name: '', slug: '', description: '' });
      qc.invalidateQueries({ queryKey: ['projects'] });
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  async function archive(id: string) {
    if (!confirm('Archive this project?')) return;
    try {
      await apiClient.delete(`/api/v1/projects/${id}`);
      toast.success('Project archived');
      qc.invalidateQueries({ queryKey: ['projects'] });
    } catch (e: any) {
      toast.error(e.message);
    }
  }

  if (isLoading) return <div className="flex justify-center py-12"><Loader2 className="w-5 h-5 animate-spin text-zinc-500" /></div>;

  return (
    <div className="p-5 space-y-4">
      <div className="flex justify-end">
        <Dialog open={createOpen} onOpenChange={setCreateOpen}>
          <DialogTrigger asChild>
            <Button className="bg-blue-500 hover:bg-blue-400 text-white gap-1.5 h-8 text-xs">
              <Plus className="w-3.5 h-3.5" weight="bold" /> New Project
            </Button>
          </DialogTrigger>
          <DialogContent className="bg-surface-elevated/95 backdrop-blur-xl border-white/[0.08] rounded-2xl shadow-2xl shadow-black/40">
            <DialogHeader>
              <DialogTitle className="text-zinc-100 text-base font-bold flex items-center gap-2">
                <Folder className="w-4 h-4 text-blue-400" />
                Create Project
              </DialogTitle>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label className="text-zinc-300 text-xs font-medium">Name</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="bg-white/[0.03] border-white/[0.06] h-9 text-sm" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-zinc-300 text-xs font-medium">Slug</Label>
                <Input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} className="bg-white/[0.03] border-white/[0.06] h-9 text-sm" placeholder="my-project" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-zinc-300 text-xs font-medium">Description</Label>
                <Input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="bg-white/[0.03] border-white/[0.06] h-9 text-sm" />
              </div>
            </div>
            <DialogFooter className="gap-2">
              <Button variant="ghost" onClick={() => setCreateOpen(false)} className="text-zinc-400 hover:text-zinc-200">Cancel</Button>
              <Button onClick={create} className="bg-blue-500 hover:bg-blue-400 text-white gap-1.5">Create</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {!data || data.length === 0 ? (
          <div className="col-span-full flex flex-col items-center justify-center py-12 text-zinc-500">
            <Folder className="w-8 h-8 mb-2 opacity-20" />
            <p className="text-sm font-medium">No projects yet</p>
            <p className="text-[10px] mt-0.5 text-zinc-600">Create a project to organize your queues</p>
          </div>
        ) : (
          data.map((p) => (
            <div key={p.id} className="enterprise-card p-4 group">
              <div className="flex items-start justify-between mb-2">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-blue-500/10 flex items-center justify-center">
                    <Folder className="w-3.5 h-3.5 text-blue-400" />
                  </div>
                  <div>
                    <h3 className="text-[13px] font-semibold text-zinc-200">{p.name}</h3>
                    <p className="text-[10px] text-zinc-500 font-mono">{p.slug}</p>
                  </div>
                </div>
                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400">{p.status}</span>
              </div>
              {p.description && <p className="text-xs text-zinc-400 mb-2">{p.description}</p>}
              <div className="flex items-center justify-between pt-2 border-t border-white/[0.04]">
                <p className="text-[10px] text-zinc-600">Created {new Date(p.createdAt).toLocaleDateString()}</p>
                <Button size="sm" variant="ghost" className="h-6 px-2 text-zinc-500 hover:text-red-400 gap-1 opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => archive(p.id)}>
                  <Archive className="w-3 h-3" /> Archive
                </Button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
