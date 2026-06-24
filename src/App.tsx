import TextEditor from './components/TextEditor'

function App() {
    return (
        <div className="container py-4">
            <header className="mb-4">
                <h1 className="h3 mb-1">edAItor</h1>
                <p className="text-muted mb-0">An editor, with boring AI rephrasing, but an interesting way to skim changes :)</p>
            </header>
            <TextEditor />
        </div>
    )
}

export default App
