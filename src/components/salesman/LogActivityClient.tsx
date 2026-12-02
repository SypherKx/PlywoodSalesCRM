'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { addDays, format, parseISO } from 'date-fns';
import { COPY } from '@/lib/copy';

type ActivityKind = 'visit' | 'call' | 'reschedule' | 'expected_order' | 'report_order';

function readDraft(key: string): { kind?: ActivityKind; discussion?: string; remarks?: string } {
  if (typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as { kind?: ActivityKind; discussion?: string; remarks?: string }) : {};
  } catch {
    return {};
  }
}

interface Props {
  siteId: string;
  todayIst: string;
  stages: Array<{ id: string; name: string }>;
  defaultStageId: string | null;
  hasOpenFollowUp: boolean;
}

export function LogActivityClient({
  siteId,
  todayIst,
  stages,
  defaultStageId,
  hasOpenFollowUp,
}: Props) {
  const router = useRouter();
  const draftKey = `plywood_draft_${siteId}`;

  const [kind, setKind] = useState<ActivityKind>(() => readDraft(draftKey).kind ?? 'visit');
  const [date, setDate] = useState(todayIst);
  const [result, setResult] = useState('Met Client / Carpenter');
  const [discussion, setDiscussion] = useState(() => readDraft(draftKey).discussion ?? '');
  const [productReq, setProductReq] = useState('');
  const [thicknessSpec, setThicknessSpec] = useState('');
  const [approxQty, setApproxQty] = useState('');
  const [rateDiscussed, setRateDiscussed] = useState('');
  const [stageId, setStageId] = useState(defaultStageId ?? '');
  const [m1, setM1] = useState(true);
  const [m2, setM2] = useState(true);
  const [m3, setM3] = useState(false);
  const [m4, setM4] = useState(false);
  const [nextAction, setNextAction] = useState('');
  const [nextDate, setNextDate] = useState('');
  const [callResult, setCallResult] = useState<'baat_hui' | 'nahi_uthaya' | 'callback' | 'not_interested'>('baat_hui');
  const [certainty, setCertainty] = useState<'confirmed' | 'tentative'>('confirmed');
  const [reason, setReason] = useState('');
  const [remarks, setRemarks] = useState(() => readDraft(draftKey).remarks ?? '');
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const saveDraft = () => {
    try {
      localStorage.setItem(draftKey, JSON.stringify({ kind, discussion, remarks }));
    } catch {
      // Ignore
    }
  };

  const quickOffset = (days: number) => {
    const d = format(addDays(parseISO(todayIst), days), 'yyyy-MM-dd');
    if (kind === 'reschedule' || kind === 'expected_order') {
      setDate(d);
    } else {
      setNextDate(d);
    }
  };

  const submitActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setMsg(null);
    saveDraft();

    try {
      const payload: Record<string, unknown> = { type: kind };
      if (kind === 'visit') {
        Object.assign(payload, {
          visit_date: date,
          result,
          discussion,
          product_req: productReq,
          thickness_spec: thicknessSpec,
          approx_qty: approxQty,
          rate_discussed: rateDiscussed,
          construction_stage_id: stageId || null,
          milestone_1_contact: m1,
          milestone_2_visit: m2,
          milestone_3_needs: m3,
          milestone_4_quote: m4,
          next_action: nextAction,
          next_date: nextDate || null,
          remarks,
        });
      } else if (kind === 'call') {
        Object.assign(payload, {
          call_date: date,
          call_result: callResult,
          remarks,
          next_date: nextDate || null,
        });
      } else if (kind === 'reschedule') {
        Object.assign(payload, {
          new_date: nextDate || date,
          certainty,
          reason,
        });
      } else if (kind === 'expected_order') {
        Object.assign(payload, {
          product: productReq || 'Plywood / Laminate',
          approx_qty: approxQty,
          expected_date: nextDate || date,
          notes: remarks,
        });
      }

      const res = await fetch(`/api/sites/${siteId}/activity`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ type: 'err', text: data.error ?? COPY.common.errorGeneric });
        return;
      }

      try {
        localStorage.removeItem(draftKey);
      } catch {
        // Ignore
      }
      setMsg({ type: 'ok', text: 'Activity saved!' });
      router.refresh();
    } catch {
      setMsg({
        type: 'err',
        text: 'Network error — your draft has been saved locally. Please try again.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const chipBtn = (active: boolean) =>
    `min-h-[44px] px-3 rounded-[10px] text-xs font-semibold border transition-colors ${
      active
        ? 'bg-[#1F6F5B] text-white border-[#1F6F5B]'
        : 'bg-white text-[#171A1F] border-[#E3E6EA]'
    }`;

  return (
    <form onSubmit={submitActivity} className="bg-white border border-[#E3E6EA] rounded-[10px] p-4 space-y-4">
      <h2 className="text-base font-bold text-[#171A1F]">{COPY.activityTypes.choose}</h2>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => setKind('visit')} className={chipBtn(kind === 'visit')}>
          {COPY.activityTypes.visit}
        </button>
        <button type="button" onClick={() => setKind('call')} className={chipBtn(kind === 'call')}>
          {COPY.activityTypes.call}
        </button>
        <button
          type="button"
          disabled={!hasOpenFollowUp}
          onClick={() => setKind('reschedule')}
          className={`${chipBtn(kind === 'reschedule')} disabled:opacity-40`}
        >
          {COPY.activityTypes.reschedule}
        </button>
        <button
          type="button"
          onClick={() => setKind('expected_order')}
          className={chipBtn(kind === 'expected_order')}
        >
          {COPY.activityTypes.expectedOrder}
        </button>
        <button
          type="button"
          onClick={() => setKind('report_order')}
          className={`col-span-2 ${chipBtn(kind === 'report_order')}`}
        >
          {COPY.activityTypes.orderReceived}
        </button>
      </div>

      {msg && (
        <div
          className={`rounded-[10px] px-3 py-2 text-sm ${
            msg.type === 'ok' ? 'bg-[#1F6F5B]/10 text-[#1F6F5B]' : 'bg-[#C92A2A]/10 text-[#C92A2A]'
          }`}
        >
          {msg.text}
        </div>
      )}

      {kind === 'visit' && (
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-[#626A75] mb-1">Actual Visit Date</label>
            <input
              type="date"
              max={todayIst}
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#626A75] mb-1">Result</label>
            <input
              value={result}
              onChange={(e) => setResult(e.target.value)}
              className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              placeholder="Product (Ply/Lam)"
              value={productReq}
              onChange={(e) => setProductReq(e.target.value)}
              className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
            />
            <input
              placeholder="Thickness/Spec"
              value={thicknessSpec}
              onChange={(e) => setThicknessSpec(e.target.value)}
              className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
            />
            <input
              placeholder="Approx Qty"
              value={approxQty}
              onChange={(e) => setApproxQty(e.target.value)}
              className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
            />
            <input
              placeholder="Rate Discussed"
              value={rateDiscussed}
              onChange={(e) => setRateDiscussed(e.target.value)}
              className="min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
            />
          </div>
          <select
            value={stageId}
            onChange={(e) => setStageId(e.target.value)}
            className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3 bg-white"
          >
            <option value="">Construction stage (optional)</option>
            {stages.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <div className="flex flex-wrap gap-3 text-xs">
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={m1} onChange={(e) => setM1(e.target.checked)} className="w-4 h-4 accent-[#1F6F5B]" />
              1. Contact
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={m2} onChange={(e) => setM2(e.target.checked)} className="w-4 h-4 accent-[#1F6F5B]" />
              2. Visit
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={m3} onChange={(e) => setM3(e.target.checked)} className="w-4 h-4 accent-[#1F6F5B]" />
              3. Needs
            </label>
            <label className="flex items-center gap-1.5">
              <input type="checkbox" checked={m4} onChange={(e) => setM4(e.target.checked)} className="w-4 h-4 accent-[#1F6F5B]" />
              4. Quote
            </label>
          </div>
          <input
            placeholder="Next action"
            value={nextAction}
            onChange={(e) => setNextAction(e.target.value)}
            className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
          />
          <textarea
            placeholder="Discussion / remarks"
            rows={2}
            value={discussion}
            onChange={(e) => setDiscussion(e.target.value)}
            className="w-full rounded-[10px] border border-[#E3E6EA] p-3"
          />
        </div>
      )}

      {kind === 'call' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['baat_hui', 'Connected'],
                ['nahi_uthaya', 'Not Answered'],
                ['callback', 'Callback'],
                ['not_interested', 'Not Interested'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setCallResult(val)}
                className={chipBtn(callResult === val)}
              >
                {label}
              </button>
            ))}
          </div>
          <textarea
            placeholder="Call remarks"
            rows={2}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            className="w-full rounded-[10px] border border-[#E3E6EA] p-3"
          />
        </div>
      )}

      {kind === 'reschedule' && (
        <div className="space-y-3">
          <div className="flex gap-2">
            <button type="button" onClick={() => setCertainty('confirmed')} className={chipBtn(certainty === 'confirmed')}>
              Confirmed
            </button>
            <button type="button" onClick={() => setCertainty('tentative')} className={chipBtn(certainty === 'tentative')}>
              Tentative
            </button>
          </div>
          <input
            placeholder="Reschedule reason (required)"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
          />
        </div>
      )}

      {kind === 'expected_order' && (
        <div className="space-y-3">
          <input
            placeholder="Product"
            value={productReq}
            onChange={(e) => setProductReq(e.target.value)}
            className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
          />
          <input
            placeholder="Approx Quantity"
            value={approxQty}
            onChange={(e) => setApproxQty(e.target.value)}
            className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
          />
        </div>
      )}

      {kind === 'report_order' && (
        <p className="text-xs text-[#626A75] bg-[#F1F3F5] p-3 rounded-[10px]">
          This marks Milestone 5 (Order Reported) and sends it to the Owner for verification. Order number and value are entered by the Owner.
        </p>
      )}

      {(kind === 'visit' || kind === 'call' || kind === 'reschedule' || kind === 'expected_order') && (
        <div className="space-y-2">
          <label className="block text-xs font-medium text-[#626A75]">
            {kind === 'expected_order' ? 'Expected Date' : 'Next Follow-up Date (Auto if blank)'}
          </label>
          <div className="flex flex-wrap gap-1.5">
            {[
              ['Tomorrow', 1],
              ['3 days', 3],
              ['7 days', 7],
              ['15 days', 15],
            ].map(([lbl, d]) => (
              <button
                key={lbl}
                type="button"
                onClick={() => quickOffset(d as number)}
                className="min-h-[36px] px-2.5 rounded-[8px] border border-[#E3E6EA] text-xs font-medium hover:bg-[#F1F3F5]"
              >
                {lbl}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setNextDate('')}
              className="min-h-[36px] px-2.5 rounded-[8px] border border-[#E3E6EA] text-xs font-medium hover:bg-[#F1F3F5]"
            >
              Auto
            </button>
          </div>
          <input
            type="date"
            value={nextDate}
            onChange={(e) => setNextDate(e.target.value)}
            className="w-full min-h-[44px] rounded-[10px] border border-[#E3E6EA] px-3"
          />
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="w-full min-h-[44px] rounded-[10px] bg-[#1F6F5B] text-white font-semibold hover:bg-[#195a49] disabled:opacity-60"
      >
        {submitting ? COPY.common.saving : COPY.common.save}
      </button>
    </form>
  );
}
