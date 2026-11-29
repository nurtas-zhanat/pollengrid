import { AlertTriangle, CheckCircle2 } from "lucide-react";
import type { NectarProfile } from "../types/pollen";

interface NectarChartProps {
  nectar: NectarProfile;
  deficitMonths: string[];
}

const MONTHS: { key: keyof NectarProfile; short: string; full: string }[] = [
  { key: "apr", short: "Апр", full: "Апрель" },
  { key: "may", short: "Май", full: "Май" },
  { key: "jun", short: "Июн", full: "Июнь" },
  { key: "jul", short: "Июл", full: "Июль" },
  { key: "aug", short: "Авг", full: "Август" },
  { key: "sep", short: "Сен", full: "Сентябрь" },
];

const SAFE_THRESHOLD = 60;

export function NectarChart({ nectar, deficitMonths }: NectarChartProps) {
  const hasDeficit = deficitMonths.length > 0;

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">
            Фенологический конвейер нектара
          </h3>
          <p className="text-xs text-slate-400">
            Обеспеченность кормовой базой по месяцам (минимум — {SAFE_THRESHOLD})
          </p>
        </div>

        {hasDeficit ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2.5 py-0.5 text-[11px] font-medium text-rose-300 border border-rose-500/30">
            <AlertTriangle className="h-3 w-3" />
            Летний голод ({deficitMonths.length} мес.)
          </span>
        ) : (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300 border border-emerald-500/30">
            <CheckCircle2 className="h-3 w-3" />
            Сезон закрыт
          </span>
        )}
      </div>

      {/* Область столбчатого графика с пороговой линией 60% */}
      <div className="relative mt-4 h-32 pt-2">
        <div
          className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-amber-400/60 z-10"
          style={{ bottom: `${SAFE_THRESHOLD}%` }}
        >
          <span className="absolute -top-4 right-0 rounded bg-slate-950/90 px-1 text-[10px] text-amber-300">
            норма {SAFE_THRESHOLD}
          </span>
        </div>

        <div className="grid h-full grid-cols-6 items-end gap-2.5">
          {MONTHS.map(({ key, short, full }) => {
            const value = nectar[key];
            const isDeficit = value < SAFE_THRESHOLD;

            return (
              <div
                key={key}
                className="group flex h-full flex-col items-center justify-end"
                title={`${full}: ${value}/100`}
              >
                <span
                  className={`mb-1 text-[11px] font-semibold ${
                    isDeficit ? "text-rose-400" : "text-emerald-300"
                  }`}
                >
                  {value}
                </span>
                <div className="relative flex h-full w-full items-end rounded-t-md bg-slate-800/60 overflow-hidden">
                  <div
                    className={`w-full rounded-t-md transition-all duration-500 ${
                      isDeficit
                        ? "bg-gradient-to-t from-rose-600 to-rose-400"
                        : "bg-gradient-to-t from-emerald-600 to-emerald-400"
                    }`}
                    style={{ height: `${value}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Подписи месяцев */}
      <div className="mt-1.5 grid grid-cols-6 gap-2.5 text-center text-[11px] text-slate-400">
        {MONTHS.map(({ key, short }) => (
          <span key={key}>{short}</span>
        ))}
      </div>
    </div>
  );
}