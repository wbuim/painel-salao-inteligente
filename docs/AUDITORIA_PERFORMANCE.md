# Auditoria de Performance

Data: 2026-05-09

## Resumo

O foco da auditoria foi reduzir HTML grande e processamento desnecessário em rotas de listagem. As mudanças preservam login, importações, worker, cache de Dashboard/Oportunidades, guia e filtros já existentes.

## Rotas analisadas

### `/clientes`

- Problema encontrado: a rota já exibia 50 clientes por página, mas chamava `calcularFlagsClientes()` antes da paginação, carregando clientes e eventos de toda a base.
- Risco: lentidão proporcional ao tamanho do banco, mesmo quando a tela renderiza poucos registros.
- Melhoria aplicada: a rota agora pagina direto no SQLite com `LIMIT/OFFSET`, busca por nome/celular/e-mail e calcula flags somente para os clientes da página atual.
- Melhoria sugerida para futuro: adicionar filtros avançados por comportamento, usando consultas agregadas específicas.

### `/homecare`

- Problema encontrado: a rota chamava `gerarOportunidades()` sem cache e depois cortava listas para exibição.
- Risco: recálculo pesado a cada abertura e crescimento de listas em memória.
- Melhoria aplicada: uso de `cacheAnalises` com escopo `homecare`, filtros simples por status de compra, busca e paginação `page/limit`.
- Melhoria sugerida para futuro: migrar resumos de Home Care para consultas SQL agregadas dedicadas.

### `/duplicidades`

- Problema encontrado: a rota buscava grupos e depois enriquecia cada cliente com consultas individuais.
- Risco: muitas consultas pequenas e renderização grande quando há muitos grupos.
- Melhoria aplicada: paginação de grupos, filtro por tipo (`nome` ou `celular`), busca e enriquecimento em lote com uma consulta `IN`.
- Melhoria sugerida para futuro: criar fluxo de resolução/merge com ações controladas, se a regra de negócio for definida.

### `/importacoes`

- Problema encontrado: o histórico visual era recolhido, mas a tela principal ainda poderia crescer com histórico.
- Risco: payload HTML maior que o necessário e tela mais lenta com muitas importações.
- Melhoria aplicada: tela principal limitada aos 100 batches mais recentes e criada rota `/importacoes/historico` paginada.
- Melhoria sugerida para futuro: filtros por status/tipo no histórico completo.

### `/dashboard`

- Problema encontrado: já estava coberta por cache e mês atual padrão.
- Risco residual: primeira execução de uma combinação de filtros ainda pode ser pesada.
- Melhoria aplicada: nenhuma alteração estrutural nesta auditoria.
- Melhoria sugerida para futuro: mover alguns gráficos para endpoints assíncronos se a base crescer muito.

### `/oportunidades`

- Problema encontrado: já estava coberta por cache e filtro de período padrão.
- Risco residual: abas com muitos clientes ainda podem renderizar listas grandes.
- Melhoria aplicada: nenhuma alteração estrutural nesta auditoria para evitar mexer em fluxo já cacheado.
- Melhoria sugerida para futuro: paginar a lista da aba ativa preservando busca, aba e período.

### `/guia`

- Problema encontrado: conteúdo estático/leve.
- Risco: baixo.
- Melhoria aplicada: nenhuma.
- Melhoria sugerida para futuro: nenhuma necessária.

## Índices

Foram adicionados índices seguros em migration, sempre com `CREATE INDEX IF NOT EXISTS` e verificação de colunas:

- `clientes`: nome original, e-mail, data de criação.
- `eventos_cliente`: combinações por cliente/tipo, tipo/data e batch/tipo.
- `import_batches`: tipo, status e data de criação.
- `import_jobs`: data de criação e status/data.

Não foram criados índices em campos JSON longos.

## Medição de rotas lentas

Foi adicionado middleware em `app.js` que registra apenas requisições acima de 800ms:

```text
[PERF] GET /clientes 1234ms
```

O log inclui somente método, path e tempo, sem body e sem dados sensíveis.
