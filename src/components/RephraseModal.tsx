import { useEffect, useId, useState, type FormEvent } from 'react'

type RephraseModalProps = {
    show: boolean
    text: string
    isSubmitting: boolean
    error: string | null
    onClose: () => void
    onSubmit: (instruction: string) => void
}

function RephraseModal({
    show,
    text,
    isSubmitting,
    error,
    onClose,
    onSubmit,
}: RephraseModalProps) {
    const titleId = useId()
    const [instruction, setInstruction] = useState('')

    useEffect(() => {
        if (show) {
            setInstruction('')
        }
    }, [show])

    if (!show) {
        return null
    }

    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault()
        const trimmedInstruction = instruction.trim()

        if (!trimmedInstruction) {
            return
        }

        onSubmit(trimmedInstruction)
    }

    return (
        <>
            <div
                className="modal fade show d-block"
                tabIndex={-1}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
            >
                <div className="modal-dialog modal-dialog-centered">
                    <div className="modal-content">
                        <form onSubmit={handleSubmit}>
                            <div className="modal-header">
                                <h2 className="modal-title h5" id={titleId}>
                                    Rephrase with AI
                                </h2>
                                <button
                                    type="button"
                                    className="btn-close"
                                    aria-label="Close"
                                    onClick={onClose}
                                    disabled={isSubmitting}
                                />
                            </div>

                            <div className="modal-body">
                                <p className="text-muted small mb-3">
                                    Describe how you want your text changed. The AI will rewrite the current editor
                                    content based on your request.
                                </p>

                                <label htmlFor="current-text-preview" className="form-label">
                                    Current text
                                </label>
                                <textarea
                                    id="current-text-preview"
                                    className="form-control mb-3"
                                    rows={4}
                                    value={text}
                                    readOnly
                                />

                                <label htmlFor="rephrase-instruction" className="form-label">
                                    What changes should the AI make?
                                </label>
                                <textarea
                                    id="rephrase-instruction"
                                    className="form-control"
                                    rows={3}
                                    value={instruction}
                                    onChange={(event) => setInstruction(event.target.value)}
                                    placeholder="Example: Make this more formal and concise."
                                    disabled={isSubmitting}
                                    autoFocus
                                />

                                {error && (
                                    <div className="alert alert-danger mt-3 mb-0" role="alert">
                                        {error}
                                    </div>
                                )}
                            </div>

                            <div className="modal-footer">
                                <button
                                    type="button"
                                    className="btn btn-outline-secondary"
                                    onClick={onClose}
                                    disabled={isSubmitting}
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    className="btn btn-primary"
                                    disabled={isSubmitting || instruction.trim() === '' || text.trim() === ''}
                                >
                                    {isSubmitting ? 'Rephrasing...' : 'Preview changes'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            </div>
            <div className="modal-backdrop fade show" />
        </>
    )
}

export default RephraseModal
