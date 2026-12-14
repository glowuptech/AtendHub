import { z } from "zod";
export const webhookDestinations = [
  {
    id: "creativeBriefGeneration",
    title: "Geração de direcionamento de criativos",
    description: "Envia a ideia do anúncio e o contexto da etapa VIDA ao n8n e recebe cinco sugestões de direcionamento.",
    events: ["creative.brief_generation.requested"],
  },
  {
    id: "creativeCaptionGeneration",
    title: "Geração de legenda de anúncios",
    description: "Envia o direcionamento escolhido e o contexto da etapa VIDA ao n8n e recebe uma sugestão de legenda.",
    events: ["creative.caption_generation.requested"],
  },
  {
    id: "creativeImageGeneration",
    title: "Geração de imagens de criativos",
    description: "Envia ao n8n o briefing do anúncio, a identidade visual do cliente e as imagens selecionadas para variação.",
    events: ["creative.image_generation.requested"],
  },
  {
    id: "creativeBriefGeneration",
    title: "Geração de direcionamento de criativos",
    description: "Envia a ideia inicial do anúncio com o contexto da campanha e recebe cinco direcionamentos distintos para revisão.",
    events: ["creative.brief_generation.requested"],
  },
  {
    id: "creativeCaptionGeneration",
    title: "Geração de legenda de anúncios",
    description: "Envia o direcionamento atual do anúncio com o contexto da campanha e recebe a legenda para revisão.",
    events: ["creative.caption_generation.requested"],
  },
  {
    id: "creativeAnimation",
    title: "Animação de criativos",
    description: "Envia ao n8n a imagem do anúncio e aguarda o envio das duas animações ao Storage.",
    events: ["creative.animation.requested"],
  },
  {
    id: "productionApprovals",
    title: "Aprovações de produção",
    description: "Envia ao n8n o cliente, a demanda e o link da versão para aprovação no portal.",
    events: ["production.approval.requested"],
  },
  {
    id: "forms",
    title: "Notificações de formulários",
    description:
      "Cadastros concluídos e cadastros incompletos após o prazo sem avanço. O evento identifica organização, cliente, formulário e lead.",
    events: ["lead.completed", "lead.incomplete"],
  },
  {
    id: "whatsappConnection",
    title: "Conexão de WhatsApp",
    description:
      "Atend&Hub envia POST JSON ao n8n e aguarda o Respond to Webhook com o resultado real da Evolution. O evento é vinculado à organização, cliente e instância correspondentes; não exige assinatura nem callback.",
    events: [
      "whatsapp.connection.create_requested",
      "whatsapp.connection.confirm_requested",
      "whatsapp.connection.update_requested",
      "whatsapp.connection.delete_requested",
    ],
  },
  {
    id: "inboxMessages",
    title: "Envio de mensagens do Inbox",
    description:
      "Solicitação de envio de uma mensagem revisada pelo atendente. O evento identifica cliente, lead, conversa e conexão para o n8n encaminhar ao WhatsApp correto.",
    events: ["inbox.message.send_requested"],
  },
  {
    id: "assistant",
    title: "Assistente IA",
    description:
      "Pergunta interna do atendente com identificação da organização, cliente, operação, profissional, lead e conversa. O n8n consulta a base correspondente e devolve resposta e fontes ao assistente, sem enviar ao WhatsApp.",
    events: ["assistant.question.requested"],
  },
  {
    id: "appointments",
    title: "Agendamentos",
    description:
      "Agendamento manual salvo com sucesso. O evento identifica agendamento, cliente, lead, profissional, operação, data e horário. Um identificador único permitirá evitar notificações duplicadas nas retentativas.",
    events: ["appointment.created"],
  },
  {
    id: "appointmentResponses",
    title: "Respostas de agendamento",
    description:
      "Confirmação de presença ou pedido de reagendamento enviado pelo paciente pelo link público.",
    events: [
      "appointment.patient_confirmed",
      "appointment.reschedule_requested",
    ],
  },
  {
    id: "automations",
    title: "Eventos de automação (opcional)",
    description:
      "Auditoria das movimentações automáticas da fila. As regras internas não dependem deste webhook.",
    events: ["automation.stage_changed"],
  },
  {
    id: "followups",
    title: "Disparos de follow-up",
    description:
      "Tarefa elegível para retomar um contato sem resposta. O n8n recebe IDs, canal WhatsApp ou SMS, versão e chave de deduplicação; revalida antes de enviar.",
    events: ["followup.send_requested"],
  },
  {
    id: "reminders",
    title: "Confirmações e lembretes",
    description:
      "Disparo programado antes de um agendamento válido, indicando canal e finalidade. Confirmar ou remarcar invalida tarefas que deixarem de ser elegíveis.",
    events: ["appointment.reminder.send_requested"],
  },
] as const;
export type DestinationId = (typeof webhookDestinations)[number]["id"];
const url = z
  .string()
  .trim()
  .max(2000, "A URL deve ter até 2.000 caracteres.")
  .refine((value) => {
    if (!value) return true;
    try {
      const parsed = new URL(value);
      return (
        parsed.protocol === "https:" &&
        !!parsed.hostname &&
        !parsed.username &&
        !parsed.password &&
        !parsed.hash
      );
    } catch {
      return false;
    }
  }, "Informe uma URL HTTPS válida, sem usuário, senha ou fragmento.");
export const WebhookConfigSchema = z.object({
  creativeBriefGeneration: url.default(""),
  creativeCaptionGeneration: url.default(""),
  creativeAnimation: url.default(""),
  creativeBriefGeneration: url.default(""),
  creativeCaptionGeneration: url.default(""),
  creativeImageGeneration: url.default(""),
  productionApprovals: url.default(""),
  forms: url,
  whatsappConnection: url,
  inboxMessages: url,
  assistant: url,
  appointments: url,
  automations: url.default(""),
  followups: url.default(""),
  reminders: url.default(""),
  appointmentResponses: url.default(""),
});
export type WebhookConfig = z.infer<typeof WebhookConfigSchema>;
export const emptyWebhookConfig = (): WebhookConfig => ({
  creativeBriefGeneration: "",
  creativeCaptionGeneration: "",
  creativeAnimation: "",
  creativeBriefGeneration: "",
  creativeCaptionGeneration: "",
  creativeImageGeneration: "",
  productionApprovals: "",
  forms: "",
  whatsappConnection: "",
  inboxMessages: "",
  assistant: "",
  appointments: "",
  automations: "",
  followups: "",
  reminders: "",
  appointmentResponses: "",
});
