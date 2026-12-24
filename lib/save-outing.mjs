import { deleteUnfinishedActivity, resolvePlaceIds } from './activity-stops.mjs'

export async function saveOuting(name, googlePlaceIds) {
  const outingName = name.trim()
  const orderedIds = googlePlaceIds.map((id) => id.trim())

  if (!outingName) throw new Error('Name your walk.')
  if (!orderedIds.length) throw new Error('Add at least one stop.')
  if (orderedIds.some((id) => !id)) {
    throw new Error('Enter a Google Place ID for each stop.')
  }
  if (new Set(orderedIds).size !== orderedIds.length) {
    throw new Error('Use a different Google Place ID for each stop.')
  }

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    throw new Error('Configure the Supabase URL and publishable key in .env.local before saving.')
  }

  const { supabase } = await import('./supabase.mjs')
  const { data: { session }, error: sessionError } = await supabase.auth.getSession()
  if (sessionError) throw sessionError
  if (!session) {
    const { error: signInError } = await supabase.auth.signInAnonymously()
    if (signInError) throw signInError
  }

  const placeIds = await resolvePlaceIds(supabase, orderedIds)
  const { data: activity, error: activityError } = await supabase
    .from('activities')
    .insert({ name: outingName })
    .select('id')
    .single()

  if (activityError?.code === '23505'
    && activityError.message?.includes('unique constraint "activities_user_name_unique"')) {
    throw Object.assign(new Error('You already have a walk with that name.'), { code: 'name_taken' })
  }
  if (activityError) throw activityError

  try {
    const { error: stopsError } = await supabase.from('activity_stops').insert(
      orderedIds.map((id, index) => ({
        activity_id: activity.id,
        place_id: placeIds.get(id),
        position: index + 1,
      })),
    )
    if (stopsError) throw stopsError
  } catch (stopsError) {
    await deleteUnfinishedActivity(supabase, activity.id)
    throw stopsError
  }

  return activity.id
}

/** The new row's id, or an error once nobody has answered for `ms`: a save isn't held up by a connection that hangs. */
export async function answered(saving, ms = 8000) {
  let timer
  try {
    return await Promise.race([saving, new Promise((_, no) => { timer = setTimeout(() => no(new Error('No answer.')), ms) })])
  } finally { clearTimeout(timer) }
}

// What "Delete walk" removes online for a walk you saved: the row Save walk made for it, by its id. Never by title: a
// walk you logged can share the title, and deleting it takes its photos and shares with it (on delete cascade).
// Guests too: their row keeps the name taken (activities_user_name_unique) until it's gone.
// A walk that was never saved online deletes nothing: Save walk only goes online when every stop is a Google place,
// and since ids are kept every walk carries outingId (null when it was kept on this device only).
export async function deleteSavedOuting(client, walk, ms) {
  if (!mayHaveRow(walk)) return
  // Without a connection a session that ran out can't be renewed. supabase-js tries for up to 30 s, then says "no session" and why.
  const { data, error: unheard } = await answered(client.auth.getSession(), ms)
  if (unheard?.name === 'AuthRetryableFetchError') throw unheard
  if (!data?.session) return // never saved online from here, or that guest session is gone: nothing we can reach
  const rows = client.from('activities').delete().eq('status', 'planned') // only Save walk makes 'planned' rows
  const { error } = walk.outingId ? await rows.eq('id', walk.outingId) : await rows.eq('name', walk.title)
  if (error) throw error
}

/** Whether the server can hold a row for this walk. Any other was only ever in this browser: deleting it needs no server. */
export const mayHaveRow = walk => Boolean(walk.outingId) || savedBeforeIdsWereKept(walk)

// shortcut: walks saved before outingId was kept go by title, still only among planned rows (one per name, by
// activities_user_name_unique). Drop this path once no profile_state row holds a custom: walk without an outingId key
// (read-only check: select count(*) from profile_state, jsonb_array_elements(data->'customWalks') w
//  where w->>'id' like 'custom:%' and not w ? 'outingId'), or after a one-time pass attaches ids to old walks.
function savedBeforeIdsWereKept(walk) {
  return String(walk.id).startsWith('custom:') // a friend's walk saved for later never had a row
    && !('outingId' in walk) // made by a release that kept no id: one made since has the key, null when device-only
    && !(walk.stops ?? []).some(stop => !stop.placeId) // a stop that isn't a Google place: Save walk kept it on the device
}
