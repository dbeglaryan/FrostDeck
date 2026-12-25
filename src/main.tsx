import React from 'react'
import ReactDOM from 'react-dom/client'
import { enableMapSet } from 'immer'
import App from './App'
import './styles/globals.css'

// Immer 10+ requires opting in before Map/Set can be mutated inside drafts
// (used by the macro-editor store for its selection Set and other stores).
enableMapSet()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
