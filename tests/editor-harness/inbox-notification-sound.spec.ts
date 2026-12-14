import { test, expect } from "@playwright/test";

test("toca para nova mensagem e nova entrada na fila com a aba oculta", async ({ page }) => {
  await page.clock.install();
  let message = false;
  let lead = false;
  let conversationReads = 0;
  let queueReads = 0;
  await page.addInitScript(() => {
    Object.assign(window, { process: { env: {
      NEXT_PUBLIC_SUPABASE_URL: location.origin,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-key",
    } } });
    Object.defineProperty(document, "visibilityState", { get: () => "hidden" });
    Object.defineProperty(document, "hidden", { get: () => true });
    const original = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      const played = Number(sessionStorage.getItem("notification-plays") || "0");
      sessionStorage.setItem("notification-plays", String(played + 1));
      return original.call(this);
    };
  });
  await page.route("**/rest/v1/atendhub_inbox_conversations?**", async route => {
    conversationReads++;
    await route.fulfill({ json: message ? [{
      id: "thread", lead_id: "lead", unread_count: 1, last_inbound_at: "2026-12-14T15:30:00Z",
    }] : [] });
  });
  await page.route("**/rest/v1/atendhub_leads?**", async route => {
    queueReads++;
    await route.fulfill({ json: lead ? [{
      id: "new-lead", queue_entered_at: "2026-12-14T15:30:00Z", stage_entered_at: "2026-12-14T15:30:00Z",
    }] : [] });
  });

  await page.goto("/tests/editor-harness/index.html?notification-sound");
  await page.getByLabel(/Notificações do Inbox/).click();
  expect(conversationReads + queueReads).toBe(0);
  await page.getByRole("button", { name: "Ativar som", exact: true }).click();
  await expect(page.getByRole("button", { name: "Testar som", exact: true })).toBeVisible();
  await expect(page.getByText("Monitorando mensagens e leads novos.")).toBeVisible();
  await expect.poll(() => [conversationReads, queueReads]).toEqual([1, 1]);
  const playCount = () => page.evaluate(() => sessionStorage.getItem("notification-plays"));
  await expect.poll(playCount).toBe("1");

  message = true;
  await page.clock.runFor(16000);
  await expect.poll(playCount).toBe("2");
  lead = true;
  await page.clock.runFor(16000);
  await expect.poll(playCount).toBe("3");
  await page.clock.runFor(16000);
  await expect.poll(() => [conversationReads, queueReads]).toEqual([4, 4]);
  await expect.poll(playCount).toBe("3");
});
