'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { COPY } from '@/lib/copy';
import { createUserSchema, type CreateUserInput } from '@/lib/validation/auth';
import type { UserProfile } from '@/lib/auth/session';

export function TeamManager({
  initialUsers,
  currentUserId,
}: {
  initialUsers: UserProfile[];
  currentUserId: string;
}) {
  const [users, setUsers] = useState<UserProfile[]>(initialUsers);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      full_name: '',
      email: '',
      phone: '',
      password: '',
      role: 'salesman' as const,
      fuel_enabled: false,
    },
  });

  const onCreate = async (values: CreateUserInput) => {
    setBanner(null);
    const res = await fetch('/api/owner/users', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) {
      setBanner({ type: 'err', text: data.error ?? COPY.common.errorGeneric });
      return;
    }
    setUsers((prev) => [data.user, ...prev]);
    setBanner({ type: 'ok', text: COPY.team.createdSuccess });
    reset();
  };

  const toggleFlag = async (
    userId: string,
    patch: { is_active?: boolean; fuel_enabled?: boolean }
  ) => {
    if (busyId) return;
    setBusyId(userId);
    setBanner(null);
    try {
      const res = await fetch('/api/owner/users', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId, ...patch }),
      });
      const data = await res.json();
      if (!res.ok) {
        setBanner({ type: 'err', text: data.error ?? COPY.common.errorGeneric });
        return;
      }
      setUsers((prev) => prev.map((u) => (u.id === userId ? data.user : u)));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {banner && (
        <div
          role="status"
          className={`rounded-[10px] border px-4 py-3 text-sm ${
            banner.type === 'ok'
              ? 'border-[#1F6F5B]/30 bg-[#1F6F5B]/10 text-[#1F6F5B]'
              : 'border-[#C92A2A]/30 bg-[#C92A2A]/10 text-[#C92A2A]'
          }`}
        >
          {banner.text}
        </div>
      )}

      <section className="bg-white border border-[#E3E6EA] rounded-[10px] p-4 sm:p-5">
        <h2 className="text-base font-semibold text-[#171A1F] mb-4">
          {COPY.team.createUserTitle}
        </h2>
        <form onSubmit={handleSubmit(onCreate)} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1">{COPY.team.fullName}</label>
            <input
              {...register('full_name')}
              className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3 py-2"
            />
            {errors.full_name && (
              <p className="text-xs text-[#C92A2A] mt-1">{errors.full_name.message}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">{COPY.team.email}</label>
            <input
              type="email"
              {...register('email')}
              className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3 py-2"
            />
            {errors.email && <p className="text-xs text-[#C92A2A] mt-1">{errors.email.message}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">{COPY.team.phone}</label>
            <input
              inputMode="numeric"
              maxLength={10}
              {...register('phone')}
              className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3 py-2"
              placeholder="9876543210"
            />
            {errors.phone && <p className="text-xs text-[#C92A2A] mt-1">{errors.phone.message}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">{COPY.team.password}</label>
            <input
              type="password"
              {...register('password')}
              className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3 py-2"
            />
            {errors.password && (
              <p className="text-xs text-[#C92A2A] mt-1">{errors.password.message}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">{COPY.team.role}</label>
            <select
              {...register('role')}
              className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3 py-2 bg-white"
            >
              <option value="salesman">{COPY.team.roleSalesman}</option>
              <option value="owner">{COPY.team.roleOwner}</option>
            </select>
          </div>

          <div className="flex items-center gap-3 pt-6">
            <input
              id="fuel_enabled"
              type="checkbox"
              {...register('fuel_enabled')}
              className="h-5 w-5 accent-[#1F6F5B]"
            />
            <label htmlFor="fuel_enabled" className="text-sm font-medium">
              {COPY.team.fuelEnabled}
            </label>
          </div>

          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[44px] px-5 rounded-[10px] bg-[#1F6F5B] text-white font-semibold hover:bg-[#195a49] disabled:opacity-60"
            >
              {isSubmitting ? COPY.common.saving : COPY.team.createButton}
            </button>
          </div>
        </form>
      </section>

      <section className="space-y-3">
        {users.map((u) => (
          <div
            key={u.id}
            className="bg-white border border-[#E3E6EA] rounded-[10px] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-[#171A1F]">{u.full_name}</span>
                <span className="text-xs px-2 py-0.5 rounded-full bg-[#F1F3F5] text-[#626A75] uppercase">
                  {u.role}
                </span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                    u.is_active
                      ? 'bg-[#1F6F5B]/10 text-[#1F6F5B]'
                      : 'bg-[#C92A2A]/10 text-[#C92A2A]'
                  }`}
                >
                  {u.is_active ? COPY.common.active : COPY.common.inactive}
                </span>
              </div>
              <p className="text-sm text-[#626A75] mt-1">
                Phone: {u.phone ?? '—'} · Fuel: {u.fuel_enabled ? 'ON' : 'OFF'}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link
                href={`/owner/team/${u.id}`}
                className="min-h-[44px] inline-flex items-center px-3 rounded-[10px] border border-[#E3E6EA] text-sm font-medium hover:bg-[#F1F3F5]"
              >
                Timeline
              </Link>
              <button
                type="button"
                disabled={busyId === u.id}
                onClick={() => toggleFlag(u.id, { fuel_enabled: !u.fuel_enabled })}
                className="min-h-[44px] px-3 rounded-[10px] border border-[#E3E6EA] text-sm font-medium hover:bg-[#F1F3F5] disabled:opacity-60"
              >
                {u.fuel_enabled ? COPY.team.fuelOff : COPY.team.fuelOn}
              </button>
              {u.id !== currentUserId && (
                <button
                  type="button"
                  disabled={busyId === u.id}
                  onClick={() => toggleFlag(u.id, { is_active: !u.is_active })}
                  className={`min-h-[44px] px-3 rounded-[10px] border text-sm font-medium disabled:opacity-60 ${
                    u.is_active
                      ? 'border-[#C92A2A]/40 text-[#C92A2A] hover:bg-[#C92A2A]/10'
                      : 'border-[#1F6F5B]/40 text-[#1F6F5B] hover:bg-[#1F6F5B]/10'
                  }`}
                >
                  {u.is_active ? COPY.team.deactivate : COPY.team.activate}
                </button>
              )}
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
