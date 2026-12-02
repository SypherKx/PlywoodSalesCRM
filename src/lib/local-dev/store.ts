import 'server-only';
import { addDays, format, parseISO } from 'date-fns';
import { getIstToday } from '@/lib/dates';

export interface LocalUserRecord {
  id: string;
  email: string;
  password: string;
  full_name: string;
  phone: string | null;
  role: 'owner' | 'salesman';
  is_active: boolean;
  fuel_enabled: boolean;
}

export interface LocalStageRecord {
  id: string;
  name: string;
  sort_order: number;
}

export interface LocalSiteContact {
  id: string;
  site_id: string;
  role: 'architect' | 'client' | 'carpenter';
  name: string;
  phone: string | null;
}

export interface LocalSiteRecord {
  id: string;
  site_code: string;
  name: string;
  name_source: 'architect' | 'client';
  is_name_temporary: boolean;
  location: string;
  landmark: string | null;
  construction_stage_id: string | null;
  assigned_to: string | null;
  status: 'active' | 'won' | 'lost' | 'removed';
  remove_reason: string | null;
  lost_competitor_brand: string | null;
  removal_requested_by: string | null;
  removal_request_reason: string | null;
  follow_up_interval_days: number;
  last_completed_visit_date: string | null;
  milestone_1_contact: boolean;
  milestone_2_visit: boolean;
  milestone_3_needs: boolean;
  milestone_4_quote: boolean;
  milestone_5_order: boolean;
  remarks: string | null;
  photo_url: string | null;
  date_located: string;
}

export interface LocalFollowUpRecord {
  id: string;
  kind: 'site_visit' | 'architect_visit' | 'promised_action';
  site_id: string | null;
  architect_id: string | null;
  assigned_to: string;
  title: string | null;
  due_date: string;
  due_time: string | null;
  certainty: 'tentative' | 'confirmed';
  source: 'auto' | 'client' | 'owner' | 'manual';
  status: 'open' | 'done' | 'rescheduled' | 'cancelled';
  previous_id: string | null;
  reason: string | null;
  completed_at: string | null;
}

export interface LocalVisitRecord {
  id: string;
  site_id: string;
  salesman_id: string;
  visit_date: string;
  result: string;
  discussion: string | null;
  product_req: string | null;
  thickness_spec: string | null;
  approx_qty: string | null;
  rate_discussed: string | null;
  next_action: string | null;
  remarks: string | null;
}

export interface LocalCallRecord {
  id: string;
  site_id: string;
  salesman_id: string;
  call_date: string;
  call_result: 'baat_hui' | 'nahi_uthaya' | 'callback' | 'not_interested';
  remarks: string | null;
}

export interface LocalExpectedOrderRecord {
  id: string;
  site_id: string;
  salesman_id: string;
  product: string;
  approx_qty: string | null;
  expected_date: string;
  status: 'open' | 'converted' | 'cancelled';
  notes: string | null;
}

export interface LocalOrderRecord {
  id: string;
  site_id: string;
  salesman_id: string;
  order_number: string | null;
  order_date: string | null;
  value_inr: number | null;
  status: 'reported' | 'verified' | 'rejected';
  rejection_reason: string | null;
  reported_at: string;
  verified_at: string | null;
}

export interface LocalArchitectRecord {
  id: string;
  name: string;
  type: 'Architect' | 'Interior Designer' | 'Architect + Designer' | 'Design Studio';
  phone: string | null;
  area: string | null;
  priority: 'A' | 'B' | 'C' | null;
  assigned_to: string | null;
  visit_with: string | null;
  relationship_status: 'ACTIVE' | 'PAUSED' | 'ARCHIVED';
  initial_visit_date: string | null;
  last_completed_visit_date: string | null;
  remarks: string | null;
}

export interface LocalMeetingRecord {
  id: string;
  architect_id: string;
  visited_by: string;
  accompanied_by: string | null;
  meeting_date: string;
  outcome: 'relationship_visit' | 'new_site_referral' | 'no_meeting';
  discussion: string | null;
}

export interface LocalFuelEntryRecord {
  id: string;
  salesman_id: string;
  entry_date: string;
  day_type: 'working' | 'holiday' | 'leave' | 'absent' | 'no_travel';
  start_km: number | null;
  end_km: number | null;
  km_total: number | null;
  rate_per_km: number;
  amount_inr: number | null;
  has_issue: boolean;
  issue_reasons: string[];
  correction_reason: string | null;
  remarks: string | null;
}

export interface LocalFuelPaymentRecord {
  id: string;
  salesman_id: string;
  payment_date: string;
  amount_inr: number;
  entry_type: 'payment' | 'adjustment';
  mode: 'cash' | 'upi' | 'other';
  reference: string | null;
  adjustment_reason: string | null;
  remarks: string | null;
}

export interface LocalCalendarConnection {
  user_id: string;
  google_email: string;
  status: 'connected' | 'reconnect_required' | 'disconnected';
  last_error: string | null;
  updated_at: string;
}

export interface LocalCalendarJob {
  id: string;
  user_id: string;
  follow_up_id: string;
  action: 'upsert' | 'delete';
  google_event_id: string;
  status: 'pending' | 'processing' | 'done' | 'failed';
  attempts: number;
  last_error: string | null;
  updated_at: string;
}

export interface LocalActivityRecord {
  id: string;
  server_time: string;
  event_date: string;
  actor_id: string | null;
  actor_role: string | null;
  entity_type: string;
  entity_id: string | null;
  salesman_id: string | null;
  action: string;
  call_result?: string | null;
  next_follow_up_date?: string | null;
  remarks: string | null;
  changed_fields?: Record<string, unknown> | null;
  source: 'app' | 'import' | 'system';
}

export interface LocalImportBatch {
  id: string;
  filename: string;
  tab_name: string;
  status: 'dry_run' | 'approved' | 'applied' | 'failed';
  summary: Record<string, unknown>;
  created_at: string;
}

export interface LocalDataIssue {
  id: string;
  import_batch_id: string | null;
  entity_type: string;
  external_ref: string | null;
  severity: 'warning' | 'error';
  code: string;
  message: string;
  is_resolved: boolean;
}

export interface LocalStoreState {
  siteSeq: number;
  users: LocalUserRecord[];
  stages: LocalStageRecord[];
  sites: LocalSiteRecord[];
  site_contacts: LocalSiteContact[];
  follow_ups: LocalFollowUpRecord[];
  visits: LocalVisitRecord[];
  calls: LocalCallRecord[];
  expected_orders: LocalExpectedOrderRecord[];
  orders: LocalOrderRecord[];
  architects: LocalArchitectRecord[];
  meetings: LocalMeetingRecord[];
  fuel_entries: LocalFuelEntryRecord[];
  fuel_payments: LocalFuelPaymentRecord[];
  holidays: Array<{ id: string; holiday_date: string; name: string }>;
  settings: {
    default_site_interval_days: number;
    architect_watch_days: number;
  };
  calendar_connections: LocalCalendarConnection[];
  calendar_jobs: LocalCalendarJob[];
  activity_log: LocalActivityRecord[];
  import_batches: LocalImportBatch[];
  data_issues: LocalDataIssue[];
}

const globalForLocalStore = globalThis as unknown as {
  __plywoodLocalStore?: LocalStoreState;
};

function offsetIstDate(days: number): string {
  const base = parseISO(getIstToday());
  return format(addDays(base, days), 'yyyy-MM-dd');
}

function initStore(): LocalStoreState {
  const ownerId = '11111111-1111-4111-8111-111111111111';
  const s1Id = '22222222-2222-4222-8222-222222222222';
  const s2Id = '33333333-3333-4333-8333-333333333333';
  const today = getIstToday();

  const stages: LocalStageRecord[] = [
    { id: 'st-1', name: 'Excavation / Foundation', sort_order: 1 },
    { id: 'st-2', name: 'RCC / Structure', sort_order: 2 },
    { id: 'st-3', name: 'Brickwork / Plaster', sort_order: 3 },
    { id: 'st-4', name: 'Woodwork / Carpentry Started', sort_order: 4 },
    { id: 'st-5', name: 'Finishing / Polishing', sort_order: 5 },
  ];

  const site1 = 'site-0018-id';
  const site2 = 'site-0019-id';
  const site3 = 'site-0020-id';
  const site4 = 'site-0021-id';
  const arch1 = 'arch-0001-id';
  const arch2 = 'arch-0002-id';

  return {
    siteSeq: 22,
    users: [
      {
        id: ownerId,
        email: 'owner@local.test',
        password: 'Owner@123',
        full_name: 'Owner (Local)',
        phone: '9999999999',
        role: 'owner',
        is_active: true,
        fuel_enabled: false,
      },
      {
        id: s1Id,
        email: 'salesman1@local.test',
        password: 'Salesman@123',
        full_name: 'Ravi (Salesman 1)',
        phone: '9888888881',
        role: 'salesman',
        is_active: true,
        fuel_enabled: true,
      },
      {
        id: s2Id,
        email: 'salesman2@local.test',
        password: 'Salesman@123',
        full_name: 'Amit (Salesman 2)',
        phone: '9888888882',
        role: 'salesman',
        is_active: true,
        fuel_enabled: false,
      },
    ],
    stages,
    sites: [
      {
        id: site1,
        site_code: 'SITE-0018',
        name: 'Sharma Villa (Gomti Nagar)',
        name_source: 'client',
        is_name_temporary: false,
        location: 'Gomti Nagar, Vibhuti Khand',
        landmark: 'Near Phoenix Mall',
        construction_stage_id: 'st-4',
        assigned_to: s1Id,
        status: 'active',
        remove_reason: null,
        lost_competitor_brand: null,
        removal_requested_by: null,
        removal_request_reason: null,
        follow_up_interval_days: 7,
        last_completed_visit_date: offsetIstDate(-10),
        milestone_1_contact: true,
        milestone_2_visit: true,
        milestone_3_needs: true,
        milestone_4_quote: false,
        milestone_5_order: false,
        remarks: '19mm BWP ply aur laminates ka quote dena hai',
        photo_url: null,
        date_located: offsetIstDate(-14),
      },
      {
        id: site2,
        site_code: 'SITE-0019',
        name: 'Verma Duplex',
        name_source: 'architect',
        is_name_temporary: false,
        location: 'Indira Nagar Sector 14',
        landmark: null,
        construction_stage_id: 'st-3',
        assigned_to: s1Id,
        status: 'active',
        remove_reason: null,
        lost_competitor_brand: null,
        removal_requested_by: null,
        removal_request_reason: null,
        follow_up_interval_days: 7,
        last_completed_visit_date: offsetIstDate(-7),
        milestone_1_contact: true,
        milestone_2_visit: true,
        milestone_3_needs: false,
        milestone_4_quote: false,
        milestone_5_order: false,
        remarks: 'Aaj carpenter se milna hai',
        photo_url: null,
        date_located: offsetIstDate(-9),
      },
      {
        id: site3,
        site_code: 'SITE-0020',
        name: 'Kapoor Clinic',
        name_source: 'client',
        is_name_temporary: true,
        location: 'Aliganj Sector H',
        landmark: 'Purania Chauraha',
        construction_stage_id: 'st-2',
        assigned_to: s1Id,
        status: 'active',
        remove_reason: null,
        lost_competitor_brand: null,
        removal_requested_by: null,
        removal_request_reason: null,
        follow_up_interval_days: 7,
        last_completed_visit_date: null,
        milestone_1_contact: true,
        milestone_2_visit: false,
        milestone_3_needs: false,
        milestone_4_quote: false,
        milestone_5_order: false,
        remarks: 'First visit plan baaki hai',
        photo_url: null,
        date_located: offsetIstDate(-2),
      },
      {
        id: site4,
        site_code: 'SITE-0021',
        name: 'Unassigned Lead (Hazratganj)',
        name_source: 'client',
        is_name_temporary: true,
        location: 'Hazratganj',
        landmark: null,
        construction_stage_id: 'st-3',
        assigned_to: null,
        status: 'active',
        remove_reason: null,
        lost_competitor_brand: null,
        removal_requested_by: null,
        removal_request_reason: null,
        follow_up_interval_days: 7,
        last_completed_visit_date: null,
        milestone_1_contact: false,
        milestone_2_visit: false,
        milestone_3_needs: false,
        milestone_4_quote: false,
        milestone_5_order: false,
        remarks: 'Owner assign karega',
        photo_url: null,
        date_located: today,
      },
    ],
    site_contacts: [
      { id: 'sc-1', site_id: site1, role: 'client', name: 'Rajesh Sharma', phone: '9876500001' },
      { id: 'sc-2', site_id: site1, role: 'carpenter', name: 'Ramesh Mistri', phone: '9876500002' },
      { id: 'sc-3', site_id: site2, role: 'client', name: 'Anil Verma', phone: '9876500003' },
    ],
    follow_ups: [
      {
        id: 'fu-1',
        kind: 'site_visit',
        site_id: site1,
        architect_id: null,
        assigned_to: s1Id,
        title: 'Quote follow-up',
        due_date: offsetIstDate(-3),
        due_time: null,
        certainty: 'confirmed',
        source: 'auto',
        status: 'open',
        previous_id: null,
        reason: null,
        completed_at: null,
      },
      {
        id: 'fu-2',
        kind: 'site_visit',
        site_id: site2,
        architect_id: null,
        assigned_to: s1Id,
        title: 'Carpenter requirement check',
        due_date: today,
        due_time: '11:30',
        certainty: 'confirmed',
        source: 'client',
        status: 'open',
        previous_id: null,
        reason: null,
        completed_at: null,
      },
      {
        id: 'fu-arch-1',
        kind: 'architect_visit',
        site_id: null,
        architect_id: arch1,
        assigned_to: s1Id,
        title: 'Routine Priority A Visit',
        due_date: offsetIstDate(-2),
        due_time: null,
        certainty: 'confirmed',
        source: 'auto',
        status: 'open',
        previous_id: null,
        reason: null,
        completed_at: null,
      },
      {
        id: 'fu-pa-1',
        kind: 'promised_action',
        site_id: null,
        architect_id: arch1,
        assigned_to: s1Id,
        title: 'Laminate shade card bhejna hai',
        due_date: today,
        due_time: null,
        certainty: 'confirmed',
        source: 'manual',
        status: 'open',
        previous_id: null,
        reason: null,
        completed_at: null,
      },
    ],
    visits: [],
    calls: [],
    expected_orders: [],
    orders: [],
    architects: [
      {
        id: arch1,
        name: 'Studio Aakar (Ar. Neha)',
        type: 'Architect',
        phone: '9811111111',
        area: 'Gomti Nagar',
        priority: 'A',
        assigned_to: s1Id,
        visit_with: null,
        relationship_status: 'ACTIVE',
        initial_visit_date: offsetIstDate(-20),
        last_completed_visit_date: offsetIstDate(-17),
        remarks: 'Regular commercial & villa projects',
      },
      {
        id: arch2,
        name: 'Daud Habib Design',
        type: 'Interior Designer',
        phone: '9822222222',
        area: 'Hazratganj',
        priority: null,
        assigned_to: s2Id,
        visit_with: null,
        relationship_status: 'ACTIVE',
        initial_visit_date: null,
        last_completed_visit_date: null,
        remarks: 'Priority needs setup',
      },
    ],
    meetings: [],
    fuel_entries: [
      {
        id: 'fe-1',
        salesman_id: s1Id,
        entry_date: offsetIstDate(-1),
        day_type: 'working',
        start_km: 12400,
        end_km: 12445,
        km_total: 45,
        rate_per_km: 5,
        amount_inr: 225,
        has_issue: false,
        issue_reasons: [],
        correction_reason: null,
        remarks: 'Gomti Nagar + Aliganj round',
      },
    ],
    fuel_payments: [
      {
        id: 'fp-1',
        salesman_id: s1Id,
        payment_date: offsetIstDate(-5),
        amount_inr: 150,
        entry_type: 'payment',
        mode: 'upi',
        reference: 'UPI-4421',
        adjustment_reason: null,
        remarks: 'Weekly fuel advance',
      },
    ],
    holidays: [],
    settings: {
      default_site_interval_days: 7,
      architect_watch_days: 3,
    },
    calendar_connections: [],
    calendar_jobs: [],
    activity_log: [
      {
        id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
        server_time: new Date().toISOString(),
        event_date: today,
        actor_id: ownerId,
        actor_role: 'owner',
        entity_type: 'system',
        entity_id: null,
        salesman_id: null,
        action: 'local_mode_started',
        remarks: 'Local preview mode initialized (Supabase not connected yet)',
        source: 'system',
      },
    ],
    import_batches: [],
    data_issues: [],
  };
}

export function getLocalStore(): LocalStoreState {
  if (!globalForLocalStore.__plywoodLocalStore || !globalForLocalStore.__plywoodLocalStore.sites) {
    globalForLocalStore.__plywoodLocalStore = initStore();
  }
  return globalForLocalStore.__plywoodLocalStore;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}
