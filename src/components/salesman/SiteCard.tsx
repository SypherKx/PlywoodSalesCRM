import Link from 'next/link';
import { ArrowDown, ArrowUp, ExternalLink, Phone } from 'lucide-react';
import { formatDisplayDate } from '@/lib/dates';
import { COPY } from '@/lib/copy';

export interface SiteCardData {
  id: string;
  site_code: string;
  name: string;
  location: string;
  last_completed_visit_date: string | null;
  next_follow_up_date: string | null;
  planning_status: 'Overdue' | 'Due Today' | 'Upcoming' | 'Needs Planning';
  days_late: number;
  lead_stage: string;
  progress_pct: number;
  next_action: string | null;
  phone: string | null;
  missing_details?: boolean;
}

const STATUS_PILL: Record<SiteCardData['planning_status'], string> = {
  Overdue: 'text-[#e03131]',
  'Due Today': 'text-[#f08c00]',
  Upcoming: 'text-[#1971c2]',
  'Needs Planning': 'text-[#8c5a00]',
};

export function SiteCard({ site }: { site: SiteCardData }) {
  const initials = site.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <article className="crm-card p-4 flex flex-col justify-between gap-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-[#e3e6ea] bg-white text-xs font-bold">
            <ArrowDown className="w-3.5 h-3.5 text-[#1971c2]" />
            <span className={STATUS_PILL[site.planning_status]}>
              {site.planning_status}
              {site.days_late > 0 ? ` · ${site.days_late}d` : ''}
            </span>
            <ArrowUp className="w-3.5 h-3.5 text-[#e03131]" />
          </div>
          <span className="px-2 py-0.5 rounded-[4px] bg-[#e6f6e8] text-[#1e7e28] text-xs font-bold">
            {site.progress_pct}%
          </span>
        </div>

        <span className="px-2 py-0.5 rounded-[8px] bg-[#f2f4f7] text-[#495057] text-xs font-medium">
          {site.site_code}
        </span>
      </div>

      <div className="flex items-start gap-3">
        <div className="w-11 h-11 rounded-[8px] bg-[#f2f4f7] border border-[#e3e6ea] text-[#111315] font-bold text-sm flex items-center justify-center shrink-0">
          {initials || 'ST'}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-[18px] leading-snug font-bold text-[#111315] truncate">
            {site.name}
          </h3>
          <p className="text-xs font-medium text-[#495057] truncate">{site.location}</p>
          <div className="mt-1.5 flex items-baseline gap-2">
            <span className="text-base font-bold text-[#30a83c]">{site.lead_stage}</span>
            <span className="text-xs font-medium text-[#868e96]">
              Next: {formatDisplayDate(site.next_follow_up_date)}
            </span>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="px-2 py-0.5 rounded-[4px] bg-[#f2f4f7] text-[#495057] font-medium">
          Last visit: {formatDisplayDate(site.last_completed_visit_date)}
        </span>
        {site.missing_details && (
          <span className="px-2 py-0.5 rounded-[4px] bg-[#fff9db] text-[#8c5a00] font-bold">
            {COPY.sites.missingDetails}
          </span>
        )}
      </div>

      {site.next_action && (
        <p className="text-xs font-medium text-[#495057] truncate">
          Next: {site.next_action}
        </p>
      )}

      <div className="pt-1 flex items-center gap-2">
        {site.phone ? (
          <a
            href={`tel:${site.phone}`}
            className="min-h-[40px] px-4 inline-flex items-center justify-center gap-1.5 btn-outline-neutral-pill hover:bg-[#f2f4f7]"
          >
            <Phone className="w-3.5 h-3.5 text-[#30a83c]" />
            <span>{COPY.common.call}</span>
          </a>
        ) : (
          <span className="min-h-[40px] px-3 inline-flex items-center justify-center rounded-full border border-[#e3e6ea] text-xs text-[#868e96]">
            No phone
          </span>
        )}
        <Link
          href={`/sites/${site.id}`}
          className="min-h-[40px] flex-1 px-4 inline-flex items-center justify-center gap-1.5 btn-primary-pill"
        >
          <span>{COPY.common.update}</span>
          <ExternalLink className="w-3.5 h-3.5" />
        </Link>
      </div>
    </article>
  );
}
