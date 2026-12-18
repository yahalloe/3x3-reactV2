import { initialShelf } from "./lib/archivePosition";
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/globals.css'
import App from './App.tsx'
import { ContentProvider } from './content/ContentProvider.tsx'

// The feed owns scroll restoration when returning from details.
if ("scrollRestoration" in history) history.scrollRestoration = "manual";

const resume = initialShelf(new URL(location.href));
if (resume) history.replaceState(history.state, "", resume);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ContentProvider>
      <App />
    </ContentProvider>
  </StrictMode>,
)

if(import.meta.env.PROD && 'serviceWorker' in navigator){
  window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}))
}
