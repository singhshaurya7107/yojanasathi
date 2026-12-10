import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import SchemePage from './SchemePage.jsx'

const Page = window.location.pathname.startsWith('/scheme/') ? SchemePage : App

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Page />
  </StrictMode>,
)
