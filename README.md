# Painel Salão Inteligente

Dashboard analítico para importação, consolidação e análise de dados comerciais de salão de beleza, com indicadores de desempenho, oportunidades comerciais e apoio à tomada de decisão.

![Node.js](https://img.shields.io/badge/Node.js-18%2B-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.x-000000?logo=express&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-3-003B57?logo=sqlite&logoColor=white)
![EJS](https://img.shields.io/badge/EJS-template-B4CA65)
![PM2](https://img.shields.io/badge/PM2-deploy-2B037A?logo=pm2&logoColor=white)
![NGINX](https://img.shields.io/badge/NGINX-proxy-009639?logo=nginx&logoColor=white)

---

## Descrição

Sistema web desenvolvido para suprir uma necessidade real de um salão de beleza: consolidar relatórios exportados de diferentes fontes, gerar indicadores analíticos e identificar oportunidades comerciais — tudo em um único painel, acessível via navegador, rodando em VPS Linux.

---

## Visão Geral

O painel recebe relatórios externos (XLS/XLSX/CSV), processa e normaliza os dados, e os armazena em SQLite local. A partir disso, o sistema calcula métricas de faturamento, frequência de clientes, desempenho de serviços e produtos, além de identificar oportunidades como clientes inativos ou serviços subutilizados.

---

## Funcionalidades Principais

- **Importação de relatórios** — upload de arquivos XLS/XLSX com detecção automática de colunas e normalização de dados
- **Dashboard com indicadores** — faturamento, ticket médio, serviços mais realizados, ranking de clientes
- **Análise de clientes** — histórico, frequência, últimos atendimentos, paginação
- **Oportunidades comerciais** — identificação automática de clientes inativos e serviços com potencial
- **Homecare e Guia** — módulos complementares de análise segmentada
- **Duplicidades** — detecção e gestão de clientes duplicados
- **Cache de análises** — resultados cacheados para evitar recálculo em consultas frequentes
- **Histórico de importações** — rastreio de todos os arquivos importados e seus status
- **Exportação de dados** — relatórios exportáveis em Excel

---

## Principais Telas / Views

| View | Rota | Descrição |
|---|---|---|
| `login.ejs` | `/login` | Autenticação do painel |
| `dashboard.ejs` | `/` | Indicadores gerais de desempenho |
| `importacoes.ejs` | `/importacoes` | Upload e listagem de relatórios |
| `importacao_status.ejs` | `/importacoes/:id/status` | Progresso do processamento em tempo real |
| `importacoes_historico.ejs` | `/importacoes/historico` | Histórico completo de importações |
| `clientes.ejs` | `/clientes` | Listagem e análise de clientes |
| `oportunidades.ejs` | `/oportunidades` | Oportunidades comerciais identificadas |
| `duplicidades.ejs` | `/duplicidades` | Clientes duplicados para revisão |
| `guia.ejs` | `/guia` | Guia de serviços e análises |
| `homecare.ejs` | `/homecare` | Segmento homecare |

---

## Screenshots

As imagens abaixo apresentam algumas telas do projeto em uso, com dados sensíveis removidos ou ocultados para fins de portfólio.

### Login

<img src="docs/screenshots/login.png" alt="Login" width="900">

### Dashboard

<img src="docs/screenshots/dashboard.png" alt="Dashboard" width="900">

### Importações

<img src="docs/screenshots/importacoes.png" alt="Importações" width="900">

### Oportunidades

<img src="docs/screenshots/oportunidades.png" alt="Oportunidades" width="900">

### Clientes

<img src="docs/screenshots/clientes.png" alt="Clientes" width="900">

---
---

## Estrutura do Projeto

```
painel-salao-inteligente/
├── app.js                   # Servidor principal e configuração Express
├── ecosystem.config.js      # Configuração PM2
├── .env.example             # Variáveis de ambiente (modelo)
├── routes/
│   ├── auth.js              # Login/logout
│   ├── dashboard.js         # Indicadores
│   ├── importacoes.js       # Upload e processamento
│   ├── clientes.js          # Análise de clientes
│   ├── oportunidades.js     # Oportunidades comerciais
│   ├── duplicidades.js      # Gestão de duplicidades
│   ├── exports.js           # Exportação de dados
│   ├── guia.js              # Guia de serviços
│   └── homecare.js          # Módulo homecare
├── services/
│   ├── db.js                # Conexão e schema SQLite
│   ├── importarArquivo.js   # Leitura e normalização de XLS/CSV
│   ├── detectarColunas.js   # Detecção automática de colunas
│   ├── analisarOportunidades.js
│   ├── cacheAnalises.js     # Cache de resultados
│   ├── relatorios.js        # Geração de indicadores
│   ├── normalizarCliente.js
│   ├── exportarExcel.js
│   └── ...
├── views/                   # Templates EJS
├── public/
│   └── js/                  # Scripts do lado cliente
└── scripts/                 # Scripts de manutenção e migração
```

---

## Como Executar Localmente

```bash
# 1. Clone o repositório
git clone <url-do-repositorio>
cd painel-salao-inteligente

# 2. Instale as dependências
npm install

# 3. Configure as variáveis de ambiente
cp .env.example .env
# Edite .env com seus valores

# 4. Inicie o servidor
npm start
# ou em modo desenvolvimento:
npx nodemon app.js
```

Acesse em: `http://localhost:3000`

> **Requisito mínimo:** Node.js 18+

---

## Segurança e Dados Sensíveis

Este repositório **não contém e não deve conter**:

- Arquivo `.env` com senhas ou segredos reais
- Bancos de dados SQLite com dados de clientes
- Arquivos de upload ou importação
- Backups ou exports com dados reais
- Logs de produção

Use `.env.example` como referência para configurar o ambiente local.

---

## Status

`Em produção` — Projeto desenvolvido para uso real em salão de beleza, apresentado como portfólio profissional.

---

## Autor

Desenvolvido por **Wanderley Muzati Buim Neto**

- GitHub: [github.com/wbuim](https://github.com/wbuim)
- LinkedIn: [linkedin.com/in/neto-buim-0a1698297](https://linkedin.com/in/neto-buim-0a1698297)
