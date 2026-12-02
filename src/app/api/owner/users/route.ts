import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { getCurrentProfile } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { createUserSchema, updateUserFlagsSchema } from '@/lib/validation/auth';
import { getIstToday } from '@/lib/dates';
import { getLocalStore, isSupabaseConfigured } from '@/lib/local-dev/store';

export async function POST(request: Request) {
  const actor = await getCurrentProfile();
  if (!actor || !actor.is_active || actor.role !== 'owner') {
    return NextResponse.json({ error: 'Forbidden: Owner only' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Validation error' },
      { status: 400 }
    );
  }

  const { full_name, email, phone, password, role, fuel_enabled } = parsed.data;
  const normalizedPhone = phone && phone.trim().length > 0 ? phone.trim() : null;

  if (!isSupabaseConfigured()) {
    const store = getLocalStore();
    if (store.users.some((u) => u.email.toLowerCase() === email.toLowerCase())) {
      return NextResponse.json({ error: 'Ye email pehle se hai.' }, { status: 400 });
    }
    const newId = crypto.randomUUID();
    const created = {
      id: newId,
      email,
      password,
      full_name,
      phone: normalizedPhone,
      role,
      is_active: true,
      fuel_enabled,
    };
    store.users.unshift(created);
    store.activity_log.unshift({
      id: crypto.randomUUID(),
      server_time: new Date().toISOString(),
      event_date: getIstToday(),
      actor_id: actor.id,
      actor_role: actor.role,
      entity_type: 'user',
      entity_id: newId,
      salesman_id: role === 'salesman' ? newId : null,
      action: 'create_user',
      remarks: `${full_name} (${role})`,
      source: 'app',
    });
    return NextResponse.json(
      {
        user: {
          id: created.id,
          full_name: created.full_name,
          phone: created.phone,
          role: created.role,
          is_active: created.is_active,
          fuel_enabled: created.fuel_enabled,
        },
      },
      { status: 201 }
    );
  }

  const admin = createAdminClient();

  const { data: authData, error: authError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name, role },
  });

  if (authError || !authData.user) {
    return NextResponse.json(
      { error: authError?.message ?? 'Could not create auth user' },
      { status: 400 }
    );
  }

  const newUserId = authData.user.id;

  const { error: profileError } = await admin.from('profiles').insert({
    id: newUserId,
    full_name,
    phone: normalizedPhone,
    role,
    is_active: true,
    fuel_enabled,
  });

  if (profileError) {
    await admin.auth.admin.deleteUser(newUserId);
    return NextResponse.json({ error: profileError.message }, { status: 400 });
  }

  await admin.from('activity_log').insert({
    event_date: getIstToday(),
    actor_id: actor.id,
    actor_role: actor.role,
    entity_type: 'user',
    entity_id: newUserId,
    salesman_id: role === 'salesman' ? newUserId : null,
    action: 'create_user',
    remarks: `${full_name} (${role})`,
    changed_fields: { full_name, role, fuel_enabled },
    source: 'app',
  });

  return NextResponse.json(
    {
      user: {
        id: newUserId,
        full_name,
        phone: normalizedPhone,
        role,
        is_active: true,
        fuel_enabled,
      },
    },
    { status: 201 }
  );
}

export async function PATCH(request: Request) {
  const actor = await getCurrentProfile();
  if (!actor || !actor.is_active || actor.role !== 'owner') {
    return NextResponse.json({ error: 'Forbidden: Owner only' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const parsed = updateUserFlagsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Validation error' },
      { status: 400 }
    );
  }

  const { user_id, is_active, fuel_enabled } = parsed.data;
  if (user_id === actor.id && is_active === false) {
    return NextResponse.json(
      { error: 'Aap apna khud ka account deactivate nahi kar sakte.' },
      { status: 400 }
    );
  }

  if (!isSupabaseConfigured()) {
    const store = getLocalStore();
    const existing = store.users.find((u) => u.id === user_id);
    if (!existing) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }
    if (typeof is_active === 'boolean') existing.is_active = is_active;
    if (typeof fuel_enabled === 'boolean') existing.fuel_enabled = fuel_enabled;

    const action =
      typeof is_active === 'boolean'
        ? is_active
          ? 'activate_user'
          : 'deactivate_user'
        : 'update_user_fuel';

    store.activity_log.unshift({
      id: crypto.randomUUID(),
      server_time: new Date().toISOString(),
      event_date: getIstToday(),
      actor_id: actor.id,
      actor_role: actor.role,
      entity_type: 'user',
      entity_id: user_id,
      salesman_id: existing.role === 'salesman' ? user_id : null,
      action,
      remarks: existing.full_name,
      source: 'app',
    });

    return NextResponse.json({
      user: {
        id: existing.id,
        full_name: existing.full_name,
        phone: existing.phone,
        role: existing.role,
        is_active: existing.is_active,
        fuel_enabled: existing.fuel_enabled,
      },
    });
  }

  const admin = createAdminClient();
  const { data: existing, error: fetchError } = await admin
    .from('profiles')
    .select('id, full_name, role, is_active, fuel_enabled')
    .eq('id', user_id)
    .maybeSingle();

  if (fetchError || !existing) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 });
  }

  const updates: Record<string, boolean> = {};
  if (typeof is_active === 'boolean') updates.is_active = is_active;
  if (typeof fuel_enabled === 'boolean') updates.fuel_enabled = fuel_enabled;

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: 'No fields to update' }, { status: 400 });
  }

  const { data: updated, error: updateError } = await admin
    .from('profiles')
    .update(updates)
    .eq('id', user_id)
    .select('id, full_name, phone, role, is_active, fuel_enabled')
    .single();

  if (updateError) {
    return NextResponse.json({ error: updateError.message }, { status: 400 });
  }

  const action =
    typeof is_active === 'boolean'
      ? is_active
        ? 'activate_user'
        : 'deactivate_user'
      : 'update_user_fuel';

  await admin.from('activity_log').insert({
    event_date: getIstToday(),
    actor_id: actor.id,
    actor_role: actor.role,
    entity_type: 'user',
    entity_id: user_id,
    salesman_id: existing.role === 'salesman' ? user_id : null,
    action,
    remarks: existing.full_name,
    changed_fields: {
      old: { is_active: existing.is_active, fuel_enabled: existing.fuel_enabled },
      new: updates,
    },
    source: 'app',
  });

  return NextResponse.json({ user: updated });
}
