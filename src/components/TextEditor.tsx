import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { rephraseText } from '../api/rephrase'
import RephraseModal from './RephraseModal'
import RephraseReviewOverlay from './RephraseReviewOverlay'

const STORAGE_KEY = 'react-text-editor-content'

// NOTE: reuse whatever key-access pattern `../api/rephrase` already uses for Groq —
// if that module holds the key internally, export it from there instead of adding
// a second env lookup here.
const GROQ_API_KEY = import.meta.env.VITE_GROQ_API_KEY as string

type FormatCommand = 'bold' | 'italic' | 'underline'

function getPlainText(html: string): string {
    const element = document.createElement('div')
    element.innerHTML = html
    return element.textContent ?? ''
}

function TextEditor() {
    const editorRef = useRef<HTMLDivElement>(null)
    const [content, setContent] = useState('')
    const [showRephraseModal, setShowRephraseModal] = useState(false)
    const [isRephrasing, setIsRephrasing] = useState(false)
    const [rephraseError, setRephraseError] = useState<string | null>(null)
    const [pendingRephrasedText, setPendingRephrasedText] = useState<string | null>(null)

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

    function setEditorText(text: string) {
        if (!editorRef.current) {
            return
        }

        editorRef.current.textContent = text
        setContent(editorRef.current.innerHTML)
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

    function openRephraseModal() {
        syncContent()
        setRephraseError(null)
        setShowRephraseModal(true)
    }

    function closeRephraseModal() {
        if (isRephrasing) {
            return
        }

        setShowRephraseModal(false)
        setRephraseError(null)
    }

    async function handleRephraseSubmit(instruction: string) {
        setIsRephrasing(true)
        setRephraseError(null)

        try {
            const rephrasedText = await rephraseText(plainText, instruction)
            // Hand off to the full-screen review overlay instead of applying directly.
            setPendingRephrasedText(rephrasedText)
            setShowRephraseModal(false)
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Something went wrong while rephrasing.'
            setRephraseError(message)
        } finally {
            setIsRephrasing(false)
        }
    }

    function handleAcceptRephrase() {
        if (pendingRephrasedText === null) {
            return
        }

        setEditorText(pendingRephrasedText)
        setPendingRephrasedText(null)
    }

    function handleDiscardRephrase() {
        // Back to the instruction modal so the user can try a different prompt.
        setPendingRephrasedText(null)
        setRephraseError(null)
        setShowRephraseModal(true)
    }

    return (
        <>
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

                    <div className="mt-3">
                        <button
                            type="button"
                            className="btn btn-sm btn-outline-primary"
                            onClick={openRephraseModal}
                            disabled={plainText.trim() === ''}
                        >
                            Rephrase
                        </button>
                    </div>

                    <div className="d-flex justify-content-between text-muted small mt-2">
                        <span>{wordCount} words</span>
                        <span>{charCount} characters</span>
                    </div>
                </div>
            </div>

            <RephraseModal
                show={showRephraseModal}
                text={plainText}
                isSubmitting={isRephrasing}
                error={rephraseError}
                onClose={closeRephraseModal}
                onSubmit={handleRephraseSubmit}
            />

            <RephraseReviewOverlay
                show={pendingRephrasedText !== null}
                originalText={plainText}
                paraphrasedText={pendingRephrasedText ?? ''}
                groqApiKey={GROQ_API_KEY}
                onAccept={handleAcceptRephrase}
                onDiscard={handleDiscardRephrase}
            />
        </>
    )
}

export default TextEditor
