import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.tsx'
import './index.css'
import { useThemeStore } from './store/theme'

// Ensure theme is applied on load
function ThemeBoot() {
  const mode = useThemeStore(s => s.mode)
  return <App />
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeBoot />
  </React.StrictMode>,
)
