import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'

const STORAGE_KEY = 'react-text-editor-content'

type FormatCommand = 'bold' | 'italic' | 'underline'

function getPlainText(html: string): string {
  const element = document.createElement('div')
  element.innerHTML = html
  return element.textContent ?? ''
}

function TextEditor() {
  const editorRef = useRef<HTMLDivElement>(null)
  const [content, setContent] = useState('')

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved !== null && editorRef.current) {
      editorRef.current.innerHTML = saved
      setContent(saved)
    }
  }, [])

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, content)
  }, [content])

  const plainText = getPlainText(content)
  const wordCount = plainText.trim() === '' ? 0 : plainText.trim().split(/\s+/).length
  const charCount = plainText.length

  function syncContent() {
    if (editorRef.current) {
      setContent(editorRef.current.innerHTML)
    }
  }

  function applyFormat(command: FormatCommand) {
    editorRef.current?.focus()
    document.execCommand(command, false, undefined)
    syncContent()
  }

  function keepSelection(event: MouseEvent<HTMLButtonElement>) {
    event.preventDefault()
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!(event.ctrlKey || event.metaKey)) {
      return
    }

    const shortcuts: Record<string, FormatCommand> = {
      b: 'bold',
      i: 'italic',
      u: 'underline',
    }

    const command = shortcuts[event.key.toLowerCase()]
    if (!command) {
      return
    }

    event.preventDefault()
    applyFormat(command)
  }

  return (
    <div className="card shadow-sm">
      <div className="card-body">
        <div className="btn-toolbar mb-3" role="toolbar" aria-label="Text formatting">
          <div className="btn-group btn-group-sm">
            <button
              type="button"
              className="btn btn-outline-secondary"
              title="Bold"
              aria-label="Bold"
              onMouseDown={keepSelection}
              onClick={() => applyFormat('bold')}
            >
              <strong>B</strong>
            </button>
            <button
              type="button"
              className="btn btn-outline-secondary"
              title="Italic"
              aria-label="Italic"
              onMouseDown={keepSelection}
              onClick={() => applyFormat('italic')}
            >
              <em>I</em>
            </button>
            <button
              type="button"
              className="btn btn-outline-secondary"
              title="Underline"
              aria-label="Underline"
              onMouseDown={keepSelection}
              onClick={() => applyFormat('underline')}
            >
              <span className="text-decoration-underline">U</span>
            </button>
          </div>
        </div>

        <div
          ref={editorRef}
          id="editor"
          className="form-control editor-content"
          contentEditable
          role="textbox"
          aria-multiline="true"
          aria-label="Editor"
          data-placeholder="Start typing..."
          onInput={syncContent}
          onKeyDown={handleKeyDown}
          spellCheck
        />

        <div className="d-flex justify-content-between text-muted small mt-2">
          <span>{wordCount} words</span>
          <span>{charCount} characters</span>
        </div>
      </div>
    </div>
  )
}

export default TextEditor
