# ASSUMPTIONS.md — Plywood Centre Field Sales CRM

All temporary defaults and business rules below are configurable (via `app_settings`, `holidays`, `profiles`, or Owner UI) and will be updated once the client confirms team details.

## Temporary Defaults (Client Confirmation Pending)
1. **Default site follow-up interval:** `7` days (`app_settings.default_site_interval_days = 7`).
2. **Architect priority (`A/B/C`):** Set by **Owner only**. Salesmen cannot set or change architect priority.
3. **Weekly off:** **Sunday** (`app_settings.weekly_off_days = ["sunday"]`). Auto-suggested follow-up dates skip Sundays and entries in `holidays` / `user_leaves` to the next working day. However, Sunday field/fuel entries are still allowed if a salesman logs work on Sunday.
4. **Fuel eligibility:** `profiles.fuel_enabled` defaults to `false` for all new salesmen until the Owner explicitly enables it.
5. **Team identities & terminology:**
   - Do **not** merge `"Sant Yadav"` and `"S yadav | Pwc"` automatically until the client confirms they are the same person.
   - Treat `"Austin"` and `"PWC"` as plain text labels/tags in imported notes/names.
   - Use dummy users/data for development and testing until the client provides the confirmed team roster.
6. **Hosting & Google Cloud:** Hosting provider is undecided (must permit commercial use, e.g., Vercel Pro / self-hosted Node). Google Cloud OAuth consent screen & Production verification steps will be documented in Phase 7.

## Architectural & Data Rules
7. **Time zone:** All business dates, "today", "overdue" (midnight rollover), same-day edit windows, and calendar events use `Asia/Kolkata` (IST).
8. **Single source of truth for next dates:** `follow_ups` is the sole source of truth for open site visits, architect visits, and promised actions. `sites` and `architects` do not store `agreed_next_date`; views derive it from the open `follow_ups` row.
9. **Protected writes via RPCs:** `follow_ups`, `visits`, `calls`, `meetings`, `orders` verification, and protected `sites`/`architects` columns are mutated through `SECURITY DEFINER` Postgres RPCs (`SET search_path = public, pg_temp`) that validate `auth.uid()`, `is_active`, role, and ownership, and write `activity_log` in the same transaction.
10. **Activity log immutability:** `activity_log` is strictly append-only; `UPDATE`, `DELETE`, and `TRUNCATE` are revoked and blocked by triggers for all application roles (including `service_role`).
11. **Orders:** Salesman reports an order with `order_number`, `order_date`, and `value_inr` left `NULL`. Owner fills and verifies all three. At most one `verified` first order is allowed per site.
12. **Fuel:** Rates (`₹4/km`, `₹5/km` from `2026-07-01`) and `amount_inr` are computed server-side. Invalid or incomplete readings save with `has_issue = true` and `NULL` totals so they are excluded from payable totals and flagged. Feb–May 2026 is settled history; payable ledger starts `2026-06-01` at `₹0`.
13. **Google Calendar scope:** Uses `https://www.googleapis.com/auth/calendar.events.owned` (narrowest scope for creating/updating/deleting events on calendars owned by the user).
14. **Import & Reconciliation:** Invalid phone numbers become `NULL` in main phone columns, with raw values preserved in `data_issues`. Reconciliation as of `2026-12-02` runs in two steps: (1) sheet auto dates (`11 active, 5 overdue, 5 needs planning, 1 upcoming`), (2) applying owner-approved dates from remarks and showing the diff.
