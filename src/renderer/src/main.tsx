import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { AppProvider } from './state/AppContext'
import { UpdateProvider } from './state/UpdateContext'
import { ErrorBoundary } from './components/ErrorBoundary'
import './styles.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <AppProvider>
        <UpdateProvider>
          <App />
        </UpdateProvider>
      </AppProvider>
    </ErrorBoundary>
  </StrictMode>
)
