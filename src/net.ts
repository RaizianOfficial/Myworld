const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const random = () =>
  Array.from(
    crypto.getRandomValues(new Uint8Array(11)),
    (n) => alphabet[n % 32],
  ).join('')
const relay = import.meta.env.VITE_RELAY === '1'
export function newCode() {
  return (relay ? 'M' : 'F') + random()
}
export const format = (c: string) => c.match(/.{1,4}/g)?.join(' ') || ''
export class Link {
  online = false
  ended = false
  direct = false
  status = 'Connecting'
  ping = 0
  private key = crypto.randomUUID().replaceAll('-', '')
  private peer?: RTCPeerConnection
  private dc?: RTCDataChannel
  private firebase?: Awaited<ReturnType<typeof import('./firebase').connect>>
  private frame = ''
  private signal = ''
  private seen = ''
  private session = ''
  private last = 0
  private stamp = 0
  private next = 0
  private iceAt = 0
  private pong = 0
  private sender = ''
  constructor(
    public host: boolean,
    public code: string,
    public read: (x: any) => void,
  ) {}
  async start() {
    if (!/^[A-Z2-9]{12}$/.test(this.code))
      throw Error('Enter the 12-character code')
    if (this.code[0] !== (relay ? 'M' : 'F'))
      throw Error('Use the same game link as your partner')
    if (relay) {
      await this.http('open')
      this.poll()
    } else {
      const { connect } = await import('./firebase')
      this.firebase = await connect(
        this.code,
        this.host,
        this.receive,
        this.lost,
      )
    }
    this.status = 'Waiting for partner'
    addEventListener('pagehide', () => this.close(), { once: true })
  }
  private lost = () => {
    this.status = 'Room closed · leave to retry'
    this.ended = true
    this.offline()
  }
  private offline() {
    this.online = false
    this.direct = false
    this.peer?.close()
    this.peer = undefined
    this.dc = undefined
    this.pong = 0
    this.seen = ''
    this.session = ''
    this.iceAt = 0
  }
  private async http(op: string, frame?: string, signal?: string) {
    const r = await fetch('/room', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        op,
        code: this.code,
        host: this.host,
        key: this.key,
        frame,
        signal,
      }),
      keepalive: op === 'close',
      signal: AbortSignal.timeout(8500),
    })
    const x = await r.json()
    if (!r.ok) {
      if (op === 'sync' && r.status === 403) this.lost()
      throw Error(x.error || 'Room server unavailable')
    }
    return x
  }
  private async poll() {
    if (this.ended) return
    let wait = 0
    try {
      const f = this.frame,
        s = this.signal
      const x = await this.http('sync', f || undefined, s || undefined)
      if (f === this.frame) this.frame = ''
      if (s === this.signal) this.signal = ''
      this.receive(x)
      wait = this.direct ? 2800 : this.online ? 65 : 1050
    } catch {
      this.status = 'Reconnecting…'
      wait = 1200
    }
    if (!this.ended) setTimeout(() => this.poll(), wait)
  }
  private receive = (x: any) => {
    if (this.ended) return
    if (x.online === false) {
      this.offline()
      this.status = 'Waiting for partner'
      return
    }
    if (x.online) this.online = true
    if (!this.online) return
    if (!this.direct) this.status = 'Together · relay'
    if (x.frame && !this.direct) this.decode(x.frame)
    if (x.signal && x.signal !== this.seen) {
      this.seen = x.signal
      try {
        const s = JSON.parse(x.signal)
        if (!this.host && s.offer) this.setup(s).catch(() => {})
        if (this.host && s.answer && s.id === this.session)
          this.peer?.setRemoteDescription(s.answer).catch(() => {})
      } catch {}
    }
  }
  private decode = (v: string) => {
    if (typeof v !== 'string' || v.length > 16000) return
    try {
      const x = JSON.parse(v)
      if (x?.ping) {
        this.dc?.send(JSON.stringify({ pong: x.ping }))
        return
      }
      if (x?.pong) {
        this.ping = Math.max(1, Math.round(performance.now() - x.pong))
        return
      }
      if (x?.id !== this.sender) {
        this.pong = 0
        this.sender = x?.id
      }
      if (x?.id && x.n >= (this.pong || 0)) {
        this.pong = x.n
        this.read(x)
      }
    } catch {}
  }
  private async setup(offer?: any) {
    this.iceAt = performance.now()
    this.peer?.close()
    const id = (this.session = offer?.id || random())
    const p = (this.peer = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    }))
    const open = (c: RTCDataChannel) => {
      this.dc = c
      c.onmessage = (e) => this.decode(e.data)
      c.onopen = () => {
        if (this.dc === c) {
          this.direct = true
          this.status = 'Together · direct'
        }
      }
      c.onclose = () => {
        if (this.dc === c) {
          this.direct = false
          this.iceAt = 0
        }
      }
    }
    if (offer) {
      p.ondatachannel = (e) => open(e.channel)
      await p.setRemoteDescription(offer.offer)
    } else
      open(p.createDataChannel('world', { ordered: false, maxRetransmits: 0 }))
    await p.setLocalDescription(
      offer ? await p.createAnswer() : await p.createOffer(),
    )
    if (p.iceGatheringState !== 'complete')
      await new Promise<void>((done) => {
        setTimeout(done, 2300)
        p.onicegatheringstatechange = () => {
          if (p.iceGatheringState === 'complete') done()
        }
      })
    if (this.peer !== p || this.ended) return
    const msg = JSON.stringify({
      id,
      [offer ? 'answer' : 'offer']: p.localDescription,
    })
    if (this.firebase) this.firebase.send('s', msg)
    else this.signal = msg
  }
  send(data: any, t: number) {
    if (!this.online || this.ended || t < this.next) return
    if (
      this.host &&
      !this.direct &&
      (!this.iceAt || t - this.iceAt > 22000) &&
      window.RTCPeerConnection
    )
      this.setup().catch(() => {})
    this.next = t + (this.direct ? 50 : this.firebase ? 115 : 95)
    const msg = JSON.stringify({
      ...data,
      id: this.key.slice(0, 6),
      n: Date.now(),
    })
    if (this.direct && this.dc?.readyState === 'open') {
      if (this.dc.bufferedAmount < 24000) this.dc.send(msg)
      if (t - this.stamp > 3000) {
        this.stamp = t
        this.dc.send(JSON.stringify({ ping: t }))
      }
    } else if (this.firebase) {
      if (t - this.last > 115) {
        this.last = t
        this.firebase.send('f', msg)
      }
    } else this.frame = msg
  }
  close() {
    if (this.ended) return
    this.ended = true
    this.offline()
    this.firebase?.close()
    if (relay) this.http('close').catch(() => {})
  }
}
