import { createClient } from "@/lib/supabase/client";

type ConversationActivity = {
  id: string;
  lead_id: string;
  unread_count: number;
  last_inbound_at: string | null;
};
type QueueActivity = { id: string; queue_entered_at: string; stage_entered_at: string | null };

let filterDisqualified = true;

export async function loadNotificationActivity() {
  const supabase = createClient();
  const getConversations = (activeOnly: boolean) => {
    const columns = "id,lead_id,unread_count,last_inbound_at";
    const query = supabase.from("atendhub_inbox_conversations")
      .select(activeOnly ? columns + ",active_lead:atendhub_leads!atendhub_inbox_conversations_lead_scope_fkey!inner(id)" : columns)
      .order("last_inbound_at", { ascending: false, nullsFirst: false })
      .limit(300);
    return activeOnly ? query.is("active_lead.disqualified_at", null) : query;
  };
  const getQueue = (activeOnly: boolean) => {
    const query = supabase.from("atendhub_leads")
      .select("id,queue_entered_at,stage_entered_at")
      .eq("stage", "new")
      .order("stage_entered_at", { ascending: false })
      .limit(300);
    return activeOnly ? query.is("disqualified_at", null) : query;
  };

  // Use the public browser session and the same RLS that protects Inbox and Fila.
  const [conversations, queue] = await Promise.all([getConversations(filterDisqualified), getQueue(filterDisqualified)]);
  const missingDisqualification = [conversations.error, queue.error].some(error =>
    error?.code === "42703" && error.message.includes("disqualified_at"),
  );
  if (missingDisqualification) filterDisqualified = false;
  const result = missingDisqualification
    ? await Promise.all([getConversations(false), getQueue(false)])
    : [conversations, queue] as const;
  const [messages, entries] = result;
  if (messages.error || entries.error) throw new Error("Não foi possível acompanhar mensagens e leads novos.");

  return {
    conversations: ((messages.data ?? []) as ConversationActivity[]).map(row => ({
      id: row.id,
      leadId: row.lead_id,
      unreadCount: row.unread_count,
      lastInboundAt: row.last_inbound_at,
    })),
    queue: (entries.data ?? []) as QueueActivity[],
  };
}
