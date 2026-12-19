# Separação das credenciais PostgreSQL
A configuração existente utiliza DATABASE_URL tanto para o runtime quanto para migrações.
O script migrate.cjs passa a aceitar MIGRATION_DATABASE_URL, com fallback de compatibilidade.
Não confundir duas variáveis no mesmo serviço com isolamento de segredos: o pre-deploy
Railway recebe as mesmas variáveis do aplicativo. Para impedir acesso do runtime ao segredo
administrativo, execute migrações através de uma sessão privada e controlada (sem expor TCP)
e não deixe a URL de migração nas variáveis do serviço web.
 
## Cutover operacional (não executado automaticamente)
1. Garanta backup recuperável, verifique as roles e privilégios herdados, e compare as
   operações SQL do runtime com a lista explícita de tabelas do script de provisionamento.
2. Em sessão privada no PostgreSQL, após aplicar as migrações, execute
   scripts/provision-runtime-role.sql como administrador. Este script é de uso único,
   não deve ser executado como parte das migrações automáticas. Revogar CREATE de PUBLIC
   afeta o schema da base dedicada: confirme que não há outra aplicação dependente.
3. Gere senha exclusiva diretamente na sessão segura (psql: \password placa_car_runtime)
   e habilite LOGIN; armazene a URL restrita diretamente em Railway, sem copiar em logs/chat.
4. Confirme que a role não possui ownership, associação a roles privilegiadas, CREATE no
   schema/database, TRUNCATE, alteração da tabela products/provider_pricing ou escrita no
   ledger de ajustes financeiros. Verifique funcionamento com dados fictícios.
5. Faça as migrações futuras separadamente, por sessão administrativa privada, e aplique os
   grants explícitos necessários antes de trocar o runtime. Remova o pre-deploy npm run migrate
   somente quando existir procedimento de migration separado; não faça esta troca sem isso.
6. Após publicar e testar, remova a credencial administrativa do serviço web. Em rollback,
   pause o rollout sem conceder privilégios de administrador à role de runtime.
 
A role do runtime ainda precisa de acesso aos dados comerciais para realizar as operações
autorizadas; separação DDL/DML não substitui consultas parametrizadas e autorização por usuário.
Não habilitar acesso público ao banco para realizar este procedimento.

Após o cutover, configure `REQUIRE_RESTRICTED_DATABASE_ROLE=true` no backend. A readiness retorna 503 se a conta não for exatamente a role runtime, tiver associação a outra role, privilégios administrativos, ownership de objetos públicos, CREATE/TRUNCATE ou escrita nas tabelas protegidas. A variável fica desligada até a implantação real. A auditoria não substitui validação detalhada de GRANTs; scripts CLI financeiros e sandbox devem continuar em sessão separada autorizada.
