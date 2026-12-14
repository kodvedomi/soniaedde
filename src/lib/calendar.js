// Napojení na Google Kalendář Sonie – jen informace „obsazeno / volno“, bez názvů a podrobností akcí.
//
// Co je potřeba nastavit (jednorázově):
// 1) Soňa v Google Kalendáři: Nastavení → její kalendář → Oprávnění k přístupu →
//    zaškrtnout „Zpřístupnit veřejnosti“ a zvolit „Zobrazit pouze volno/zaneprázdněno (skrýt podrobnosti)“.
// 2) V Google Cloud Console zapnout „Google Calendar API“ a vytvořit API klíč
//    omezený na web https://soniaedde.cz/* a jen na Google Calendar API.
// 3) Klíč a ID kalendáře (obvykle její e-mail) doplnit sem dolů.
export const CALENDAR_ID = 'eddesonia@gmail.com';
export const CALENDAR_KEY = ''; // sem patří API klíč z Google Cloud – dokud je prázdný, kalendář jen nabízí výběr data

// Den se počítá jako „obsazeno“, když mezi DAY_START a DAY_END zbývají méně než 2 hodiny volna.
export const DAY_START = 8 * 60;   // 8:00
export const DAY_END = 24 * 60;    // 24:00
const MIN_FREE = 120;
const TZ = 'Europe/Prague';

const fmt = new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
// rozloží okamžik na den (RRRR-MM-DD) a minutu dne v pražském čase
function local(d) {
  const p = Object.fromEntries(fmt.formatToParts(d).map(x => [x.type, x.value]));
  return { key: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}

// sloučí překrývající se úseky [od, do] v minutách
function merge(list) {
  const out = [];
  for (const [a, b] of list.sort((x, y) => x[0] - y[0])) {
    if (out.length && a <= out[out.length - 1][1]) out[out.length - 1][1] = Math.max(out[out.length - 1][1], b);
    else out.push([a, b]);
  }
  return out;
}

// Vrací { status: { 'RRRR-MM-DD': 'busy' | 'partial' }, blocks: { 'RRRR-MM-DD': [[odMin, doMin], …] } },
// nebo null, když kalendář není napojený / nejde načíst.
export async function loadBusy(from, to) {
  if (!CALENDAR_KEY || !CALENDAR_ID) return null;
  try {
    const r = await fetch(`https://www.googleapis.com/calendar/v3/freeBusy?key=${CALENDAR_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ timeMin: from.toISOString(), timeMax: to.toISOString(), timeZone: TZ, items: [{ id: CALENDAR_ID }] })
    });
    if (!r.ok) return null;
    const j = await r.json();
    const cal = j.calendars?.[CALENDAR_ID];
    if (!cal || cal.errors?.length) return null;
    const blocks = {};
    for (const b of cal.busy || []) {
      let s = new Date(b.start); const e = new Date(b.end);
      while (s < e) {
        const { key, min } = local(s);
        const toMidnight = new Date(s.getTime() + (1440 - min) * 60000);
        const end = e < toMidnight ? e : toMidnight;
        const endMin = end === e ? min + Math.round((e - s) / 60000) : 1440;
        (blocks[key] ||= []).push([min, Math.min(1440, endMin)]);
        s = end;
      }
    }
    const status = {};
    for (const k of Object.keys(blocks)) {
      blocks[k] = merge(blocks[k]);
      const busyInDay = blocks[k].reduce((t, [a, b]) => t + Math.max(0, Math.min(b, DAY_END) - Math.max(a, DAY_START)), 0);
      status[k] = (DAY_END - DAY_START) - busyInDay < MIN_FREE ? 'busy' : 'partial';
    }
    return { status, blocks };
  } catch {
    return null;
  }
}

// Z obsazených úseků udělá seznam úseků dne mezi DAY_START a DAY_END: [{ from, to, busy }]
export function dayTimeline(blocks = []) {
  const out = []; let t = DAY_START;
  for (const [a0, b0] of blocks) {
    const a = Math.max(a0, DAY_START), b = Math.min(b0, DAY_END);
    if (b <= a) continue;
    if (a > t) out.push({ from: t, to: a, busy: false });
    out.push({ from: a, to: b, busy: true }); t = b;
  }
  if (t < DAY_END) out.push({ from: t, to: DAY_END, busy: false });
  return out;
}
export const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
