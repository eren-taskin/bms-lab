import { cpp } from '@codemirror/lang-cpp'
import { setDiagnostics, type Diagnostic } from '@codemirror/lint'
import { EditorState } from '@codemirror/state'
import { keymap } from '@codemirror/view'
import { EditorView, basicSetup } from 'codemirror'
import { useEffect, useLayoutEffect, useRef } from 'react'
import type { BuildDiagnostic } from '../contracts/generated'

interface Props {
  /** Dosya değişince editör yeniden kurulur. */
  path: string
  initialText: string
  readOnly: boolean
  diagnostics: readonly BuildDiagnostic[]
  jump: { line: number; column: number; nonce: number } | null
  onChange: (text: string) => void
  onSave: () => void
}

/** CodeMirror 6 C editörü: sözdizimi renklendirme, derleme tanıları satır içinde, Cmd/Ctrl+S kaydet. */
export function CodeEditor({ path, initialText, readOnly, diagnostics, jump, onChange, onSave }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const handlers = useRef({ onChange, onSave })
  useLayoutEffect(() => {
    handlers.current = { onChange, onSave }
  })

  useEffect(() => {
    if (!host.current) return
    const v = new EditorView({
      parent: host.current,
      state: EditorState.create({
        doc: initialText,
        extensions: [
          basicSetup,
          cpp(),
          EditorState.readOnly.of(readOnly),
          EditorView.editable.of(!readOnly),
          keymap.of([
            {
              key: 'Mod-s',
              preventDefault: true,
              run: () => {
                handlers.current.onSave()
                return true
              },
            },
          ]),
          EditorView.updateListener.of((u) => {
            if (u.docChanged) handlers.current.onChange(u.state.doc.toString())
          }),
        ],
      }),
    })
    view.current = v
    return () => {
      v.destroy()
      view.current = null
    }
    // Editör yalnız dosya değişince yeniden kurulur; metin değişikliği editörün kendi durumundadır.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, readOnly])

  useEffect(() => {
    const v = view.current
    if (!v) return
    const doc = v.state.doc
    const marks: Diagnostic[] = diagnostics
      .filter((d) => d.line >= 1 && d.line <= doc.lines)
      .map((d) => {
        const line = doc.line(d.line)
        const from = Math.min(line.from + Math.max(d.column - 1, 0), line.to)
        return {
          from,
          to: Math.max(from, line.to),
          severity: d.severity === 'error' ? 'error' : d.severity === 'warning' ? 'warning' : 'info',
          message: d.message,
        }
      })
    v.dispatch(setDiagnostics(v.state, marks))
  }, [diagnostics, path])

  useEffect(() => {
    const v = view.current
    if (!v || !jump) return
    const doc = v.state.doc
    const line = doc.line(Math.min(Math.max(jump.line, 1), doc.lines))
    const pos = Math.min(line.from + Math.max(jump.column - 1, 0), line.to)
    v.dispatch({ selection: { anchor: pos }, scrollIntoView: true })
    v.focus()
  }, [jump])

  return <div className="code-editor" ref={host} />
}
