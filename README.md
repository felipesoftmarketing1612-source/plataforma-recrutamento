Projeto da plataforma de recrutamento da Softmarketing, feito para agiliziar e digitalizar os processos anteriormente feito por planilhas do Excel.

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
