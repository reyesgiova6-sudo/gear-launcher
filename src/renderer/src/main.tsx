import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { AppProvider } from './state/AppContext'
import { UpdateProvider } from './state/UpdateContext'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProvider>
      <UpdateProvider>
        <App />
      </UpdateProvider>
    </AppProvider>
  </StrictMode>
)
