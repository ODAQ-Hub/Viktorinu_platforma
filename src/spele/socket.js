// Socket.IO: katrai spēlei sava istaba `spele:<id>`.
// Notikumi no klienta: pievienoties, balsot, atbildet; vadītājam: vaditajs:skatit, sakt, nakama_karta, beigt.
// No servera: telpa:atjaunota, gatavojies, jautajums, atbilzu_skaits, pareiza_atbilde, statistika, nakama_karta.
import { Server } from 'socket.io';
import { dalibniekaZetons, irDerigaSesija, irDersZetons, nolasitSikdatni } from '../drosiba/sesija.js';
import { pievienosanasShema } from '../validacija/speles.js';
import {
  SpelesKluda,
  atrastDalibnieku,
  balsot,
  manaBalss,
  pievienotDalibnieku,
  telpasStavoklis,
} from './telpa.js';
import { izveidotDzineju } from './dzinejs.js';

const istaba = (speleId) => `spele:${speleId}`;

// Tiešsaistē esošie dalībnieki: speleId → Map(dalibnieksId → atvērto savienojumu skaits)
const tiessaiste = new Map();

function atzimetTiessaiste(speleId, dalibnieksId, izmaina) {
  const spele = tiessaiste.get(speleId) ?? new Map();
  const jauns = (spele.get(dalibnieksId) ?? 0) + izmaina;
  if (jauns > 0) spele.set(dalibnieksId, jauns);
  else spele.delete(dalibnieksId);
  if (spele.size) tiessaiste.set(speleId, spele);
  else tiessaiste.delete(speleId);
}

// ---------- Nepareizu kodu limits (pret koda minēšanu) ----------
// Klasē visi dalībnieki parasti ir aiz vienas publiskās IP (skolas Wi-Fi), tāpēc limits
// nedrīkst būt tik mazs, ka dažas pārrakstīšanās bloķē visu klasi. 40 / 10 min ļauj
// ~720 minējumus 3 h koda derīguma laikā no 10^6 iespējamiem kodiem (< 0,1 %).
const KODU_LIMITS = 40;
const KODU_LOGS_MS = 10 * 60 * 1000;
const nepareiziKodi = new Map(); // ip → [laiki]

function klientaIp(socket) {
  // Render pievieno klienta IP X-Forwarded-For beigās; lokāli tās nav
  const xff = socket.handshake.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) return xff.split(',').at(-1).trim();
  return socket.handshake.address;
}

function kodiBloketi(ip, tagad = Date.now()) {
  const laiki = (nepareiziKodi.get(ip) ?? []).filter((t) => tagad - t < KODU_LOGS_MS);
  if (laiki.length) nepareiziKodi.set(ip, laiki);
  else nepareiziKodi.delete(ip);
  return laiki.length >= KODU_LIMITS;
}

function atzimetNepareiziKodu(ip) {
  nepareiziKodi.set(ip, [...(nepareiziKodi.get(ip) ?? []), Date.now()]);
}

// Socket.IO apstiprinājuma funkcija var nebūt padota (vai būt viltota)
function drosaAtbilde(ack) {
  return typeof ack === 'function' ? ack : () => {};
}

export function izveidotSocketServeri(httpServeris) {
  const io = new Server(httpServeris, {
    // Savienojumi tikai no šīs pašas vietnes (pret cross-site WebSocket)
    allowRequest: (req, cb) => {
      const origin = req.headers.origin;
      if (!origin) return cb(null, true);
      try {
        cb(null, new URL(origin).host === req.headers.host);
      } catch {
        cb(null, false);
      }
    },
    maxHttpBufferSize: 10_000,
  });

  async function izsutitTelpu(speleId) {
    const stavoklis = await telpasStavoklis(speleId);
    if (!stavoklis) return;
    const online = tiessaiste.get(speleId) ?? new Map();
    stavoklis.dalibnieki = stavoklis.dalibnieki.map((d) => ({ ...d, tiessaiste: online.has(d.id) }));
    // Kārta datubāzē "notiek", bet servera atmiņā tās nav (pārstartēšana) → vadītājs var turpināt
    stavoklis.kartaApturta = stavoklis.kartaNotiek && !dzinejs.irAktiva(speleId);
    stavoklis.balsosana = !stavoklis.kartaNotiek && dzinejs.balsosanaAtverta(speleId, stavoklis.kartaNr);
    io.to(istaba(speleId)).emit('telpa:atjaunota', stavoklis);
  }

  const dzinejs = izveidotDzineju({
    io,
    istaba,
    izsutitTelpu,
    tiessaistesDalibnieki: (speleId) => new Set((tiessaiste.get(speleId) ?? new Map()).keys()),
  });

  // Tikko pievienotam (vai atgriezušamies) savienojumam nosūta pašreizējo jautājumu vai rezultātus
  async function nosutitPasreizejo(socket, speleId, dalibnieksId = null) {
    for (const [notikums, dati] of await dzinejs.pasreizejais(speleId, dalibnieksId)) socket.emit(notikums, dati);
  }

  function atstatDalibnieku(socket) {
    const d = socket.data.dalibnieks;
    if (!d) return null;
    socket.leave(istaba(d.speleId));
    atzimetTiessaiste(d.speleId, d.id, -1);
    socket.data.dalibnieks = null;
    return d.speleId;
  }

  io.on('connection', (socket) => {
    socket.data.vaditajs = irDerigaSesija(nolasitSikdatni(socket.handshake.headers.cookie));
    socket.data.meginajumi = 0;

    socket.on('pievienoties', async (dati, ack) => {
      ack = drosaAtbilde(ack);
      try {
        if (++socket.data.meginajumi > 30) {
          throw new SpelesKluda('Pārāk daudz mēģinājumu. Atjauno lapu un mēģini vēlreiz.');
        }
        let rezultats;
        if (dati && dati.dalibnieksId !== undefined) {
          // Atgriešanās ar localStorage saglabāto žetonu
          const id = Number(dati.dalibnieksId);
          if (!irDersZetons(id, dati.zetons)) {
            throw new SpelesKluda('Neizdevās atgriezties spēlē. Pievienojies vēlreiz ar kodu.');
          }
          rezultats = await atrastDalibnieku(id);
          // Spēle beigusies: istabā nepievienojam, pārlūks to aizmirst un piedāvā saiti uz rezultātiem.
          // Datubāzē nekas netiek dzēsts (rezultātus izmanto statistika un MCP).
          if (rezultats.beigusies) {
            return ack({ ok: false, beigusies: true, speleId: rezultats.speleId, kluda: 'Šī spēle ir beigusies.' });
          }
        } else {
          const ip = klientaIp(socket);
          if (kodiBloketi(ip)) {
            throw new SpelesKluda('Pārāk daudz nepareizu kodu. Mēģini vēlreiz pēc 10 minūtēm.', 'kods');
          }
          const parbaude = pievienosanasShema.safeParse({ kods: dati?.kods, vards: dati?.vards });
          if (!parbaude.success) {
            const pirma = parbaude.error.issues[0];
            throw new SpelesKluda(pirma.message, String(pirma.path[0] ?? '_'));
          }
          try {
            rezultats = await pievienotDalibnieku(parbaude.data);
          } catch (err) {
            if (err instanceof SpelesKluda && err.lauks === 'kods') atzimetNepareiziKodu(ip);
            throw err;
          }
        }

        const ieprieksejaSpele = atstatDalibnieku(socket);
        const { speleId, kods, dalibnieks } = rezultats;
        socket.data.dalibnieks = { id: dalibnieks.id, vards: dalibnieks.vards, speleId };
        socket.join(istaba(speleId));
        atzimetTiessaiste(speleId, dalibnieks.id, +1);

        ack({
          ok: true,
          speleId,
          kods,
          dalibnieks,
          zetons: dalibniekaZetons(dalibnieks.id),
          manaBalss: await manaBalss(dalibnieks.id, speleId),
        });
        if (ieprieksejaSpele && ieprieksejaSpele !== speleId) {
          dzinejs.parbauditVisusAtbildejusus(ieprieksejaSpele);
          await izsutitTelpu(ieprieksejaSpele);
        }
        await izsutitTelpu(speleId);
        await nosutitPasreizejo(socket, speleId, dalibnieks.id);
      } catch (err) {
        if (!(err instanceof SpelesKluda)) console.error('pievienoties:', err);
        ack({
          ok: false,
          kluda: err instanceof SpelesKluda ? err.message : 'Servera kļūda. Mēģini vēlreiz pēc brīža.',
          lauks: err.lauks ?? '_',
        });
      }
    });

    socket.on('balsot', async (dati, ack) => {
      ack = drosaAtbilde(ack);
      const d = socket.data.dalibnieks;
      try {
        if (!d) throw new SpelesKluda('Vispirms pievienojies spēlei.');
        const temaId = Number(dati?.temaId);
        if (!Number.isSafeInteger(temaId)) throw new SpelesKluda('Izvēlies tēmu no saraksta.');
        await balsot({ dalibnieksId: d.id, speleId: d.speleId, temaId });
        ack({ ok: true, manaBalss: temaId });
        await izsutitTelpu(d.speleId);
      } catch (err) {
        if (!(err instanceof SpelesKluda)) console.error('balsot:', err);
        ack({ ok: false, kluda: err instanceof SpelesKluda ? err.message : 'Servera kļūda. Mēģini vēlreiz.' });
      }
    });

    // Vadītāja panelis seko līdzi istabai (pieprasa vadītāja sesiju)
    socket.on('vaditajs:skatit', async (dati, ack) => {
      ack = drosaAtbilde(ack);
      if (!socket.data.vaditajs) return ack({ ok: false, kluda: 'Vajag pieteikties kā vadītājam.' });
      const speleId = Number(dati?.speleId);
      const stavoklis = Number.isSafeInteger(speleId) ? await telpasStavoklis(speleId) : null;
      if (!stavoklis) return ack({ ok: false, kluda: 'Spēle nav atrasta.' });
      socket.join(istaba(speleId));
      ack({ ok: true });
      await izsutitTelpu(speleId);
      await nosutitPasreizejo(socket, speleId);
    });

    // Vadītājs sāk kārtu (vai turpina pēc pārstartēšanas). Neizšķirta balsojuma gadījumā
    // atbilde satur `neizskirts`, un vadītājs atkārto pieprasījumu ar izvēlēto temaId.
    socket.on('sakt', async (dati, ack) => {
      ack = drosaAtbilde(ack);
      try {
        if (!socket.data.vaditajs) throw new SpelesKluda('Vajag pieteikties kā vadītājam.');
        const speleId = Number(dati?.speleId);
        if (!Number.isSafeInteger(speleId)) throw new SpelesKluda('Spēle nav atrasta.');
        const temaId = dati?.temaId == null ? null : Number(dati.temaId);
        ack(await dzinejs.sakt(speleId, Number.isSafeInteger(temaId) ? temaId : null));
      } catch (err) {
        if (!(err instanceof SpelesKluda)) console.error('sakt:', err);
        ack({ ok: false, kluda: err instanceof SpelesKluda ? err.message : 'Servera kļūda. Mēģini vēlreiz.' });
      }
    });

    // Starp kārtām: atvērt balsošanu par nākamo kārtu vai beigt spēli (tikai vadītājs)
    for (const [notikums, darbiba] of [['nakama_karta', dzinejs.nakamaKarta], ['beigt', dzinejs.beigt]]) {
      socket.on(notikums, async (dati, ack) => {
        ack = drosaAtbilde(ack);
        try {
          if (!socket.data.vaditajs) throw new SpelesKluda('Vajag pieteikties kā vadītājam.');
          const speleId = Number(dati?.speleId);
          if (!Number.isSafeInteger(speleId)) throw new SpelesKluda('Spēle nav atrasta.');
          ack(await darbiba(speleId));
        } catch (err) {
          if (!(err instanceof SpelesKluda)) console.error(`${notikums}:`, err);
          ack({ ok: false, kluda: err instanceof SpelesKluda ? err.message : 'Servera kļūda. Mēģini vēlreiz.' });
        }
      });
    }

    socket.on('atbildet', async (dati, ack) => {
      ack = drosaAtbilde(ack);
      const d = socket.data.dalibnieks;
      try {
        if (!d) throw new SpelesKluda('Vispirms pievienojies spēlei.');
        ack(await dzinejs.atbildet(d.speleId, d.id, dati));
      } catch (err) {
        if (!(err instanceof SpelesKluda)) console.error('atbildet:', err);
        ack({ ok: false, kluda: err instanceof SpelesKluda ? err.message : 'Servera kļūda. Mēģini vēlreiz.' });
      }
    });

    socket.on('disconnect', async () => {
      const speleId = atstatDalibnieku(socket);
      if (!speleId) return;
      // Ja atvienojās vienīgais, kurš vēl nebija atbildējis, pārējie negaida taimera beigas
      dzinejs.parbauditVisusAtbildejusus(speleId);
      await izsutitTelpu(speleId).catch((e) => console.error('disconnect:', e));
    });
  });

  return { io, izsutitTelpu, dzinejs };
}
