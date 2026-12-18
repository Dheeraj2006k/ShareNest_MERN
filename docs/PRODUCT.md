# Product
ShareNest lets neighbors lend and borrow one physical tool/appliance per listing. One community per user; multiple communities supported, isolated. Contextual owner/borrower, no global roles or admin UI. Guests see landing/auth only; unjoined users see onboarding/profile/logout.

## Mandatory scope
F01 auth; F02 invite onboarding; F03 profile; F04 catalogue; F05 search/filter/pagination; F06 create/edit listing; F07 pause/resume/archive; F08 calendar; F09 request; F10 approve/reject/cancel; F11 exclusive calendar slots; F12 handover/condition; F13 exclusive physical possession; F14 two-stage return; F15 return condition/early release; F16 expiry/overdue; F17 borrowing/lending history; F18 private activity timeline; F19 actionable dashboard; F20 demo seed.
P1 only after core works: F21 in-app notifications, F22 image uploads, F23 catalogue-wide date filter. Image URL fields are supported independently of upload. No payments, deposits, chat, reviews, admin, location tracking, AI recommendations, mobile native app or scheduled reminders.

## Main workflow
Register → join via invite → browse active listings → select inclusive dates → request → owner approves → owner confirms handover with condition → borrower initiates return → owner confirms return with condition. Either party can cancel approved bookings before handover; borrower cancels pending; owner rejects pending. Dashboard highlights incoming requests, returns needing confirmation, current loans, pickups/returns, overdue and recent private activity.
