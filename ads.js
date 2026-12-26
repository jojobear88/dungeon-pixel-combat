// Rewarded ads, off until ON is true. The game only ever talks to ADS:
//   ADS.prepare(placement)  ask for an ad for this offer; ready() turns true, and onchange runs, once there is one
//   ADS.ready(placement)    true when an ad can be shown right now
//   ADS.show(placement)     call from the player's own click; resolves to 'viewed', 'dismissed' or 'none'
// A reward may be given for 'viewed' only.
{
const ON = false; // turn on only once Google has approved both the site and H5 Games Ads, and privacy.html describes the ads. While off, no ad code is loaded.
const CLIENT = 'ca-pub-3438298690403578'; // the AdSense publisher id, the same as in ads.txt

const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
let offer = null, busy = false; // offer: { placement, open } once the provider has an ad
const changed = () => ADS.onchange?.();
const rest = on => window.GAME.rest(on);

// ---------- Google's Ad Placement API: https://developers.google.com/ad-placement ----------
const google = {
  state: '', // '', 'loading', 'on'
  start(then) {
    if (this.state === 'on') return then(); if (this.state) return; this.state = 'loading';
    const s = document.createElement('script'); s.async = true; s.crossOrigin = 'anonymous'; s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${CLIENT}`; s.dataset.adClient = CLIENT; if (local) s.dataset.adbreakTest = 'on';
    window.adsbygoogle = window.adsbygoogle || []; s.onload = () => { this.state = 'on'; this.push({ preloadAdBreaks: 'on', sound: window.GAME.muted() ? 'off' : 'on', onReady: () => then() }); };
    s.onerror = () => { this.state = ''; s.remove(); }; document.head.append(s); // blocked or no network: no offer, so no button
  },
  push(o) { window.adsbygoogle.push(o); },
  ask(placement, got) {
    this.start(() => {
      let on = {}; if (!wanted(placement)) return;
      this.push({ type: 'reward', name: placement,
        beforeReward: open => got({ open: h => { on = h; this.push({ sound: window.GAME.muted() ? 'off' : 'on' }); open(); } }),
        beforeAd: () => on.begin?.(), afterAd: () => on.end?.(), adViewed: () => on.done?.('viewed'), adDismissed: () => on.done?.('dismissed'), adBreakDone: () => on.done?.('none') });
    });
  },
};

// ---------- a stand-in for tests, on this computer only: ?ads=fake shows a dummy ad, ?ads=none never has one ----------
const fake = {
  ask(placement, got) {
    if (mode !== 'fake') return;
    setTimeout(() => got({ open(h) {
      h.begin(); const box = document.createElement('div'); box.id = 'fakeAd'; box.style.cssText = 'position:fixed;inset:0;z-index:99;display:grid;place-content:center;gap:16px;background:#222;color:#fff;font:24px sans-serif;text-align:center';
      box.innerHTML = '<p>Quảng cáo thử</p><button type="button" style="min-height:48px;padding:0 20px;background:#555">Đóng</button>'; document.body.append(box);
      const end = r => { clearTimeout(t); box.remove(); h.done(r); h.end(); }, t = setTimeout(() => end('viewed'), 2000); box.querySelector('button').onclick = () => end('dismissed');
    } }), 60);
  },
};

const mode = local ? new URLSearchParams(location.search).get('ads') : null;
const provider = mode ? fake : ON && /^ca-pub-\d{16}$/.test(CLIENT) && /^https?:$/.test(location.protocol) ? google : null;
let want = null; const wanted = p => want === p && !busy;

window.ADS = {
  onchange: null,
  prepare(placement) {
    want = placement; offer = null; changed(); if (!provider || !navigator.onLine || busy) return;
    provider.ask(placement, o => { if (!wanted(placement)) return; offer = { placement, ...o }; changed(); });
  },
  ready: placement => !!offer && offer.placement === placement && !busy && navigator.onLine,
  show(placement) {
    if (!this.ready(placement)) return Promise.resolve('none');
    const { open } = offer; offer = null; busy = true; changed();
    return new Promise(res => {
      let over = false, slow = 0; const finish = r => { if (over) return; over = true; clearTimeout(slow); busy = false; res(r); changed(); };
      slow = setTimeout(() => finish('none'), 15000); // nothing opened: give the player the game back
      try { open({ begin() { clearTimeout(slow); rest(true); }, end() { rest(false); }, done: finish }); } catch { rest(false); finish('none'); }
    });
  },
};
addEventListener('offline', changed); addEventListener('online', () => { if (want && !busy) window.ADS.prepare(want); });
}
