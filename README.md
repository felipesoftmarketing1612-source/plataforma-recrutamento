Projeto da plataforma de recrutamento da Softmarketing, feito para agiliziar e digitalizar os processos anteriormente feito por planilhas do Excel.

## Organização do projeto

- `main.py` mantém o ponto de entrada usado pelo deploy (`uvicorn main:app`).
- `app/config.py`, `database.py`, `models.py`, `schemas.py` e `auth.py` concentram configuração, banco, modelos, validação de dados e autenticação.
- `app/routers/` separa as rotas de autenticação, candidatos, vagas por operação, acompanhamento, saúde e páginas.
- `app/services.py` contém regras compartilhadas dos candidatos e acompanhamentos.
- A página `/operacoes` registra lotes de vagas por operação, cargo, turno e data de abertura, com fechamento individual e cálculo em dias corridos.
- O relatório inclui aberturas por operação na semana e no mês atuais, além do prazo de fechamento de cada vaga no período selecionado.
- `static/*.html` contém a estrutura das páginas; os estilos ficam em `static/css/` e os scripts em `static/js/`.
- `operations.py` mantém a lista de operações usada pelo recrutamento.
- O cadastro de candidatos permite informar a vaga/função e exige motivo quando o status é `Reprovado`; esse motivo é armazenado separado das observações.
- O painel principal contém somente a visão geral e a movimentação de candidatos; gestão de candidatos, agenda e relatórios ficam, respectivamente, em `/candidatos`, `/agenda` e `/relatorios`.

## Deploy no Railway

O comando de inicialização do Railpack está definido em `railpack.json` e usa a porta fornecida pela Railway. Para o healthcheck, use `/health` ou `/api/health`; ambos confirmam a conexão com o banco.

## Integração com a API do Snypto

Para desenvolvimento local, copie `.env.example` para `.env` e preencha os valores da sua conta. O `.env` é carregado pela aplicação e não deve ser enviado ao Git. No Railway, configure as mesmas variáveis no painel do projeto.

- `SYNYPTO_BASE_URL`: endereço da instalação Snypto (padrão: `https://app.snypto.com`).
- `SYNYPTO_API_ACCESS_TOKEN`: token de acesso obtido em **Profile settings → Access Token** no Snypto.
- `SYNYPTO_ACCOUNT_ID`: ID da conta Snypto.
- `SYNYPTO_INBOX_ID`: ID da caixa de entrada do canal API.

O token deve permanecer secreto. A configuração segue o [guia de criação de uma caixa de entrada de canal API](https://app.snypto.com/hc/snypto/articles/1722346098-how-to-create-an-api-channel-inbox).
