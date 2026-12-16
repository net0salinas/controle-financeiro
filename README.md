# Controle Financeiro

Aplicativo pessoal de controle financeiro: lançamentos, cartões com fatura por
ciclo, contas fixas, entradas (salário, vale, VA), mercado e relatórios. Feito em
**Next.js** (export estático) com **Supabase** como banco — o mesmo build serve
para a web, para o PWA no celular e para o aplicativo desktop Windows.

- Versão: **1.16.0**
- Sem bibliotecas de UI, gráficos ou formulários: só Next.js, React e o cliente
  do Supabase.
- Funciona offline: as alterações entram em uma fila local e são enviadas quando
  a conexão volta.
- Os dados pertencem a uma **casa** (grupo familiar): cada pessoa entra com a
  própria conta e vê os mesmos lançamentos e anexos.

## 1. Criar o banco

No projeto do Supabase, abra **Database → SQL Editor**, cole o arquivo
`supabase/schema.sql` e execute. Ele cria:

- `casas` e `casas_membros` (quem participa de cada casa e o cargo);
- `logins` (mapa usuário → conta) e `autorizacoes` (registro de exclusões);
- `categorias`, `cartoes`, `contas_fixas`, `transacoes`, `receitas`,
  `reserva_movimentos` e `reserva_config`;
- índices, gatilhos de `atualizado_em`, preenchimento automático da casa e RLS
  (**membros veem e editam; só Administradores apagam**);
- o balde privado **`anexos`** no Storage, com acesso restrito à casa;
- categorias padrão para cada novo usuário.

O arquivo pode ser executado novamente: ele cria o que falta e **migra** os
dados de versões anteriores (cada usuário existente ganha uma casa com tudo o
que era dele).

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
situação (pago/a pagar), pessoa e parcelas. Ao informar **N parcelas**, o
aplicativo cria uma transação por mês, vinculadas pelo mesmo grupo — e mostra
`2/6` na lista. O **valor informado é o de cada parcela** (por exemplo, R$ 100,00
com 12 parcelas cria 12 lançamentos de R$ 100,00); em "Está na parcela" é
possível começar o acompanhamento no meio da compra, criando apenas as parcelas
restantes.

A lista tem filtros de **mês e ano separados**, busca, situação, cartão e pessoa,
além de **ordenação** por data, valor ou descrição. Cada linha pendente tem o
botão **Registrar pagamento** (com a data do pagamento) e cada linha paga tem
**Desmarcar**.

### Mercado

Para compras em que a nota fica marcada e o acerto é no fim do mês:

- Cada compra vira uma **nota** (data, valor, descrição, categoria e **foto/PDF da
  nota fiscal**), sempre pendente.
- A tela soma **total das notas do mês**, **já pago** e **quanto falta pagar**,
  além da maior nota.
- **Pagar notas do mês** (ou uma nota individual) escolhe a **data** e a **forma**
  (Pix, débito ou dinheiro); o botão **Ver nota** abre o arquivo anexado.
- Notas de meses anteriores que ficaram em aberto aparecem em um bloco próprio.
- As notas também aparecem em **Lançamentos** com o selo **Mercado** (para não
  lançar a mesma compra duas vezes) e no **Painel** com o total a pagar.

### Casa e convite

Cada conta pertence a uma **casa**. Todos os membros veem e editam os mesmos
dados — lançamentos, cartões, entradas, reserva e anexos — cada um com o próprio
login.

- Em **Configurações → Casa** fica o **código de convite**. A outra pessoa cria a
  conta dela na tela de login (**Criar conta**), abre Configurações → Casa, digita
  o código e passa a ver tudo. Se a confirmação de e-mail estiver ativa no
  Supabase, ela confirma o e-mail antes de entrar.
- O dono da casa pode **gerar um novo código** (o anterior deixa de funcionar) e
  **remover membros**.
- Qualquer membro pode **sair da casa**; ao sair, ganha uma casa própria vazia.
- Os lançamentos mostram **quem registrou**, quando a casa tem mais de uma pessoa.

### Login por usuário

- A tela de login aceita **usuário** (ex.: `valdir.salinas`) ou o **e-mail**.
- Cada conta ganha um login automático (o começo do e-mail). O Administrador pode
  **alterar o login** de qualquer pessoa em Configurações → Casa (ícone de lápis).
- Regras: de 3 a 20 caracteres, apenas letras, números, ponto, hífen e `_`.

### Cargos e permissões

| Cargo | Pode |
|---|---|
| **Administrador** (dono ou promovido) | tudo: lançar, editar, apagar, criar pessoas, alterar cargos, importar e limpar dados importados |
| **Usuário** | lançar, editar, marcar pagamentos/recebimentos, anexar notas — **apagar** exige autorização de um Administrador |

- O **dono da casa** é sempre Administrador e não pode ser rebaixado.
- Só o dono pode alterar o cargo de outro Administrador; qualquer Administrador
  pode promover um Usuário.
- O Administrador cria contas em **Configurações → Casa → Nova pessoa** (nome,
  usuário, senha inicial, e-mail opcional e cargo). Sem e-mail, o app cria
  `usuario@valdas.local`.
- Para a criação funcionar, deixe **Authentication → Providers → Email** com
  “Confirm email” desligado (ou a pessoa confirma o e-mail antes de entrar).

### Autorização para excluir

Quando um **Usuário** tenta apagar um lançamento, nota do mercado ou movimento da
reserva, abre a janela **“Autorização necessária”**.

- Um Administrador digita o **usuário e a senha** dele; a senha é validada no
  Supabase (sem trocar a sessão de quem está usando).
- A exclusão é feita com a permissão de Administrador — o banco recusa exclusões
  de quem não é Administrador, mesmo por fora do aplicativo.
- Cada autorização vira um registro em **Configurações → Autorizações de
  exclusão** (quem pediu, quem autorizou, o que foi excluído e quando).
- Sem internet, a autorização não funciona (a senha precisa ser validada).

### Importação só para Administrador

O painel **Importar planilha** aparece apenas para Administradores. Em
**Configurações → Dados** existem dois botões, também exclusivos do
Administrador:

- **Apagar lançamentos (N)** — abre uma janela para escolher **Um período**
  (mês e ano) ou **Tudo**. Mostra quantos registros serão apagados, pede para
  digitar **APAGAR** e remove lançamentos e entradas (inclusive notas do mercado).
  Categorias, cartões, contas fixas e a reserva ficam.
- **Limpar dados importados (N)** — apaga somente o que veio da planilha. O botão
  mostra a quantidade antes de apagar e pede confirmação.

Os dois botões aparecem **somente para Administradores**.

Depois de limpar, é só reimportar o arquivo — os códigos das linhas não mudam,
então nada duplica.

### Anexos e Pix

Cada lançamento aceita:

- **Código Pix / linha digitável** do boleto (texto);
- **Anexo** em PDF ou imagem (até 15 MB).

Na lista aparecem os botões **Copiar Pix**, **Boleto** (abre o arquivo) e
**Link** (copia um link válido por 24 horas, para enviar por WhatsApp). Os
arquivos ficam no Storage privado, na pasta da casa. Sem internet, o anexo fica
guardado no aparelho e sobe sozinho quando a conexão volta.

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
painel usa a recebida quando existe. A lista tem mês/ano separados e o botão
**Registrar recebimento** (com a data) para cada entrada pendente.

### Parcelas

A tela **Parcelas** mostra uma linha enxuta por compra: título, cartão, valor que
falta, quantas parcelas faltam e uma barra de progresso. A seta abre a **árvore**
com cada parcela: número, data, valor e situação (com botão para marcar como
paga).

No topo: parcelamentos ativos, total a pagar, compromisso mensal e próximo
término. Abas **Ativas / Concluídas / Todas** escondem da vista padrão o
histórico antigo.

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
- reconhece parcelas pelo texto ("4/12") e agrupa a mesma compra entre os meses
  (o número da parcela não entra no nome do grupo);
- reaproveita categorias e cartões existentes (compara pelo nome);
- gera **códigos fixos por linha**: reimportar o mesmo arquivo não duplica
  nada — e atualiza o agrupamento das compras parceladas.

O leitor de `.xlsx` é próprio, sem bibliotecas (ZIP + XML), e também funciona
sem conexão — nesse caso os registros entram na fila offline.

### Fila offline

- Toda gravação tenta a nuvem. Sem internet, entra na fila local
  (`localStorage`, chave `cf:fila`) e a tela continua funcionando com a cópia
  local.
- **Anexos** sem conexão ficam no IndexedDB do aparelho (`cf-anexos`) e sobem
  quando a internet volta.
- Quando a conexão volta (ou a cada 60 s), a fila é enviada em ordem. Como cada
  registro já tem UUID, reenviar não duplica nada (`upsert` por `id`).
- O topo mostra quantas alterações e quantos anexos estão pendentes.

## Aplicativo desktop (Windows)

O instalador é gerado com **Electron + NSIS** e já inclui **atualização
automática** pelo GitHub Releases.

- Ao fechar a janela, o aplicativo continua na **bandeja** (ícone ao lado do
  relógio). Clique para reabrir; use **Sair** no menu ou na bandeja para encerrar.
- A interface é servida pelo protocolo local `valdas://app`, com origem estável:
  login, cache e fila offline continuam funcionando offline e entre atualizações.
- O menu **Ajuda → Verificar atualizações** consulta o GitHub na hora; sozinho, o
  app verifica 12 segundos depois de abrir e a cada 4 horas. Quando há versão
  nova, pergunta se quer baixar e, depois, se quer reiniciar para instalar.
- O instalador é **por usuário** (não pede administrador) e cria atalhos na área
  de trabalho e no menu Iniciar.
- Sem certificado de assinatura, o Windows SmartScreen pode avisar na primeira
  execução (“Mais informações → Executar assim mesmo”).
- Instalador publicado em
  **github.com/net0salinas/controle-financeiro/releases/latest**.

### Gerar o instalador

```bash
npm install
npm run dist
```

O arquivo sai em `dist/Valdas-Controle-Financeiro-<versão>-setup.exe`, junto com
`latest.yml` e o `.blockmap` (usados pela atualização automática).

### Publicar uma atualização

1. Aumente a versão em `package.json` (ex.: `1.16.1`).
2. Crie um token do GitHub com permissão de escrita no repositório e exporte como
   `GH_TOKEN` (no PowerShell: `$env:GH_TOKEN = "..."`).
3. Rode:

```bash
npm run release
```

O `electron-builder` gera o instalador, o `latest.yml` e o `.blockmap` e publica
uma **release** em `github.com/net0salinas/controle-financeiro` (tag
`v<versão>`). Quem já tem o app instalado recebe o aviso de atualização.

> Em algumas máquinas o antivírus bloqueia o exe recém-gerado por alguns
> segundos; o script `scripts/patch-electron-builder.cjs` (chamado por
> `npm run dist`/`release`) adiciona uma espera e tenta de novo automaticamente.

## Estrutura

```
electron/
└── main.js           janela, bandeja, protocolo valdas:// e atualização automática
electron-builder.yml  configuração do instalador NSIS e da publicação no GitHub
build/icon.ico        ícone do executável/instalador (cópia de public/icone.ico)
scripts/              ajuste do electron-builder para o bloqueio do antivírus
src/
├── app/            layout, página e o CSS único (ui.css)
├── components/     telas (Painel, Lançamentos, Mercado, Parcelas, Assinaturas,
│                   Cartões, Fixas, Entradas, Reserva, Relatórios, Configurações)
│                   e a casca (AppShell); SeletorMes, ModalData e icones.tsx
│                   (SVG próprio) são compartilhados
└── lib/
    ├── tipos.ts        tipos do domínio
    ├── formato.ts      datas, moeda e mês
    ├── calculos.ts     ciclo de fatura, resumo do mês, vencimentos
    ├── supabase.ts     cliente e configuração
    ├── fila.ts         fila offline
    ├── anexos.ts       upload, links assinados e fila de anexos (IndexedDB)
    ├── autorizacao.ts  exclusão com login/senha de um Administrador
    ├── usuarios.ts     criação de contas e login por usuário
    ├── xlsx.ts         leitor de .xlsx sem dependências
    ├── importar.ts     conversão da planilha antiga
    ├── repos.ts        acesso aos dados (único ponto que fala com o banco)
    └── useDados.ts     estado, cache e sincronização
supabase/schema.sql     banco (casas, tabelas, RLS, convite, Storage)
public/                 manifest e ícones do app (icone.ico e PNGs de 16 a 512)
```

## Decisões técnicas

- **Export estático** (`output: 'export'`): o mesmo build serve na web/PWA e
  dentro do Electron, sem servidor Node.
- **Desktop**: Electron + NSIS, origem local estável (`valdas://app`) e
  atualização automática via GitHub Releases (`electron-updater`).
- **Nenhuma biblioteca de UI**: CSS próprio, gráficos em barras feitos com CSS e
  ícones em SVG desenhados no projeto (`components/icones.tsx`).
- **Um único ponto de acesso a dados** (`repos.ts`): a interface nunca chama o
  Supabase direto, o que facilita trocar de banco ou adicionar sincronização.
- **RLS no banco**: a segurança não depende do código do cliente; as regras
  liberam apenas membros da casa, tanto nas tabelas quanto no Storage.

## Próximas fases

1. **PWA**: publicar o `out/` e permitir "instalar" no celular, com lançamento
   rápido.
2. **Notificações** de vencimento e comparativos anuais.
3. **Assinatura de código** do instalador (evita o aviso do SmartScreen).

## Licença

Uso pessoal. Todos os direitos reservados ao autor.
