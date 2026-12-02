'use client';

import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { createClient } from '@/lib/supabase/client';
import { loginSchema, type LoginInput } from '@/lib/validation/auth';
import { COPY } from '@/lib/copy';

const IS_SUPABASE_READY = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isInactive = searchParams.get('inactive') === '1';
  const [serverError, setServerError] = useState<string | null>(
    isInactive ? COPY.common.inactiveAccount : null
  );

  const {
    register,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginInput) => {
    setServerError(null);

    if (!IS_SUPABASE_READY) {
      const res = await fetch('/api/local-auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (!res.ok) {
        setServerError(data.error ?? COPY.auth.invalidCredentials);
        return;
      }
      router.push('/');
      router.refresh();
      return;
    }

    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({
      email: values.email,
      password: values.password,
    });

    if (error) {
      setServerError(COPY.auth.invalidCredentials);
      return;
    }

    router.push('/');
    router.refresh();
  };

  const fillDemo = (email: string, password: string) => {
    setValue('email', email, { shouldValidate: true });
    setValue('password', password, { shouldValidate: true });
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-[#f2f4f7]">
      <div className="w-full max-w-sm crm-card p-6">
        <div className="mb-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt={COPY.appName} className="h-10 w-auto object-contain mb-2" />
          <p className="text-sm text-[#495057] mt-1">{COPY.auth.subtitle}</p>
        </div>

        {!IS_SUPABASE_READY && (
          <div className="mb-4 rounded-[8px] border border-[#e3e6ea] bg-[#f2f4f7] p-3 text-xs text-[#111315] space-y-2">
            <p className="font-bold text-[#1971c2]">Local Preview Mode (Connect Supabase later)</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => fillDemo('owner@local.test', 'Owner@123')}
                className="px-3 py-1.5 rounded-full bg-white border border-[#e3e6ea] font-bold hover:bg-[#e6f6e8] hover:text-[#1e7e28]"
              >
                Fill Owner
              </button>
              <button
                type="button"
                onClick={() => fillDemo('salesman1@local.test', 'Salesman@123')}
                className="px-3 py-1.5 rounded-full bg-white border border-[#e3e6ea] font-bold hover:bg-[#e6f6e8] hover:text-[#1e7e28]"
              >
                Fill Salesman 1
              </button>
            </div>
            <p className="text-[#495057]">
              Owner: <code>owner@local.test</code> / <code>Owner@123</code>
              <br />
              Salesman: <code>salesman1@local.test</code> / <code>Salesman@123</code>
            </p>
          </div>
        )}

        {serverError && (
          <div
            role="alert"
            className="mb-4 rounded-[8px] border border-[#e03131]/30 bg-[#e03131]/10 px-3 py-2 text-sm text-[#e03131] font-medium"
          >
            {serverError}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-bold text-[#111315] mb-1">
              {COPY.auth.emailLabel}
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              {...register('email')}
              className="w-full min-h-[44px] rounded-full border border-[#e3e6ea] bg-white px-4 py-2 text-base text-[#111315] focus:outline-none focus:ring-2 focus:ring-[#30a83c]"
              placeholder="name@company.com"
            />
            {errors.email && (
              <p className="mt-1 text-xs text-[#e03131]">{errors.email.message}</p>
            )}
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-bold text-[#111315] mb-1">
              {COPY.auth.passwordLabel}
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              {...register('password')}
              className="w-full min-h-[44px] rounded-full border border-[#e3e6ea] bg-white px-4 py-2 text-base text-[#111315] focus:outline-none focus:ring-2 focus:ring-[#30a83c]"
            />
            {errors.password && (
              <p className="mt-1 text-xs text-[#e03131]">{errors.password.message}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full min-h-[44px] btn-primary-pill px-4 py-2 disabled:opacity-60"
          >
            {isSubmitting ? COPY.auth.loggingIn : COPY.auth.loginButton}
          </button>
        </form>

        <p className="mt-5 text-xs text-center text-[#868e96]">{COPY.auth.noPublicSignup}</p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-screen flex items-center justify-center p-4 bg-[#F1F3F5]">
          <div className="text-sm text-[#626A75]">{COPY.common.loading}</div>
        </main>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
