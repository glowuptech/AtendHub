import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { expect, it } from "vitest";
import {
  draftSchema,
  initial,
  schema,
} from "../../src/features/landing-pages/model";

it("guarda campos em edição e exige valores completos na publicação", () => {
  const { draft } = initial("Oferta");
  draft.name = "";
  draft.slug = "em edição";
  draft.pixel = "12";
  draft.sections[0].photo = "https://";
  draft.sections[1].columns[1][1].url = "example.com";
  expect(draftSchema.parse(draft)).toEqual(draft);
  expect(schema.safeParse(draft).success).toBe(false);
});

it("recupera a tabela e preserva a página ao reaplicar a migração", async () => {
  const db = new PGlite();
  try {
    await db.exec(
      "create role anon;create role authenticated;create role service_role;create table atendhub_clients(id uuid,organization_id uuid,primary key(id,organization_id));",
    );
    const repair = await readFile(
      "supabase/migrations/20261217010200_ensure_client_landing_pages.sql",
      "utf8",
    );
    await db.exec(repair);
    const id = crypto.randomUUID(),
      client = crypto.randomUUID(),
      org = crypto.randomUUID();
    await db.query("insert into atendhub_clients values($1,$2)", [client, org]);
    await db.query(
      "insert into atendhub_client_landing_pages(id,client_id,organization_id,draft) values($1,$2,$3,$4)",
      [id, client, org, { name: "Rascunho" }],
    );
    await db.exec(repair);
    expect(
      (
        await db.query(
          "select draft,published from atendhub_client_landing_pages where id=$1",
          [id],
        )
      ).rows[0],
    ).toEqual({ draft: { name: "Rascunho" }, published: null });
  } finally {
    await db.close();
  }
});
