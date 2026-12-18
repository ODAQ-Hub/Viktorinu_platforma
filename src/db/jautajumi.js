// Jautājuma ar 4 atbildēm ievietošana. Jāizsauc transakcijas iekšienē (client no pool.connect()).
// `j` jau ir pārbaudīts ar jautajumsShema.
export async function ievietotJautajumu(client, temaId, j, avots) {
  const { rows: [jauns] } = await client.query(
    `INSERT INTO jautajumi (tema_id, teksts, veids, attela_url, gruti, avots)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [temaId, j.teksts, j.veids, j.attela_url, j.gruti, avots],
  );
  for (let i = 0; i < 4; i++) {
    await client.query(
      'INSERT INTO atbildes (jautajums_id, seciba, teksts, ir_pareiza) VALUES ($1, $2, $3, $4)',
      [jauns.id, i + 1, j.atbildes[i], i === j.pareizas_indekss],
    );
  }
  return jauns.id;
}
