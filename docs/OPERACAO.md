# Painel Salão Inteligente — Manual de Operação

## 1. Instalação

```bash
cd /var/www/painel-salao-inteligente
npm install
```

## 2. Configurar o .env

Copie o arquivo de exemplo e edite:

```bash
cp .env.example .env
nano .env
```

Preencha as variáveis:

```
PORT=3010
SESSION_SECRET=uma_chave_aleatoria_longa_e_segura
ADMIN_USER=admin
ADMIN_PASS=sua_senha_aqui
NODE_ENV=production
```

**NUNCA** coloque a senha real no `.env.example` ou no repositório.

## 3. Iniciar com PM2

```bash
pm2 start ecosystem.config.js
pm2 save
pm2 startup  # para iniciar automático no boot
```

## 4. Reiniciar

```bash
pm2 restart painel-salao
```

## 5. Ver logs

```bash
pm2 logs painel-salao
pm2 logs painel-salao --lines 100
```

## 6. Parar / excluir

```bash
pm2 stop painel-salao
pm2 delete painel-salao
```

## 7. Backup do banco

O banco fica em `database.sqlite`. Faça backup copiando o arquivo:

```bash
cp /var/www/painel-salao-inteligente/database.sqlite \
   /var/www/painel-salao-inteligente/backups/database_$(date +%Y%m%d_%H%M%S).sqlite
```

## 8. Como importar relatórios

1. Acesse o painel no navegador: `http://SEU_IP:3010`
2. Faça login com usuário e senha configurados no `.env`
3. Vá em **Importações**
4. Selecione o **Tipo de Relatório** (obrigatório)
5. Escolha o arquivo `.xlsx`, `.xls` ou `.csv`
6. Preencha o período (recomendado para rastrear cobertura)
7. Clique em **Importar Relatório**

## 9. Tipos de relatório aceitos

| Tipo | Descrição |
|------|-----------|
| `mao` | Clientes que fizeram mão/manicure/esmaltação |
| `pe` | Clientes que fizeram pé/pedicure |
| `mao_pe` | Relatório combinado de mão e pé |
| `cabelo` | Serviços de cabelo: corte, escova, coloração, hidratação |
| `homecare` | Vendas de produtos Home Care |
| `produtos` | Todos os produtos vendidos (Home Care detectado automaticamente) |
| `vendas_detalhadas` | Todos os serviços e produtos vendidos — Relatório 0180 |
| `clientes_atendidos` | Relatório geral de atendimentos |
| `outros` | Outros tipos de relatório |

## 10. Formato esperado dos arquivos

O sistema detecta as colunas automaticamente. Ele reconhece variações como:

- **Nome do cliente:** Cliente, Nome, Nome do Cliente, Clientes
- **Celular:** Celular, Telefone, Fone, Contato, WhatsApp
- **E-mail:** Email, E-mail
- **Data:** Data, Data de atendimento, Data da comanda
- **Serviço/Produto:** Serviço, Produto, Item, Descrição
- **Profissional:** Profissional, Colaborador, Funcionário
- **Valor:** Total, Valor, Valor Total, Faturamento
- **Quantidade:** Qtd, Quantidade

## 11. Análises geradas

As análises cruzam os dados de todos os relatórios importados e geram:

- **Clientes só mão:** fizeram mão, mas nunca pé
- **Clientes só pé:** fizeram pé, mas nunca mão
- **Mão sem cabelo:** fizeram mão, mas nunca foram para cabelo
- **Pé sem cabelo:** fizeram pé, mas nunca foram para cabelo
- **Mão+Pé sem cabelo:** fizeram mão e pé, mas não cabelo
- **Serviço sem Home Care:** fizeram qualquer serviço, nunca compraram HC
- **Cabelo sem Home Care:** fizeram cabelo, nunca compraram HC
- **Home Care 1 compra:** compraram HC apenas uma vez (potencial recompra)
- **Potencial campanha cabelo:** clientes de mão/pé que podem ir para cabelo
- **Potencial campanha HC:** clientes de cabelo que podem comprar HC

## 12. Relatório 0180 — Vendas Detalhadas

### Tipo: `vendas_detalhadas`

Importa o relatório "Todos os serviços e produtos vendidos" (Avec 0180).

**Colunas esperadas:**

| Coluna | Variações reconhecidas |
|--------|----------------------|
| Profissional | Profissional, Colaborador, Funcionário, Profissional Principal |
| Data Comanda | Data Comanda, Data da Comanda, Data, Data Venda, Data do Atendimento |
| Número Comanda | Número Comanda, Nº Comanda, N° Comanda, Numero Comanda, Código Comanda |
| Cliente | Cliente, Nome, Nome do Cliente |
| Item | Item, Produto, Serviço, Descrição, Nome do Item |
| Valor | Valor, Valor Total, Total, Faturamento, Preço |
| Quantidade | Quantidade, Qtd, Qtde |
| Tipo | Tipo, Tipo Item, Tipo do Item, Categoria, Serviço/Produto |

**Análises geradas após importação:**
- Faturamento total, de serviços e de produtos
- Participação de produtos no faturamento
- Comandas por composição (só serviço / só produto / serviço+produto)
- Taxa de conversão serviço → produto
- Top 10 serviços e produtos por faturamento
- Top profissionais por faturamento
- Clientes com serviço sem produto (oportunidade de venda)
- Clientes com serviço de cabelo sem produto (oferecer Home Care)
- Profissionais com baixa conversão de produtos (< 5% do faturamento em produtos)

**Atenção:** O relatório 0180 não classifica produtos de uso técnico (OX, coloração etc.)
como Home Care automaticamente. Apenas itens com "HOME CARE", "HOMECARE" ou "HOME-CARE"
no nome geram evento de compra de Home Care.

## 13. Observação sobre períodos (IMPORTANTE)

> "As análises dependem dos períodos dos relatórios importados. Quando um relatório
> de cabelo, produto ou Home Care não cobre todo o histórico, a expressão 'nunca fez'
> deve ser interpretada como 'não aparece nos relatórios importados'."

Importe sempre relatórios com o maior período histórico disponível para obter
análises mais precisas.

## 13. Exportação

- **Oportunidades.xlsx** — planilha completa com todas as abas de oportunidades
- **Base-clientes.xlsx** — base unificada com perfil completo de cada cliente

Ambas exigem login e estão acessíveis no menu ou via botões nas páginas.

## 14. Privacidade e LGPD

Este sistema processa dados pessoais de clientes (nome, telefone, histórico de consumo).
Responsabilidades do operador:

- **Acesso restrito:** nunca compartilhe login ou deixe o sistema sem senha
- **Dados mínimos:** importe somente os dados necessários para análise
- **Retenção:** quando não precisar mais dos dados, use a função de remover importações
- **Segurança:** mantenha o servidor atualizado e com HTTPS em produção
- **Base legal:** verifique com profissional jurídico se a análise de dados dos clientes
  está adequada às suas políticas de privacidade

Os arquivos importados ficam salvos em `/uploads/` e não são expostos publicamente.
