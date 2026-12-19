# Régua de comunicação · robô de envio do WhatsApp

O robô envia sozinho as mensagens de WhatsApp da Régua pelo **número de disparos**, num computador dedicado.
A equipe fica só com as respostas, no Ferdium.

## Antes de começar

- **Número só para disparos.** O WhatsApp proíbe envio automatizado pelo WhatsApp Web e pode bloquear o número. Por isso o robô usa um número separado: se ele for bloqueado, os números do atendimento continuam funcionando.
- **Ritmo cauteloso (padrão):** 60 a 120 segundos sorteados entre um envio e outro (cerca de 40 por hora), até 300 por dia, só das 9h às 19h e só em dia útil. Esses limites são uma estimativa nossa: o WhatsApp não divulga um número oficial. Acelerar aumenta o risco.
- **O que passar do limite do dia não sai.** Mensagem com prazo não pode sair atrasada, então o que sobra expira no fim do dia e aparece no painel. Se a fila do dia costumar passar de 300, vale dividir o disparo em dois dias na aba Régua.

## Instalação (uma vez)

1. No computador dedicado, abra o Chrome e instale a extensão **Tampermonkey** (Chrome Web Store).
2. Abra o script do robô no site da Jornada: `ferramentas/robo-whatsapp.user.js` (há um link em Régua > Configuração) e clique em **Instalar** no Tampermonkey.
3. Abra `web.whatsapp.com` e leia o QR code com o celular do **número de disparos**. No celular: Configurações > Dispositivos conectados.
4. O painel azul do robô aparece no canto da tela. Clique em ⚙ e informe:
   - o endereço do servidor da Jornada (aparece em Régua > Configuração junto com a chave);
   - a chave do robô (Régua > Configuração > Gerar a chave do robô; ela aparece uma vez só).
5. Na Jornada, em Régua > Configuração, escolha **Quem envia: Robô no computador dedicado** e, se quiser, o número de disparos cadastrado em Números de WhatsApp (entra na volumetria).
6. Ligue esse mesmo número no Ferdium dos atendentes, para eles responderem aos alunos. O WhatsApp aceita vários aparelhos conectados no mesmo número.

## No dia a dia

- Deixe o computador ligado, com o Chrome aberto no WhatsApp Web. Configure o Windows para não suspender.
- O painel do robô mostra o que ele está fazendo, quantas enviou no dia e quando sai a próxima. **Pausar** para tudo na hora.
- Para cada mensagem, o robô abre a conversa já preenchida, espera alguns segundos, envia e registra.
  - **Número inexistente:** marca "número inválido" e segue.
  - **Follow-up:** antes de enviar, ele confere a conversa. Se a última mensagem for do aluno (ele já respondeu), não envia e marca a mensagem original como respondida.
  - **WhatsApp desconectado** (QR code na tela): o robô pausa sozinho. Leia o QR code de novo e clique em Continuar.
  - **Computador desligou no meio de um envio:** essa mensagem não é reenviada. Ela fica como "para conferir" no painel.
- No Painel da equipe, o quadro do robô fica verde quando ele está ativo e vermelho quando está sem sinal há mais de 10 minutos.
- Nos textos com "Aqui é {atendente}", o robô troca por "Aqui é a Secretaria Acadêmica da Estácio Volta Redonda".

## Se o WhatsApp mudar

O robô depende do jeito que a tela do WhatsApp Web é montada. Se o WhatsApp mudar a tela e o robô parar de achar o botão de enviar, as mensagens ficam como "para conferir" (nada é enviado em duplicidade) e o script precisa de ajuste. Até lá, volte o WhatsApp para **Equipe, pela fila de 1 clique**.
