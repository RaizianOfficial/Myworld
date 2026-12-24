// Optional same-origin Cloudflare relay. No player identifiers leave the room.
export async function relay(request, db) {
  const fail = (error, status = 400) => Response.json({ error }, { status })
  if (!db) return fail('Room server not configured', 503)
  if (
    request.method !== 'POST' ||
    !request.headers.get('content-type')?.startsWith('application/json')
  )
    return fail('Bad request')
  if (Number(request.headers.get('content-length')) > 28000)
    return fail('Too large', 413)
  let body
  try {
    body = await request.json()
  } catch {
    return fail('Invalid request')
  }
  const { op, code, key, host, frame, signal } = body || {}
  if (
    !/^[A-Z2-9]{12}$/.test(code) ||
    !/^[a-f0-9]{32}$/.test(key) ||
    typeof host !== 'boolean' ||
    [frame, signal].some(
      (v) => v != null && (typeof v !== 'string' || v.length > 16000),
    )
  )
    return fail('Invalid room')
  const now = Date.now(),
    side = host ? 'a' : 'b',
    other = host ? 'b' : 'a'
  const q = (sql, ...args) => db.prepare(sql).bind(...args)
  const ok = () => Response.json({ ok: true })
  if (op === 'open') {
    if (host) {
      await q(
        'delete from rooms where t<? or at<?',
        now - 43200000,
        now - 180000,
      ).run()
      const row = await q(
        'insert or ignore into rooms(code,a,t,at) values(?,?,?,?) returning code',
        code,
        key,
        now,
        now,
      ).first()
      return row ? ok() : fail('Create a fresh room', 409)
    }
    const row = await q(
      'update rooms set b=?,bt=?,bf=null,bsig=null,asig=null where code=? and (b is null or bt<?) and at>? and t>? returning code',
      key,
      now,
      code,
      now - 90000,
      now - 90000,
      now - 43200000,
    ).first()
    return row ? ok() : fail('Room full or code expired', 403)
  }
  if (op === 'close') {
    await q(
      host
        ? 'delete from rooms where code=? and a=?'
        : 'update rooms set b=null,bt=null,bf=null,bsig=null,asig=null where code=? and b=?',
      code,
      key,
    ).run()
    return ok()
  }
  if (op !== 'sync') return fail('Invalid operation')
  const sql =
    'update rooms set ' +
    side +
    't=?, ' +
    side +
    'f=coalesce(?, ' +
    side +
    'f), ' +
    side +
    'sig=coalesce(?, ' +
    side +
    'sig) where code=? and ' +
    side +
    '=? and t>? returning ' +
    other +
    'f as frame, ' +
    other +
    'sig as signal, ' +
    other +
    't as seen'
  const row = await q(
    sql,
    now,
    frame ?? null,
    signal ?? null,
    code,
    key,
    now - 43200000,
  ).first()
  if (!row) return fail('Room closed', 403)
  return Response.json(
    row.seen > now - 20000
      ? { online: true, frame: row.frame, signal: row.signal }
      : { online: false },
  )
}
export const onRequest = ({ request, env }) => relay(request, env.DB)
