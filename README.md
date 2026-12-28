Projeto da plataforma de recrutamento da Softmarketing, feito para agiliziar e digitalizar os processos anteriormente feito por planilhas do Excel.
Atualmente o que eu mudaria no projeto seria a questao da organização do arquivos, principalmente do index.html e do main.py, todas as funçoes estao
chumbadas juntas, isso dificulta a manutenibilidade da funçoes e das telas, porem com ctrl + f, consigo procurar uma palavrar chave e fazer a edição,
pretendo organizar essa parte quando estiver quase tudo pronto e conseguir mandar para a qualidade revisar o projeto.

Vendo agora vi que tem codigo antigo que nao tem mais utilidade porem nao entra em conflito com nenhuma parte do sistema, como eu disse irei aplicar o
clean code quando estiver terminando de aplicar as funçoes principais do projeto.

## Organização do projeto

- `main.py` mantém o ponto de entrada usado pelo deploy (`uvicorn main:app`).
- `app/config.py`, `database.py`, `models.py`, `schemas.py` e `auth.py` concentram configuração, banco, modelos, validação de dados e autenticação.
- `app/routers/` separa as rotas de autenticação, candidatos, acompanhamento, saúde e páginas.
- `app/services.py` contém regras compartilhadas dos candidatos e acompanhamentos.
- `static/*.html` contém a estrutura das páginas; os estilos ficam em `static/css/` e os scripts em `static/js/`.
- `operations.py` mantém a lista de operações usada pelo recrutamento.
- O painel principal contém somente a visão geral e a movimentação de candidatos; gestão de candidatos, agenda e relatórios ficam, respectivamente, em `/candidatos`, `/agenda` e `/relatorios`.

## Deploy no Railway

O comando de inicialização do Railpack está definido em `railpack.json` e usa a porta fornecida pela Railway. Para o healthcheck, use `/health` ou `/api/health`; ambos confirmam a conexão com o banco.
