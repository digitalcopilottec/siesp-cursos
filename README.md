# SIESP Cursos

Site institucional e portal demo para venda de cursos online com certificado e carteirinha digital.

## Conteudo

- Landing page de vendas
- Portal de login/cadastro demo
- Dashboard do cliente
- Area do aluno
- Curso Operador de Empilhadeira com videoaulas, apostila online, prova, certificado e carteirinha
- Painel de negocios/CRM demo
- Painel do Administrador: vendas, controle financeiro (com graficos), suporte e gestao de usuarios
- Espaco do Professor: envio de videoaulas, PDFs e apostilas por curso
- Materiais publicados pelo professor aparecem na pagina do curso do aluno
- Backend opcional (Supabase) para dados e upload de arquivos reais

## Como abrir localmente

Abra `index.html` no navegador.

## Painel Admin / Professor

Acesse por `pages/painel-login.html` (link "Acesso Admin / Professor" no menu Entrar da landing).

Acessos demo:

- **Administrador** — `admin@siesp.com` / `admin123`
  - Visao geral, Vendas, Financeiro, Suporte e cadastro de logins de professor.
- **Professor** — `professor@siesp.com` / `prof123`
  - Envio de material (video, PDF, apostila) para o curso sob sua responsabilidade.

Novos logins de professor sao criados pelo administrador em **Usuarios & Professores**.

### Graficos do financeiro

O painel do admin traz relatorios visuais (SVG, sem dependencias): receita por
mes, rosca de receita por status, rosca de vendas por forma de pagamento e
faturamento por curso.

### Materiais na pagina do curso

O que o professor publica em um curso aparece automaticamente na pagina do
aluno (ex.: `curso-empilhadeira.html`), na secao "Materiais do professor".
Com o backend real ligado, os videos tocam e os PDFs abrem direto ali.

## Modos de funcionamento

O site roda em dois modos, escolhidos automaticamente:

- **Demo (padrao)** — dados (usuarios, vendas, materiais) ficam no `localStorage`
  do navegador. Os arquivos enviados sao pre-visualizados na sessao atual.
- **Backend real (Supabase)** — dados no banco e arquivos em Storage, com URLs
  reais que funcionam em qualquer dispositivo.

## Backend real com Supabase

1. Crie um projeto gratuito em [supabase.com](https://supabase.com).
2. Em **Project Settings -> API**, copie a `Project URL` e a chave `anon public`.
3. Preencha `pages/config.js` com esses valores (a chave anon e publica por design).
4. No **SQL Editor**, rode:

   ```sql
   create table users (
     id text primary key,
     name text, email text, password text,
     role text, course_id text, active boolean default true
   );
   create table sales (
     id text primary key,
     aluno text, course_id text, value numeric,
     status text, method text, date date
   );
   create table tickets (
     id text primary key,
     aluno text, assunto text, prioridade text, status text, date date
   );
   create table materials (
     id text primary key,
     course_id text, type text, title text,
     file_name text, size_label text, added_by text, date date, url text
   );

   -- usuarios iniciais
   insert into users (id,name,email,password,role,course_id) values
     ('u_admin','Administrador Master','admin@siesp.com','admin123','admin',null),
     ('u_prof','Prof. Carlos Lima','professor@siesp.com','prof123','professor','empilhadeira');
   ```

5. Em **Storage**, crie um bucket **publico** chamado `materiais`
   (mesmo nome do campo `bucket` em `config.js`).
6. Ajuste as policies (RLS) de acordo com sua necessidade. Para um MVP rapido,
   e possivel liberar leitura/escrita; para producao, use **Supabase Auth** e
   policies restritivas, e nunca guarde senha em texto puro (isto e apenas um
   ponto de partida de demonstracao).

Sem `config.js` preenchido, tudo continua funcionando em modo demo.
