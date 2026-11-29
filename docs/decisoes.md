# Registro de decisões

Tudo o que já foi decidido sobre o produto, as regras de negócio, a arquitetura e a forma de trabalho. Quando uma decisão mudar, atualize este documento no mesmo PR da mudança.

Documentos relacionados:

- Especificação original do produto: [`produto/especificacao-funcional.md`](produto/especificacao-funcional.md)
- Pendências: [`pendencias.md`](pendencias.md)
- Evoluções futuras: [`evolucoes.md`](evolucoes.md)
- Regras de trabalho do agente: [`../CLAUDE.md`](../CLAUDE.md)

## 1. Repositório e stack

Um único repositório, `lucasjesus06/gorol-divida-a-conta`, na mesma stack e nos mesmos padrões do Kalu (`lucasjesus06/kalu-account-management`), que é a referência quando há dúvida de padrão. O visual (cores, fonte Plus Jakarta Sans, componentes) é o do Gorole.

- **Aplicação:** Next.js 16 (App Router, `cacheComponents` e `partialPrefetching`), React 19, TypeScript estrito, Tailwind CSS v4, shadcn/ui.
- **Dados:** PostgreSQL do Supabase com Drizzle ORM, com isolamento por RLS. O Supabase Auth cuida da sessão.
- **Testes:** Vitest, com PGlite rodando as migrations reais.
- **PWA instalável** (manifest, service worker e notificações push) no lugar do Capacitor/APK.
- **Deploy:** Vercel.
- **Substituídos:** o backend NestJS com MySQL (`gorole-service`) e o app Vite com `localStorage`. O código de domínio do `gorole-service` é a origem de `src/domain`.
- **Autenticação:** sessão do Supabase. Login de conta por código de uso único (sem senha). Entrada no rolê por link único com conferência do telefone (ver "Entrada no rolê").
  - **A tela de login avisa antes de enviar o código** quando o e-mail **não tem acesso** ("Não encontramos este e-mail entre as contas com acesso, então nenhum código foi enviado", com o link para pedir acesso) ou quando o **pedido de acesso ainda aguarda aprovação**. **Troca de segurança aceita:** isso revela se um e-mail tem ou não conta; o risco é de privacidade (o acesso continua exigindo o código) e foi aceito porque o acesso é por aprovação, o grupo é pequeno e quem espera código que nunca chega se frustra. O freio é o limite de envios do Supabase.
  - **Reenvio e troca de e-mail sem recarregar:** na tela do código há **"Reenviar código"**, liberado depois de **30 segundos** (contagem na tela), que limpa o que foi digitado e recomeça a contagem, e **"Usar outro e-mail"**. Se o Supabase recusar o reenvio por limite, a tela continua no código, com o aviso "Aguarde um pouco antes de pedir outro código".
- Valores em centavos inteiros, datas em UTC, textos em `utf8mb4`/UTF-8.

## 2. Glossário (produto → código)

| Termo do produto                     | Código                         | Observação                                    |
| ------------------------------------ | ------------------------------ | --------------------------------------------- |
| Rolê (relação pontual ou recorrente) | `Outing`                       | Contexto onde as despesas são registradas     |
| Grupo fixo                           | `Group`                        | Reúne relações; membros permanentes têm conta |
| Relação pessoa × pessoa              | visão `pair` (`pairStatement`) | Tudo entre duas pessoas, em todos os rolês    |
| Despesa                              | `Expense`                      | Tem versões; nunca é editada no lugar         |
| Quem pagou a despesa                 | `Payer`                        | Uma ou mais pessoas                           |
| Parte de cada participante           | `shares`                       | Resultado do rateio, em centavos              |
| Quem deve a quem                     | `Obligation`                   | Derivado de cada despesa                      |
| Pagamento entre pessoas (acerto)     | `Payment`                      | Declarado, confirmado, contestado ou recusado |
| Comprovante de pagamento             | `PaymentProof`                 | Foto/arquivo do banco                         |
| Evidência da despesa                 | `ExpenseEvidence`              | Foto da notinha, print de fatura etc.         |
| Contestação de despesa               | `ExpenseDispute`               | Pedido de revisão ao dono do rolê             |
| Conta por consumo                    | `ConsumptionBill`              | Itens + o que cada um marcou                  |
| Rota inteligente / manual            | `smartRoute` / `manualRoute`   | Formas de acertar                             |
| Cobrança                             | `decideReminder`               | Lembretes pelo WhatsApp                       |

Identificadores do código em inglês; textos para o usuário em português.

## 3. Regras de negócio

### Despesas

- Toda despesa envolve **pelo menos duas pessoas** e pode ter **um ou mais pagadores**; a soma do que foi pago é o total.
- **Dinheiro sempre em centavos inteiros.** Frações de item (1/3 de uma porção) são exatas.
- **Formas de divisão**, escolhidas pelo dono do rolê **a cada despesa**, de acordo com a situação (não há forma de divisão padrão do rolê):
  - **igual** entre todos os participantes do rolê, que já vêm marcados, porque o rolê contém todas e somente as pessoas que participaram dele;
  - **valores informados** por participante (a soma tem que fechar com o total);
  - **cada um paga o que consumiu**: só disponível quando a conta tem itens, vindos da leitura da notinha ou digitados. Regras em "Conta por consumo".
- A despesa pode ter **só o valor total**, sem itens nem foto.
- **Conta por consumo no app (até o PR do rolê como fluxo; hoje só as já abertas):** no botão de despesa do rolê, o dono ou um pagante abria **"Conta por consumo"** com os itens (descrição, quantidade e valor), taxa de serviço e desconto. Cada participante marca o que consumiu (quantidades exatas, como 1/3 de uma porção), pode **dividir um item com outras pessoas** (cada uma fica vinculada à sua fração), atualizar ("consumi menos") ou retirar ("não consumi"). Ninguém marca mais do que o item tem, nem com marcações ao mesmo tempo. **Ao fechar**, o app avisa que os itens sem dono serão divididos entre todos e quem fecha escolhe: **ratear entre todos os participantes** (inclusive quem pagou e quem não marcou nada), **ficar com a parte** ou **transferir a alguém**, que precisa **aceitar**; se recusar, a conta volta a ficar aberta. O fechamento gera a despesa "por itens", com taxa e desconto proporcionais ao consumo. Conta fechada não muda mais.
- **Quem registra:** só o **dono do rolê** e os **pagantes** que ele declara (na lista de participantes, "Tornar pagante"). Quem pagou numa despesa precisa ser o dono ou um pagante declarado. Corrigir e anular é de quem registrou ou do dono, e a anulação exige o motivo.
- **Pedir para virar pagante:** quem não é pagante toca no botão de despesa do rolê e escolhe "Pedir para virar pagante". O pedido traz **o que a pessoa pagou e a divisão entre os pagantes** e pode ser sobre **uma despesa nova** ou sobre **uma despesa já registrada** (o total não muda, só quem pagou). Só o dono vê todos os pedidos; cada pessoa vê os seus. **Aprovar** registra a despesa (ou cria a nova versão da existente) **e torna a pessoa pagante de forma permanente**; recusar guarda a observação do dono. Se a despesa mudou desde o pedido, aprovar é recusado e o dono deve recusar o pedido. A despesa aprovada fica registrada em nome do dono.
- **Conta simples e fechamento (GOR-28):** lançar é só dizer o que foi e quanto custou; **quem pagou e como dividir ficam para o fechamento**. Qualquer participante abre uma conta de duas formas: **só o valor** (modo direto, para o mercado, por exemplo) ou **com itens** (modo detalhado, para restaurante e bar). Na conta com itens, **qualquer participante lança itens enquanto ela está aberta**, à medida que consome; quem lançou, o dono do rolê e quem abriu a conta corrigem ou removem o item, **enquanto ninguém o marcou**. O modo da conta não muda depois de aberta. **Ao fechar** (quem abriu ou o dono): escolhe-se **quem pagou** (um pagante declarado com o total, ou vários com os valores, somando o total) e **como dividir**: **pelo que cada um marcou** (só na conta com itens; com a sobra rateada ou transferida, como antes), **por igual** (todos marcados, e dá para desmarcar) ou **por valores**. O banco confere no fechamento que os pagantes somam o total, que as partes somam o total e que todos estão no rolê. Contas abertas pelo fluxo antigo mantêm os pagantes já escolhidos. A tela "Despesa com divisão manual" continua para corrigir despesas e para o pedido de pagante.
- **Duas formas de dividir entram na GOR-08:** igual e valores informados. A divisão por itens entra com a conta por consumo (GOR-10).
- **Registro seguro contra duplicidade:** cada formulário leva uma chave única, então um toque duplo ou um reenvio não cria duas despesas. O banco confere que pagamentos e partes somam o total, que todos estão no rolê confirmados e que os pagantes são permitidos, e **não deixa alterar nem apagar** o histórico financeiro.
- **Taxa de serviço**, quando houver, entra no total e é rateada junto com o resto (na conta por consumo, proporcional ao consumo de cada um).
- **Divisão exata:** a soma das partes é sempre o total. O **centavo indivisível fica com quem pagou**, começando por quem pagou mais.
- **Histórico imutável:** corrigir cria uma nova versão e marca a anterior como substituída; anular guarda quem anulou e o motivo.
- **Evidência opcional** (foto da notinha, print de fatura, outro): todos veem se a despesa é **com** ou **sem evidência**, e se o valor do documento confere com o total. Evidência nunca é removida e acompanha as versões. **Como é guardada (GOR-15):** em um **bucket privado** do Supabase Storage (`arquivos`), sem nenhum acesso direto pelo usuário. O app envia o arquivo em **duas etapas**: o servidor confere o pedido (quem pode anexar, tamanho e tipo) e entrega uma **permissão de envio de uso único**; o celular envia **direto ao armazenamento** (assim arquivo grande não esbarra no limite da requisição); em seguida o servidor **lê o que chegou, confere o tipo pelo conteúdo e o tamanho**, e só então libera o arquivo. O que não for o que dizia ser é apagado. Para abrir, o servidor confere a participação no rolê e entrega um **link que vale 5 minutos**.
  - **Limites:** evidência e comprovante até **10 MB** (JPEG, PNG, WebP ou PDF); foto de perfil até **2 MB** (JPEG ou WebP).
  - **Quem anexa:** evidência, quem lançou a despesa ou o dono do rolê; comprovante, só quem pagou. **Evidência e comprovante não são removidos**, nem por quem enviou; só a foto de perfil se remove ou se troca.
  - **Quem vê:** participantes confirmados do rolê; a foto de perfil, quem divide rolê com a pessoa.
- **Como a contestação funciona no app:** na tela da despesa, quem participa dela escolhe o motivo (o valor, a divisão, "não participei" ou outro) e explica. **Valor, divisão e outro motivo** são decididos só pelo dono; se ele aceitar, a contestação fica aceita e o dono **corrige a despesa em seguida** (nova versão). **"Não participei"** vale só na divisão por igual, não vale para quem pagou, e só é aceita quando **o dono e todos os pagantes** aceitam: aí o app cria sozinho a nova versão **sem a pessoa**, registrada em nome do dono; basta uma recusa para rejeitar. Cada pessoa tem uma contestação aberta por despesa. **Depois do encerramento (GOR-16c):** até **7 dias** depois de encerrado, a contestação abre normalmente e **o rolê continua encerrado**; se o dono a aceitar, ele **corrige a despesa mesmo com o rolê encerrado**, uma vez (a correção só vale na despesa contestada e aceita; despesa nova e anulação continuam bloqueadas). **Passados os 7 dias**, a pessoa precisa **confirmar que entendeu** que contestar agora afeta o histórico das relações e **reabre o rolê**: ele volta a ficar ativo, a reabertura fica registrada (quem, quando, por qual contestação e o encerramento anterior) e os participantes são avisados. Para encerrar de novo vale o fluxo de sempre.
- **Contestação:** quem participa pode pedir revisão do valor ou da divisão. Só o dono do rolê decide; aprovar leva a uma nova versão. Quem diz **"não participei"** pede para sair da divisão, e a marcação só vale **depois da aprovação** do dono do rolê **e de quem pagou a despesa** (de todos os pagadores, se forem vários), porque a parte dessa pessoa seria redistribuída entre os demais. Na divisão igual isso é feito **por despesa**: a pessoa só marca que não participou daquela despesa.
- **Prazo de contestação: 7 dias** depois do encerramento do rolê. Passado o prazo, ainda dá para contestar, mas o app **avisa que isso afeta o histórico das relações e reabre o rolê**, para o dono (que pode sair no prejuízo) avaliar a contestação. Enquanto a contestação está aberta, as cobranças de quem contestou ficam suspensas naquele rolê.
- **Registrada por / paga por** e datas fazem parte de toda despesa (auditoria).

### Pagantes do rolê

- Só o **dono do rolê** e os **pagantes** que ele declarar registram e corrigem despesas. Os demais participantes marcam o que consumiram e pagam o que devem.
- A **forma de divisão** de cada despesa é decidida pelo dono do rolê.
- Quem não é pagante e quer mudar algo tem dois caminhos:
  - **pedir para virar pagante**, informando o que pagou. O pedido já traz a divisão entre os pagantes: se a pessoa pagou parte de uma despesa que já existe, o total não muda e o pedido diz quanto sai de cada pagante. A aprovação do dono gera uma nova versão da despesa (ou uma despesa nova), e a pessoa passa a ser pagante no rolê de forma permanente;
  - **contestar** o valor ou a divisão (ver "Contestação" em "Despesas").
- Ao longo de vários rolês, quem pagou em um pode dever em outro. O que vale é a relação entre as pessoas (ver "Relação entre pessoas").

### Conta por consumo ("cada um paga o que consumiu")

- **A conta por consumo saiu do app** (não se abre mais conta nova). Conta x despesa confundia: a despesa já é o item a dividir ("Mercado", "Bar do Zé"), e a notinha é lida direto na despesa (ver "Nota, cupom e maquininha"). **Contas que já estavam abertas continuam** na tela do rolê até serem fechadas, com as regras abaixo, para ninguém perder o que marcou; endereços antigos de "nova conta" levam à nova despesa. As tabelas e o motor ficam enquanto houver conta aberta; a remoção completa é uma limpeza futura.

- Quem registra a conta publica a lista de itens; **cada um marca o que consumiu**, sem depender do dono. Ninguém marca mais do que sobrou na nota.
- **Quem marca primeiro** um item escolhe se ele é só seu, **dividido por todos da conta** ou **dividido com algumas pessoas**, que escolhe. Essas pessoas ficam vinculadas ao item automaticamente.
- **Todos os participantes entram na conta, sem exceção**, inclusive quem a pagou: ele também assume a sua parte. Quem foi vinculado a um item pode **sair do item** ("não consumi") ou **contestar** ("consumi menos", informando a quantidade). A parte liberada fica **sem dono**, e quem registrou a conta recebe um alerta e pode **alertar os demais** para alguém assumir.
- **Fechamento da conta:**
  - com todos os itens marcados, a conta fecha e vira despesa por itens; taxa de serviço e desconto ficam proporcionais ao consumo;
  - antes de fechar, o app **avisa que os itens não atribuídos serão divididos entre todos os participantes**, e quem fecha escolhe: **ratear** entre todos ou **transferir** a parte sem dono a alguém que se manifestou. Quem pagou o cartão e não quer deixar a conta no prejuízo pode **transferir para si mesmo**;
  - quem recebe a parte transferida **precisa aceitar** (quando quem fecha transfere para si mesmo, não há o que aceitar);
  - não existe "desonerar": a parte sem dono sempre fica com alguém.
- **Fechou, acabou a responsa:** depois do fechamento, ninguém responde mais por mudanças na marcação.

### Quem deve a quem

- Na despesa com vários pagadores, a parte de cada participante é repartida entre os pagadores **na proporção do que cada um pagou** (ex.: Gustavo R$ 300 e Hyago R$ 200 → 60% / 40%).
- O arredondamento é feito em conjunto, garantindo que cada pessoa fique com saldo exatamente igual ao que pagou menos o que assumiu.

### Saldos

- Calculados **a partir do histórico** (despesas ativas + pagamentos confirmados); nunca guardados como um número que se atualiza.
- Por rolê: pago, assumido, **adiantado** (pago − assumido), enviado, recebido e **líquido**. A soma dos líquidos é zero.
- Resumo para quem deve: **devido originalmente / pago / pendente**.
- **Visão pessoa × pessoa:** ao tocar no nome de alguém, aparecem todas as despesas e pagamentos entre as duas pessoas, em todos os rolês, com origem, status, total e total por rolê. A visão do rolê mostra só o que é daquele rolê.

### Pagamentos e acertos

- **O rolê é um fluxo, sem abas.** A tela principal mostra os **participantes condensados** (rostos empilhados e quantos ainda aguardam entrar; ao tocar, abre a tela de **participantes**, com voltar), os pedidos para entrar (só o dono), as contas abertas, os pedidos de pagante, **todas as despesas** e o botão **"Fechar as contas"**, que leva à **divisão** (com voltar). Não há mais o resumo de números e quantidades. O link do rolê abre num **modal** (no lugar da antiga aba Convite), e lançar despesa e ler notinha ficam no botão de despesa. **Despesa nova salva volta para a tela principal do rolê**; a correção de uma despesa volta para ela. No **Início**, a seção **"Rolês recentes em aberto"** mostra os **3 rolês abertos criados mais recentemente**, com "Ver todos" para a tela de Rolês. Na divisão, com uma transferência só o app diz **"Um único Pix"** (nunca "1 Pix em vez de 1"), e o botão "Rever a animação" saiu.
- **Pagar a partir da divisão:** a pessoa toca na linha em que deve, vê o **Pix copia e cola e o QR code** de quem recebe (o servidor entrega a chave na hora, até o valor devido) e escolhe: **"Anexar comprovante"** (declara o valor da linha e manda o comprovante, conferido como antes; o pagamento só é registrado quando ela desliza para enviar), **"Já paguei, sem comprovante"** (só declara; quem recebe confirma) ou **"Paguei outro valor"**. Quem recebe confirma ou contesta no próprio pagamento, listado na divisão com os que esperam a resposta dela primeiro. Endereços antigos (`?visao=pagamentos`, `acertos`, `despesas`, `convite`, `resumo`) continuam funcionando e levam ao lugar novo.

- O app **não movimenta dinheiro**: o pagamento é feito por fora (Pix) e registrado no app.
- **Declarado → confirmado.** Só pagamento confirmado entra no saldo. No app, na **divisão** do rolê, quem pagou **declara** (ao tocar na linha de quem deve pagar, ou em "Declarar outro pagamento" para outro valor, outra pessoa ou **em nome de outra pessoa**) e **quem recebeu** confirma ("Recebi") ou recusa ("Não recebi"); o pagamento recusado fica no histórico e a decisão é uma vez só.
- **Comprovante (opção B):** pagamento com comprovante, compartilhado direto do app do banco ou enviado, é **confirmado automaticamente**. O credor pode **contestar em até 3 dias**; contestado sai do saldo até ser confirmado ou recusado pelo credor. **O comprovante é opcional, mas incentivado:** com ele a baixa é automática, mais prática e mais justa para todos. Sem ele, **o credor ainda pode dar a baixa**, marcando o pagamento como **confirmado** ("pagamento recebido"). O público é pequeno e de amigos próximos, então a honestidade dos participantes é a base, e o comprovante existe para facilitar e dar justiça, não para vigiar.
- **Leitura do comprovante:** antes de aceitar, o app lê o documento e **só aceita se for um comprovante de Pix**; qualquer outro documento é rejeitado. Da leitura saem valor, data, destinatário e o código único do Pix, que não pode ser usado em dois pagamentos. A leitura confere formato, campos e coerência com o pagamento declarado, mas **não prova sozinha que o documento é autêntico** (uma imagem bem editada pode passar), e por isso a contestação do credor em 3 dias continua como segurança. Quando **valor ou destinatário do comprovante diferem do pagamento declarado**, o app **recusa a baixa automática e pede a confirmação do credor**. A prova real virá com a integração bancária (ver [`evolucoes.md`](evolucoes.md)).
- **Pix direto do app:** como a **chave Pix é cadastrada** (ver "Configurações"), na hora de pagar o app já mostra o **QR code e o Pix copia e cola** com o valor, sem ninguém precisar pedir a chave.
- **Pagar também por outras pessoas:** quem paga em nome de alguém passa a ser credor dessa pessoa.
- **Acerto:** a pessoa escolhe entre um **acerto individual por rolê** ou **pagar tudo de uma vez** (o saldo total com aquela pessoa). O acerto por rolê existe para que a pessoa veja **de onde veio** a dívida.
- **Saldos no app:** a **divisão** do rolê mostra o resumo de quem deve (devido, pago e pendente), quem paga quem nas rotas (inteligente por padrão, com quantos Pix economiza, e manual), os pagamentos e o saldo de cada um; as linhas em que a pessoa paga ficam **destacadas** e, ao tocar, abrem o Pix de quem recebe; avisa quando há dívida em outros rolês. O menu **Resumo** mostra, pessoa a pessoa, o que se deve e o que se tem a receber **somando todos os rolês** (a direção pode inverter); ao tocar numa pessoa, veja **de onde vem** cada valor por rolê e o histórico, e escolha **pagar um rolê** ou **pagar o total**, que abre a divisão do rolê já no Pix daquela pessoa. Quem **não tem conta** não entra na soma entre rolês: aparece só dentro de cada rolê. Pagamentos declarados já contam para a rota, para ninguém pagar duas vezes.
- **Rota inteligente:** menor número de Pix dentro do rolê; ninguém precisa pagar quem pagou a despesa original. Mínimo exato até 16 pessoas com saldo em aberto; acima disso, maior devedor paga maior credor. A pessoa vê um **resumo** que explica a rota e quantos Pix ela economiza.
- **Rota manual:** cada um paga diretamente a quem deve, para quem não se sente seguro com a rota inteligente.
- Pagamentos declarados contam como feitos no planejamento da rota, para ninguém pagar duas vezes enquanto aguarda confirmação.

### Relação entre pessoas (longo prazo)

- A relação financeira é **entre pessoas**, e o rolê é só o contexto em que cada valor nasceu. O saldo entre duas pessoas soma despesas, pagamentos confirmados e anistias de **todos os rolês** e tem sinal: quem deve e quem recebe é **consequência da soma**, nunca um dado gravado.
- Por isso **a direção pode inverter**: quem devia pode virar credor se, num rolê seguinte, pagar mais do que assumiu. A compensação (netting) entre rolês vale **por par de pessoas**; a compensação entre várias pessoas e vários rolês ao mesmo tempo fica para depois ([`evolucoes.md`](evolucoes.md)).
- **Encerrar um rolê não apaga dívida.** Ele só deixa de aceitar lançamentos novos; o que ficou em aberto continua na relação entre as pessoas e se soma ao próximo rolê. Quando a dívida inverte, a **cobrança segue a direção atual** e o contador de lembretes e de pausas do par recomeça.
- **Só quem tem conta tem relação de longo prazo.** Convidados (acesso temporário, identificados apenas por telefone) **não devem a longo prazo**: precisam encerrar as dívidas **dentro do rolê**. Só o telefone é pouco para identificar alguém, e por isso não existe histórico de quem não tem conta; a conta é o que traz a relação de longo prazo e o histórico.
  - Ao entrar, o convidado é convidado a **criar cadastro** (cartão na tela inicial e na tela de entrada aprovada), pedido que usa o **nome e o telefone que a pessoa já tem** e só pede o e-mail; o **vínculo do histórico à conta é feito pela sessão do convidado, e não pelo telefone**. O dono vê, na lista de participantes, quem **pediu cadastro**. O cadastro que depende da **aprovação do super administrador**. Enquanto o pedido estiver pendente, **o rolê não encerra**; se for recusado, o convidado precisa **pagar**.
  - **Convidado que tem a receber** segue a mesma regra: ou o rolê é acertado, ou ele cria conta (e informa a chave Pix no cadastro). Ele também pode **recusar a conta e informar a chave Pix manualmente** para receber, uma opção que o devedor não tem.
  - Ao encerrar o rolê com dívida de convidado, ele escolhe: **criar cadastro** ou **pagar agora**. Quando pede o cadastro, o **dono do rolê fica ciente**.
  - O dono, ao tentar encerrar o rolê, é **informado de quais pessoas sem conta ainda devem**. Enquanto não pagarem nem tiverem conta, o rolê não se encerra.
- **Como encerrar e sair funcionam hoje (GOR-16a):**
  - **Encerrar** é só do dono e só quando **nada está em aberto**: saldos zerados, nenhum pagamento esperando confirmação, nenhuma conta por consumo aberta e nenhum convidado com pedido de cadastro pendente. A tela mostra **o que ainda impede**, com os nomes e valores. Fica registrado quem encerrou e quando. Encerrar **não apaga dívida**.
  - **Sair do rolê** (a própria pessoa) e **remover** (**só o dono**) seguem a mesma cautela: só acontece quando a pessoa **não deve nem tem a receber de ninguém** no rolê, e não tem pagamento esperando nem itens em conta aberta. A conferência olha **todas as outras pessoas, não só o dono**, para não deixar um terceiro sem receber, ou sem ter a quem pagar, por causa da saída. O dono não sai: ele encerra o rolê.
  - Quem saiu **perde o acesso ao rolê e não volta sozinho**, mas a linha dele fica: o **nome continua nas despesas e nos saldos antigos**. A pessoa removida e o dono (quando alguém sai) são avisados.
- **Encerrar com saldo aberto:** o dono encerra sozinho se ele for o único com valor a receber no rolê. Se houver outras pessoas a receber, **votam só as que têm a receber** (quem deve não vota), cientes de que a dívida entre as pessoas continua e só o rolê se encerra. **O silêncio por 3 dias vale como aceite**; um "não" mantém o rolê aberto.
  - **Como funciona hoje (GOR-16b):** o dono toca em **"Pedir encerramento"** (só quando o único bloqueio é o saldo em aberto; pagamento esperando, conta aberta ou cadastro pendente continuam impedindo). Se **só o dono** tem a receber, o rolê encerra na hora. Se há outros, abre-se uma **votação só de quem tem a receber**, com o **voto do dono já como aceito**; quem deve não vota. Os votantes são avisados e têm **3 dias**; **um "não" mantém o rolê aberto**, todos aceitando encerra na hora e **o silêncio depois do prazo vale como aceite**. **Se o saldo mudar durante a votação** (pagamento, despesa nova), ela é **cancelada** e o dono precisa pedir de novo, porque o voto foi dado sobre aquele saldo. **Convidado sem conta que ainda deve impede o pedido**: precisa pagar ou criar o cadastro. A votação vencida é resolvida **por uma rotina diária (9h, São Paulo)**, sem depender de alguém abrir a tela; a rotina também cancela a votação cujos saldos mudaram.
- **Anistia:** só o **credor** perdoa, e só até o que tem a receber naquele momento. É um **lançamento imutável** no histórico (quem, quando e quanto), que reduz o saldo sem apagar nada.
  - **uma pessoa por vez:** o credor abre a pessoa, vê o **resumo das dívidas** que ela tem com ele (por rolê e por despesa) e **seleciona** o que perdoar: uma despesa, várias, todas, só uma parte do valor ou nenhuma. Se a pessoa deve três dívidas de três rolês, ele escolhe quais;
  - **a pessoa anistiada recebe uma notificação** listando as despesas perdoadas, **uma notificação por anistia**;
  - o credor também tem **alertas e um resumo do que lhe devem** para decidir.
  - **Como funciona hoje (GOR-24):** na relação com uma pessoa que lhe deve, o credor toca em **"Perdoar dívida"**, marca as despesas e digita quanto perdoar de cada uma (por padrão, o que resta dela). Cada item vale no máximo o que resta da despesa e o total vale no máximo o que a pessoa ainda deve ao credor (contando pagamentos já declarados). Uma anistia pode cobrir despesas de **vários rolês**; fica registrada **por rolê**, no extrato do par e nos saldos. **Não há desfazer.** O anistiado recebe **uma notificação** com as despesas perdoadas. Os saldos, a rota de acerto, as cobranças e o encerramento do rolê já consideram o perdão; quem não é parte vê só o efeito nos saldos do rolê, e o detalhe (quem perdoou o quê) fica com os dois. O banco garante que o lançamento é imutável, que o total bate com os itens, que a despesa é do rolê e que os dois estão nele; o teto "até o que tem a receber" é conferido no servidor.
- **Origem da dívida sempre visível:** cada pessoa vê **a quem deve e quanto**, e ao tocar numa dívida vê o **histórico de rolês** que a formam e, dentro de cada rolê, as despesas. Como o saldo soma vários rolês e pode ter sinais diferentes, a tela mostra o valor de cada rolê com o seu sinal e o total.
- **Despesas compartilhadas permanentes** (motor de despesas compartilhadas permanentes): quem divide o mesmo fundo pagador (cônjuges, por exemplo) pode **optar por declarar isso**, numa seção das **configurações da pessoa**. É sempre opcional, e a outra pessoa precisa **aceitar**, porque a declaração muda o saldo dela. Regras:
  - **a divisão do rolê não muda para ninguém.** Com 5 pessoas e divisão igual, a conta é dividida por 5, como sempre. Cada pessoa do fundo continua sendo uma pessoa, com a sua parte e o seu consumo; quem tem cônjuge e quer, marca o consumo dele e o do cônjuge. **Os demais participantes não sentem diferença nenhuma** e os valores que devem ficam inalterados;
  - **só a relação entre as duas pessoas do fundo é neutra:** entre elas não há dívida, Pix nem pagamento. Se uma paga a conta, a outra não lhe deve nada pela parte dela;
  - **a dívida que já existia entre as duas é perdoada no ato**, com uma anistia visível, e **só entre as duas**; a dívida de cada uma com terceiros não muda;
  - **ao pagar a terceiros, a pessoa pode, se quiser, pagar também a parte de quem divide o fundo com ela.** É uma opção, e pode vir sugerida automaticamente, mas não é obrigatória: o cônjuge pode ter renda própria e pagar a sua parte. Pagar pelo cônjuge **não cria dívida entre os dois**;
  - **os lembretes vão para as duas pessoas**, porque cada uma segue sendo uma pessoa; só o fundo é compartilhado;
  - **desfazer** a declaração vale **só daí em diante**: o que foi lançado enquanto ela existia fica como estava, e a anistia já dada continua valendo;
  - **só as duas pessoas veem a declaração** (quem declarou, desde quando e os detalhes); quem paga em nome da outra aparece como pagamento normal;
  - **transparência na rota de acerto:** onde a rota deixaria de mostrar uma transferência entre as duas pessoas, o app mostra um aviso que, ao tocar (ou passar o mouse), explica que **não há transferência entre elas porque têm despesas compartilhadas permanentes**, o que torna desnecessários os pagamentos de uma para a outra, já que a origem do dinheiro é a mesma, com exemplos como cônjuges. Assim ninguém estranha a ausência. Os demais participantes veem **só esse aviso**, e não os detalhes da declaração; ao aceitar, as duas pessoas são informadas de que isso aparece nos rolês que dividem.
- **Despesas compartilhadas, como funcionam hoje (GOR-25):** em **Configurações → Despesas compartilhadas**, uma pessoa com conta pede a **outra com conta** (que divida um rolê com ela); a outra recebe um aviso e **aceita ou recusa**. **Cada pessoa só pode estar em uma declaração por vez** (pendente ou ativa), e só vale para **duas pessoas**. Ao **aceitar**: (1) a dívida que havia entre as duas é **perdoada no ato** por uma anistia (a do credor, da despesa mais antiga para a mais nova), só entre as duas; (2) **daí em diante** as despesas lançadas **não geram dívida entre as duas** (vale pela data em que a despesa foi lançada, e continua valendo para ela depois de desfeito); (3) os saldos do rolê, o extrato do par, a rota manual e a **rota inteligente** (que trata as duas como uma só e divide o que o par paga ou recebe entre elas, a que mais deve paga primeiro) já não mandam uma pagar a outra; onde a rota teria essa transferência, **todos veem o aviso** "Por que não há transferência entre A e B?"; (4) **não se declara pagamento direto entre as duas**, mas se pode **pagar a um terceiro em nome da outra**, com a opção "Pagar também a parte de [pessoa]" no formulário (nunca obrigatória), o que **quita a dívida dela** sem criar dívida entre as duas. **Qualquer uma desfaz** a qualquer momento; o que foi lançado enquanto valia **fica neutro** e o que vier depois volta a contar. Só as duas veem a declaração; os demais veem só o efeito nos saldos e o aviso da rota.
- Ao declarar um pagamento no sentido contrário ao do saldo atual, o app avisa que a outra pessoa é quem deve.

### Acesso e cadastro

- **Convidado entra sem conta**, pelo link do rolê (ver "Entrada no rolê"). Ele participa do rolê em que foi cadastrado, mas **não cria rolê**. Tecnicamente, recebe uma sessão sem e-mail nem senha que só passa a representar uma pessoa depois que o telefone digitado bate com o cadastrado pelo dono.
- **Conta só mediante aprovação.** Há duas portas, e as duas terminam no mesmo estado de conta aprovada:
  - **pedido de acesso:** a pessoa toca em "enviar para análise" e o pedido chega a um **painel de super administrador**, onde o Lucas aprova ou recusa;
  - **convite:** o Lucas gera o convite e a pessoa se cadastra por ele. O convite é de **uso único**, vale por **7 dias** e só o resumo (hash) dele fica guardado; o link aparece uma única vez, na hora de gerar.
  - a aprovação cria o acesso no Supabase e a pessoa pelo telefone (assumindo a que um dono de rolê já tivesse cadastrado), tudo ou nada: se o banco falhar, o acesso é desfeito.
- Só quem tem conta aprovada **cria rolê**. Depois de aprovada, a pessoa faz o cadastro e o login pela própria aplicação, **sem senha: por código de 6 dígitos enviado por e-mail** (sem custo). Um link mágico não serve bem a quem usa o app instalado, porque no iPhone o link abre no navegador e não no app. **Senha comum** só entra se o envio de e-mail se mostrar inviável.
- **Sem cotas nem limites de uso no MVP:** serão poucos testadores. A leitura de documentos tem custo, então o controle de gasto fica no próprio provedor, e não no app.
- **Super administrador:** papel de sistema, só o Lucas no MVP, marcado direto no banco (tabela `super_admins`), sem tela. Vê pedidos, convites e contas, e **toda aprovação ou recusa fica registrada** (quem, quando).

### Configurações

Há dois níveis de configuração, todos em telas do aplicativo:
- **Pessoa:** dados do cadastro (nome, telefone, e-mail e **chave Pix, obrigatória, pedida no primeiro acesso da conta**, para o app gerar QR code e Pix copia e cola na hora de pagar), preferências de notificação e de exibição e a declaração de **despesas compartilhadas permanentes**. A chave Pix é usada para gerar o Pix copia e cola e **só aparece para quem deve a essa pessoa**.
  - **Tipo da chave escolhido pela pessoa** (CPF, CNPJ, celular, e-mail ou chave aleatória) e validado por tipo (dígitos do CPF/CNPJ, celular no formato internacional). O banco só guarda a chave com o tipo, e **o usuário não tem permissão de leitura dessa coluna**: o servidor a entrega só a quem precisa pagar aquela pessoa, até o valor devido (por dívida direta ou pela rota do rolê).
  - **Foto de perfil e apelido (GOR-20b):** a foto é **recortada em quadrado e reduzida a 512 px no aparelho** (isso também tira os dados da câmera, como a localização), vai para o armazenamento privado (JPEG ou WebP, até 2 MB) e **só quem divide rolê com a pessoa a vê**; sem foto, continua a inicial colorida. A foto nova substitui a antiga, e dá para remover. O **apelido** (até 40 caracteres, vazio volta ao primeiro nome) é **só para a própria pessoa e para as mensagens de cobrança**; nos rolês vale o nome que o dono cadastrou. O telefone aparece só para a própria pessoa.
  - **Administração fica dentro de Configurações**, visível só ao super admin, e permite **revogar um convite** ainda não usado (registra quem e quando).
- **Sistema (super administrador):** os parâmetros dos **motores de regras**, como os da cobrança (intervalo, janela de horário, quando oferecer pausa, duração e número de pausas) e o prazo para contestar um comprovante, e os **padrões dos rolês**: **prazo da votação de encerramento**, **prazo de contestação depois do encerramento**, **divisão sugerida** (por igual ou por valores) e **rota de acerto sugerida** (inteligente ou manual). A divisão e a rota são **só sugestões que já vêm marcadas**: a forma de divisão continua sendo escolhida em cada despesa.
- **O rolê não tem ajustes próprios.** A aba **Ajustes** do rolê (20f) saiu: personalizar cada rolê não fazia sentido agora e enchia a tela. Todo rolê segue os parâmetros do sistema. O que algum dono já tinha escolhido **continua guardado no banco (`outing_settings`), mas não é mais lido**; a tabela não foi apagada para não perder esse histórico e poder voltar atrás sem migração.
- Cada parâmetro tem **valor padrão e limites mínimo e máximo**, e toda mudança é registrada. Mudar um parâmetro vale daí em diante e **não reescreve o histórico**.
  - **Como funciona (GOR-20d):** os parâmetros do sistema ficam em **Configurações, Parâmetros** (só o super admin), agrupados em **Cobrança**, **Encerramento e contestação**, **Pagamentos** e **Padrões dos rolês**. Cada um mostra descrição, limites, valor padrão, se foi alterado e o botão **"Voltar ao padrão"**; salvar pede **confirmação** ("tem certeza?"). O banco guarda só o que foi alterado (sem linha, vale o padrão) e **cada mudança fica no histórico**, que não se altera nem se apaga: quem mudou, quando, o valor anterior e o novo. Valor fora dos limites ou não inteiro é recusado com a mensagem dos limites. Um parâmetro de **escolha** (divisão e rota) guarda um número para cada opção, aparece como botões com os nomes das opções, e no histórico também aparece pelo nome; valor que não é uma das opções é recusado.
  - **Precedência:** o padrão do sistema (ou o valor que o super admin alterou), depois a preferência da pessoa (só onde faz sentido, como avisos). A validade de convite e de link continua fixa por segurança.

### Comprovante de Pix lido no aparelho (GOR-17a)

- **O leitor é o Tesseract (livre e gratuito), rodando no navegador da pessoa**: o arquivo não vai a nenhum terceiro para ser lido; só o **texto lido** segue para o servidor, que o transforma em campos e confere. O motor, os dados do português e o leitor de PDF são servidos pelo próprio app (copiados para `public/ocr` depois do `npm install`). **PDF com texto** é lido direto; **PDF escaneado** não é lido (pede-se foto ou print) e vai para avaliação do credor.
- **Quem paga envia o comprovante** na tela de pagamentos: o arquivo é guardado, lido e conferido. Da leitura saem **valor, data, destinatário e o código da transação (ID do Pix)**.
- **Tudo coerente (valor igual, destinatário com um nome em comum, data até 1 dia depois da declaração e até 30 dias antes, código ainda não usado)**: o pagamento é **confirmado por comprovante** e quem recebeu tem **3 dias para contestar** (parâmetro do sistema "Prazo para contestar um comprovante", de 1 a 14 dias).
- **Qualquer diferença, ou algo que não foi possível ler, ou um documento que não parece comprovante de Pix**: o pagamento **continua aguardando** e o credor vê, **em destaque, cada inconsistência com os dois valores** ("O comprovante mostra R$ 40,00, mas o pagamento declarado é de R$ 45,00."), além do arquivo. Ele decide: "Recebi" ou "Não recebi".
- **Contestar** ("o dinheiro não caiu") é só do credor, só para pagamento confirmado por comprovante, dentro do prazo e com motivo; o pagador é avisado, o pagamento deixa de contar e o credor pode confirmar de novo depois. **Confirmar à mão não tem contestação.**
- **O mesmo código de Pix não vale para dois pagamentos** enquanto o primeiro não for recusado; se o primeiro foi recusado, o código volta a valer. A leitura de cada comprovante fica guardada e **não muda**.
- **A leitura não prova que o comprovante é verdadeiro**: uma imagem bem editada pode passar. A segurança é a contestação em 3 dias.

### Nota, cupom e maquininha lidos no aparelho (GOR-17b)

- **"Ler notinha"** fica no botão de despesa do rolê e no topo do formulário da **nova despesa** (para quem pode lançar). Lê, no aparelho (mesmo leitor do comprovante), uma **foto, um print ou um PDF com texto** e **preenche a despesa**: lugar como descrição, data e total. **Nada é salvo sozinho**: a pessoa confere e toca em "Registrar despesa". Ao salvar, a **foto vai como evidência da despesa** e a tela volta ao rolê; se o envio da foto falhar, a despesa já existe e a foto pode ser anexada nela.
- **Valor único ou itens:** comprovante de maquininha (ou o que só traz o total) mostra **"Valor único"**; nota com itens mostra **os itens, a taxa e o desconto só para conferir**, e a despesa é **o total, dividida como qualquer outra** (por igual, por valores ou depois). Sem total impresso, o total é a soma dos itens com a taxa, menos o desconto. Compartilhar um documento como nota também abre a nova despesa.
- O app distingue **nota com itens** (cupom, NFC-e/DANFE, print de delivery), **comprovante de maquininha** (só o total) e **o que não reconhece** (formulário em branco, com o aviso para preencher à mão). Se a soma dos itens com a taxa e o desconto **não bate com o total da nota**, o aviso mostra os dois valores.
- As contas abertas antes da mudança continuam com a foto da nota anexada a elas (`bill_document`).

### Enviar documento: compartilhar, botão e arrastar (GOR-18)

- **Android:** o app instalado aparece na **lista de compartilhar** (Web Share Target, só imagem e PDF). O **service worker** recebe o arquivo, guarda no próprio aparelho e abre **/compartilhar**; o arquivo **é apagado ao ser usado ou depois de 10 minutos**.
- **iPhone e computador:** o botão **"Enviar documento"** na tela inicial abre a mesma tela; no computador também dá para **arrastar o arquivo**. O Safari no iPhone não oferece compartilhar para app web instalado, e por isso existe o botão.
- **A tela pergunta sempre o que é o documento**, sem adivinhar: **comprovante de pagamento** (lista só os seus pagamentos declarados que esperam comprovante; se houver um só, já vem escolhido) ou **nota para abrir conta** (escolhe o rolê aberto e cai em Nova conta com a nota já lida). Daí valem as regras da leitura do comprovante e da nota.
- **Recusas com mensagem clara, antes de ler:** tipo que não é imagem nem PDF, arquivo que diz ser imagem mas não é (conferido pelos primeiros bytes), arquivo vazio e arquivo acima de 10 MB.
- O service worker é registrado assim que o app abre (antes só ao ligar os avisos), porque é ele que recebe o compartilhamento. Se ele não estiver ativo, a tela avisa e pede para escolher o arquivo.

### Chave Pix no cadastro e várias chaves

- **A chave Pix é pedida no próprio cadastro** (nome, telefone e **chave Pix** na mesma tela, antes dos termos), com o **tipo em lista** (CPF, CNPJ, celular, e-mail ou aleatória) e um texto curto dizendo para que serve: é para onde os amigos pagam o que devem, só quem deve vê e só na hora de pagar, e dá para trocar ou adicionar outras em Configurações. A chave é conferida **antes** de salvar o cadastro: uma chave inválida não deixa o cadastro pela metade. A etapa avulsa da chave continua só para **contas antigas sem chave**, agora com a mesma explicação.
- **Várias chaves:** cada pessoa guarda **até 5**, e **uma fica "Em uso"**: é a que quem precisa pagar recebe. Em Configurações → Chaves Pix dá para **adicionar**, **escolher qual usar** e **remover**. A primeira chave vira a em uso; **a última chave não sai** (é preciso ter onde receber); remover a em uso passa a vez para a mais antiga; a mesma chave não entra duas vezes.
- **As chaves ficam numa tabela só para o servidor** (nenhuma permissão de leitura para o usuário). As chaves que já existiam foram **copiadas** como a em uso; **as colunas antigas em `people` continuam na tabela, sem uso**, e só serão apagadas numa migração separada, depois de conferido. A exclusão de conta apaga todas as chaves, e o arquivo de dados lista todas.

### Delegar o rolê (trocar de dono)

- O **dono** do rolê aberto pode **passar o rolê** para outra pessoa em **Participantes → "Passar o rolê"**. Só vale para quem **tem conta**, está **confirmada** no rolê e ainda nele; **uma oferta por vez**.
- A pessoa recebe um **aviso** e vê um cartão no rolê com **Aceitar** ou **Recusar**. Até aceitar, **nada muda**: o dono continua dono, e pode **cancelar** a oferta. Ao aceitar, os dois papéis **trocam de uma vez** (nunca há dois donos nem nenhum), o antigo dono vira membro (e pode sair do rolê se não tiver pendências), e os **outros participantes são avisados**.
- Uma oferta deixa de valer se o rolê for encerrado, ou se quem oferece ou quem recebe deixar o rolê ou a plataforma. As ofertas são guardadas em `ownership_transfers` e **lidas e escritas só pelo servidor**.
- **Quando o dono é removido pela limpeza de dados** (painel do super admin), o rolê aberto passa **automaticamente** para a pessoa com conta que **mais registrou despesas** no rolê (empate: a mais antiga); essa pessoa **é avisada**. Sem ninguém com conta, o rolê é encerrado.
- **Fora desta entrega:** o super admin escolher o novo dono no painel e a delegação de rolê encerrado.

### Sugestão de itens, ícones e padrão de escrita

- Ao digitar a **descrição** de uma despesa ou os **itens de uma conta**, o app **sugere nomes** (com ícone): primeiro os que **a própria pessoa já digitou** ("já usou", só o que ela escreveu), depois um **catálogo** próprio do app (`src/domain/item-catalog-data.ts`: comida, bebida, mercado, casa e obra, transporte, lazer, serviços e saúde). A busca ignora acento, maiúscula e hífen e aceita só o começo da palavra.
- **Ao sair do campo**, o nome é escrito no **padrão**: a escrita do catálogo **só quando é a mesma palavra escrita de outro jeito** ("pao de queijo" vira "Pão de Queijo", "acucar" vira "Açúcar", "cano pvc" vira "Cano PVC"); **uma coisa diferente que só divide o ícone mantém o próprio nome** ("bala" fica "Bala", nunca "Açúcar"; "sabonete" fica "Sabonete", nunca "Farmácia"), e a sugestão também mostra o nome que bateu; senão, palavras com inicial maiúscula, "de/com/e" em minúscula, siglas em maiúscula e palavras com hífen com cada parte maiúscula ("Guarda-Chuva"). O app **sugere e padroniza**, mas não troca por outro item o que a pessoa escreveu fora do catálogo.
- **Ícone:** um mesmo ícone pode servir a vários itens parecidos (a picanha usa o ícone da carne). Aparece nas listas de despesas e de contas e no título da despesa, **calculado pelo nome**, então vale também para despesas antigas. Sem reconhecer o item, **não mostra ícone** (melhor nenhum do que o errado). Para ampliar, basta acrescentar itens ao catálogo.

### Novidades do app

- Depois de uma atualização com funcionalidade nova, o Início mostra **uma vez para cada pessoa** um modal curto, **"Novidades"**, com título e **3 a 5 tópicos** sobre o que dá para fazer agora (nada sobre bugs). Fechar de qualquer jeito ("Entendi", Esc, tocar fora) conta como visto.
- **Vale por pessoa, em qualquer aparelho:** a última novidade fechada fica em `people.last_seen_release`. Só a mais nova aparece, nunca uma fila. **Quem começou a usar no dia da novidade ou depois não a vê** (já conhece o app como está). Convidados sem conta não veem.
- O texto fica em `src/domain/release-notes.ts`, da mais nova para a mais antiga, com um id que nunca muda depois de publicado.

### Início, nota e comprovante

- **Enviar nota** fica na tela de **Rolês** (e some do Início). A nota abre uma conta em um rolê aberto **ou cria um rolê novo**: a opção "Criar um rolê com esta nota" pede só o **nome do rolê**, já preenchido com "Rolê de dd/mm" (pontual). O rolê é criado e a nota segue para a leitura na tela de nova conta. Quem não tem conta aprovada só escolhe entre os rolês de que participa.
- **Comprovante de pagamento** é enviado **dentro do rolê**, na divisão. No Início, quando há pagamentos declarados **esperando comprovante**, um cartão lista cada um com o atalho **"Enviar comprovante"** para a divisão **do rolê certo**. O compartilhar do celular continua perguntando se o documento é nota ou comprovante, e o comprovante pede de qual pagamento é.
- **Complete seu cadastro:** cartão no Início enquanto faltar a **foto** (o apelido é opcional e só sugerido no cartão, porque vazio vale o primeiro nome); some assim que a foto é salva, porque salvar a foto atualiza todas as telas, com atalhos para o perfil e as chaves Pix e o botão **"Agora não"**, que o esconde **só neste aparelho**.
- **Cancelar em formulário com digitação** (nova conta, nova despesa, correção): pergunta **"Você tem certeza?"**; se sim, apaga o que foi preenchido e sai. Depois de enviar com sucesso o formulário também volta vazio, com uma chave de repetição nova, para a próxima despesa ou conta não parecer repetição da anterior.

### Despesa sem divisão e rolê sozinho

- **Despesa "sem divisão":** ao registrar, a divisão pode ser **"Definir depois"**. A despesa guarda descrição, valor, data e **quem pagou**, mas **ninguém assume parte**: ela **não entra em saldo, rota, cobrança nem Resumo** e aparece na lista como **"Falta dividir"**. Para dividir, abre-se a despesa e usa-se **"Dividir despesa"** (uma nova versão, como numa correção), pelo **dono do rolê ou por quem a registrou**. Despesa sem divisão não pode ser contestada, e um **pedido para virar pagante** sempre leva a divisão.
- **Lista de despesas saiu:** o cadastro manual é **uma despesa por vez**. "Definir depois" continua no formulário da despesa para lançar sem dividir.
- **Encerrar:** o rolê **não encerra** com despesa sem divisão ("Faltam dividir N despesas"); isso não abre pedido de encerramento por votação, porque não há saldo a discutir.
- **Sozinho no rolê:** uma despesa pode envolver **uma pessoa só** (a regra antiga de "pelo menos duas pessoas" saiu) e o rolê encerra normalmente se nada estiver em aberto. A divisão e o encerramento avisam: **"Você está sozinho neste rolê: não há divisão a fazer nem pagamentos a distribuir. Para calcular, é preciso ter mais pessoas"**, com o botão **"Adicionar pessoas"**, que leva à tela de participantes (para o dono).

### Painel de números (menu "Painel")

- Tela só de leitura, **calculada no servidor** (`src/domain/dashboard.ts` e `src/server/dashboard.ts`), sem tabela nova. Cada pessoa vê **só os próprios números**, dos rolês em que está; dos pagamentos, só os que ela fez ou recebeu.
- **Período:** 30 dias, 3 meses (padrão), 12 meses, este ano ou tudo, com comparação com o período anterior igual. Datas e dia da semana no fuso de São Paulo.
- **Cartões:** gastos (a **parte** da pessoa, por semana ou mês, com os meses vazios à mostra), despesas (quantidade, média, o que pagou × a parte, as maiores), rolês (abertos, encerrados, mais caros), **quem mais divide gastos** (total das despesas em comum), **quem mais se encontra** (rolês em comum), gasto por dia da semana, pagamentos (recebeu, pagou, em quantos dias te pagam e você paga) e **melhores dias para rolê**.
- **Melhores dias para rolê:** olha os pagamentos **recebidos** e separa o mês em três janelas (dias 1–10, 11–20, 21–31). Aponta a janela em que o dinheiro **chega mais rápido** (dias entre a última despesa que a pessoa pagou no rolê e o pagamento; pede ao menos 2 pagamentos na janela) e a em que **mais dinheiro entra**. Com menos de 4 pagamentos recebidos no período, não aponta padrão.
- Só contam despesas **ativas** (anuladas e versões antigas ficam de fora) e pagamentos declarados ou confirmados (contestados ficam de fora). Perdoados não entram em "pagamentos". Quem saiu da conta aparece como "Pessoa removida".
- **Fora desta entrega:** painel do super admin (contas, pedidos, rolês ativos, uso por mês), exportar para planilha ou PDF, metas e orçamento por rolê.

### Derrubar acesso, banir e limpar dados, pelo painel

- Em **Configurações → Administração → Contas aprovadas**, **só o super admin** tem três ações **separadas**, nunca para si mesmo nem para outro super admin:
  - **Derrubar acesso** (um clique): a pessoa **tem que entrar de novo**. As sessões iniciadas antes não valem mais (o app confere a hora de emissão do token contra `people.sessions_valid_after` e leva a pessoa a `/sair`, que encerra a sessão e abre o login com o aviso) e as sessões guardadas no Supabase são apagadas. Nada mais muda: ela pode entrar logo em seguida.
  - **Banir** (digitar **BANIR**): a pessoa perde o acesso e **não consegue mais nem se cadastrar**. O **e-mail e o telefone** ficam na lista de banidos (`access_bans`); o login é bloqueado no Supabase, as sessões caem e o app mostra "Acesso removido". Pedido de acesso, convite, aprovação e pedido de código de login recusam contato banido. Os dados e o histórico ficam; o banimento pode ser **removido** (na conta ou na seção **Banidos**), o que libera os contatos e devolve o acesso.
  - **Limpar dados** (digitar **LIMPAR**): a pessoa é derrubada e o **login é apagado**; para voltar, **precisa pedir acesso de novo**, criando cadastro novo. Faz o mesmo que a exclusão pela própria pessoa (nome vira "Pessoa removida"; telefone, apelido, chaves Pix, pedidos de acesso, avisos, aparelhos e foto são apagados) e **não tem volta**. **O histórico financeiro compartilhado não é apagado**, porque apagar essas linhas deixaria errados os saldos das outras pessoas. Se a pessoa estava banida, o banimento continua.
- Banir e limpar mostram antes **o que continua em aberto com outras pessoas** (acertos, pagamentos esperando, contas por consumo abertas). **Limpar os dados de quem é dona de rolê** passa o rolê aberto para o **membro mais antigo que ainda está nele e tem conta** (a prévia diz para quem vai; o novo dono não é avisado); o rolê encerrado fica sem dono. Se um rolê aberto não tem ninguém com conta para assumir, ele é **encerrado automaticamente** (o histórico fica) e a limpeza segue; a prévia lista esses rolês.
- Cada ação (derrubar, banir, remover banimento, limpar) fica num **registro imutável** com quem fez, em quem e quando.
- **Convites já fechados** (usados, revogados ou vencidos) ganharam o botão **Fechar**, que os tira da lista; o registro continua no banco, e um convite que ainda espera uso precisa ser revogado antes.

### Meus dados e exclusão da conta (GOR-20e)

- Em **Configurações → Privacidade**: **"Baixar meus dados"** gera um arquivo JSON, só para a própria pessoa, com perfil (inclusive telefone e chave Pix), rolês, despesas em que aparece (quanto pagou e quanto assumiu), pagamentos, anistias, declaração de despesas compartilhadas, avisos, aceites dos termos e a **lista** dos arquivos (nome, tipo, tamanho; o conteúdo não vai) e o número de aparelhos com aviso. **Dado de outras pessoas não vai** (o telefone de quem divide rolê com ela, por exemplo).
- **Excluir minha conta** só é possível **sem nada em aberto**; a tela mostra o que impede, com nomes e valores: **ser dono de rolê ativo** (encerre antes), **acerto em aberto com qualquer pessoa** (a soma entre os rolês, contando o que já foi declarado), **pagamento esperando confirmação**, **conta por consumo aberta** em que abriu ou marcou item, e **ser super administrador**. Quem deve **não consegue sair sem pagar**; nada fica nas costas de terceiros. Para excluir, digita **EXCLUIR**.
- **O que acontece, em um passo só no banco:** o nome vira **"Pessoa removida"** (numerado, "(2)", "(3)"…, para não repetir no mesmo rolê), o telefone vira um número que ninguém disca, e **apelido, chave Pix, pedidos de acesso, avisos e aparelhos de aviso são apagados**; a pessoa sai de todos os rolês; o **nome lido em comprovantes de pagamentos feitos a ela é apagado**; uma **declaração de despesas compartilhadas** termina (ativa) ou é recusada (pendente). **Depois**, a foto de perfil é apagada do armazenamento e o **acesso (login) é encerrado**. Despesas, pagamentos, anistias e saldos **continuam somando certo**, só que sem o nome.
- **Se o acesso não puder ser encerrado**, os dados já foram apagados: ao entrar, a pessoa cai em **"Conta excluída"**, onde pode **concluir a exclusão** (repetível). Nada mais do app abre para essa conta.
- **Não se avisa** as outras pessoas do rolê quando alguém exclui a conta: o nome simplesmente passa a ser "Pessoa removida".
- **Fica como histórico, por decisão anterior:** comprovantes e evidências já enviados (não se removem), o aceite dos termos (registro imutável) e a lista de quem foi credor ou devedor em cada lançamento, **sem identificar** a pessoa.

### Leitura de documentos (foto, print e PDF)

- O app lê **foto da notinha, print de tela e PDF** que tenham descrições e valores (fatura, nota, pedido de delivery) e monta um **rascunho** de despesa: descrição, data, total e, quando houver, itens e taxa de serviço. Word, Excel e outros formatos ficam fora do MVP.
- **A leitura nunca vira despesa sozinha:** a pessoa revisa e confirma. O rascunho vira sempre uma despesa com o total; os itens, quando houver, ficam só para conferir.
- O leitor **só extrai campos fixos e não executa nada** do que está no documento. O conteúdo do arquivo é tratado como dado não confiável.
- Extrai só o que a despesa precisa (descrição, valor, data). **O arquivo não é guardado por padrão**; a pessoa escolhe se quer guardá-lo como evidência da despesa.
- **Tamanho limitado:** imagens são reduzidas no celular e há limite de tamanho e de páginas por arquivo.
- **Recebimento:** no Android, o app instalado aparece na lista de "compartilhar". No iPhone, que não oferece isso a apps instalados da web, há um botão "Enviar documento" na tela. No computador, também vale arrastar e soltar.

### Entrada no rolê

- O dono do rolê cadastra cada participante com **nome e telefone**. No celular (Android com Chrome), pode escolher na agenda; nos demais, digita.
- O **nome é válido só dentro daquele rolê** e o dono é quem o digita. Se o telefone já pertence a alguém, o rolê mostra o nome digitado pelo dono, e **o app nunca revela o nome de cadastro dessa pessoa**. Os nomes não se repetem dentro de um rolê (sem diferenciar maiúsculas).
- O **telefone identifica a pessoa**: o mesmo número é a mesma pessoa em todos os rolês. **Nenhum participante lê o telefone de outro.** Só o **dono** lê o telefone dos participantes do seu rolê, porque precisa dele para cobrar, e a leitura é feita pelo servidor, com a checagem de dono antes.
- O dono gera **um link do rolê** (aparece uma única vez, com QR code e botão de compartilhar), que vale **3 dias** e pode ser **revogado ou renovado**: gerar outro revoga o anterior. O link só mostra o nome do rolê e os nomes ainda livres.
- Quem abre o link **escolhe o próprio nome na lista** e **confirma digitando o próprio telefone**, que precisa conferir com o cadastrado pelo dono. Um nome já escolhido some da lista. Depois disso a pessoa fica **aguardando a aprovação do dono**, e só então entra no rolê: **a aprovação vale para aquele rolê**, e a pessoa não vê os outros rolês em que também esteja cadastrada até serem aprovadas neles. Quem entra recebe uma sessão de convidado (login anônimo), ligada à pessoa no ato da aprovação.
- **Limite de tentativas:** 5 telefones errados por pessoa e 30 por rolê, em 60 minutos; passando disso, nem o telefone certo entra até a janela passar.
- **Liberar o nome:** o dono pode devolver a vaga de quem entrou (por engano ou por impostor); a pessoa de verdade escolhe o nome de novo e passa pela aprovação, e a sessão anterior é substituída.
- **Quem já tem conta aprovada** não usa o link: é cadastrada pelo dono e entra no rolê assim que faz o login. Aprovar uma conta confirma as vagas em que a pessoa já estava cadastrada.
- Na v1 a conferência é o telefone digitado mais a aprovação do dono. Quem sabe nome e telefone de um amigo e chega antes dele pode pedir para entrar como ele; o dono vê isso (o nome do amigo some da lista) e rejeita. O código de confirmação pelo WhatsApp está em [`evolucoes.md`](evolucoes.md).
- Quem não está na lista do dono não entra: o dono precisa cadastrá-lo antes.
- O WhatsApp pessoal do dono só é usado para compartilhar o link. O envio dos lembretes está em "Cobrança pelo WhatsApp".

### Cobrança pelo WhatsApp

- **Decisão do Lucas (2026-11-27): a cobrança da primeira versão é por aviso no app e envio manual pelo super admin.** Há uma **tela dedicada ao super admin** (`/configuracoes/cobrancas`) com a fila de quem deve e já pode ser cobrado, a **mensagem já escrita** e o botão **"Abrir WhatsApp"**, que abre o WhatsApp Business **na conversa certa, com o texto pronto**; o super admin só toca em enviar, contato por contato. Também há o botão **"Avisar no app"** (lista de avisos e push, GOR-13). A **API oficial da Meta** (lembrete automático por modelos aprovados) fica como evolução, em [`evolucoes.md`](evolucoes.md). O **tom de meme é mantido** nos textos.
- **Textos editáveis pelo super admin:** de 1 a 10 textos de até 600 caracteres, com as variáveis `{nome}`, `{credor}`, `{valor}`, `{rolês}` e `{chave_pix}`; variável desconhecida é recusada. Os textos **giram a cada cobrança**. Sem texto próprio, valem três textos padrão em tom de meme.
- **Quem se cobra:** a cobrança segue a **relação entre duas contas** (o saldo líquido entre todos os rolês, na direção atual). Convidados sem conta não entram na fila.
- **A regra é conferida de novo na hora de registrar o disparo**, para uma tela desatualizada não mandar dois lembretes dentro do intervalo. Cada disparo fica no histórico (quem, quando, canal e número do lembrete), que não se altera nem se apaga.
- **Pausa sem chat:** quando o devedor pede, o super admin **registra a pausa** (disponível depois de 3 cobranças, 3 dias, no máximo 2).
- **Avisos no app (GOR-13):** cada aviso fica numa **lista** da pessoa (só ela lê; ninguém cria aviso pelo acesso do usuário, só o servidor) e, se ela ligou o push no aparelho, também chega como notificação. O endereço do aviso é sempre **interno ao app**. A inscrição é **por aparelho**, e o aparelho que o navegador informa como expirado é removido sozinho. **Falha ao avisar nunca desfaz** o pagamento, a despesa ou o pedido que a causou. As chaves VAPID ficam só em variáveis de ambiente.
- É **função do app**, não marketing. O consentimento vem nos **termos e condições aceitos no primeiro acesso**, que incluem o recebimento de lembretes de pagamento.
  - **Como é hoje (GOR-20c):** toda conta, no primeiro acesso, é levada à tela de **termos de uso** e marca **dois quadrinhos obrigatórios**: o aceite dos termos e o **consentimento para os lembretes de pagamento**. O aceite guarda **a versão do texto, a data e o consentimento**, e **não se apaga nem se altera**; mudou a versão, todos aceitam de novo. Em **Configurações, Privacidade**, a pessoa lê os termos e pode **retirar (e devolver) o consentimento dos lembretes**: retirado, a cobrança fica bloqueada para ela, e **a dívida continua registrada**. A fila de cobranças do super admin só libera quem aceitou a versão vigente e não retirou o consentimento. Convidados sem conta não aceitam termos (não são cobrados).
- Lembretes amigáveis, em tom de meme ("e o Pix, nada ainda?"), até o pagamento ser confirmado.
- **Regra de frequência:** intervalo mínimo entre lembretes (padrão 24 h) e horário comercial no fuso de São Paulo (padrão 10 h–20 h).
- Depois de alguns lembretes (padrão 3), o super admin pode **registrar uma pausa de alguns dias** (padrão 3), quando o devedor pedir; ao fim da pausa as cobranças voltam. Número de pausas limitado (padrão 2).
- Para quando não há mais nada a pagar e fica suspensa enquanto há contestação aberta.

### Grupos (ainda não implementados)

- A despesa existe **entre pessoas**; o grupo é um **contexto de consolidação**.
- O grupo pode criar despesas diretamente e reunir relações anteriores.
- Uma relação só entra na consolidação de um grupo quando estiver **vinculada explicitamente** ao grupo ou quando os envolvidos autorizarem.
- Coexistem a visão do grupo (saldo consolidado do grupo) e a visão pessoa × pessoa.
- Membros permanentes de um grupo precisam ter conta; participantes temporários de um rolê do grupo não.

### Estrutura e experiência do produto (parecer um SaaS)

- O produto deve **parecer uma plataforma sólida, e não uma página de apresentação**: menus de navegação, **telas de resumo e painéis**, painéis de configuração e **opções claras para criar e gerenciar** coisas. A pessoa deve poder **explorar**.
- A estrutura nasce com essa característica e vai sendo modelada aos poucos: não é preciso ter tudo pronto, mas a tela inicial deixa de ser uma apresentação (título grande, frase de efeito) e passa a ser **um painel**, com o resumo do que importa e os atalhos.
- Exemplos do que isso significa:
  - **navegação fixa** entre as áreas (início, **rolês** em andamento, **histórico**, resumo do que se deve e se tem a receber, configurações), com **Rolês e Histórico em menus separados**: os rolês encerrados saem de "Rolês" e ficam em "Histórico"; com menu lateral em tela larga e barra inferior no celular;
  - **painel do rolê** com visões separadas (resumo, participantes, despesas, acertos, ajustes), em vez de uma página só;
  - **gestão de participantes dentro do rolê:** ver, adicionar e remover pessoas depois de criado. A remoção respeita o histórico: quem já tem lançamentos não some do histórico (ver GOR-16);
  - **painel de administração e de configurações** como seções do menu.
- **Cores, fonte (Plus Jakarta Sans), botões e cantos continuam** como estão: são do gosto do Lucas.
- **Entra a camada de movimento e os componentes visuais do protótipo** (`docs/prototipo-motion/`), que passa a ser a **referência de movimento**: curvas, tempos, atrasos e tamanhos são copiados de lá, sem arredondar. Os valores ficam num só lugar (`src/components/motion/tokens.ts` e a seção "motion" do `globals.css`), e um teste confere as curvas contra o protótipo.
  - **A animação só encena o que o servidor devolveu:** ela nunca calcula valor, saldo, rota nem permissão, e nada do protótipo que era simulação (agenda fictícia, pedidos que chegam sozinhos, desfechos escolhidos à mão) existe no app.
  - **"Reduzir movimento"** desliga laços, flutuação, órbita, mergulho e cenas; as entradas viram um fade curto e o resultado aparece direto. Os laços param com a aba oculta.
  - **Os tokens novos só entram com autorização.** Já autorizados: as 6 cores do ícone do rolê (`--outing-*`), o tom de atenção (`--attention`) e as cores de gráfico do Painel (`--graph-you`, `--graph-in`, `--graph-ctx` e `--graph-grid`; o prefixo `--chart-` foi trocado porque o Tailwind descarta variáveis com esse nome que não estão no tema). Os `--chart-1..5` não mudam.
  - **Telas guardadas pelo roteador:** o Next mantém até 3 telas escondidas com o estado. Por isso **um modal aberto quando a tela foi para o fundo fecha ao voltar** (no `Overlay`), e o sheet de novo rolê é trocado por um novo assim que o rolê é criado, para voltar à lista nunca reabrir o rolê.
  - **Voltar dentro do menu:** tocar num menu a partir do Início avança (voltar retorna ao Início); a partir de qualquer outra tela, o menu ocupa o lugar dela, então voltar sobe dentro do menu em que a pessoa estava até o Início.
  - **Teclado do iPhone:** o sheet sobe pela parte da tela que o teclado cobre (lida da área visível do navegador) e o campo em foco é trazido para a vista.
  - **Botão de despesa:** é a ação principal do rolê: 72 px, com o brilho do ícone do rolê sempre ligado na borda e uma luz que passa pela face de tempos em tempos (desligados em "Reduzir movimento").
  - **Ícone do rolê:** emoji de uma lista fechada (ou a inicial), uma de 6 cores e um brilho opcional, escolhidos ao criar o rolê e validados no domínio e no banco.
  - O CSS dos componentes é **global com prefixo por componente**, importado pelo próprio componente: a regra de `*.css` do turbopack no `next.config.ts` desliga os CSS Modules.

## 4. Arquitetura

- **`src/domain`:** regras puras, sem I/O, com teste ao lado (`*.test.ts`). **`src/server`:** acesso a dados e casos de uso (server-only), com teste ao lado. Server actions fazem o papel de controller.
- **Toda regra de negócio fica no servidor.** A interface tem apenas regras de tela.
- **Criação de rolê:** quem cria só enxerga o rolê dentro da própria transação, até entrar como participante (`created_at = now()`); depois vale a regra de participação.
- **Multi-tenant por RLS:** toda tabela com RLS ligado, políticas por papel e identidade da pessoa vinda da sessão. Trabalho privilegiado passa por `asService`.
- **IDs:** `uuid` nativo.
- **Desempenho das consultas (GOR-27):** medido num Postgres 16 com 300 pessoas, 60 rolês, 1.685 despesas e 33.700 divisões, lendo como usuário (com RLS).
  - **Políticas de leitura por conjunto, não por linha.** Uma política que chama uma função para cada linha lida custava **857 ms** para ler as divisões de 800 despesas (contra 3,9 ms sem RLS). Agora **`outing_id` é copiado** (por gatilho, a partir da despesa) para quem pagou e para a divisão, e as políticas de despesas, pagamentos, quem pagou e divisão usam `outing_id in (select app.my_outing_ids())`, que o banco calcula **uma vez por consulta**: divisões **857 ms → 14 ms**, quem pagou 37 → 1,1 ms, despesas do rolê 5,6 → 1,5 ms. Quem está fora do rolê continua vendo zero linhas. **Regra para tabelas novas:** política de leitura de tabela filha usa o `outing_id` copiado e o conjunto, nunca uma função por linha que consulta outra tabela.
  - **Preencher o histórico sem mudar valores:** a migração 0042 desliga, só dentro da própria transação, os gatilhos que protegem o histórico financeiro, preenche a coluna e os religa; **confere contagem, soma e igualdade com o rolê da despesa** e desfaz tudo se algo divergir. Medido: contagem, soma e o resumo (md5) de cada linha ficaram idênticos antes e depois.
  - **Menos idas ao banco por tela:** o contexto do rolê é lido em uma ida (antes 2 etapas seguidas) e, nas telas de leitura, **uma vez por requisição** (`readOutingContext`); a sessão, o perfil, os termos e a chave Pix também são lidos uma vez por requisição; o carregamento da página do rolê é paralelo. Quem **altera** dados usa sempre `outingContext`, que lê sem cache.
  - **Índices:** conferidos, nenhum a mais além do `outing_id` copiado. As 49 chaves estrangeiras sem índice são colunas de auditoria (quem criou, quem decidiu) que ninguém filtra; indexá-las só encareceria a escrita.
- Padrões de cache, formulários, webhooks, cron e segurança seguem os do Kalu (ver `AGENTS.md`).

## 5. Etapas do projeto

Histórias `GOR-01` a `GOR-16`, uma branch e um PR cada (`feat/GOR-XX-nome`), na ordem de entrega: fundação (projeto, banco e RLS, domínio, sessão, layout e PWA), depois uma história por funcionalidade. O quadro do Trello "Gorole" guarda os cards.

## 6. Forma de trabalho

- Regras do agente em [`../CLAUDE.md`](../CLAUDE.md): investigar antes, apresentar estratégia e plano de commits, implementar só com autorização, validar cada commit.
- **Branches:** `feat/GOR-XX-descricao` para as histórias (minúsculas, hífen); `fix/`, `chore/` e `docs/` para o resto.
- **Commits:** mensagens em português, autor **lucasjesus06 <79674116+lucasjesus06@users.noreply.github.com>**, sem coautoria nem menção a ferramentas.
- **PRs:** abertos e integrados pelo Lucas. Antes de dizer onde um commit foi parar, conferir o estado real do PR. Trabalho novo depois de um merge vai numa branch nova a partir da `main`.
- **Migrações no deploy:** o deploy de **produção** na Vercel roda `drizzle-kit migrate` antes do build (`scripts/migrate-on-deploy.mjs`, chamado pelo `buildCommand` do `vercel.json`), com o `DATABASE_MIGRATION_URL` cadastrado só em Production (pooler em modo sessão). Se a variável faltar ou a migração falhar, o deploy para e o app no ar continua o anterior. **Deploys de preview nunca migram**, para um PR aberto não mexer no banco de produção antes do merge. Rodar `npm run db:migrate` à mão continua possível e não atrapalha (o que já foi aplicado é pulado).
- **Novidades:** todo PR que traz funcionalidade nova acrescenta, no topo de `src/domain/release-notes.ts`, a entrada dele (título e 3 a 5 tópicos curtos, sem bugs), com a data de publicação.
- **PRs:** não são abertos pela API. O agente entrega o link de comparação (`compare/main...<branch>?quick_pull=1`) e o Lucas abre.
