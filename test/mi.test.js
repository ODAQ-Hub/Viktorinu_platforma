// MI atbildes apstrādes testi ar viltotu klientu: īsts Claude API netiek izsaukts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generetJautajumus, MiKluda } from '../src/mi/generet.js';

const tema = { nosaukums: 'Zinātne', apraksts: 'Fizika un ķīmija' };
const parametri = { tema, esosie: ['Kāds ir zelta ķīmiskais simbols?'], skaits: 2, gruti: 2, noradijumi: '' };

function viltotsKlients(atbilde, pieprasijumi = []) {
  return {
    beta: {
      messages: {
        create: async (p) => {
          pieprasijumi.push(p);
          return atbilde;
        },
      },
    },
  };
}

function atbildeAr(dati, stop_reason = 'end_turn') {
  return { stop_reason, content: [{ type: 'text', text: JSON.stringify(dati) }] };
}

const derigs = {
  teksts: 'Kura planēta ir lielākā Saules sistēmā?',
  atbildes: ['Jupiters', 'Saturns', 'Neptūns', 'Urāns'],
  pareizas_indekss: 0,
  paskaidrojums: 'Jupiters ir lielākā planēta.',
};

test('derīga atbilde: pareizā atbilde paliek pareiza arī pēc sajaukšanas', async () => {
  // Katrs izsaukums tiek skaitīts limitā (20 stundā), tāpēc atkārtojam tikai dažas reizes
  for (let i = 0; i < 5; i++) {
    const { jautajumi, izmesti } = await generetJautajumus(parametri, viltotsKlients(atbildeAr({ jautajumi: [derigs] })));
    assert.equal(izmesti, 0);
    assert.equal(jautajumi[0].atbildes[jautajumi[0].pareizas_indekss], 'Jupiters');
    assert.equal(jautajumi[0].gruti, 2);
    assert.deepEqual([...jautajumi[0].atbildes].sort(), [...derigs.atbildes].sort());
  }
});

test('pieprasījumā: pareizais modelis, effort low, JSON shēma un esošie jautājumi', async () => {
  const pieprasijumi = [];
  await generetJautajumus(parametri, viltotsKlients(atbildeAr({ jautajumi: [derigs] }), pieprasijumi));
  const p = pieprasijumi[0];
  assert.equal(p.model, 'claude-opus-5-5');
  assert.equal(p.output_config.effort, 'low');
  assert.equal(p.output_config.format.type, 'json_schema');
  assert.match(p.messages[0].content, /Kāds ir zelta ķīmiskais simbols\?/);
});

test('jautājums ar 3 vai 5 atbildēm tiek izmests, pārējie paliek', async () => {
  const dati = {
    jautajumi: [
      derigs,
      { ...derigs, atbildes: ['a', 'b', 'c'] },
      { ...derigs, atbildes: ['a', 'b', 'c', 'd', 'e'] },
    ],
  };
  const { jautajumi, izmesti } = await generetJautajumus(parametri, viltotsKlients(atbildeAr(dati)));
  assert.equal(jautajumi.length, 1);
  assert.equal(izmesti, 2);
});

test('stop_reason tiek pārbaudīts pirms satura lasīšanas', async () => {
  for (const [stop, teksts] of [['refusal', /atteicās/], ['max_tokens', /par garu/], ['pause_turn', /nebija pabeigta/]]) {
    await assert.rejects(
      generetJautajumus(parametri, viltotsKlients(atbildeAr({ jautajumi: [derigs] }, stop))),
      (e) => e instanceof MiKluda && teksts.test(e.message),
    );
  }
});

test('bojāts JSON vai neviena derīga jautājuma: saprotama kļūda', async () => {
  await assert.rejects(
    generetJautajumus(parametri, viltotsKlients({ stop_reason: 'end_turn', content: [{ type: 'text', text: '{bojāts' }] })),
    (e) => e instanceof MiKluda && /nolasīt/.test(e.message),
  );
  await assert.rejects(
    generetJautajumus(parametri, viltotsKlients(atbildeAr({ jautajumi: [] }))),
    (e) => e instanceof MiKluda && /nevienu derīgu/.test(e.message),
  );
});

// Jābūt pēdējam testam failā: tas iztērē atlikušo stundas limitu
test('limits: pēc 20 izsaukumiem stundā nākamais tiek noraidīts, API netiek saukts', async () => {
  const { atlikusieIzsaukumi } = await import('../src/mi/generet.js');
  const klients = viltotsKlients(atbildeAr({ jautajumi: [derigs] }));
  while (atlikusieIzsaukumi() > 0) await generetJautajumus(parametri, klients);
  const pieprasijumi = [];
  await assert.rejects(
    generetJautajumus(parametri, viltotsKlients(atbildeAr({ jautajumi: [derigs] }), pieprasijumi)),
    (e) => e instanceof MiKluda && /limits: 20 reizes stundā/.test(e.message),
  );
  assert.equal(pieprasijumi.length, 0);
});
