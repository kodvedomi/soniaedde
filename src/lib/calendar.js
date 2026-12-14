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

// Kolik hodin obsazeno za den už znamená „obsazeno“ (méně = „částečně volno“)
const FULL_DAY_HOURS = 3;
const TZ = 'Europe/Prague';

const dayKey = d => d.toLocaleDateString('sv-SE', { timeZone: TZ }); // RRRR-MM-DD

// Vrací { 'RRRR-MM-DD': 'busy' | 'partial' } pro zadané období, nebo null, když kalendář není napojený / nejde načíst.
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
    const minutes = {};
    for (const b of cal.busy || []) {
      let s = new Date(b.start); const e = new Date(b.end);
      while (s < e) {
        const k = dayKey(s);
        const next = new Date(s); next.setHours(24, 0, 0, 0);
        const end = e < next ? e : next;
        minutes[k] = (minutes[k] || 0) + (end - s) / 60000;
        s = end;
      }
    }
    const out = {};
    for (const [k, m] of Object.entries(minutes)) out[k] = m >= FULL_DAY_HOURS * 60 ? 'busy' : 'partial';
    return out;
  } catch {
    return null;
  }
}
