import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { expect, it } from "vitest";

it("enfileira apenas a primeira qualificação autorizada e preserva o código de teste", async () => {
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create table atendhub_forms(id uuid primary key, organization_id uuid, client_id uuid);
      create table atendhub_form_capi(form_id uuid primary key, pixel_id text, test_code text);
      create table atendhub_form_match_origin(lead_id uuid, form_id uuid, pixel_id text);
      create table atendhub_leads(id uuid primary key, form_id uuid, organization_id uuid, client_id uuid,
        qualified_at timestamptz, meta_tracking_declined boolean, capture_status text);
    `);
    await db.exec(readFileSync("supabase/migrations/20261204120000_form_crm_qualification.sql", "utf8"));
    const [form, org, client, lead, privateLead] = Array.from({ length: 5 }, () => crypto.randomUUID());
    await db.query("insert into atendhub_forms values ($1,$2,$3)", [form, org, client]);
    await db.query("insert into atendhub_form_capi values ($1,'123456','TEST123',true)", [form]);
    for (const [id, declines] of [[lead, false], [privateLead, true]] as const) {
      await db.query("insert into atendhub_leads values ($1,$2,$3,$4,null,$5,'completed')", [id, form, org, client, declines]);
      await db.query("insert into atendhub_form_match_origin values ($1,$2,'123456')", [id, form]);
    }
    await db.exec("update atendhub_leads set qualified_at=now()");
    await db.exec("update atendhub_leads set qualified_at=now() + interval '1 second'");
    expect((await db.query("select lead_id,test_code,queued_at from atendhub_form_crm_qualification")).rows)
      .toEqual([{ lead_id: lead, test_code: "TEST123", queued_at: null }]);
  } finally {
    await db.close();
  }
});
