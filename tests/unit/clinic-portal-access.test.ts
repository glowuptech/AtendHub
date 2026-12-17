import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
it("registra presença uma vez, rejeita conflito, revogação e agendamento de outra clínica", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;
 create function auth.uid() returns uuid language sql as $$select '00000000-0000-4000-8000-000000000001'::uuid$$;
 create function atendhub_calendar_allows(uuid,uuid,text,uuid,uuid) returns boolean language sql as $$select false$$;
 create table auth.users(id uuid,email text,email_confirmed_at timestamptz);
 create table atendhub_clients(id uuid,organization_id uuid,primary key(id,organization_id));
 create table atendhub_appointments(id uuid primary key,organization_id uuid,client_id uuid,status text,attendance text,starts_at timestamptz,updated_at timestamptz, lead_id uuid, created_by_id uuid);
 create table atendhub_appointment_events(organization_id uuid,client_id uuid,appointment_id uuid,event_type text,actor_id uuid,from_value jsonb,to_value jsonb);`);
    await db.exec(
      await readFile(
        "supabase/migrations/20261218010000_clinic_portal_access.sql",
        "utf8",
      ),
    );
    const org = crypto.randomUUID(),
      a = crypto.randomUUID(),
      b = crypto.randomUUID(),
      id = crypto.randomUUID(),
      other = crypto.randomUUID();
    await db.query(
      "insert into auth.users values(auth.uid(),'clinica@example.test',now())",
    );
    await db.query("insert into atendhub_clients values($1,$3),($2,$3)", [
      a,
      b,
      org,
    ]);
    await db.query(
      "insert into atendhub_portal_access values($1,$2,'clinica@example.test')",
      [org, a],
    );
    await db.query(
      "insert into atendhub_appointments values($1,$2,$3,'confirmed','unknown',now()-interval '1 hour',now()),($4,$2,$5,'confirmed','unknown',now(),now())",
      [id, org, a, other, b],
    );
    const mark = (
      client: string,
      appt: string,
      expected = "unknown",
      value = "present",
    ) =>
      db.query("select atendhub_portal_attendance($1,$2,$3,$4)", [
        client,
        appt,
        expected,
        value,
      ]);
    await db.exec("set role authenticated");
    await expect(mark(b, other)).rejects.toThrow();
    await expect(mark(a, other)).rejects.toThrow();
    await mark(a, id);
    await mark(a, id);
    await expect(mark(a, id, "unknown", "absent")).rejects.toThrow();
    await db.exec("reset role");
    expect(
      (
        await db.query(
          "select count(*)::int as n from atendhub_appointment_events",
        )
      ).rows,
    ).toEqual([{ n: 1 }]);
    await db.exec("delete from atendhub_portal_access;set role authenticated");
    await expect(mark(a, id, "present", "absent")).rejects.toThrow();
  } finally {
    await db.close();
  }
});
