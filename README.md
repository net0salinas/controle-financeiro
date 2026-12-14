# Controle Financeiro

Aplicativo pessoal de controle financeiro: lançamentos, cartões com fatura por
ciclo, contas fixas, entradas (salário, vale, VA) e relatórios. Feito em
**Next.js** (export estático) com **Supabase** como banco — a mesma base serve
para a web, para o PWA no celular e, depois, para o aplicativo desktop.

- Versão: **0.1.0**
- Sem bibliotecas de UI, gráficos ou formulários: só Next.js, React e o cliente
  do Supabase.
- Funciona offline: as alterações entram em uma fila local e são enviadas quando
  a conexão volta.

## 1. Criar o banco

No projeto do Supabase, abra **Database → SQL Editor**, cole o arquivo
`supabase/schema.sql` e execute. Ele cria:

- `categorias`, `cartoes`, `contas_fixas`, `transacoes`, `receitas`;
- índices, gatilho de `atualizado_em` e RLS (cada usuário só vê o que é seu);
- categorias padrão para cada novo usuário.

Depois crie seu usuário em **Authentication → Users** (e-mail e senha).

## 2. Configurar o aplicativo

Copie `.env.local.example` para `.env.local` e preencha:

```env
NEXT_PUBLIC_SUPABASE_URL=https://seu-projeto.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...
```

Sem essas variáveis, o próprio aplicativo pede a URL e a chave na primeira tela
e guarda no aparelho (útil no desktop/portátil).

## 3. Rodar

```bash
npm install
npm run dev
```

Abre em `http://localhost:3000`.

Para gerar a versão estática (web/PWA/desktop):

```bash
npm run build
```

O resultado fica em `out/`.

## Como funciona

### Lançamentos

Um formulário único: data, descrição, valor, categoria, forma de pagamento,
situação (pago/a pagar) e parcelas. Ao informar **N parcelas**, o aplicativo cria
as N transações, uma por mês, vinculadas pelo mesmo grupo — e mostra `2/6` na
lista.

### Cartões e faturas

Cada cartão tem dia de fechamento e de vencimento. A fatura é calculada por
**ciclo**: compras do dia seguinte ao fechamento anterior até o fechamento do mês,
com o vencimento no mês do fechamento (ou no seguinte, quando o dia de
vencimento é menor que o de fechamento). A tela mostra a fatura atual, os itens
do ciclo e a **projeção das próximas três faturas**.

### Contas fixas

Cadastre uma vez (nome, valor, dia do vencimento). O botão **Lançar contas do
mês** cria as transações pendentes do mês, sem duplicar as que já existem
(controle por `conta_fixa_id`).

### Entradas

Salário, VA, vale e outros. Cada entrada tem data prevista e data recebida; o
painel usa a recebida quando existe.

### Parcelas

A tela **Parcelas** agrupa as compras parceladas (as que têm "N parcelas" no
lançamento): mostra quanto já foi pago, quanto falta, o total, o mês de término
e o **compromisso mensal** — a soma do valor de uma parcela de cada grupo ainda
ativo.

### Assinaturas

Serviços mensais marcados com a caixa **"Assinatura"** no lançamento. A tela
mostra o total por mês (e por ano), a maior assinatura e a participação dela no
total. Descrições que se repetem em meses diferentes e ainda não estão marcadas
aparecem como **possíveis assinaturas**, com um botão para marcar.

### Pessoas e atrasos

- Cada lançamento pode ter uma **pessoa** (Valdir, Beatriz...). A lista de
  lançamentos filtra por pessoa e os relatórios mostram o gasto do mês **por
  pessoa**.
- No **Painel**, tudo que está pendente com data no passado aparece em destaque
  no topo (**lançamentos em atraso**), com o total e os primeiros itens.
- Na importação, a pessoa é reconhecida pelo nome na descrição e as assinaturas
  conhecidas (IPTV, Crunchyroll, Academia, Gamers Club, entre outras) já entram
  marcadas.

### Reserva de emergência

Seção própria, separada do fluxo do mês:

- **Aportes e retiradas** com data, valor e descrição — a lista mostra o
  histórico e permite excluir.
- **Meta** editável, com sugestão automática de **6 vezes a média de gastos**
  dos últimos meses.
- Indicadores: saldo da reserva, percentual da meta, quanto falta e o **aporte
  médio**, com estimativa de meses para atingir a meta.

### Importar a planilha

Em **Configurações → Importar planilha**, escolha o `.xlsx` do modelo antigo. O
aplicativo:

- lê as abas mensais, a fatura do cartão (bloco "CARTÃO ...") e as entradas das
  colunas H/I;
- usa o **mês da aba** e o dia da célula (algumas abas têm datas defasadas);
- reconhece parcelas pelo texto ("4/12") e agrupa;
- reaproveita categorias e cartões existentes (compara pelo nome);
- gera **códigos fixos por linha**: reimportar o mesmo arquivo não duplica
  nada.

O leitor de `.xlsx` é próprio, sem bibliotecas (ZIP + XML), e também funciona
sem conexão — nesse caso os registros entram na fila offline.

### Fila offline

- Toda gravação tenta a nuvem. Sem internet, entra na fila local
  (`localStorage`, chave `cf:fila`) e a tela continua funcionando com a cópia
  local.
- Quando a conexão volta (ou a cada 60 s), a fila é enviada em ordem. Como cada
  registro já tem UUID, reenviar não duplica nada (`upsert` por `id`).
- O topo mostra quantas alterações estão pendentes.

## Estrutura

```
src/
├── app/            layout, página e o CSS único (ui.css)
├── components/     telas (Painel, Lançamentos, Cartões, Fixas, Entradas,
│                   Relatórios, Configurações) e a casca (AppShell)
└── lib/
    ├── tipos.ts        tipos do domínio
    ├── formato.ts      datas, moeda e mês
    ├── calculos.ts     ciclo de fatura, resumo do mês, vencimentos
    ├── supabase.ts     cliente e configuração
    ├── fila.ts         fila offline
    ├── xlsx.ts         leitor de .xlsx sem dependências
    ├── importar.ts     conversão da planilha antiga
    ├── repos.ts        acesso aos dados (único ponto que fala com o banco)
    └── useDados.ts     estado, cache e sincronização
supabase/schema.sql     banco (tabelas, RLS, categorias padrão)
public/                 manifest e ícones do app (icone.ico e PNGs de 16 a 512)
```

## Decisões técnicas

- **Export estático** (`output: 'export'`): o mesmo build serve na web e dentro
  do Electron depois, sem servidor Node.
- **Nenhuma biblioteca de UI**: CSS próprio, gráficos em barras feitos com CSS.
- **Um único ponto de acesso a dados** (`repos.ts`): a interface nunca chama o
  Supabase direto, o que facilita trocar de banco ou adicionar sincronização.
- **RLS no banco**: a segurança não depende do código do cliente.

## Próximas fases

1. **Desktop (Electron)**: empacotar o `out/` com instalador NSIS, ícone na
   bandeja e alertas de vencimento.
2. **PWA**: publicar e permitir "instalar" no celular, com lançamento rápido.
3. **Notificações** de vencimento e comparativos anuais.

## Licença

Uso pessoal. Todos os direitos reservados ao autor.
