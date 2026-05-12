require('dotenv').config();

const express = require('express');
const session = require('express-session');
const SQLiteStore = require('connect-sqlite3')(session);
const flash = require('connect-flash');
const path = require('path');
const fs = require('fs');
const { initDb } = require('./services/db');

const app = express();
const PORT = process.env.PORT || 3010;
app.set('trust proxy', 1);

// Garantir diretórios necessários
['uploads', 'exports', 'backups', 'logs'].forEach(dir => {
  const p = path.join(__dirname, dir);
  if (!fs.existsSync(p)) fs.mkdirSync(p, { recursive: true });
});

// Inicializar banco
initDb();

// View engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Middleware
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use((req, res, next) => {
  const inicio = process.hrtime.bigint();
  res.on('finish', () => {
    const duracaoMs = Number(process.hrtime.bigint() - inicio) / 1e6;
    if (duracaoMs > 800) {
      console.log(`[PERF] ${req.method} ${req.path} ${Math.round(duracaoMs)}ms`);
    }
  });
  next();
});

// Sessão
app.use(session({
  store: new SQLiteStore({
    db: 'sessions.sqlite',
    dir: __dirname,
    table: 'sessions'
  }),
  secret: process.env.SESSION_SECRET || 'fallback-inseguro-troque-no-env',
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000
  }
}));

app.use(flash());

// Middleware de autenticação
function requireAuth(req, res, next) {
  if (req.session && req.session.logado) return next();
  res.redirect('/login');
}

// Rotas públicas
const authRoutes = require('./routes/auth');
app.use('/', authRoutes);

// Rota raiz
app.get('/', (req, res) => {
  if (req.session && req.session.logado) return res.redirect('/dashboard');
  res.redirect('/login');
});

// Rotas protegidas
const dashboardRoutes = require('./routes/dashboard');
const importacoesRoutes = require('./routes/importacoes');
const oportunidadesRoutes = require('./routes/oportunidades');
const clientesRoutes = require('./routes/clientes');
const homecareRoutes = require('./routes/homecare');
const duplicidadesRoutes = require('./routes/duplicidades');
const exportsRoutes = require('./routes/exports');
const guiaRoutes = require('./routes/guia');

app.use('/dashboard', requireAuth, dashboardRoutes);
app.use('/importacoes', requireAuth, importacoesRoutes);
app.use('/oportunidades', requireAuth, oportunidadesRoutes);
app.use('/clientes', requireAuth, clientesRoutes);
app.use('/homecare', requireAuth, homecareRoutes);
app.use('/duplicidades', requireAuth, duplicidadesRoutes);
app.use('/exports', requireAuth, exportsRoutes);
app.use('/guia', requireAuth, guiaRoutes);

// 404
app.use((req, res) => {
  res.status(404).render('erro', { mensagem: 'Página não encontrada.', detalhe: `Rota: ${req.path}` });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Erro não tratado:', err);
  res.status(500).render('erro', { mensagem: 'Erro interno do servidor.', detalhe: err.message });
});

app.listen(PORT, () => {
  console.log(`[Painel Salão] Servidor rodando na porta ${PORT}`);
  console.log(`[Painel Salão] Acesse: http://localhost:${PORT}`);
  if (!process.env.ADMIN_PASS) {
    console.warn('[AVISO] ADMIN_PASS não definido no .env — login desativado até configurar!');
  }
});

module.exports = app;
