import ParaphraseDiffView from './ParaphraseDiffView'

type RephraseReviewOverlayProps = {
    show: boolean
    originalText: string
    paraphrasedText: string
    groqApiKey: string
    onAccept: () => void
    onDiscard: () => void
}

function RephraseReviewOverlay({
    show,
    originalText,
    paraphrasedText,
    groqApiKey,
    onAccept,
    onDiscard,
}: RephraseReviewOverlayProps) {
    if (!show) {
        return null
    }

    return (
        <div
            className="position-fixed top-0 start-0 w-100 h-100 bg-white d-flex flex-column"
            style={{ zIndex: 1080 }}
            role="dialog"
            aria-modal="true"
            aria-label="Review changes"
        >
            <div className="d-flex justify-content-between align-items-center border-bottom px-4 py-3">
                <h2 className="h5 mb-0">Review changes</h2>
                <button type="button" className="btn-close" aria-label="Close" onClick={onDiscard} />
            </div>

            <div className="flex-grow-1 overflow-auto">
                <ParaphraseDiffView
                    originalText={originalText}
                    paraphrasedText={paraphrasedText}
                    groqApiKey={groqApiKey}
                />
            </div>

            <div className="d-flex justify-content-end gap-2 border-top px-4 py-3">
                <button type="button" className="btn btn-outline-secondary" onClick={onDiscard}>
                    Try a different instruction
                </button>
                <button type="button" className="btn btn-primary" onClick={onAccept}>
                    Use this version
                </button>
            </div>
        </div>
    )
}

export default RephraseReviewOverlay
