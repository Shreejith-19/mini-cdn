import { Chart, ChartConfiguration, ChartType, registerables } from 'chart.js';

Chart.register(...registerables);

export function upsertChart<TType extends ChartType = ChartType>(
  existing: Chart | null,
  canvas: HTMLCanvasElement | undefined,
  config: ChartConfiguration<TType>
): Chart | null {
  if (!canvas) return existing;
  if (existing) {
    existing.data = config.data as any;
    if (config.options) {
      existing.options = config.options as any;
    }
    existing.update('none');
    return existing;
  }
  return new Chart(canvas, config as ChartConfiguration);
}
