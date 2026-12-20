import { initialShelf } from "./lib/archivePosition";
import { StrictMode } from 'react'
import {BrowserRouter} from 'react-router-dom'
import { createRoot, hydrateRoot } from 'react-dom/client'
import './styles/globals.css'
import App from './App.tsx'
import { ContentProvider } from './content/ContentProvider.tsx'

// The feed owns scroll restoration when returning from details.
if ("scrollRestoration" in history) history.scrollRestoration = "manual";

const resume = initialShelf(new URL(location.href));
if (resume) history.replaceState(history.state, "", resume);

const root = document.getElementById('root')!;
const app = (
  <StrictMode>
    <BrowserRouter><ContentProvider>
      <App />
    </ContentProvider></BrowserRouter>
  </StrictMode>
)
if (root.dataset.route === location.pathname && !new URLSearchParams(location.search).has("shelf")) {
  hydrateRoot(root, app);
} else {
  createRoot(root).render(app);
}

if(import.meta.env.PROD && 'serviceWorker' in navigator){
  window.addEventListener('load',()=>navigator.serviceWorker.register('/sw.js').catch(()=>{}))
}
