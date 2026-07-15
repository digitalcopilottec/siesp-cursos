# SIESP Cursos

Site institucional e portal demo para venda de cursos online com certificado e carteirinha digital.

## Conteudo

- Landing page de vendas
- Portal de login/cadastro demo
- Dashboard do cliente
- Area do aluno
- Curso Operador de Empilhadeira com videoaulas, apostila online, prova, certificado e carteirinha
- Painel de negocios/CRM demo
- Painel do Administrador: vendas, controle financeiro, suporte e gestao de usuarios
- Espaco do Professor: envio de videoaulas, PDFs e apostilas por curso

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

> Demo 100% front-end: os dados (usuarios, vendas, materiais) ficam salvos no
> `localStorage` do navegador. Os arquivos enviados sao pre-visualizados na
> sessao atual; em producao o upload iria para um servidor/backend.
