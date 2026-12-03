import { expect,it } from "vitest";
import {makePersistedPathForm} from "../editor-harness/path-fixture";
import {connectPorts,moveRouterFirst} from "@/features/forms/services/node-routing";
import {eligibleSteps,validateRouting} from "@/features/forms/services/routing";
it("liga a alternativa a um caminho e compartilha uma pergunta sem perder o vínculo anterior",()=>{
 const {versions:[v],fields}=makePersistedPathForm();
 const [router,a,b]=v.steps;
 const option=fields.find(f=>f.id===router.question.fieldDefinitionId)!.options[0];
 const [mapped,fs]=connectPorts(v,fields,{kind:"option",id:option.id},{kind:"path",id:v.paths[1].id});
 const [linked]=connectPorts(mapped,fs,{kind:"path",id:v.paths[1].id},{kind:"question",id:a.id});
 expect(eligibleSteps(linked,fs,{[router.question.id]:option.id}).map(s=>s.id)).toContain(b.id);
 expect(linked.steps[1].question.pathIds).toEqual(v.paths.map(p=>p.id));
 expect(a.question.pathIds).toHaveLength(1);
});
it("corrige a ordem antes de publicar e mantém os identificadores e o percurso",()=>{
 const {versions:[v],fields}=makePersistedPathForm();
 const [router,a,b,common]=v.steps;
 const wrong={...v,steps:[common,a,router,b]};
 expect(()=>validateRouting(wrong,fields)).toThrow();
 const fixed=moveRouterFirst(wrong);
 expect(fixed.steps.map(s=>s.id)).toEqual([common,router,a,b].map(s=>s.id));
 expect(()=>validateRouting(fixed,fields)).not.toThrow();
});
