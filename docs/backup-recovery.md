# Backup e recuperação do PostgreSQL
## Estado em 19/12/2026
A consulta do serviço Postgres no Railway mostrou zero snapshots e nenhum agendamento.
Backups nativos são incrementais e tarifados por armazenamento; não foram ativados.
O banco permanece na rede privada. Não criar TCP proxy público para exportação.
 
## Procedimento manual de baixo custo (não executado em produção)
- Definir armazenamento privado controlado pelo responsável, com criptografia e retenção.
- Em terminal autorizado com acesso privado, usar uma versão de pg_dump/pg_restore
  compatível com o PostgreSQL do serviço. Configurar PGHOST, PGPORT, PGDATABASE e
  PGUSER via ambiente local, com senha em .pgpass protegido (0600) ou mecanismo
  seguro equivalente. Não colocar a senha na linha de comando ou em logs.
- Definir a chave pública age do destinatário e uma pasta privada. O script
  backup-encrypted.sh produz um arquivo criptografado sem gravar uma cópia em claro.
- Conferir o checksum e o índice do dump decryptado com a chave privada em sessão
  autorizada. Nunca salvar dados descriptografados em diretórios compartilhados.
- Restaurar em PostgreSQL isolado, sem configuração de fornecedores, pagamentos,
  Resend ou analytics; confirmar schema_migrations, contagem de tabelas essenciais
  e consistência financeira com consultas somente leitura. Nunca restaurar sobre
  produção para um ensaio.
- Registrar data UTC, tamanho, checksum, destino protegido e resultado do ensaio.
- Proposta de retenção inicial: sete cópias diárias e quatro semanais, condicionada
  à capacidade do armazenamento privado escolhido. Objetivo inicial RPO 24 h e RTO
  4 h; não são garantias até o ensaio real.
 
O script não cria serviços nem agendas e não envia arquivos a terceiros. Cada
exportação usa CPU e rede; não automatizar sem confirmar orçamento e destino.
