# edAItor

For the project you need to have Node.JS installed on your system, then you can install dependencies using npm (or yarn, or pnpm):

```sh
npm install
```

To use Groq's API, you need to put the API key in `.env`. Just copy `.env.example` to `.env`, then place your key there:

```.env
VITE_GROQ_API_KEY=paste_your_key_here
# Optional: override the default Groq model
# VITE_GROQ_MODEL=llama-3.3-70b-versatile
```

Then simply run the project using the command:

```sh
npm run dev
```

## Info on React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

### React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

### Expanding the Oxlint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and Oxlint's TypeScript related rules in your project.
