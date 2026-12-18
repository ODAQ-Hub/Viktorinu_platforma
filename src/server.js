import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORTS = Number(process.env.PORT) || 3000;

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));
app.disable('x-powered-by');

app.use(express.static(path.join(__dirname, '..', 'public')));
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

app.get('/', (req, res) => {
  res.render('sakums', { virsraksts: 'Viktorīnu platforma' });
});

// Render veselības pārbaude
app.get('/veseliba', (req, res) => {
  res.json({ statuss: 'ok' });
});

app.use((req, res) => {
  res.status(404).render('kluda', {
    virsraksts: 'Lapa nav atrasta',
    zinojums: 'Šāda lapa neeksistē. Pārbaudi adresi vai atgriezies sākumā.',
  });
});

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).render('kluda', {
    virsraksts: 'Servera kļūda',
    zinojums: 'Kaut kas nogāja greizi. Mēģini vēlreiz pēc brīža.',
  });
});

app.listen(PORTS, () => {
  console.log(`Serveris darbojas: http://localhost:${PORTS}`);
});
