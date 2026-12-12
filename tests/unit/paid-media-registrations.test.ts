import { expect, it } from "vitest";
import { groupPeople, type LeadRecord } from "@/features/paid-media/metrics";

const record = (id: string, details: Partial<LeadRecord>): LeadRecord => ({
  id, client_id: "clinic-a", phone: null, email: null,
  created_at: "2026-12-08T12:00:00Z", ...details,
});

it("unifica os registros pelo telefone, contato ou e-mail, sem unir clientes", () => {
  const leads = [
    record("1", { phone: "+55 (11) 3456-7890" }),
    record("2", { phone: "1134567890", email: "Pessoa@teste.com.br" }),
    record("3", { contact_id: "contact", email: " pessoa@teste.com.br " }),
    record("4", { contact_id: "contact" }),
    record("5", { client_id: "clinic-b", email: "pessoa@teste.com.br" }),
    record("6", {}),
    record("7", {}),
  ];
  expect(groupPeople(leads).map(group => group.map(lead => lead.id)))
    .toEqual([["1", "2", "3", "4"], ["5"], ["6"], ["7"]]);
});
