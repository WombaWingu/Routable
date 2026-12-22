// What the device may log: the same lists as private.analytics_event_ok and log_events in
// supabase/migrations/20261219190100_analytics_events.sql. lib/analytics.mjs checks props against them before queueing
// (re-review F39), and supabase/tests/analytics-contract.test.mjs fails if they and the migration differ.

/** Each event and the prop keys it may carry. */
export const ALLOWED = {
  app_opened: ["entry", "first_on_device", "condition"],
  walks_browsed: ["surface", "result_count", "filters_on"],
  walk_opened: ["walk_id", "source", "rank"],
  suggestions_shown: ["surface", "count", "via"],
  walk_created: ["anchors", "stops"],
  walk_started: ["walk_session", "walk_id", "source_kind", "origin", "prompt", "ms_since_open", "condition"],
  walk_resume_offered: ["walk_session", "where"],
  walk_resumed: ["walk_session", "where", "minutes_away"],
  walk_end_opened: ["walk_session", "stops_reached", "has_memories", "where"],
  walk_ended: ["walk_session", "status", "stops_reached", "stops_total", "ms_since_start", "minutes", "kept", "reason", "where"],
  walk_left: ["walk_session", "via"],
  walk_replace_asked: ["walk_session", "via", "stops_reached"],
  walk_replace_confirmed: ["walk_session", "via", "stops_reached"],
  walk_replace_cancelled: ["walk_session", "via", "stops_reached"],
  walk_restored: ["walk_session", "minutes_since_save", "landing"],
  walk_deleted: ["where", "status", "had_photos"],
  walk_logged: ["walk_session", "days_ago", "has_photos"],
  saved: ["what", "where", "walk_id"],
  plan_saved: ["days_ahead", "walk_id"],
  memory_created: ["kind", "phase", "walk_session"],
  memory_viewed: ["surface", "age_bucket", "walk_session"],
  share_created: ["kind"],
  share_link_opened: ["kind", "recipient_state"],
  feed_opened: [],
  prompt_shown: ["prompt", "where", "browser"],
  prompt_acted: ["prompt", "where", "browser"],
  feedback_given: ["item", "value"],
  api_usage: ["maps", "nearby", "details", "photos", "routes", "autocomplete"],   // the billed ones: photo-only lookups are free
  error_shown: ["area", "kind", "where"],
  sync_recovered: ["after_seconds", "attempts"],
  signout_started: ["unsynced_items", "browser_only_photos", "online"],
  signout_confirm_shown: ["reason"],
  signout_completed: ["removed_items", "removed_photos", "confirmed"],
  signout_cancelled: ["reason"],
  guest_claim_shown: ["walks", "favorites", "plans", "photos"],
  guest_claim_added: ["walks"],
  guest_claim_left: ["walks"],
  guest_claim_failed: ["walks"],
  account_created_from_guest: ["walks_kept", "photos_kept"],
  history_delete_opened: ["scope"],
  history_delete_download_tapped: ["scope"],
  history_deleted: ["scope"],   // no counts of what was erased (decision 28.5)
  history_delete_failed: ["scope", "kind"],
  history_reset_applied: ["removed_local", "kept_in_progress"],
  tester_code_entered: ["via"],
  analytics_off: [],
};

/** A prop with a rule: one of the listed strings, or a whole number from 0 to the maximum (re-review F31). */
export const RULES = {
  app_opened: {entry: ["direct", "share_link", "invite", "home_screen"]},
  walks_browsed: {result_count: 1000},
  walk_opened: {source: ["catalogue", "suggestion", "from_here", "discover", "saved", "today", "link", "feed", "made"], rank: 1000},   // as walk_started.origin (V-2)
  suggestions_shown: {count: 50, via: ["view", "tap"]},   // view: the on-screen rule, or as it opens; tap: a tap came first (V-1)
  walk_created: {anchors: 50, stops: 50},
  walk_started: {
    source_kind: ["premade", "custom", "shared_copy"],
    origin: ["catalogue", "suggestion", "from_here", "discover", "saved", "today", "link", "feed", "made"],   // made: the editor (decision 28.3)
    prompt: ["next_up", "finish_suggestion", "guest_durability"],
    ms_since_open: 86400000,
  },
  walk_resumed: {where: ["bar", "list_card", "link", "reload", "finish", "walk_page"], minutes_away: ["0_1", "2_7", "8_30", "31_plus"]},
  walk_end_opened: {where: ["walk", "bar"], stops_reached: 50},
  walk_ended: {
    status: ["completed", "ended_early"],
    where: ["walk", "bar"],
    reason: ["user", "timeout", "replaced"],
    stops_reached: 50,
    stops_total: 50,
    ms_since_start: 172800000,
    minutes: 2880,
  },
  walk_left: {via: ["all_walks", "back", "tab", "link", "other"]},
  walk_replace_asked: {via: ["start", "link", "walk_this", "lobby", "profile"], stops_reached: 50},
  walk_replace_confirmed: {via: ["start", "link", "walk_this", "lobby", "profile"], stops_reached: 50},
  walk_replace_cancelled: {via: ["start", "link", "walk_this", "lobby", "profile"], stops_reached: 50},
  walk_restored: {minutes_since_save: ["0_1", "2_7", "8_30", "31_plus"], landing: ["walk", "link"]},
  walk_deleted: {status: ["in_progress", "completed", "ended_early", "logged"]},
  plan_saved: {days_ahead: 400},
  memory_viewed: {age_bucket: ["0_1", "2_7", "8_30", "31_plus"]},
  prompt_shown: {prompt: ["next_up", "finish_suggestion", "guest_durability"]},
  prompt_acted: {prompt: ["next_up", "finish_suggestion", "guest_durability"]},
  feedback_given: {value: 5},
  api_usage: {maps: 1000, nearby: 1000, details: 1000, photos: 1000, routes: 1000, autocomplete: 1000},
  sync_recovered: {after_seconds: 2592000, attempts: 1000},
  signout_started: {unsynced_items: 5000, browser_only_photos: 5000},
  signout_completed: {removed_items: 5000, removed_photos: 5000},
  guest_claim_shown: {walks: 5000, favorites: 5000, plans: 5000, photos: 5000},
  guest_claim_added: {walks: 5000},
  guest_claim_left: {walks: 5000},
  guest_claim_failed: {walks: 5000},
  account_created_from_guest: {walks_kept: 5000, photos_kept: 5000},
  history_reset_applied: {removed_local: 5000, kept_in_progress: 10},
  tester_code_entered: {via: ["link", "profile"]},
};

/** Props an event can't go without (re-review F26, decision 17). */
export const REQUIRED = {
  walk_started: ["walk_session", "walk_id", "origin"],
  walk_ended: ["walk_session", "status"],
  tester_code_entered: ["via"],
};

/** Events that need a guest or account session; without one the database answers needs_session (re-review F4, F27). */
export const NEEDS_SESSION = ["walk_started", "walk_ended", "memory_created", "memory_viewed"];
