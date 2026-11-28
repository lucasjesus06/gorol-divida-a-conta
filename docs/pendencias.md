# Pendências

Tudo o que ainda precisa ser feito ou decidido. O que fica para versões futuras está em [`evolucoes.md`](evolucoes.md). O trabalho está dividido nas histórias `GOR-01` a `GOR-20` do quadro "Gorole" no Trello. Ao concluir um item, remova-o daqui no mesmo PR.

## 1. Decisões em aberto

- **Verificação do login de ponta a ponta (GOR-04 em diante):** o ambiente do agente só sai por HTTPS e não alcança o Postgres do Supabase. O agente verifica com Postgres local e a camada de autenticação simulada, e o Lucas confere o login real, na máquina dele, com um projeto Supabase de desenvolvimento (separado do de produção) e as chaves só no `.env.local`.
- **Dependências novas além das do Kalu:** pacote de QR code (GOR-07) e Playwright nos testes de contexto (GOR-04).
- **Termos de uso (GOR-20c), o que ficou de fora:**
  - o **texto dos termos e do aviso de privacidade é um rascunho** (`src/content/terms.ts`) escrito em linguagem simples, **sem parecer jurídico**: **um advogado precisa revisá-lo antes do lançamento público**. Ao mudar o texto, mude `TERMS_VERSION` em `src/domain/terms.ts` para todos aceitarem de novo;
  - **convidados sem conta não aceitam termos** (não são cobrados, pois não têm relação de longo prazo); ao criarem cadastro, aceitam como qualquer conta. Se um dia houver cobrança de convidado, o aceite entra no link do rolê;
  - o consentimento dos lembretes por **WhatsApp** é o mesmo dos termos; se o envio passar a ser automático pela API da Meta, o texto e o consentimento devem ser revistos;
  - não há tela para o super admin ver quem aceitou quais termos.
- **Cobrança (GOR-14), o que ficou de fora:**
  - o **aceite dos termos** já existe (GOR-20c) e a cobrança o respeita; ver "Termos de uso" abaixo;
  - os **parâmetros** da cobrança já são ajustáveis (GOR-20d), na tela do super admin;
  - **não há envio automático de cobrança**: o envio é manual, pela tela do super admin (o único cron do app resolve as votações de encerramento). A API da Meta (GOR-21 e GOR-22) fica como evolução;
  - **não foi possível validar neste ambiente** que o botão "Abrir WhatsApp" abre o app do WhatsApp Business na conversa certa (`wa.me`) nem o aviso no app em um aparelho; teste com seu número e o de um amigo;
  - a fila só inclui **contas**; dívida de convidado sem conta continua só dentro do rolê;
  - o histórico de cobranças ainda não aparece para o devedor nem para o credor.
- **Arquivos (GOR-15), o que ficou de fora:**
  - **Web Share Target** (receber o comprovante direto do app do banco, no Android): fica para a GOR-18;
  - a **tela de envio da foto de perfil** e o Avatar com foto entraram na GOR-20b;
  - **arquivos reservados e nunca confirmados** (quem escolheu o arquivo e fechou o app no meio) ficam como pendentes no banco e no armazenamento; falta uma limpeza periódica;
  - a imagem de **evidência e comprovante não é reduzida no celular** antes do envio (limite de 10 MB); só a foto de perfil é recortada e reduzida (o que também tira os dados da câmera, como a localização);
  - o valor e a data lidos do documento (`amountCents`, `documentDate` da evidência) ainda não são informados na tela, então a conferência "valor confere com o total" não aparece;
  - **não foi possível validar neste ambiente** o envio e a abertura de arquivo de verdade no Supabase Storage (o armazenamento é simulado nos testes). O bucket `arquivos` é criado sozinho no primeiro envio; para validar, anexe uma foto a uma despesa e abra-a em outro aparelho.
- **Conta por consumo (GOR-10):** o alcance de "fechou, acabou a responsa": vale para a conta ou para o rolê?
- **Contas temporárias, cadastro e comprovante (GOR-07, GOR-11, GOR-16 e GOR-20):**
  - **aviso ao dono quando o convidado pede cadastro:** além da marca "pediu cadastro" na lista de participantes, o dono recebe um aviso (GOR-13). A **sessão anônima antiga** do convidado continua existindo no Supabase depois da aprovação, sem uso;
  - **criptografar a chave Pix no banco**, além da política de acesso (ela pode ser o CPF): ainda sem decisão. Hoje a chave fica em texto na tabela `people`, **sem nenhuma permissão de leitura para o usuário**; só o servidor a lê, e só entrega a quem precisa pagar aquela pessoa;
  - **Pix informado manualmente** por quem recusa a conta e tem a receber: definir como fica guardado e por quanto tempo (proposta: só até o acerto do rolê).
- **Remetente de e-mail (GOR-04):** o remetente padrão do Supabase tem limite baixo de envios e só entrega a membros da equipe do projeto, então os testadores exigem um remetente próprio (SMTP de um provedor com plano gratuito). Escolher o provedor.
- **Acesso por aprovação (GOR-19), o que ficou de fora:**
  - quem pede acesso **não recebe aviso** quando o pedido é decidido; precisa tentar entrar. Avisar por e-mail depende do remetente próprio;
  - o formulário público só tem o campo-armadilha e um pedido pendente por e-mail; **limite real de tentativas por IP** fica para quando houver o mecanismo da GOR-07;
  - o painel lista pedidos, convites e contas e **revoga convite** ainda não usado (GOR-20), mas ainda não revoga uma conta nem mostra os pedidos já decididos.
- **Senha SMTP do Brevo:** a chave gerada vence em **27/11/2027**, e também expira após 90 dias sem uso. Renovar no Brevo e atualizar em **Authentication → SMTP Settings** no Supabase.
- **Configurações (GOR-20), o que já foi feito:** central em `/configuracoes` com **Chave Pix** (tipo escolhido pela pessoa: CPF, CNPJ, celular, e-mail ou aleatória, validado por tipo) e **Administração** dentro dela, só para o super admin, com o botão de **revogar convite**. A chave é **obrigatória no primeiro acesso** da conta (quem não tem é levado para a tela da chave) e o **QR code e o Pix copia e cola** aparecem na aba Acertos, só para quem precisa pagar aquela pessoa, até o valor devido (direto ou pela rota). Convidados sem conta não cadastram chave.
- **Meus dados e exclusão da conta (GOR-20e), o que ficou de fora:**
  - **não foi possível validar aqui** a exclusão do acesso no Supabase (chave de serviço), a remoção da foto no armazenamento e o fluxo logado completo; os testes cobrem o banco e a regra, com o armazenamento e o login simulados. Teste com uma conta de teste: baixar os dados, excluir, conferir que o login some e que os rolês de quem ficou mostram "Pessoa removida";
  - **comprovantes e evidências** enviados pela pessoa **continuam guardados** como histórico (decisão anterior de que não se removem) e podem ter dados dela na imagem; a **lista de credores e devedores** de cada lançamento fica, sem identificar a pessoa; avaliar com o jurídico o prazo e a base legal para guardar;
  - **convidado sem conta** não tem como excluir os próprios dados (só o dono do rolê o remove da lista); **log de auditoria** da exclusão e **prazo de carência** (desfazer em alguns dias) não existem;
  - o **arquivo exportado** é JSON simples, sem os arquivos em si e sem o conteúdo dos comprovantes.
- **Configurações (GOR-20), o que ainda falta:**
  - **canal preferido dos avisos** (WhatsApp, app ou os dois), **situação dos lembretes** e **privacidade e termos**;
  - **foto e apelido (20b, feitos), o que ficou de fora:** a foto só aparece no menu e na lista de participantes (nas demais listas continua a inicial colorida); o apelido só vale nas mensagens de cobrança e no menu da própria pessoa, porque nos rolês vale o nome que o dono cadastrou; o **recorte e a redução** da foto são feitos no aparelho e **não foi possível validar aqui** (teste com uma foto do celular, inclusive uma tirada na hora); o nome e o telefone ainda não se editam pela pessoa;
  - **parâmetros do sistema (20d, feitos), o que ficou de fora:**
    - entraram só as regras que já têm quem as leia: os 5 da cobrança, o **prazo da votação de encerramento** e o **prazo para contestar depois de encerrado**. O **prazo de contestação do comprovante** só entra com a GOR-17 (hoje nada o usa), e a validade de convite e de link continua fixa por segurança;
    - os **limites mínimo e máximo** são propostas minhas (por exemplo, intervalo de 12 h a 7 dias; votação de 1 a 14 dias): **revise a lista na tela** e ajuste o catálogo (`src/domain/system-parameters.ts`) se quiser outros;
    - o **ajuste por rolê** já existe (20f): ver abaixo;
  - **ajustes do rolê (20f, feitos), o que ficou de fora:**
    - o dono ajusta, na aba **Ajustes** (só ele vê), o **prazo da votação de encerramento**, o **prazo de contestação depois de encerrado**, a **divisão sugerida**, a **rota de acerto sugerida** e a **taxa de serviço sugerida**; vazio usa o padrão. Só altera com o rolê aberto;
    - a divisão, a rota e a taxa são **sugestões** que já vêm marcadas, e a pessoa pode trocar: a taxa aparece como o botão "Calcular X% dos itens" na conta por consumo, que preenche o campo com a soma dos itens digitados;
    - **não há histórico** das mudanças dos ajustes do rolê (só quem e quando por último). Se o dono mudar o prazo no meio de uma votação aberta, **a votação já aberta mantém o prazo com que foi pedida**;
    - o prazo de votação e o de contestação **respeitam os limites do sistema**; a divisão "por itens" não é ajuste, porque a conta por consumo é um fluxo à parte;
    - mudar um parâmetro **não reescreve o que já foi gravado**: a votação aberta mantém o prazo que tinha, e o rolê já encerrado continua contando o prazo de contestação pelo valor em vigor na hora de contestar;
  - o Pix copia e cola usa cidade "BRASIL" e o primeiro nome do recebedor, porque o app não sabe a cidade; **não foi possível validar neste ambiente que um app de banco aceita o código** (a conferência do CRC segue o vetor de referência). Teste pagando um valor pequeno;
  - confirmar a lista de parâmetros ajustáveis (cobrança, prazo de contestação do comprovante, forma de divisão, rota e taxa de serviço padrão);
  - **não são configuráveis** os invariantes financeiros: centavos exatos, histórico imutável, saldo calculado do histórico, só pagamento confirmado entra no saldo e quem não participa não vê o rolê;
  - o que é "personalizar a experiência" na tela da pessoa.
- **Textos dos lembretes** (tom de meme; frases de efeito de divulgação não entram na interface) e modelos de mensagem do WhatsApp, que precisam de aprovação da Meta.
- **Termos e condições** do primeiro acesso, incluindo o consentimento para os lembretes: texto a escrever, de preferência com orientação jurídica (LGPD).
- **Leitura de documentos (GOR-17, GOR-18):**
  - **decidido:** leitor Tesseract no aparelho (sem custo, sem terceiro), comprovante com valor ou destinatário diferente vai para o credor avaliar com as inconsistências à vista, limites de 10 MB e 5 páginas, 3 dias para contestar, nota da maquininha com a diferença absorvida; **a troca por um leitor pago fica para quando for preciso**;
  - **piloto com 15 a 20 documentos reais** antes de prometer a função aos usuários: os testes usam textos de exemplo escritos à mão e uma imagem limpa; **a precisão em foto de comprovante e de nota reais não foi medida**. Numa imagem ruim de teste (girada, borrada, comprimida) o leitor errou "Pix" e vários caracteres do código, e o comprovante foi para avaliação, como previsto;
  - **o código do Pix lido com erro** passa a ser outro texto, e então **não é reconhecido como repetido**: a checagem de código repetido só é confiável em comprovante lido sem erro (PDF ou imagem limpa); a contestação em 3 dias cobre o resto;
  - **PDF escaneado** não é lido;
  - **Compartilhar e enviar documento (GOR-18), o que ficou de fora:** **não foi possível validar aqui o compartilhamento real no Android** (precisa do app instalado e de um app de banco): conferi no Chromium daqui que o service worker recebe o POST do compartilhamento, guarda o arquivo, que a tela o pega e apaga, que o arrastar e soltar funciona e que tipo e tamanho inválidos são recusados; **teste no celular**: instale o app, compartilhe um comprovante do banco e veja se "GoRolê" aparece na lista. **Compartilhar texto ou link**, **vários arquivos de uma vez** e **iPhone com Atalhos** ficam de fora. Um app que já estava instalado só ganha o item na lista de compartilhar depois de **reinstalar** (o Android lê o manifesto na instalação); se o service worker não estiver ativo no primeiro uso, a tela pede para escolher o arquivo à mão;
  - **nota, cupom e maquininha (GOR-17b), o que ficou de fora:** as regras de leitura foram escritas para quatro formatos de exemplo (cupom, NFC-e em colunas, comprovante de maquininha e print de delivery) e **não foram testadas com notas reais**: formatos de outros estabelecimentos, quantidades fracionadas, linhas quebradas e papel térmico apagado podem sair errados, e por isso tudo passa por revisão antes de abrir a conta; só foi conferido no navegador sobre imagens limpas de exemplo, **não** com foto de celular; a leitura **não consulta a NFC-e na SEFAZ**; a taxa de serviço é lida só quando vem em valor, não em percentual; o **"Sem descrição"** é um item comum da conta e **pode ser removido ou corrigido por quem o lançou ou pelo dono** enquanto ninguém o marcou, o que faz o total da conta ficar diferente do total da nota (a nota fica como referência na foto anexada);
  - o servidor **não relê o arquivo**: ele confia no texto que o aparelho manda (como a leitura nunca prova autenticidade, isso não muda a segurança, mas quem altera o texto no navegador pode fazer o comprovante parecer coerente);
  - texto dos termos: o documento **não vai a terceiros** para ser lido, mas continua guardado no armazenamento do app; revisar o texto com o jurídico.
- **Armazenamento de arquivos:** limites de tamanho e por quanto tempo guardar.
- **Aceite dos termos pedido várias vezes (relato da Karina):** **reproduzido** no navegador daqui, com banco real e autenticação simulada: depois de tocar em "Aceitar e continuar" a pessoa voltava para os termos, quantas vezes tocasse, embora o banco guardasse **um só** aceite (o mesmo que o relato mostrou: uma pessoa, uma linha). **Causa:** a ação dos termos não limpava o cache de navegação do navegador (`staleTimes` de 30 s e 180 s em `next.config.ts`), que reaproveitava a tela de antes do aceite; as ações do perfil e da chave Pix já limpavam. **Corrigido** com `revalidatePath("/", "layout")` na ação dos termos; mesmo experimento depois da correção: um toque, segue para a chave Pix. **Não foi possível testar no Safari do iPhone**; a causa é do cache do Next, igual em qualquer navegador, mas confirme com a Karina ou outro testador no iPhone. **Regra para ações novas que mudam o que a navegação decide (aceite, cadastro, chave):** chamar `revalidatePath("/", "layout")` antes do `redirect`.
- **Login: aviso de e-mail sem acesso e reenvio:** conferido no navegador daqui com um serviço de autenticação **simulado** (e-mail sem acesso, pedido pendente, código errado, reenvio aos 30 s, limite de envio e "usar outro e-mail"); **não foi possível validar com o seu Supabase**: (1) o aviso de "sem acesso" depende de o Supabase recusar o código (erro `otp_disabled`) para e-mail sem conta quando a criação de conta está desligada, como o app já pede; se o seu projeto responder sucesso silencioso, a pessoa continua sem aviso; (2) o **Supabase hospedado costuma exigir ~60 s entre dois códigos para o mesmo e-mail**, então um reenvio aos 30 s pode voltar com "aguarde um pouco"; confira no painel se há opção de reduzir o intervalo mínimo; (3) o **envio de e-mail embutido do Supabase tem limite de poucos por hora** e serve só para teste: para o grupo de testadores, configure um **SMTP próprio** (Authentication → SMTP Settings).
- **Login de conta por código:** canal do código (WhatsApp ou e-mail) e quando a pessoa passa de participante de rolê a conta.
- **Grupos:** fluxo de vincular uma relação a um grupo, quem autoriza e como fica a visão consolidada.

- **Rotina agendada das votações:** a agenda está em `vercel.json` (uma vez por dia, 12:00 UTC = 9h de São Paulo, o limite do plano gratuito da Vercel); **precisa da variável `CRON_SECRET`** preenchida no painel da Vercel (sem ela a rota responde 503). **Não foi possível validar aqui o disparo real pela Vercel**: depois do deploy, confira em *Settings → Cron Jobs* se a execução aparece com resposta 200 e o resumo `{ seen, resolved, failed }`. No plano Pro dá para agendar de hora em hora.

## 2. Herdado da GOR-05

- **GOR-04:** ao criar o `src/proxy.ts`, incluir `/manifest.webmanifest` e `/sw.js` entre os caminhos públicos (o app só instala se o manifesto abrir sem login).
- **GOR-06 (resolvido):** o manifesto ganhou o atalho "Novo rolê".
- **Alertas e push (GOR-13), o que já foi feito:** lista de **Avisos** (`/avisos`, com sino e contagem de não lidos), **Avisos no aparelho** em Configurações (liga e desliga o push por aparelho) e os quatro primeiros avisos: **convidado pediu cadastro** e **pedido para entrar no rolê** (ao dono), **pagamento declarado** (a quem recebe) e **parte da conta transferida** (a quem recebeu). Um aviso que falha **nunca** desfaz a ação que o causou.
- **Alertas e push (GOR-13), o que falta:**
  - **configurar as chaves VAPID** (`NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`) no `.env.local` e na Vercel; sem elas o push fica desligado e só a lista funciona. Gere com `npx web-push generate-vapid-keys`;
  - **avisos que ainda não existem:** pedido de pagante esperando o dono (hoje só o contador do resumo do rolê), contestação aberta e resposta a ela, pagamento confirmado ou recusado (ao devedor), comprovante e despesa nova. Entram com as histórias deles;
  - o aviso de cadastro do convidado vai ao **dono do rolê**; o **super admin** ainda não é avisado de pedido de acesso (vê o contador na tela inicial);
  - **no iPhone** o push só funciona com o app instalado na tela inicial. Não foi possível validar neste ambiente a entrega real do push (Android, desktop e iPhone) nem a assinatura em um navegador de verdade; teste ligando em Configurações > Avisos no aparelho e declarando um pagamento;
  - a lista mostra os 50 avisos mais recentes e não apaga avisos antigos.
- **GOR-19 (resolvido):** a criação de rolê exige conta aprovada (`app.is_account()`), porque o convidado também tem uma pessoa vinculada a uma sessão. As contas que já existiam foram marcadas como aprovadas na migração.

- **Histórico (GOR-26):** hoje lista só os **rolês encerrados**. Confirmar se ele também deve reunir o **histórico financeiro** (dívidas por pessoa, pagamentos e anistias, com a origem de cada valor); se sim, isso entra com a GOR-12.
- **Encerrar e sair (GOR-16), o que já foi feito (16a):** o dono **encerra o rolê** quando não há nada em aberto (nenhum saldo, pagamento esperando, conta por consumo aberta ou convidado com pedido de cadastro pendente); quem **sai** do rolê ou é **removido pelo dono** só o faz quando não há nada em aberto com **ninguém** (nem com o dono nem com terceiros), nem pagamento esperando, nem itens em conta aberta. O dono não sai. Quem saiu perde o acesso e **não volta sozinho**, mas **o nome continua nas despesas antigas**. Todos são avisados.
- **Encerrar e sair (GOR-16), o que falta:**
  - **16b (feita):** ver "Encerrar com saldo aberto" abaixo; o que falta dela está na lista seguinte;
  - **votação de encerramento (16b), o que ficou de fora:** a votação vencida é resolvida **todo dia às 9h (São Paulo) pela rotina agendada** (`/api/cron/votacoes`) e também quando alguém abre o Resumo do rolê ou responde; o encerramento por silêncio acontece, portanto, no máximo um dia depois do prazo. O voto do convidado sem conta não existe (ele não vota, e se deve, impede o pedido). A votação não considera quem **sai do rolê** no meio dela;
  - **16c (feita), o que ficou de fora:** a contestação **fora do prazo reabre** o rolê, mas o rolê reaberto **não volta sozinho a ser encerrado**: o dono o encerra de novo pelo fluxo normal. A decisão do dono sobre a contestação de um rolê reaberto é a mesma de sempre. Os **gatilhos e políticas do banco** para despesa e contestação continuam escritos para rolê aberto; no rolê encerrado as escritas passam pelo servidor, depois das conferências. A tela da despesa **não mostra ainda um aviso** de que o rolê está encerrado ou reaberto;
  - **bloqueio de dívida de convidado ao encerrar**: já vale pelo saldo em aberto, mas a escolha do convidado ("criar cadastro ou pagar agora") ao encerrar com dívida ainda não existe;
  - **corrida entre a conferência e a saída:** o servidor confere os saldos e depois registra a saída; uma despesa lançada no meio exato desses dois passos pode escapar. É uma janela de milissegundos, mas a trava definitiva no banco ainda não existe;
  - os gatilhos do banco que recusam pessoa de fora em despesa, pagamento e conta nova **ainda não olham quem saiu**; quem os impede hoje é o servidor;
  - a pergunta "encerrar a conta e também o rolê" ao fechar a única conta por consumo ainda não existe.
- **Estrutura de navegação (GOR-26), o que ficou de fora:** a navegação tem Início, Rolês, Resumo, Histórico e Configurações (a Administração fica dentro de Configurações, só para o super admin). A visão "Despesas" do rolê ainda é um espaço vazio com aviso e entra na GOR-08; remover participante continua na GOR-16.
- **Saldos e acertos (GOR-12), o que ficou de fora:** o **aviso ao pagar no sentido contrário** ao do saldo; **pagar o total** registra um único pagamento no rolê em que a pessoa mais deve, e o abatimento por rolê no detalhe segue o que foi pago ali.
- **Pagamentos (GOR-11), o que ficou de fora:** o comprovante já **pode ser anexado** (GOR-15), mas a **leitura, a baixa automática e a contestação do credor em 3 dias** dependem do leitor (GOR-17), então por enquanto **só o credor dá a baixa**; as regras de domínio do comprovante já existem. O **aviso de pagamento no sentido contrário ao do saldo** ainda não existe.
- **Acabamento visual (GOR-23), o que ficou de fora:** o fundo animado, o logo maior com o acento do "ê" e a centralização valem em **todas as telas que usam o Shell** (o logo e o fundo são globais); o código do login em caixinhas usa **um campo real por baixo** (sem biblioteca nova) e o tamanho está em `OTP_LENGTH` (`src/domain/otp.ts`), que deve acompanhar o tamanho configurado no Supabase (hoje 6). Conferido no navegador deste ambiente (celular e tela larga, colar, apagar, "reduzir movimento"); **não foi possível validar aqui** o código real chegando por e-mail com o autopreenchimento do celular, nem o teclado do celular aberto sobre a tela de cadastro. Teste no aparelho.
- **Despesas compartilhadas (GOR-25), o que ficou de fora:**
  - só **duas pessoas** por vez e só com **conta**; grupos maiores e convidados não entram;
  - a neutralidade vale pela **data de lançamento da despesa**: uma correção feita depois de desfeito o vínculo gera uma versão nova, que passa a contar como dívida entre as duas;
  - o pedido pendente **não pode ser cancelado por quem pediu** (só recusado pela outra pessoa); se for preciso, peça à outra pessoa para recusar;
  - **os lembretes** continuam saindo para cada pessoa pelo que ela deve; o app **não** manda aviso extra à outra pessoa do par;
  - o perdão da dívida anterior cobre o que o app calcula entre as duas (despesas e pagamentos); um acerto feito fora do app não entra;
  - a rota inteligente com vínculo foi testada só com dados de teste, e as telas e o aviso **não foram abertos logados neste ambiente**.
- **Anistia (GOR-24), o que ficou de fora:** os **alertas e o resumo do que me devem** para o credor decidir; o teto "até o que tem a receber" é conferido no servidor, não no banco, e um pagamento confirmado no mesmo instante de um perdão pode deixar o perdão acima do saldo (o devedor teria pago a mais; acertar à mão); o travamento por par de pessoas só foi exercitado em testes com um banco de conexão única, **não foi possível validar aqui com dois acessos reais ao Postgres**; a tela de perdão e o aviso não foram abertos logados neste ambiente.
- **Conta simples (GOR-28), o que ficou de fora:** a leitura da nota (maquininha: só o total, com pergunta se quer descrever os gastos e teto no valor; NF-e/DANFE: já traz itens) continua na GOR-17/18; quem lança um item não escolhe por outra pessoa; quem não é pagante declarado não aparece em "quem pagou" (o dono declara); falta validar no aparelho as telas novas, não testadas logadas neste ambiente.
- **Conta por consumo (GOR-10), o que ficou de fora:** **ler a nota por foto** (GOR-17) e os itens só são digitados; **corrigir uma despesa por itens** converte a divisão em valores informados (os itens não são recuperados); a pergunta "encerrar a conta e também o rolê" ao fechar a única conta vem com a GOR-16; quem entra no rolê depois de aberta a conta só entra no rateio se estiver confirmado no fechamento.
- **Contestação (GOR-09), o que ficou de fora:** a **suspensão da cobrança** de quem tem contestação aberta, cuja regra de domínio (`hasOpenDispute`) já existe e passa a ser usada na GOR-14; e, quando o dono aceita uma contestação de valor ou divisão, a correção da despesa ainda é um passo manual, sem ligar a nova versão à contestação.
- **Pedido de pagante (GOR-09), o que ficou de fora:** o aviso ao dono de que há pedido esperando é só o contador no resumo do rolê (a notificação ainda não existe), e o contador da tela inicial ainda não soma os pedidos de pagante.
- **Despesas (GOR-08), o que ficou de fora:** contestação (GOR-09, segunda parte), divisão por itens (GOR-10), **remover um pagante declarado** e a **página do rolê não mostra ainda saldos** (GOR-12). O ajuste do prazo do rolê encerrado vale a partir da GOR-16.
- **Rolês (GOR-06), o que ficou de fora:**
  - editar o nome ou o tipo do rolê;
  - **entrada pelo link (GOR-07):** o prazo de 3 dias do link ainda não é parâmetro do sistema (GOR-20), e o limite de tentativas também é fixo. Não foi possível validar neste ambiente a sessão anônima real do Supabase (precisa de **Allow anonymous sign-ins** ligado) nem o compartilhar do celular; teste com o link num celular. O botão "Atualizar" da tela de espera é manual (sem tempo real);
  - a seleção de contatos da agenda usa o Contact Picker, que só existe no Android com Chrome: **não foi possível validar neste ambiente**; teste num Android (o botão "Escolher da agenda" aparece só onde há suporte);
  - sala com código e QR ao vivo, foto na aprovação, link individual por contato, PIN ou passkey para o convidado voltar sozinho e 2FA do super admin: ver [`evolucoes.md`](evolucoes.md).

- **Desempenho (GOR-27), o que ficou de fora:**
  - **não foi medido o carregamento no navegador** (tamanho de pacote, tempo de tela real): só o banco e o servidor. O ganho de menos idas ao banco por tela é **estimado** (o `cache` do React só vale dentro da renderização do servidor, então não dá para medi-lo nos testes); a contagem medida sem esse cache foi de 44 consultas na tela Resumo do dono, e o que mudou de fato é que agora elas saem **em paralelo**;
  - **a fila de cobrança do super admin lê o sistema inteiro** (todos os rolês, o histórico e os aceites) e **o Resumo entre pessoas lê todo o histórico** de despesas da pessoa. Com muito volume isso pesa; a saída é guardar **saldos pré-calculados**, o que é uma mudança maior, a fazer quando houver volume real;
  - a função `app.is_participant_of_expense` ficou sem uso depois da migração 0043; pode ser removida numa limpeza futura;
  - as outras políticas (participantes, pagamentos de escrita, contas por consumo) ainda usam `app.is_participant(outing_id)` por linha; são tabelas pequenas por rolê, e só vale trocar se a medição mostrar custo.

## 3. Fora do escopo desta versão

Grupos, leitura da NFC-e pela SEFAZ (a leitura de documentos por foto, print e PDF entra nas GOR-17 e GOR-18), documentos Word e Excel, Capacitor/APK, OpenAPI e compensação de saldos entre rolês.

## 4. Ações administrativas

- Desconectar o projeto do Lovable (integração com o GitHub), no painel do Lovable.
- Apagar a branch antiga `claude/eloquent-knuth-rpp6yj`.
- Arquivar o repositório `gorole-service` depois da GOR-03.
