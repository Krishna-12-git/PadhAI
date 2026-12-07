import type { useTutorPlayback } from "./useTutorPlayback";

const control = "min-h-11 max-w-full rounded-full border border-[var(--border-strong)] px-3 text-sm focus-visible:outline-2 focus-visible:outline-[var(--accent-lavender-strong)]";
const label = {
  starting: "Starting tutor audio…", speaking: "Tutor speaking.", paused: "Tutor audio paused.",
  stopped: "Tutor audio stopped.", finished: "Tutor audio finished.",
  error: "Tutor audio was interrupted. Try restarting or continue reading.",
  unavailable: "No matching local voice is ready. Try restarting after voices load, or continue reading.",
};
export function PlaybackControls({ playback }: { playback: ReturnType<typeof useTutorPlayback> }) {
  const { entry, state, matchingVoices } = playback;
  if (!entry) return null;
  const active = state === "starting" || state === "speaking" || state === "paused";
  return <div role="group" aria-label="Tutor audio" className="min-w-0 space-y-2 rounded-xl border border-[var(--border-hairline)] p-2">
    <p role="status" className="text-sm">{label[state]}</p>
    <div className="flex min-w-0 flex-wrap items-center gap-2">
      {(state === "speaking" || state === "paused") && <button type="button" className={control} onClick={playback.togglePause}>{state === "paused" ? "Resume audio" : "Pause audio"}</button>}
      {active && <button type="button" className={control} onClick={playback.stop}>Stop audio</button>}
      <button type="button" className={control} onClick={() => playback.play(entry)}>Restart audio</button>
      <details className="min-w-0">
        <summary className="min-h-11 cursor-pointer py-2 text-sm">Audio settings</summary>
        <div className="flex flex-wrap gap-2">
          <select className={control} aria-label="Playback speed on restart" value={playback.speed} onChange={(event) => playback.setSpeed(Number(event.target.value))}>
            <option value={0.75}>0.75×</option><option value={1}>1×</option><option value={1.25}>1.25×</option><option value={1.5}>1.5×</option>
          </select>
          {matchingVoices.length > 0 && <select className={control} aria-label="Local voice on restart"
            value={matchingVoices.some((candidate) => candidate.voiceURI === playback.voice) ? playback.voice : ""}
            onChange={(event) => playback.setVoice(event.target.value)}>
            <option value="">Automatic local voice</option>
            {matchingVoices.map((candidate) => <option key={candidate.voiceURI} value={candidate.voiceURI}>{candidate.name}</option>)}
          </select>}
        </div>
      </details>
    </div>
  </div>;
}
