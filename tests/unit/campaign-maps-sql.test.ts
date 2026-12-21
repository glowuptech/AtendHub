import { PGlite } from "@electric-sql/pglite";
import { readFile } from "node:fs/promises";
import { afterAll, beforeAll, expect, it } from "vitest";

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const org = uuid(1),
  clientA = uuid(11),
  member = uuid(21),
  planA = uuid(31),
  planB = uuid(32),
  videoAd = uuid(101),
  imageAd = uuid(102),
  draftVideoAd = uuid(103),
  newVideoAd = uuid(104),
  otherPlanVideoAd = uuid(105);
let db: PGlite;

const node = (id: string, lane: number, values: Record<string, string | boolean>) => ({
  id,
  type: "ad",
  lane,
  x: 0,
  y: 0,
  values,
});
const documentWith = (nodes: unknown[], note = "") => ({
  nodes,
  links: [],
  adSequence: nodes.length,
  note,
});
const shotVideo = () =>
  node(videoAd, 1, {
    Formato: "Vídeo",
    "Criar vídeo": true,
    "Nome do criativo": "Depoimento da cliente",
    Roteiro: "Abertura com a dor do cliente",
    "Orientações para o vídeo": "Plano fechado, luz natural",
  });
const shotImage = () =>
  node(imageAd, 0, { Formato: "Imagem", "Criar vídeo": false, "Nome do criativo": "Card estático" });
const shotDraftVideo = () =>
  node(draftVideoAd, 2, { Formato: "Vídeo", "Criar vídeo": false, "Nome do criativo": "Vídeo sem produção" });

async function asRole<T>(role: string, action: () => Promise<T>) {
  await db.exec(`set role ${role}`);
  try {
    return await action();
  } finally {
    await db.exec("reset role");
  }
}

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create table public.atendhub_organizations(id uuid primary key);
    create table public.atendhub_clients(id uuid, organization_id uuid, unique(id, organization_id));
    create table public.atendhub_team_members(id uuid primary key);
    create table public.atendhub_campaign_plans (
      id uuid primary key,
      organization_id uuid not null,
      client_id uuid not null,
      unique(id, client_id, organization_id),
      foreign key (client_id, organization_id) references public.atendhub_clients(id, organization_id)
    );
    create table public.atendhub_production_tasks (
      id uuid primary key,
      organization_id uuid not null,
      client_id uuid not null,
      plan_id uuid,
      vida text check (vida in ('ATR','INT','DES','ACA')),
      title text not null check (length(trim(title)) between 1 and 180),
      brief text not null default '',
      kind text not null check (kind in ('art','video')),
      stage text not null,
      priority text not null check (priority in ('normal','high','urgent')),
      created_by uuid not null references public.atendhub_team_members(id),
      check (stage in ('review','approval','implementation','done') or
        (kind='art' and stage in ('brief','design')) or
        (kind='video' and stage in ('script','record','edit'))),
      foreign key (client_id, organization_id) references public.atendhub_clients(id, organization_id),
      foreign key (plan_id, client_id, organization_id) references public.atendhub_campaign_plans(id, client_id, organization_id)
    );
  `);
  await db.query("insert into atendhub_organizations values($1)", [org]);
  await db.query("insert into atendhub_clients values($1,$2)", [clientA, org]);
  await db.query("insert into atendhub_team_members values($1)", [member]);
  await db.query("insert into atendhub_campaign_plans values($1,$2,$3)", [planA, org, clientA]);
  await db.query("insert into atendhub_campaign_plans values($1,$2,$3)", [planB, org, clientA]);
  await db.exec(await readFile("supabase/migrations/20261207010000_campaign_maps.sql", "utf8"));
  await db.exec(await readFile("supabase/migrations/20261219010000_campaign_map_meta_exports.sql", "utf8"));
});

afterAll(async () => {
  await db?.close();
});

it("reserva a exportação uma vez por nó, exige o escopo do plano e restringe o acesso", async () => {
  const insert = "insert into atendhub_campaign_map_meta_exports (plan_id, organization_id, client_id, node_id, account_id, payload_key) values ($1,$2,$3,$4,'act_42','payload')";
  const params = [planA, org, clientA, uuid(505)];
  await asRole("service_role", async () => {
    await db.query(insert, params);
    await expect(db.query(insert, params)).rejects.toMatchObject({ code: "23505" });
    await expect(db.query(insert, [planA, org, uuid(999), uuid(506)])).rejects.toMatchObject({ code: "23503" });
  });
  await asRole("authenticated", async () => {
    await expect(db.query("select * from atendhub_campaign_map_meta_exports")).rejects.toMatchObject({ code: "42501" });
  });
});

it("cria o mapa do planejamento com revisão 1 e reabre a mesma revisão", async () => {
  const draft = documentWith([shotVideo(), shotImage()]);
  await db.query(
    "insert into atendhub_campaign_maps(plan_id,organization_id,client_id,document) values($1,$2,$3,$4)",
    [planA, org, clientA, JSON.stringify(draft)],
  );
  const opened = await db.query<{ document: { nodes: unknown[] }; revision: number }>(
    "select document, revision from atendhub_campaign_maps where plan_id=$1 and organization_id=$2 and client_id=$3",
    [planA, org, clientA],
  );
  expect(opened.rows[0].revision).toBe(1);
  expect(opened.rows[0].document.nodes).toHaveLength(2);
});

it("cada planejamento do mesmo cliente tem mapa próprio", async () => {
  await db.query(
    "insert into atendhub_campaign_maps(plan_id,organization_id,client_id,document) values($1,$2,$3,$4)",
    [planB, org, clientA, JSON.stringify(documentWith([], "planejamento vazio"))],
  );
  const rows = await db.query<{ plan_id: string; document: { nodes: unknown[] } }>(
    "select plan_id, document from atendhub_campaign_maps where client_id=$1 order by plan_id",
    [clientA],
  );
  expect(rows.rows.map((row) => [row.plan_id, row.document.nodes.length])).toEqual([
    [planA, 2],
    [planB, 0],
  ]);
});

it("salva com a revisão atual e recusa salvamento com revisão antiga", async () => {
  const saved = await db.query<{ revision: number }>(
    "update atendhub_campaign_maps set document=$3, revision=2, updated_at=now() where plan_id=$1 and organization_id=$2 and client_id=$4 and revision=1 returning revision",
    [planA, org, JSON.stringify(documentWith([shotVideo(), shotImage()], "primeira edição")), clientA],
  );
  expect(saved.rows).toEqual([{ revision: 2 }]);

  const stale = await db.query(
    "update atendhub_campaign_maps set document=$3, revision=2 where plan_id=$1 and organization_id=$2 and client_id=$4 and revision=1 returning revision",
    [planA, org, JSON.stringify(documentWith([], "sessão antiga")), clientA],
  );
  expect(stale.rows).toEqual([]);

  const reopened = await db.query<{ revision: number; document: { note: string } }>(
    "select revision, document from atendhub_campaign_maps where plan_id=$1",
    [planA],
  );
  expect(reopened.rows[0]).toEqual({ revision: 2, document: expect.objectContaining({ note: "primeira edição" }) });
});

it("bloqueia leitura e escrita direta do mapa pelo navegador", async () => {
  for (const role of ["anon", "authenticated"]) {
    await expect(
      asRole(role, () => db.query("select document from atendhub_campaign_maps")),
    ).rejects.toThrow(/permission denied/);
    await expect(
      asRole(role, () => db.query("update atendhub_campaign_maps set revision=99")),
    ).rejects.toThrow(/permission denied/);
  }
  const serverRows = await asRole("service_role", () =>
    db.query("select plan_id, revision from atendhub_campaign_maps where plan_id=$1", [planA]),
  );
  expect(serverRows.rows).toEqual([{ plan_id: planA, revision: 2 }]);
});

it("publica uma tarefa por vídeo marcado e não duplica ao republicar o mesmo anúncio", async () => {
  const published = documentWith([shotVideo(), shotImage(), shotDraftVideo()], "publicado");
  await db.query(
    "update atendhub_campaign_maps set document=$2, published_document=$2, published_by=$3, revision=revision+1 where plan_id=$1",
    [planA, JSON.stringify(published), member],
  );

  const tasks = await db.query<{
    campaign_map_node_id: string;
    plan_id: string;
    vida: string;
    kind: string;
    stage: string;
    title: string;
    brief: string;
  }>(
    "select campaign_map_node_id, plan_id, vida, kind, stage, title, brief from atendhub_production_tasks where organization_id=$1 and client_id=$2",
    [org, clientA],
  );
  expect(tasks.rows).toEqual([
    {
      campaign_map_node_id: videoAd,
      plan_id: planA,
      vida: "INT",
      kind: "video",
      stage: "script",
      title: "Depoimento da cliente",
      brief: "Abertura com a dor do cliente\n\nPlano fechado, luz natural",
    },
  ]);

  await db.query(
    "update atendhub_campaign_maps set published_document=$2, published_by=$3, revision=revision+1 where plan_id=$1",
    [planA, JSON.stringify(published), member],
  );
  await db.query(
    "update atendhub_campaign_maps set published_document=$2, published_by=$3, revision=revision+1 where plan_id=$1",
    [
      planA,
      JSON.stringify(
        documentWith(
          [{ ...shotVideo(), values: { ...shotVideo().values, "Nome do criativo": "Depoimento editado" } }, shotImage(), shotDraftVideo()],
          "republicado com nome novo",
        ),
      ),
      member,
    ],
  );
  const afterRepublish = await db.query<{ n: number }>(
    "select count(*)::int n from atendhub_production_tasks where organization_id=$1 and client_id=$2 and campaign_map_node_id is not null",
    [org, clientA],
  );
  expect(afterRepublish.rows).toEqual([{ n: 1 }]);
});

it("cria tarefa somente para o novo anúncio com vídeo marcado", async () => {
  await db.query(
    "update atendhub_campaign_maps set published_document=$2, published_by=$3, revision=revision+1 where plan_id=$1",
    [
      planA,
      JSON.stringify(documentWith([shotVideo(), shotImage(), shotDraftVideo(), node(newVideoAd, 3, { Formato: "Vídeo", "Criar vídeo": true, "Nome do criativo": "Bastidores" })])),
      member,
    ],
  );
  const ids = await db.query<{ campaign_map_node_id: string }>(
    "select campaign_map_node_id from atendhub_production_tasks where plan_id=$1 and campaign_map_node_id is not null order by campaign_map_node_id",
    [planA],
  );
  expect(ids.rows.map((row) => row.campaign_map_node_id).sort()).toEqual([videoAd, newVideoAd].sort());
});

it("publicar o planejamento B não altera as tarefas do planejamento A", async () => {
  await db.query(
    "update atendhub_campaign_maps set published_document=$2, published_by=$3, revision=revision+1 where plan_id=$1",
    [
      planB,
      JSON.stringify(documentWith([node(otherPlanVideoAd, 0, { Formato: "Vídeo", "Criar vídeo": true, "Nome do criativo": "Oferta do mês" })])),
      member,
    ],
  );
  const perPlan = await db.query<{ plan_id: string; n: number }>(
    "select plan_id, count(*)::int n from atendhub_production_tasks where campaign_map_node_id is not null group by plan_id order by plan_id",
    [],
  );
  expect(perPlan.rows).toEqual([
    { plan_id: planA, n: 2 },
    { plan_id: planB, n: 1 },
  ]);
});
