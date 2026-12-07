import { afterEach, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import {
  estimatePlanningAudience,
  MetaError,
  readPlanningAudiences,
} from "@/features/paid-media/meta";

afterEach(() => {
  vi.unstubAllGlobals();
});

const access = { token: "meta-test-token", version: "v99.0" };
const account = "act_11";
const estimate = { location: "Campinas", min: 25, max: 40, gender: 2 };

const reply = (body: unknown, status = 200) => Response.json(body, { status });
const stubReplies = (...replies: Response[]) => {
  const fetchMock = vi.fn();
  for (const response of replies) fetchMock.mockResolvedValueOnce(response);
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};
const targetingOf = (url: unknown) =>
  JSON.parse(new URL(String(url)).searchParams.get("targeting_spec") ?? "{}");
const failureOf = (promise: Promise<unknown>) =>
  promise.then(
    () => {
      throw new Error("expected a MetaError");
    },
    (error: unknown) => error,
  );

it("lista os públicos personalizados da conta selecionada", async () => {
  const fetchMock = stubReplies(
    reply({ data: [{ id: "6001", name: "Clientes" }] }),
  );
  await expect(readPlanningAudiences(access, account)).resolves.toEqual([
    { id: "6001", name: "Clientes" },
  ]);
  expect(String(fetchMock.mock.calls[0][0])).toContain(
    "/v99.0/act_11/customaudiences",
  );
});

it("informa falta de permissão ao listar públicos sem expor a resposta bruta", async () => {
  stubReplies(
    reply({ error: { code: 200, message: "(#200) Permissions error" } }, 400),
  );
  const error = await failureOf(readPlanningAudiences(access, account));
  expect(error).toBeInstanceOf(MetaError);
  expect(error).toMatchObject({ status: 403 });
  expect((error as Error).message).toBe(
    "A Meta negou a leitura das contas de anúncio (código Meta 200). Confira o acesso às contas e a permissão ads_read.",
  );
});

it("estima alcance para uma cidade identificada pela Meta", async () => {
  const fetchMock = stubReplies(
    reply({ data: [{ key: "2001", name: "Campinas", region: "São Paulo" }] }),
    reply({ data: { users_lower_bound: 1200, users_upper_bound: 1800 } }),
  );
  await expect(
    estimatePlanningAudience(access, account, estimate),
  ).resolves.toEqual({ lower: 1200, upper: 1800 });
  expect(targetingOf(fetchMock.mock.calls[1][0])).toEqual({
    geo_locations: { cities: [{ key: "2001" }] },
    age_min: 25,
    age_max: 40,
    genders: [2],
  });
});

it("estima Brasil sem consultar a busca de localização e sem filtrar gênero", async () => {
  const fetchMock = stubReplies(
    reply({ data: { users_lower_bound: 9000, users_upper_bound: 12000 } }),
  );
  await expect(
    estimatePlanningAudience(access, account, {
      location: "Brasil",
      min: 18,
      max: 65,
      gender: 0,
    }),
  ).resolves.toEqual({ lower: 9000, upper: 12000 });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  expect(targetingOf(fetchMock.mock.calls[0][0])).toEqual({
    geo_locations: { countries: ["BR"] },
    age_min: 18,
    age_max: 65,
  });
});

it("recusa localização ambígua antes de consultar o alcance", async () => {
  const fetchMock = stubReplies(
    reply({
      data: [
        { key: "1", name: "Campinas", region: "São Paulo" },
        { key: "2", name: "Campinas", region: "Rio Grande do Sul" },
      ],
    }),
  );
  const error = await failureOf(
    estimatePlanningAudience(access, account, estimate),
  );
  expect(error).toMatchObject({ status: 422 });
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

it("informa falta de permissão ao buscar a localização da estimativa", async () => {
  stubReplies(
    reply({ error: { code: 200, error_subcode: 1, message: "Permissions" } }, 400),
  );
  const error = await failureOf(
    estimatePlanningAudience(access, account, estimate),
  );
  expect(error).toMatchObject({ status: 403 });
  expect((error as Error).message).toContain("código Meta 200/1");
});

it("trata resposta da Meta sem estimativa como formato inesperado", async () => {
  stubReplies(
    reply({ data: [{ key: "2001", name: "Campinas", region: "São Paulo" }] }),
    reply({ data: {} }),
  );
  const error = await failureOf(
    estimatePlanningAudience(access, account, estimate),
  );
  expect(error).toMatchObject({ status: 502 });
  expect((error as Error).message).toBe(
    "A resposta da Meta não corresponde ao formato esperado.",
  );
});
