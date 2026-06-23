import TextEditor from './components/TextEditor'

function App() {
  return (
    <div className="container py-4">
      <header className="mb-4">
        <h1 className="h3 mb-1">Text Editor</h1>
        <p className="text-muted mb-0">A simple browser-based text editor</p>
      </header>
      <TextEditor />
    </div>
  )
}

export default App
