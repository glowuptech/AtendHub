import { stageLabels, stages, type Plan } from "./model";
import styles from "./presentation.module.css";

export type PortalPlan = Pick<
  Plan,
  "name" | "service" | "objective" | "audience" | "stages"
> & {
  id: string;
  starts_on: string;
  ends_on: string;
  revision: number;
};
const currency = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});
function date(value: string) {
  return value.split("-").reverse().join("/");
}
export function PlanPresentation({ plan }: { plan: PortalPlan }) {
  const total = stages.reduce(
    (sum, stage) => sum + plan.stages[stage].budgetCents,
    0,
  );
  return (
    <div className={styles.report}>
      <p>
        {date(plan.starts_on)} a {date(plan.ends_on)}
      </p>
      <dl>
        {[
          ["Serviço", plan.service],
          ["Objetivo", plan.objective],
          ["Público", plan.audience],
        ]
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
      <h3>Investimento previsto · {currency.format(total / 100)}</h3>
      {total > 0 && (
        <div className={styles.bar} aria-hidden="true">
          {stages.map((s) => (
            <span
              key={s}
              style={{
                width: (100 * plan.stages[s].budgetCents) / total + "%",
              }}
            />
          ))}
        </div>
      )}
      <div className={styles.grid}>
        {stages.map((s) => {
          const stage = plan.stages[s];
          return (
            <article key={s}>
              <h4>{stageLabels[s]}</h4>
              <p>
                {currency.format(stage.budgetCents / 100)}
                {total > 0 &&
                  " · " +
                    (stage.budgetCents / total).toLocaleString("pt-BR", {
                      style: "percent",
                      maximumFractionDigits: 1,
                    })}
              </p>
              <dl>
                {[
                  ["Hipótese", stage.hypothesis],
                  ["Criativo", stage.creative],
                  ["Destino", stage.destination],
                  ["Indicador", stage.target],
                ]
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
              </dl>
            </article>
          );
        })}
      </div>
    </div>
  );
}
