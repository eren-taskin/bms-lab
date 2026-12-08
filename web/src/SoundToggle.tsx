import { setSoundEnabled, useSoundEnabled } from './sound'

const SPEAKER_ON = 'M1.5 4.6h2L6.4 2.2v7.6L3.5 7.4h-2zM8.2 4.2a2.4 2.4 0 0 1 0 3.6M9.7 2.8a4.4 4.4 0 0 1 0 6.4'
const SPEAKER_OFF = 'M1.5 4.6h2L6.4 2.2v7.6L3.5 7.4h-2zM8.3 4.4l2.9 3.2M11.2 4.4L8.3 7.6'

/** Ses ac/kapat dugmesi (robot-kol-sanal-lab TopBar.tsx SoundToggle ile birebir). */
export function SoundToggle() {
  const on = useSoundEnabled()
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      data-sound-toggle="true"
      title={on ? 'Ses açık · kapatmak için basın' : 'Ses kapalı · açmak için basın'}
      aria-label={on ? 'Ses açık' : 'Ses kapalı'}
      className={`sound-toggle ${on ? 'active' : ''}`}
      onClick={() => setSoundEnabled(!on)}
    >
      <svg
        viewBox="0 0 12 12"
        width="12"
        height="12"
        aria-hidden="true"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={on ? SPEAKER_ON : SPEAKER_OFF} />
      </svg>
    </button>
  )
}
