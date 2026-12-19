# Régua de comunicação · e-mails pelo Outlook da Estácio (Power Automate)

Com o modo **Outlook da Estácio, pelo Power Automate**, a Jornada não envia o e-mail. Ela monta a fila do dia
numa planilha separada ("Jornada · Fila de e-mails", só com destinatário, assunto e texto), e um fluxo do
Power Automate na sua conta Estácio envia cada e-mail pelo Outlook institucional e marca "enviado".

## Como funciona no dia

| Horário | O que acontece |
|---|---|
| 6h | A Jornada monta a fila de WhatsApp e de e-mail do dia |
| 8h | Os e-mails do dia vão para a planilha "Jornada · Fila de e-mails" com status `pendente` |
| 9h15 | O fluxo do Power Automate envia pelo Outlook e muda o status para `enviado` |
| 18h | A Jornada lê os status e registra os envios (Renovação, Provas, Estágio, painel da Régua e relatório das 20h) |

A planilha é criada na primeira vez que os e-mails saem nesse modo, na conta Google do projeto
(marcela.meneguelli). Antes de montar o fluxo, ligue a régua com esse modo e espere a primeira manhã,
ou peça para o administrador clicar em "Gerar a fila de hoje agora" num dia com disparo de e-mail.

## Montar o fluxo (uma vez)

1. Entre em make.powerautomate.com com a conta **@estacio.br**.
2. **Criar > Fluxo da nuvem agendado.** Nome: `Jornada · Régua de e-mails`. Repetir a cada **1 dia**, início às **09:15**, fuso **(UTC-03:00) Brasília**. Em "Nesses dias", marque de segunda a sexta.
3. **Nova etapa > Google Sheets > Obter linhas.** Conecte com a conta Google onde está a Jornada. Arquivo: `Jornada · Fila de e-mails`. Planilha: `fila`.
   Em Configurações da ação, ligue a **Paginação** com limite 5000.
4. **Nova etapa > Operação de Dados > Filtrar matriz.** De: `value` (das linhas). Condição: `status` é igual a `pendente`.
5. **Nova etapa > Aplicar a cada**, sobre o resultado do filtro. Em Configurações, deixe **Simultaneidade = 1** (o Outlook limita cerca de 30 e-mails por minuto).
   Dentro dele:
   1. **Office 365 Outlook > Enviar um email (V2).** Para: `para`. Assunto: `assunto`. Corpo: `corpo` (o texto já vem em HTML, com a identidade Estácio e a assinatura).
      Se a SSA tiver caixa compartilhada, use **Enviar um email de uma caixa de correio compartilhada (V2)** para o e-mail sair por ela.
   2. **Google Sheets > Atualizar linha.** Mesmo arquivo e planilha. ID da linha: o `Row id` da linha atual. Campos: `status` = `enviado` e `enviado_em` = expressão `utcNow()`.
   3. (Opcional) Uma segunda **Atualizar linha** com `status` = `erro`, configurada em "Configurar execução após" para rodar só quando o envio falhar.
6. Salve e clique em **Testar** com uma linha de teste com o seu próprio e-mail no campo `para`.

## Pontos a confirmar com a TI

- Se a política do Power Automate da Estácio permite o conector **Google Sheets** junto com o **Office 365 Outlook**. O conector do Google Sheets é do nível Standard (não precisa de licença Premium), mas a organização pode bloquear a combinação por política de dados.
- Se o e-mail deve sair da sua caixa ou de uma caixa compartilhada da Secretaria.
- O limite de envio diário da caixa (no Exchange Online costuma ser 10.000 destinatários por dia).

Se a TI não liberar, o modo **Conta Google do projeto** funciona sem Power Automate: o e-mail sai pela conta Google da Jornada com o nome "Secretaria Acadêmica · Estácio Volta Redonda" e as respostas vão para o seu e-mail da Estácio. O limite da conta Google gratuita é de cerca de 100 destinatários por dia; o que não couber fica marcado e expira no fim do dia.
