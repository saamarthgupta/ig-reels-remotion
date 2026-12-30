import {
  FRAME_RATES,
  RESOLUTIONS,
  getBitrate,
  getCandidates,
  isAutomatic,
  type ExportChoice,
} from "./exportSettings";

type Props = {
  choice: ExportChoice;
  supported: Set<string>;
  seconds: number;
  onChange: (choice: ExportChoice) => void;
};

function parse(value: string): number | "auto" {
  return value === "auto" ? "auto" : Number(value);
}

function describeChoice(choice: ExportChoice, supported: Set<string>, seconds: number): string {
  const [best] = getCandidates(choice, supported);
  if (!best) return "This device can't export that combination. Try another one.";
  if (choice.width === "auto" && choice.fps === "auto") {
    return "Uses up to 1080p at 30 fps and lowers it on slower devices.";
  }
  if (isAutomatic(choice)) return "The automatic setting adjusts to your device's speed.";
  const megabytes = Math.max(1, Math.round((getBitrate(best) * seconds) / 8e6));
  const heavy = best.width > 1080 || best.fps > 30 ? " Higher settings take longer and use more memory." : "";
  return `About ${megabytes} MB.${heavy}`;
}

export function ExportOptions({ choice, supported, seconds, onChange }: Props) {
  const isDefault = choice.width === "auto" && choice.fps === "auto";
  return (
    <details className="settings">
      <summary>Video settings · {isDefault ? "Automatic" : "Custom"}</summary>
      <div className="settings-fields">
        <label className="field">
          Resolution
          <select value={choice.width} onChange={(event) => onChange({ ...choice, width: parse(event.target.value) })}>
            <option value="auto">Automatic</option>
            {RESOLUTIONS.map(({ width, height, name }) => {
              const available = getCandidates({ ...choice, width }, supported).length > 0;
              return (
                <option key={width} value={width} disabled={!available}>
                  {name} ({width}×{height}){available ? "" : " · not supported"}
                </option>
              );
            })}
          </select>
        </label>
        <label className="field">
          Frame rate
          <select value={choice.fps} onChange={(event) => onChange({ ...choice, fps: parse(event.target.value) })}>
            <option value="auto">Automatic</option>
            {FRAME_RATES.map((fps) => {
              const available = getCandidates({ ...choice, fps }, supported).length > 0;
              return (
                <option key={fps} value={fps} disabled={!available}>
                  {fps} fps{available ? "" : " · not supported"}
                </option>
              );
            })}
          </select>
        </label>
      </div>
      <p className="hint">{describeChoice(choice, supported, seconds)}</p>
    </details>
  );
}
