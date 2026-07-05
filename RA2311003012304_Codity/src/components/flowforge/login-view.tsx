'use client';

import { useState, FormEvent, useEffect, useRef } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuthStore } from '@/lib/stores/auth-store';
import { apiClient, ApiError } from '@/lib/stores/api-client';
import { toast } from 'sonner';
import {
  ActivityIcon, ArrowRight, ShieldCheck, Database, Clock,
  GitBranch, Lock, Eye, EyeSlash,
} from '@phosphor-icons/react';

export function LoginView() {
  const setSession = useAuthStore((s) => s.setSession);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [form, setForm] = useState({
    email: '',
    password: '',
    firstName: '',
    lastName: '',
    organizationName: '',
    organizationSlug: '',
  });
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    let animId: number;
    const particles: Array<{ x: number; y: number; vx: number; vy: number; r: number; alpha: number }> = [];
    for (let i = 0; i < 40; i++) {
      particles.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        vx: (Math.random() - 0.5) * 0.3,
        vy: (Math.random() - 0.5) * 0.3,
        r: Math.random() * 1.5 + 0.5,
        alpha: Math.random() * 0.3 + 0.05,
      });
    }
    function resize() {
      if (!canvas) return;
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener('resize', resize);
    function draw() {
      if (!ctx || !canvas) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0 || p.x > canvas.width) p.vx *= -1;
        if (p.y < 0 || p.y > canvas.height) p.vy *= -1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(99, 102, 241, ${p.alpha})`;
        ctx.fill();
      }
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 120) {
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.strokeStyle = `rgba(99, 102, 241, ${0.05 * (1 - dist / 120)})`;
            ctx.stroke();
          }
        }
      }
      animId = requestAnimationFrame(draw);
    }
    draw();
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/v1/auth/login' : '/api/v1/auth/register';
      const payload = mode === 'login'
        ? { email: form.email, password: form.password }
        : form;
      const res = await apiClient.post<{ user: any; accessToken: string; refreshToken: string }>(endpoint, payload);
      setSession({
        id: res.user.id,
        email: res.user.email,
        firstName: res.user.firstName,
        lastName: res.user.lastName,
        role: res.user.role,
        organizationId: res.user.organizationId,
        organizationName: res.user.organizationName,
        organizationSlug: res.user.organizationSlug,
      }, res.accessToken, res.refreshToken);
      toast.success(mode === 'login' ? 'Welcome back!' : 'Account created successfully');
    } catch (err) {
      const e = err as ApiError;
      toast.error(e.message || 'Authentication failed');
    } finally {
      setLoading(false);
    }
  }

  const features = [
    { icon: ActivityIcon, title: 'Real-time Monitoring', desc: 'Track jobs, queues, and workers in real-time' },
    { icon: ShieldCheck, title: 'Enterprise Security', desc: 'RBAC, audit trails, and SOC 2 compliance' },
    { icon: Database, title: 'Scalable Infrastructure', desc: 'Handle millions of jobs with distributed workers' },
    { icon: Clock, title: 'Smart Scheduling', desc: 'Cron and interval-based job scheduling' },
  ];

  const trustBadges = [
    { icon: ShieldCheck, label: 'SOC 2 Type II' },
    { icon: Lock, label: 'End-to-End Encryption' },
    { icon: Clock, label: '99.9% Uptime SLA' },
  ];

  return (
    <div className="relative min-h-screen flex overflow-hidden bg-background">
      {/* Left Panel - Branding */}
      <div className="hidden lg:flex lg:w-1/2 relative flex-col justify-between p-10 overflow-hidden">
        {/* Background */}
        <div className="absolute inset-0 bg-gradient-to-br from-blue-600/8 via-transparent to-emerald-600/5" />
        <div className="absolute top-1/4 -left-32 w-96 h-96 bg-blue-500/8 rounded-full blur-[120px]" />
        <div className="absolute bottom-1/4 -right-32 w-96 h-96 bg-emerald-500/8 rounded-full blur-[120px]" />

        {/* Logo */}
        <div className="relative z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center shadow-lg shadow-blue-500/20">
              <ActivityIcon className="w-5 h-5 text-white" weight="bold" />
            </div>
            <span className="text-xl font-bold tracking-tight text-white">FlowForge</span>
          </div>
        </div>

        {/* Features */}
        <div className="relative z-10 space-y-6">
          <div>
            <h2 className="text-3xl font-bold text-white leading-tight">
              Enterprise Workflow<br />Orchestration
            </h2>
            <p className="text-zinc-400 text-sm mt-3 max-w-md leading-relaxed">
              Automate, monitor, and scale your job processing infrastructure with real-time visibility and AI-powered insights.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {features.map((f) => (
              <div key={f.title} className="enterprise-card p-3.5 group">
                <f.icon className="w-4 h-4 text-blue-400 mb-2" weight="fill" />
                <h3 className="text-[13px] font-semibold text-zinc-200 mb-0.5">{f.title}</h3>
                <p className="text-[11px] text-zinc-500 leading-relaxed">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Trust Badges */}
        <div className="relative z-10 flex items-center gap-5">
          {trustBadges.map((b) => (
            <div key={b.label} className="flex items-center gap-1.5 text-zinc-500">
              <b.icon className="w-3.5 h-3.5" />
              <span className="text-[10px] font-medium">{b.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Right Panel - Form */}
      <div className="flex-1 flex items-center justify-center relative">
        <canvas ref={canvasRef} className="absolute inset-0 opacity-40" />
        <div className="absolute inset-0 bg-gradient-to-br from-transparent via-transparent to-blue-600/3" />

        <div className="relative w-full max-w-md px-6">
          {/* Mobile Logo */}
          <div className="lg:hidden text-center mb-8">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500 to-blue-600 shadow-lg shadow-blue-500/25 mb-4">
              <ActivityIcon className="w-7 h-7 text-white" weight="bold" />
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight text-white">FlowForge</h1>
            <p className="text-zinc-400 text-sm mt-1">Enterprise Workflow Orchestration</p>
          </div>

          {/* Form Card */}
          <div className="enterprise-card p-0 overflow-hidden">
            <div className="px-6 pt-5 pb-0">
              <h2 className="text-lg font-bold text-zinc-100 mb-0.5">
                {mode === 'login' ? 'Welcome back' : 'Create your account'}
              </h2>
              <p className="text-xs text-zinc-500 mb-4">
                {mode === 'login' ? 'Sign in to your account' : 'Get started with FlowForge'}
              </p>
              <Tabs value={mode} onValueChange={(v) => setMode(v as 'login' | 'register')}>
                <TabsList className="grid w-full grid-cols-2 bg-white/[0.03] rounded-lg p-0.5">
                  <TabsTrigger value="login" className="rounded-md data-[state=active]:bg-blue-500 data-[state=active]:text-white data-[state=inactive]:text-zinc-400 transition-all text-sm font-medium">Sign In</TabsTrigger>
                  <TabsTrigger value="register" className="rounded-md data-[state=active]:bg-blue-500 data-[state=active]:text-white data-[state=inactive]:text-zinc-400 transition-all text-sm font-medium">Register</TabsTrigger>
                </TabsList>
                <TabsContent value="login" className="mt-0" />
                <TabsContent value="register" className="mt-0" />
              </Tabs>
            </div>

            <div className="px-6 pb-6 pt-4">
              <form onSubmit={submit} className="space-y-3">
                {mode === 'register' && (
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="space-y-1.5">
                      <Label className="text-zinc-300 text-xs font-medium">First name</Label>
                      <Input value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} className="bg-white/[0.03] border-white/[0.06] h-9 text-sm focus:border-blue-500/40 focus:ring-blue-500/10" />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-zinc-300 text-xs font-medium">Last name</Label>
                      <Input value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} className="bg-white/[0.03] border-white/[0.06] h-9 text-sm focus:border-blue-500/40 focus:ring-blue-500/10" />
                    </div>
                  </div>
                )}
                <div className="space-y-1.5">
                  <Label className="text-zinc-300 text-xs font-medium">Email</Label>
                  <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="bg-white/[0.03] border-white/[0.06] h-9 text-sm focus:border-blue-500/40 focus:ring-blue-500/10" placeholder="you@company.com" />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-zinc-300 text-xs font-medium">Password</Label>
                  <div className="relative">
                    <Input type={showPassword ? 'text' : 'password'} required minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="bg-white/[0.03] border-white/[0.06] h-9 text-sm focus:border-blue-500/40 focus:ring-blue-500/10 pr-9" placeholder="••••••••" />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300 transition-colors">
                      {showPassword ? <EyeSlash className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  {mode === 'register' && (
                    <p className="text-[10px] text-zinc-500 flex items-center gap-1 mt-1">
                      <ShieldCheck className="w-3 h-3 text-amber-400" />
                      Min 8 chars with upper, lower, and digit.
                    </p>
                  )}
                </div>
                {mode === 'register' && (
                  <div className="space-y-2.5 pt-3 border-t border-white/[0.04]">
                    <p className="text-xs text-zinc-400 font-medium flex items-center gap-1.5">
                      <GitBranch className="w-3 h-3 text-zinc-500" />
                      Create your organization (optional)
                    </p>
                    <div className="space-y-1.5">
                      <Label className="text-zinc-300 text-xs font-medium">Organization name</Label>
                      <Input value={form.organizationName} onChange={(e) => setForm({ ...form, organizationName: e.target.value })} className="bg-white/[0.03] border-white/[0.06] h-9 text-sm focus:border-blue-500/40" placeholder="Acme Inc." />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-zinc-300 text-xs font-medium">Organization slug</Label>
                      <Input value={form.organizationSlug} onChange={(e) => setForm({ ...form, organizationSlug: e.target.value })} className="bg-white/[0.03] border-white/[0.06] h-9 text-sm focus:border-blue-500/40" placeholder="acme-inc" />
                    </div>
                  </div>
                )}
                <Button type="submit" disabled={loading} className="w-full h-9 bg-blue-500 hover:bg-blue-400 text-white font-semibold shadow-sm shadow-blue-500/20 transition-all duration-200 hover:shadow-blue-500/30 gap-1.5 mt-2">
                  {loading && <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />}
                  {mode === 'login' ? 'Sign In' : 'Create Account'}
                  {!loading && <ArrowRight className="w-4 h-4" />}
                </Button>
              </form>
            </div>
          </div>

          {/* Footer */}
          <p className="text-center text-[10px] text-zinc-600 mt-4">
            By continuing you agree to FlowForge{' '}
            <span className="text-zinc-400 underline underline-offset-2 cursor-pointer hover:text-zinc-300 transition-colors">Terms of Service</span>
          </p>
        </div>
      </div>
    </div>
  );
}
