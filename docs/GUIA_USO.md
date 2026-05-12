# Guia de Uso — Painel Salão Inteligente

## 1. O que é o painel

Este painel importa relatórios exportados do Avec e cruza informações de clientes, serviços e produtos. O objetivo é ajudar a gestora a tomar decisões comerciais com base em dados, como identificar oportunidades de venda de Home Care, clientes que fazem apenas um tipo de serviço, comportamento por período, produtos mais vendidos e faturamento por serviços/produtos.

## 2. Como importar relatórios

- Acesse Importações.
- Escolha o tipo correto de relatório.
- Selecione apenas 1 arquivo por vez.
- Informe o período inicial e final, se souber o filtro usado no Avec.
- Clique em importar.
- Aguarde a tela de processamento.
- Para relatórios grandes, aguarde finalizar antes de enviar outro arquivo.

## 3. Tipos de relatório e o que alimentam

| Relatório | Uso |
|---|---|
| Mão / Manicure — 0008 Clientes por Serviço | Usado quando o relatório 0008 foi filtrado por Manicure. Cria eventos de serviço de mão. Ajuda a identificar clientes que fazem mão e não fazem pé, cabelo ou produto. |
| Pé / Pedicure — 0008 Clientes por Serviço | Usado quando o relatório 0008 foi filtrado por Pedicure. Cria eventos de serviço de pé. Ajuda a identificar clientes que fazem pé e não fazem mão, cabelo ou produto. |
| Mão e Pé — 0008 Serviço combinado ou filtrado | Usado quando o relatório 0008 foi filtrado por um serviço combinado, como Pé e Mão, se existir no Avec. Ajuda a separar clientes que já fazem os dois serviços. |
| Cabelo — 0008 Clientes por Serviço | Usado quando o relatório 0008 foi filtrado por serviços de cabelo. Ajuda a identificar oportunidades de venda de Home Care para clientes de cabelo. |
| Home Care — 0041 Produtos Vendidos filtrado | Usado quando o relatório 0041 foi filtrado para produtos Home Care. Registra compras de produtos de tratamento. Ajuda a identificar clientes que nunca compraram ou compraram apenas uma vez. |
| Produtos Vendidos — 0041 | Registra vendas de produtos. Pode ser usado para análise de produtos vendidos. |
| Vendas Detalhadas / Serviços e Produtos — 0180 | Importa todos os serviços e produtos vendidos no período. Separa venda_servico e venda_produto. Permite ver faturamento por serviço/produto, top serviços, top produtos, profissionais, comandas e conversão serviço -> produto. |
| Clientes Atendidos — 0002 | Traz clientes atendidos no período. Ajuda a enriquecer a base com visitas, consumo e histórico. |
| Faturamento por Cliente / Ticket Médio — 0083 | Traz faturamento, número de comandas e ticket médio por cliente. Pode não ter data real de evento, então alguns filtros por data podem não se aplicar perfeitamente. |
| Outros — sem análise específica | Pode ser usado para armazenar relatórios sem análise específica. Não gera oportunidades automáticas. |

## 4. Como funcionam as duplicidades

O sistema cria uma chave única para cada evento chamada `event_key`. Essa chave considera cliente, tipo de evento, data, item, profissional, comanda, valor e origem quando disponível.

Se o mesmo arquivo for enviado novamente, o sistema evita duplicar. Se o mesmo período for exportado novamente, mas com algumas linhas novas, ele importa apenas as novas. Linhas repetidas aparecem como duplicadas ignoradas.

- Importado: arquivo processado com sucesso.
- Parcial: houve linhas novas e linhas duplicadas ignoradas.
- Duplicado: nada novo foi importado.
- Rejeitado: a planilha não parece corresponder ao tipo escolhido.
- Erro: a importação foi interrompida ou falhou.

## 5. Como funcionam os filtros por data

Dashboard e Oportunidades podem ser filtradas por intervalo. Exemplo:

`/dashboard?inicio=2026-04-01&fim=2026-04-30`

O filtro usa a data normalizada `data_evento_iso`. Eventos sem data confiável podem não entrar no filtro. Sem filtro, o sistema considera todos os dados importados.

## 6. Como ver os períodos já importados

Acesse Importações e veja a seção Cobertura dos dados importados. Ela mostra, por relatório:

- primeira data encontrada;
- última data encontrada;
- arquivos importados;
- linhas importadas;
- duplicadas ignoradas;
- última importação.

Use os botões Dashboard e Oportunidades para analisar aquele período.

## 7. Boas práticas

- Importar apenas 1 arquivo por vez.
- Escolher o tipo correto antes de importar.
- Não misturar relatórios diferentes no mesmo tipo.
- Informar período início/fim se lembrar o filtro usado no Avec.
- Se aparecer duplicado, não insistir no mesmo arquivo.
- Para 0180 grande, aguardar finalizar antes de importar outro.
- Evitar abrir Dashboard/Oportunidades enquanto uma importação muito grande estiver rodando.
- Conferir a cobertura dos dados antes de analisar um mês específico.

## 8. Limitações conhecidas

- O relatório 0083 pode não ter data real de evento.
- Alguns relatórios dependem da qualidade da data exportada.
- O painel é ferramenta de apoio à decisão, não substitui conferência financeira/contábil oficial.
- Produtos técnicos podem aparecer no 0180; nem todo produto do 0180 é Home Care.

## 9. Exemplos práticos

### Exemplo 1 — Analisar abril de 2026

- Ir para Dashboard.
- Informar 01/04/2026 até 30/04/2026.
- Ver serviços, produtos, faturamento e oportunidades do período.

### Exemplo 2 — Ver clientes de cabelo sem produto

- Importar Cabelo — 0008.
- Importar Home Care — 0041 filtrado.
- Importar 0180, se disponível.
- Abrir Oportunidades.
- Ver clientes com serviço de cabelo sem produto associado.

### Exemplo 3 — Conferir dados disponíveis

- Abrir Importações.
- Ver Cobertura dos dados importados.
- Confirmar se o período desejado já está no sistema.
